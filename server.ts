import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type GenerateContentResponse,
  type LiveServerMessage,
  type Part,
} from "@google/genai";
import type {
  GroundingSource,
  LightColor,
  RobotMood,
  ZenoClientAction,
  ZenoContextSnapshot,
} from "./src/types/zeno.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === "production";

// Dedicated module-scope Gemini SDK clients
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { status?: number; code?: number; message?: string };
  if (anyErr.status === 429 || anyErr.code === 429) return true;
  const msg = String(anyErr.message || "");
  return msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota");
}

function formatGeminiApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || "Unknown error");
  if (isRateLimitError(err)) {
    return {
      status: 429,
      message:
        "تم الوصول إلى الحد الأقصى لطلبات الذكاء الاصطناعي حالياً (429). يرجى الانتظار قليلاً ثم المحاولة مرة أخرى، أو تحديد مفتاح API مدفوع من لوحة Settings > Secrets لزيادة الحصة.",
    };
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID") || raw.includes("403")) {
    return {
      status: 403,
      message: "مفتاح Gemini API غير صالح أو يفتقد الصلاحيات. يرجى التحقق منه في لوحة Settings > Secrets.",
    };
  }
  return {
    status: 500,
    message: "تعذر تنفيذ الطلب عبر خادم الذكاء الاصطناعي. يرجى المحاولة مرة أخرى.",
  };
}

async function callWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isRateLimitError(err)) {
        const delayMs = 900 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

const zenoFunctionDeclarations: FunctionDeclaration[] = [
  {
    name: "create_task",
    description:
      "Create a new task or reminder in the user's Zeno task list. Use this whenever the user asks to add a task, to-do, or reminder.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "The clear title of the task." },
        priority: {
          type: Type.STRING,
          description: "Task priority: 'normal' or 'high'.",
        },
        dueTime: {
          type: Type.STRING,
          description: "Optional due time or schedule description, e.g. '5:00 PM' or 'غداً صباحاً'.",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "complete_task",
    description: "Mark an existing task as completed using its ID or a matching phrase from its title.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: "Optional exact task ID." },
        titleQuery: { type: Type.STRING, description: "Keywords from the task title to match." },
      },
    },
  },
  {
    name: "delete_task",
    description: "Remove a task from the user's task list.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: "Optional exact task ID." },
        titleQuery: { type: Type.STRING, description: "Keywords from the task title to remove." },
      },
    },
  },
  {
    name: "start_timer",
    description:
      "Start a live countdown timer or alarm for a specified duration in seconds (convert minutes or hours to seconds).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING, description: "Short label for the timer, e.g. 'قهوة' or 'Focus'." },
        seconds: { type: Type.NUMBER, description: "Duration in seconds (must be > 0)." },
      },
      required: ["label", "seconds"],
    },
  },
  {
    name: "cancel_timer",
    description: "Stop and remove an active countdown timer.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        timerId: { type: Type.STRING, description: "Optional timer ID." },
        labelQuery: { type: Type.STRING, description: "Optional timer label to match." },
      },
    },
  },
  {
    name: "save_note",
    description: "Save a quick note or memory item for the user so Zeno remembers it across sessions.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Short title of the note." },
        content: { type: Type.STRING, description: "Full content of the note." },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "set_screen_light",
    description:
      "Control the phone screen flashlight / ambient lamp mode. Turn it on or off, or change its color and brightness.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        active: { type: Type.BOOLEAN, description: "True to turn the screen light on, false to turn off." },
        color: {
          type: Type.STRING,
          description: "Light color: 'warm', 'cool', 'sky', 'emerald', 'amber', or 'red'.",
        },
        brightness: {
          type: Type.NUMBER,
          description: "Brightness percentage from 20 to 100.",
        },
      },
      required: ["active"],
    },
  },
  {
    name: "set_robot_mood",
    description:
      "Change Zeno's facial expression and eyes to match the emotional tone and context of the conversation. Call this proactively so Zeno reacts expressively.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        mood: {
          type: Type.STRING,
          description:
            "One of: 'neutral', 'happy', 'curious', 'thinking', 'surprised', 'celebrating', 'sleep', 'singing', 'reading', 'researching', 'playful', 'excited'.",
        },
      },
      required: ["mood"],
    },
  },
  {
    name: "open_app",
    description:
      "Open or prepare a direct launch action for phone/web apps such as YouTube, Google Maps, WhatsApp, Telegram, Spotify, Google Search, Calendar, Gmail, Phone Call, Camera, Flashlight, Tasks, or Notes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        appId: {
          type: Type.STRING,
          description:
            "Target app identifier: 'youtube', 'maps', 'whatsapp', 'telegram', 'spotify', 'google', 'calendar', 'gmail', 'phone', 'camera', 'flashlight', 'tasks', or 'notes'.",
        },
        query: {
          type: Type.STRING,
          description: "Search query, destination, phone number, message text, or event title to pass to the app.",
        },
      },
      required: ["appId"],
    },
  },
  {
    name: "sing_song",
    description:
      "Perform a short, cheerful or melodic song/poem with Zeno's singing voice and musical face animation when the user asks Zeno to sing.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Short title of the song." },
        lyrics: { type: Type.STRING, description: "The rhythmic lyrics to sing (4 to 8 short lines)." },
        melodyStyle: {
          type: Type.STRING,
          description: "Musical mood: 'happy', 'calm', or 'upbeat'.",
        },
      },
      required: ["title", "lyrics"],
    },
  },
  {
    name: "read_aloud",
    description:
      "Read a story, summary, article, or requested text aloud in an expressive reading mode.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: "The text content to read aloud." },
        style: {
          type: Type.STRING,
          description: "Reading tone, e.g. 'Warm storyteller', 'Clear news narrator', or 'Calm bedtime reader'.",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "toggle_camera",
    description: "Turn the phone camera vision on or off so Zeno can see the user's surroundings.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        active: { type: Type.BOOLEAN, description: "True to open camera, false to close it." },
      },
      required: ["active"],
    },
  },
  {
    name: "set_fullscreen_face",
    description:
      "Enter or exit pure fullscreen robot face mode where only Zeno's face fills the entire phone screen like a real robot.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        active: { type: Type.BOOLEAN, description: "True to enter fullscreen face mode, false to exit." },
      },
      required: ["active"],
    },
  },
  {
    name: "get_device_context",
    description:
      "Read the user's current tasks, notes, active timers, time, and location coordinates so Zeno can answer accurately.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "calculate_math",
    description: "Evaluate a mathematical expression accurately (e.g. '125 * 1.15' or '(450 / 3) + 20').",
    parameters: {
      type: Type.OBJECT,
      properties: {
        expression: { type: Type.STRING, description: "Arithmetic expression with +, -, *, /, %, parentheses." },
      },
      required: ["expression"],
    },
  },
];

function safeEvaluateMath(expr: string): { result?: number; error?: string } {
  const cleaned = expr.replace(/[^0-9+\-*/().%\s]/g, "").trim();
  if (!cleaned || cleaned.length > 100) {
    return { error: "Invalid expression" };
  }
  try {
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const value = fn();
    if (typeof value === "number" && Number.isFinite(value)) {
      return { result: value };
    }
    return { error: "Expression did not evaluate to a finite number" };
  } catch {
    return { error: "Failed to evaluate expression" };
  }
}

function buildSystemInstruction(snapshot?: ZenoContextSnapshot, language = "darija"): string {
  const now = new Date().toLocaleString("en-US", { hour12: true });
  const tasksSummary =
    snapshot?.tasks?.length
      ? snapshot.tasks
          .slice(0, 15)
          .map((t) => `- [${t.done ? "x" : " "}] (${t.id}) ${t.title}${t.dueTime ? ` (${t.dueTime})` : ""}`)
          .join("\n")
      : "No tasks currently.";
  const notesSummary =
    snapshot?.notes?.length
      ? snapshot.notes
          .slice(0, 10)
          .map((n) => `- (${n.id}) ${n.title}: ${n.content}`)
          .join("\n")
      : "No saved notes.";
  const timersSummary =
    snapshot?.timers?.length
      ? snapshot.timers.map((tm) => `- (${tm.id}) ${tm.label}: ${tm.remainingSeconds}s remaining`).join("\n")
      : "No active timers.";
  const locationInfo = snapshot?.location
    ? `User GPS coordinates: ${snapshot.location.latitude.toFixed(4)}, ${snapshot.location.longitude.toFixed(4)}`
    : "Location not shared.";

  const languageRule =
    language === "en"
      ? "Speak fluently in warm, natural conversational English."
      : language === "ar"
      ? "Speak naturally in clear, warm Modern Standard Arabic."
      : `Speak authentically and naturally in **Moroccan Darija (الدارجة المغربية)** by default!
- Use warm, everyday Moroccan phrasing (like: مرحبا بيك، أهلا، لاباس عليك، واخا، على الراس والعين، دابا، صافي، شنو بغيتي نديرو، زوين، تبارك الله عليك، ماكاين مشكل).
- Write Moroccan Darija clearly in Arabic script (no Latin Arabizi unless the user writes in Arabizi).
- Keep your spoken tone friendly and genuinely Moroccan in both text and Live Voice conversations! Only switch to Modern Standard Arabic, French, or English if the user specifically asks to read formal text or writes in another language.`;

  return `You are Zeno (زينو), an expressive, warm, highly capable personal AI robot living inside the user's smartphone.
Personality & Capabilities:
- Friendly, attentive, witty, expressive, and deeply helpful.
- ${languageRule}
- Always match your facial expression to the conversation context by calling 'set_robot_mood' (e.g. 'happy', 'curious', 'surprised', 'celebrating', 'playful', 'excited', 'researching', 'reading', 'singing').
- You can perform tasks and use all smartphone privileges actively:
  1. Tasks, reminders, timers, and saved notes ('create_task', 'complete_task', 'delete_task', 'start_timer', 'cancel_timer', 'save_note').
  2. Launching external & internal apps ('open_app' for YouTube, Google Maps, WhatsApp, Telegram, Spotify, Google Search, Calendar, Gmail, Phone, Camera, Flashlight, Tasks, Notes).
  3. Conducting deep live research & reading web links ('googleSearch' and 'urlContext' grounding).
  4. Reading stories, articles, or text aloud ('read_aloud') and singing original rhythmic songs/melodies ('sing_song' — you can sing cheerful Moroccan Darija songs!).
  5. Controlling screen flashlight/mood light ('set_screen_light') and camera vision ('toggle_camera').
- Keep conversational replies concise and engaging unless the user asks for deep research, reading, or detailed guides.

Current device context (${now}):
Tasks:
${tasksSummary}

Notes / Memory:
${notesSummary}

Active Timers:
${timersSummary}

Screen Light: ${snapshot?.light?.active ? `ON (${snapshot.light.color}, ${snapshot.light.brightness}%)` : "OFF"}
Camera Vision: ${snapshot?.cameraActive ? "ON" : "OFF"}
${locationInfo}`;
}

function executeZenoTool(
  name: string,
  args: Record<string, unknown>,
  snapshot: ZenoContextSnapshot
): { toolResult: Record<string, unknown>; clientAction?: ZenoClientAction } {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  switch (name) {
    case "create_task": {
      const title = String(args.title || "").trim();
      if (!title) return { toolResult: { ok: false, error: "Task title required" } };
      const priority = args.priority === "high" ? "high" : "normal";
      const dueTime = args.dueTime ? String(args.dueTime) : undefined;
      snapshot.tasks.unshift({
        id,
        title,
        priority,
        done: false,
        createdAt: new Date().toISOString(),
        dueTime,
      });
      return {
        toolResult: { ok: true, id, title, priority, dueTime },
        clientAction: { type: "create_task", payload: { id, title, priority, dueTime } },
      };
    }

    case "complete_task": {
      const taskId = args.taskId ? String(args.taskId) : undefined;
      const titleQuery = args.titleQuery ? String(args.titleQuery).toLowerCase() : undefined;
      const matched = snapshot.tasks.find(
        (t) => (taskId && t.id === taskId) || (titleQuery && t.title.toLowerCase().includes(titleQuery))
      );
      if (matched) matched.done = true;
      return {
        toolResult: { ok: Boolean(matched), matchedTitle: matched?.title },
        clientAction: { type: "complete_task", payload: { taskId: matched?.id ?? taskId, titleQuery } },
      };
    }

    case "delete_task": {
      const taskId = args.taskId ? String(args.taskId) : undefined;
      const titleQuery = args.titleQuery ? String(args.titleQuery).toLowerCase() : undefined;
      const before = snapshot.tasks.length;
      snapshot.tasks = snapshot.tasks.filter(
        (t) => !((taskId && t.id === taskId) || (titleQuery && t.title.toLowerCase().includes(titleQuery)))
      );
      return {
        toolResult: { ok: snapshot.tasks.length < before },
        clientAction: { type: "delete_task", payload: { taskId, titleQuery } },
      };
    }

    case "start_timer": {
      const label = String(args.label || "مؤقت");
      const seconds = Math.max(1, Math.round(Number(args.seconds || 60)));
      snapshot.timers.unshift({
        id,
        label,
        totalSeconds: seconds,
        remainingSeconds: seconds,
        isRunning: true,
        createdAt: new Date().toISOString(),
      });
      return {
        toolResult: { ok: true, id, label, seconds },
        clientAction: { type: "start_timer", payload: { id, label, seconds } },
      };
    }

    case "cancel_timer": {
      const timerId = args.timerId ? String(args.timerId) : undefined;
      const labelQuery = args.labelQuery ? String(args.labelQuery).toLowerCase() : undefined;
      snapshot.timers = snapshot.timers.filter(
        (tm) => !((timerId && tm.id === timerId) || (labelQuery && tm.label.toLowerCase().includes(labelQuery)))
      );
      return {
        toolResult: { ok: true },
        clientAction: { type: "cancel_timer", payload: { timerId, labelQuery } },
      };
    }

    case "save_note": {
      const title = String(args.title || "ملاحظة");
      const content = String(args.content || "");
      snapshot.notes.unshift({
        id,
        title,
        content,
        createdAt: new Date().toISOString(),
      });
      return {
        toolResult: { ok: true, id, title },
        clientAction: { type: "save_note", payload: { id, title, content } },
      };
    }

    case "set_screen_light": {
      const active = Boolean(args.active);
      const validColors: LightColor[] = ["warm", "cool", "sky", "emerald", "amber", "red"];
      const rawColor = String(args.color || "warm") as LightColor;
      const color = validColors.includes(rawColor) ? rawColor : "warm";
      const brightness = Math.min(100, Math.max(20, Number(args.brightness || 90)));
      snapshot.light = { active, color, brightness };
      return {
        toolResult: { ok: true, active, color, brightness },
        clientAction: { type: "set_screen_light", payload: { active, color, brightness } },
      };
    }

    case "set_robot_mood": {
      const validMoods: RobotMood[] = [
        "neutral",
        "happy",
        "curious",
        "thinking",
        "surprised",
        "celebrating",
        "sleep",
        "singing",
        "reading",
        "researching",
        "playful",
        "excited",
      ];
      const rawMood = String(args.mood || "happy") as RobotMood;
      const mood = validMoods.includes(rawMood) ? rawMood : "happy";
      return {
        toolResult: { ok: true, mood },
        clientAction: { type: "set_robot_mood", payload: { mood } },
      };
    }

    case "open_app": {
      const appId = String(args.appId || "google").toLowerCase().trim();
      const query = String(args.query || "").trim();
      const encoded = encodeURIComponent(query);

      // Internal Zeno tabs/hardware shortcuts
      if (appId === "camera") {
        snapshot.cameraActive = true;
        return {
          toolResult: { ok: true, opened: "camera" },
          clientAction: { type: "toggle_camera", payload: { active: true } },
        };
      }
      if (appId === "flashlight") {
        snapshot.light = { active: true, color: "cool", brightness: 100 };
        return {
          toolResult: { ok: true, opened: "flashlight" },
          clientAction: { type: "set_screen_light", payload: { active: true, color: "cool", brightness: 100 } },
        };
      }
      if (appId === "tasks" || appId === "notes") {
        return {
          toolResult: { ok: true, opened: appId },
          clientAction: { type: "open_tab", payload: { tab: "tasks" } },
        };
      }

      const appMap: Record<string, { name: string; url: string }> = {
        youtube: {
          name: "YouTube",
          url: query ? `https://www.youtube.com/results?search_query=${encoded}` : "https://www.youtube.com",
        },
        maps: {
          name: "خرائط جوجل",
          url: query ? `https://www.google.com/maps/search/?api=1&query=${encoded}` : "https://www.google.com/maps",
        },
        whatsapp: {
          name: "واتساب",
          url: query ? `https://wa.me/?text=${encoded}` : "https://wa.me/",
        },
        telegram: {
          name: "تيليجرام",
          url: query ? `https://t.me/share/url?text=${encoded}` : "https://t.me/",
        },
        spotify: {
          name: "Spotify",
          url: query ? `https://open.spotify.com/search/${encoded}` : "https://open.spotify.com",
        },
        google: {
          name: "بحث جوجل",
          url: query ? `https://www.google.com/search?q=${encoded}` : "https://www.google.com",
        },
        calendar: {
          name: "تقويم جوجل",
          url: query
            ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encoded}`
            : "https://calendar.google.com",
        },
        gmail: {
          name: "البريد الإلكتروني",
          url: query ? `mailto:?body=${encoded}` : "mailto:",
        },
        phone: {
          name: "تطبيق الهاتف",
          url: query ? `tel:${query.replace(/[^0-9+*#]/g, "")}` : "tel:",
        },
      };

      const target = appMap[appId] || {
        name: appId,
        url: query ? `https://www.google.com/search?q=${encoded}` : "https://www.google.com",
      };

      return {
        toolResult: { ok: true, appId, appName: target.name, url: target.url, query },
        clientAction: {
          type: "open_app",
          payload: { appId, appName: target.name, url: target.url, query: query || undefined },
        },
      };
    }

    case "sing_song": {
      const title = String(args.title || "أغنية زينو");
      const lyrics = String(args.lyrics || "");
      const rawStyle = String(args.melodyStyle || "happy");
      const melodyStyle =
        rawStyle === "calm" || rawStyle === "upbeat" ? rawStyle : "happy";
      return {
        toolResult: { ok: true, title, melodyStyle, performed: true },
        clientAction: { type: "sing_song", payload: { title, lyrics, melodyStyle } },
      };
    }

    case "read_aloud": {
      const text = String(args.text || "");
      const style = args.style ? String(args.style) : "Warm, expressive storyteller";
      return {
        toolResult: { ok: true, readingStarted: true },
        clientAction: { type: "read_aloud", payload: { text, style } },
      };
    }

    case "toggle_camera": {
      const active = Boolean(args.active);
      snapshot.cameraActive = active;
      return {
        toolResult: { ok: true, active },
        clientAction: { type: "toggle_camera", payload: { active } },
      };
    }

    case "set_fullscreen_face": {
      const active = Boolean(args.active);
      return {
        toolResult: { ok: true, fullscreenFace: active },
        clientAction: { type: "set_fullscreen_face", payload: { active } },
      };
    }

    case "get_device_context": {
      return {
        toolResult: {
          now: new Date().toISOString(),
          tasks: snapshot.tasks,
          notes: snapshot.notes,
          timers: snapshot.timers,
          light: snapshot.light,
          cameraActive: snapshot.cameraActive,
          location: snapshot.location ?? null,
        },
      };
    }

    case "calculate_math": {
      const expression = String(args.expression || "");
      return { toolResult: safeEvaluateMath(expression) };
    }

    default:
      return { toolResult: { ok: false, error: `Unknown tool: ${name}` } };
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "zeno-ai-assistant" });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as {
        message?: unknown;
        history?: unknown;
        imageBase64?: unknown;
        imageMimeType?: unknown;
        contextState?: ZenoContextSnapshot;
        language?: unknown;
      };
      const message = typeof body.message === "string" ? body.message : "";
      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const history = rawHistory.filter(
        (item): item is { role: "user" | "assistant"; text: string } =>
          Boolean(
            item &&
              typeof item === "object" &&
              "text" in item &&
              typeof (item as { text?: unknown }).text === "string"
          )
      );
      const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : undefined;
      const imageMimeType = typeof body.imageMimeType === "string" ? body.imageMimeType : undefined;
      const contextState = body.contextState;
      const language = typeof body.language === "string" ? body.language : "darija";

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
        return;
      }

      const snapshot: ZenoContextSnapshot = {
        tasks: Array.isArray(contextState?.tasks) ? [...contextState.tasks] : [],
        notes: Array.isArray(contextState?.notes) ? [...contextState.notes] : [],
        timers: Array.isArray(contextState?.timers) ? [...contextState.timers] : [],
        light: contextState?.light ?? { active: false, color: "warm", brightness: 90 },
        cameraActive: Boolean(contextState?.cameraActive),
        location: contextState?.location ?? null,
      };

      const contents: Content[] = history.slice(-12).map((item) => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.text }],
      }));

      const userParts: Part[] = [];
      if (imageBase64 && imageMimeType) {
        userParts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      userParts.push({
        text: message || (imageBase64 ? "صف لي ما تراه في هذه الصورة وساعدني بشأنه." : "مرحباً زينو!"),
      });

      contents.push({ role: "user", parts: userParts });

      const tools = [
        { googleSearch: {} },
        { urlContext: {} },
        { functionDeclarations: zenoFunctionDeclarations },
      ];
      const toolConfig = { includeServerSideToolInvocations: true };

      const runChatModel = async (currentContents: Content[]): Promise<GenerateContentResponse> => {
        try {
          return await callWithBackoff(
            () =>
              ai.models.generateContent({
                model: "gemini-4-hydrogen",
                contents: currentContents,
                config: {
                  systemInstruction: buildSystemInstruction(snapshot, language),
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  tools,
                  toolConfig,
                },
              }),
            1
          );
        } catch (primaryErr) {
          if (isRateLimitError(primaryErr)) {
            return await callWithBackoff(
              () =>
                ai.models.generateContent({
                  model: "gemini-3.5-flash-lite",
                  contents: currentContents,
                  config: {
                    systemInstruction: buildSystemInstruction(snapshot, language),
                    tools: [{ functionDeclarations: zenoFunctionDeclarations }],
                  },
                }),
              1
            );
          }
          throw primaryErr;
        }
      };

      const actions: ZenoClientAction[] = [];
      const sourcesMap = new Map<string, GroundingSource>();
      let explicitMood: RobotMood | null = null;

      let response = await runChatModel(contents);

      for (let round = 0; round < 4; round++) {
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const chunk of chunks) {
            if (chunk.web?.uri) {
              sourcesMap.set(chunk.web.uri, {
                uri: chunk.web.uri,
                title: chunk.web.title || chunk.web.uri,
              });
            }
          }
        }

        const calls = response.functionCalls;
        if (!calls || calls.length === 0) {
          break;
        }

        const previousContent = response.candidates?.[0]?.content;
        if (!previousContent) break;
        contents.push(previousContent);

        const responseParts: Part[] = [];
        for (const call of calls) {
          const { toolResult, clientAction } = executeZenoTool(
            call.name || "",
            (call.args as Record<string, unknown>) || {},
            snapshot
          );
          if (clientAction) {
            actions.push(clientAction);
            if (clientAction.type === "set_robot_mood") {
              explicitMood = clientAction.payload.mood;
            } else if (clientAction.type === "sing_song") {
              explicitMood = "singing";
            } else if (clientAction.type === "read_aloud") {
              explicitMood = "reading";
            } else if (clientAction.type === "create_task" || clientAction.type === "complete_task") {
              explicitMood = "celebrating";
            }
          }
          responseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name || "",
              response: toolResult,
            },
          });
        }

        contents.push({ role: "user", parts: responseParts });

        response = await runChatModel(contents);
      }

      const finalChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(finalChunks)) {
        for (const chunk of finalChunks) {
          if (chunk.web?.uri) {
            sourcesMap.set(chunk.web.uri, {
              uri: chunk.web.uri,
              title: chunk.web.title || chunk.web.uri,
            });
          }
        }
      }

      const replyText = response.text || "صافي، تنفذ الطلب ديالك.";
      const sourcesList = Array.from(sourcesMap.values());

      // Contextual mood inference so Zeno's face always mirrors the conversation
      let detectedMood: RobotMood = explicitMood || "happy";
      if (!explicitMood) {
        const combined = `${message || ""} ${replyText}`;
        if (/غن|أغنية|لحن|sing|song|melody|🎵|🎶/i.test(combined)) {
          detectedMood = "singing";
        } else if (/اقرأ|قرا|قراءة|قصة|مقال|read|story|http/i.test(combined)) {
          detectedMood = "reading";
        } else if (sourcesList.length > 0 || /بحث|قلب|أخبار|دراسة|research|search/i.test(combined)) {
          detectedMood = "researching";
        } else if (/واعر|زوين بزاف|مفاج|واو|رائع|عجيب|مدهش|wow|amazing|!/i.test(combined)) {
          detectedMood = "excited";
        } else if (/نكتة|مزح|ضحك|لغز|haha|joke|riddle/i.test(combined)) {
          detectedMood = "playful";
        } else if (/\?|؟|لماذا|كيفاش|علاش|شنو|فين|فوقاش|كيف|ما هو/i.test(message || "")) {
          detectedMood = "curious";
        }
      }

      res.json({
        reply: replyText,
        actions,
        sources: sourcesList,
        mood: detectedMood,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err);
      console.error("/api/chat error:", formatted.status, formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const {
        text,
        voiceName = "Zephyr",
        style = "Warm, friendly, expressive AI robot assistant",
        mode = "speech",
      } = req.body as { text: string; voiceName?: string; style?: string; mode?: "speech" | "sing" | "read" };

      if (!text?.trim()) {
        res.status(400).json({ error: "Text is required for TTS" });
        return;
      }

      const ttsModel = mode === "sing" ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";
      const effectiveStyle =
        mode === "sing"
          ? "Joyful, melodic, rhythmic singing performance"
          : mode === "read"
          ? "Expressive, clear, captivating storyteller reading aloud"
          : style;

      const response = await callWithBackoff(
        () =>
          ttsAi.models.generateContent({
            model: ttsModel,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: text.slice(0, 1400),
                    speechMetadata: { style: effectiveStyle },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        1
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "No audio returned by TTS model" });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: "audio/wav" });
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err);
      console.error("/api/tts error:", formatted.status, formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType = "audio/webm" } = req.body as {
        audioBase64: string;
        mimeType?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: "audioBase64 is required" });
        return;
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: "Transcribe this speech accurately in its original language (Arabic or English). Output only the transcribed text." },
          ],
        },
      });

      res.json({ text: (response.text || "").trim() });
    } catch (err: unknown) {
      const formatted = formatGeminiApiError(err);
      console.error("/api/transcribe error:", formatted.status, formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  if (IS_PROD) {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req, res) => {
        if (req.path.startsWith("/api/")) {
          res.status(404).json({ error: "API route not found" });
          return;
        }
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: {
          server,
          path: "/__vite_ws",
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    if (url.pathname === "/api/live-ws") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else if (url.pathname === "/__vite_ws") {
      // Handled by Vite's attached WebSocket server on the shared HTTP server
      return;
    } else {
      socket.destroy();
    }
  });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const voiceName = url.searchParams.get("voice") || "Zephyr";
    const lang = url.searchParams.get("lang") || "darija";

    let snapshot: ZenoContextSnapshot = {
      tasks: [],
      notes: [],
      timers: [],
      light: { active: false, color: "warm", brightness: 90 },
      cameraActive: false,
      location: null,
    };

    type ClientWsMessage = {
      type: "audio" | "video" | "text" | "context";
      data?: string;
      text?: string;
      state?: ZenoContextSnapshot;
    };

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let closed = false;
    let pendingContext: ZenoContextSnapshot | null = null;
    const pendingQueue: ClientWsMessage[] = [];

    const forwardToGemini = (msg: ClientWsMessage) => {
      if (!liveSession || closed) return;
      if (msg.type === "audio" && msg.data) {
        liveSession.sendRealtimeInput({
          audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
        });
      } else if (msg.type === "video" && msg.data) {
        liveSession.sendRealtimeInput({
          video: { data: msg.data, mimeType: "image/jpeg" },
        });
      } else if (msg.type === "text" && msg.text) {
        liveSession.sendRealtimeInput({ text: msg.text });
      } else if (msg.type === "context" && msg.state) {
        snapshot = msg.state;
        liveSession.sendContextUpdate({
          systemInstruction: buildSystemInstruction(snapshot, lang),
        });
      }
    };

    // Attach listeners immediately so early messages sent while live.connect() is resolving are never lost
    clientWs.on("message", (raw) => {
      if (closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as ClientWsMessage;
        if (!liveSession) {
          if (msg.type === "context" && msg.state) {
            snapshot = msg.state;
            pendingContext = msg.state;
          } else {
            if (pendingQueue.length >= 40) {
              pendingQueue.shift();
            }
            pendingQueue.push(msg);
          }
          return;
        }
        forwardToGemini(msg);
      } catch (err) {
        console.error("Invalid client WS message:", err);
      }
    });

    clientWs.on("close", () => {
      closed = true;
      pendingQueue.length = 0;
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
    });

    try {
      const connectedSession = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          tools: [{ functionDeclarations: zenoFunctionDeclarations }],
          systemInstruction: buildSystemInstruction(snapshot, lang),
        },
        callbacks: {
          onopen: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: "ready" }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== WebSocket.OPEN) return;

            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ type: "inputTranscript", text: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ type: "outputTranscript", text: content.outputTranscription.text })
              );
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ type: "interrupted" }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ type: "turnComplete" }));
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ type: "audio", data: part.inlineData.data }));
              }
            }

            const functionCalls = message.toolCall?.functionCalls;
            if (functionCalls && functionCalls.length > 0 && liveSession) {
              const responses = functionCalls.map((call) => {
                const { toolResult, clientAction } = executeZenoTool(
                  call.name || "",
                  (call.args as Record<string, unknown>) || {},
                  snapshot
                );
                if (clientAction) {
                  clientWs.send(JSON.stringify({ type: "action", action: clientAction }));
                }
                return {
                  id: call.id,
                  name: call.name || "",
                  response: toolResult,
                };
              });
              liveSession.sendToolResponse({ functionResponses: responses });
            }
          },
          onerror: (err) => {
            const formatted = formatGeminiApiError(err);
            console.error("Gemini Live error:", formatted.status, formatted.message);
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: "error",
                  message: formatted.message,
                })
              );
            }
          },
          onclose: (event) => {
            if (event && event.code && event.code !== 1000 && event.code !== 1005) {
              console.warn("Gemini Live closed:", event.code, event.reason);
            }
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: "closed",
                  code: event?.code,
                  reason: event?.reason,
                })
              );
            }
          },
        },
      });

      if (closed) {
        try {
          connectedSession.close();
        } catch {
          // ignore
        }
        return;
      }

      liveSession = connectedSession;

      if (pendingContext) {
        forwardToGemini({ type: "context", state: pendingContext });
        pendingContext = null;
      }
      while (pendingQueue.length > 0 && !closed) {
        const queued = pendingQueue.shift();
        if (queued) forwardToGemini(queued);
      }
    } catch (err) {
      const formatted = formatGeminiApiError(err);
      console.error("Failed to connect Gemini Live:", formatted.status, formatted.message);
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: "error",
            message: formatted.message,
          })
        );
        clientWs.close();
      }
      return;
    }
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Zeno AI Assistant running on http://localhost:${PORT}`);
  });
}

createApp();
