import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Camera,
  CheckSquare,
  ExternalLink,
  Keyboard,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Sliders,
  Smartphone,
  Sun,
  X,
} from "lucide-react";
import { ChatDrawer } from "./components/ChatDrawer";
import { FullscreenRobotView } from "./components/FullscreenRobotView";
import { OfflineIndicator, PWAInstallButton } from "./components/PWAInstallButton";
import { RobotFace } from "./components/RobotFace";
import { WorkspacePanel } from "./components/WorkspacePanel";
import type {
  AppLaunchLink,
  LightColor,
  RobotMood,
  VoiceOption,
  ZenoClientAction,
  ZenoContextSnapshot,
  ZenoDialect,
  ZenoLightState,
  ZenoMessage,
  ZenoNote,
  ZenoTask,
  ZenoTimer,
} from "./types/zeno";
import {
  float32ToPcm16Base64,
  Pcm24kPlayer,
  playRobotChime,
  playRobotMelody,
} from "./utils/audio";

const STORAGE_KEYS = {
  TASKS: "zeno_tasks_v1",
  NOTES: "zeno_notes_v1",
  VOICE: "zeno_voice_v1",
  DIALECT: "zeno_dialect_v1",
  AUTOSPEAK: "zeno_autospeak_v1",
};

const QUICK_PROMPTS = [
  "غني ليا شي أغنية زوينة ومفرحة",
  "قلب ليا على آخر أخبار التكنولوجيا اليوم",
  "حل يوتيوب على موسيقى هادئة",
  "قرا ليا شي قصة قصيرة بالدارجة",
  "زيد مهمة جديدة لليوم",
];

const LIGHT_BG: Record<LightColor, string> = {
  warm: "#FEF3C7",
  cool: "#F8FAFC",
  sky: "#BAE6FD",
  emerald: "#A7F3D0",
  amber: "#FDE68A",
  red: "#FCA5A5",
};

let idSequence = 0;
function nextId(prefix: string): string {
  idSequence += 1;
  return `${prefix}-${Date.now()}-${idSequence}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Persistent data
  const [tasks, setTasks] = useState<ZenoTask[]>(() => loadJson(STORAGE_KEYS.TASKS, []));
  const [notes, setNotes] = useState<ZenoNote[]>(() => loadJson(STORAGE_KEYS.NOTES, []));
  const [voice, setVoice] = useState<VoiceOption>(() =>
    loadJson<VoiceOption>(STORAGE_KEYS.VOICE, "Zephyr")
  );
  const [dialect, setDialect] = useState<ZenoDialect>(() =>
    loadJson<ZenoDialect>(STORAGE_KEYS.DIALECT, "darija")
  );
  const [autoSpeakChat, setAutoSpeakChat] = useState<boolean>(() =>
    loadJson<boolean>(STORAGE_KEYS.AUTOSPEAK, false)
  );

  // Ephemeral runtime state
  const [timers, setTimers] = useState<ZenoTimer[]>([]);
  const [messages, setMessages] = useState<ZenoMessage[]>([]);
  const [mood, setMood] = useState<RobotMood>("neutral");
  const [audioLevel, setAudioLevel] = useState(0);
  const [subtitleText, setSubtitleText] = useState(
    "السلام! أنا زينو، الروبوت ديالك. برك على «تحدث مباشر» باش نهضرو بالدارجة ولا كتب ليا شنو بغيتي."
  );
  const [inputText, setInputText] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [finishedTimerLabel, setFinishedTimerLabel] = useState<string | null>(null);
  const [pendingAppLaunch, setPendingAppLaunch] = useState<AppLaunchLink | null>(null);

  // Navigation & panels
  const [mobileTab, setMobileTab] = useState<"face" | "chat" | "tasks" | "tools">("face");
  const [desktopSideTab, setDesktopSideTab] = useState<"tasks" | "notes" | "tools">("tasks");
  const [showTextComposer, setShowTextComposer] = useState(true);
  const [isFullscreenFace, setIsFullscreenFace] = useState(false);

  // Hardware privileges state
  const [light, setLight] = useState<ZenoLightState>({
    active: false,
    color: "warm",
    brightness: 90,
  });
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [locationCoords, setLocationCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  // Live voice WebSocket refs
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isLiveConnecting, setIsLiveConnecting] = useState(false);
  const isLiveRef = useRef(false);
  const isLiveConnectingRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const playerRef = useRef<Pcm24kPlayer | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const liveExpressiveMoodRef = useRef<RobotMood | null>(null);

  // Camera refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Transcript buffers for Live turns
  const liveUserTranscriptRef = useRef("");
  const liveAssistantTranscriptRef = useRef("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VOICE, JSON.stringify(voice));
    } catch {
      // ignore
    }
  }, [voice]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DIALECT, JSON.stringify(dialect));
    } catch {
      // ignore
    }
  }, [dialect]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.AUTOSPEAK, JSON.stringify(autoSpeakChat));
    } catch {
      // ignore
    }
  }, [autoSpeakChat]);

  const snapshotRef = useRef<ZenoContextSnapshot>({
    tasks,
    notes,
    timers,
    light,
    cameraActive,
    location: locationCoords,
  });
  useEffect(() => {
    snapshotRef.current = {
      tasks,
      notes,
      timers,
      light,
      cameraActive,
      location: locationCoords,
    };
  }, [tasks, notes, timers, light, cameraActive, locationCoords]);

  // Countdown timer ticker
  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimers((prev) => {
        if (prev.length === 0) return prev;
        let completedLabel: string | null = null;
        const next = prev
          .map((tm) => {
            if (!tm.isRunning) return tm;
            if (tm.remainingSeconds <= 1) {
              completedLabel = tm.label;
              return { ...tm, remainingSeconds: 0, isRunning: false };
            }
            return { ...tm, remainingSeconds: tm.remainingSeconds - 1 };
          })
          .filter((tm) => tm.remainingSeconds > 0);

        if (completedLabel) {
          playRobotChime("timer");
          navigator.vibrate?.([200, 100, 200]);
          setFinishedTimerLabel(completedLabel);
          setMood("celebrating");
          setSubtitleText(`انتهى المؤقت: ${completedLabel}!`);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Audio playback visualizer loop during Live sessions
  useEffect(() => {
    if (!isLiveActive) return;
    let rafId = 0;
    let wasPlaying = false;
    const tick = () => {
      const playing = Boolean(playerRef.current?.isPlaying());
      if (playing && playerRef.current) {
        wasPlaying = true;
        setAudioLevel(playerRef.current.getOutputLevel());
        if (!liveExpressiveMoodRef.current) {
          setMood("speaking");
        }
      } else if (wasPlaying) {
        wasPlaying = false;
        setAudioLevel(0);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isLiveActive]);

  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(
    async (mode: "user" | "environment") => {
      stopCameraStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        setCameraActive(false);
        setErrorBanner(
          err instanceof Error
            ? "تعذر الوصول إلى الكاميرا. يرجى السماح بصلاحية الكاميرا من إعدادات المتصفح."
            : "تعذر تشغيل الكاميرا."
        );
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (cameraActive) {
      void startCameraStream(facingMode);
    } else {
      stopCameraStream();
    }
    return () => stopCameraStream();
  }, [cameraActive, facingMode, startCameraStream, stopCameraStream]);

  const captureCameraBase64 = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return null;
    const canvas = document.createElement("canvas");
    const targetW = 640;
    const ratio = video.videoHeight ? video.videoHeight / video.videoWidth : 0.75;
    canvas.width = targetW;
    canvas.height = Math.round(targetW * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return dataUrl.split(",")[1] || null;
  }, []);

  // Stream 1 FPS video frames when both Live session & camera are active
  useEffect(() => {
    if (!isLiveActive || !cameraActive) return;
    const interval = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const frame = captureCameraBase64();
      if (frame) {
        ws.send(JSON.stringify({ type: "video", data: frame }));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isLiveActive, cameraActive, captureCameraBase64]);

  // Speak text using Gemini TTS (speech / sing / read)
  const speakWithTts = useCallback(
    async (text: string, mode: "speech" | "sing" | "read" = "speech") => {
      if (!text.trim()) return;
      try {
        if (ttsAudioRef.current) {
          ttsAudioRef.current.pause();
          ttsAudioRef.current = null;
        }
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voiceName: voice, mode }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { audioBase64?: string };
        if (!data.audioBase64) return;

        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        ttsAudioRef.current = audio;
        setMood(mode === "sing" ? "singing" : mode === "read" ? "reading" : "speaking");
        setAudioLevel(0.65);

        const levelInterval = window.setInterval(() => {
          setAudioLevel(0.25 + Math.random() * 0.55);
        }, 120);

        audio.onended = () => {
          window.clearInterval(levelInterval);
          setAudioLevel(0);
          setMood("happy");
        };
        audio.onerror = () => {
          window.clearInterval(levelInterval);
          setAudioLevel(0);
        };

        await audio.play();
      } catch {
        // ignore audio autoplay restriction
      }
    },
    [voice]
  );

  // Execute client actions triggered by Gemini tools
  const applyClientAction = useCallback(
    (action: ZenoClientAction) => {
      switch (action.type) {
        case "create_task":
          setTasks((prev) => [
            {
              id: action.payload.id,
              title: action.payload.title,
              priority: action.payload.priority,
              done: false,
              createdAt: new Date().toISOString(),
              dueTime: action.payload.dueTime,
            },
            ...prev,
          ]);
          playRobotChime("success");
          navigator.vibrate?.(20);
          break;

        case "complete_task":
          setTasks((prev) =>
            prev.map((t) => {
              const matchId = action.payload.taskId && t.id === action.payload.taskId;
              const matchTitle =
                action.payload.titleQuery &&
                t.title.toLowerCase().includes(action.payload.titleQuery.toLowerCase());
              return matchId || matchTitle ? { ...t, done: true } : t;
            })
          );
          playRobotChime("success");
          break;

        case "delete_task":
          setTasks((prev) =>
            prev.filter((t) => {
              const matchId = action.payload.taskId && t.id === action.payload.taskId;
              const matchTitle =
                action.payload.titleQuery &&
                t.title.toLowerCase().includes(action.payload.titleQuery.toLowerCase());
              return !(matchId || matchTitle);
            })
          );
          break;

        case "start_timer":
          setTimers((prev) => [
            {
              id: action.payload.id,
              label: action.payload.label,
              totalSeconds: action.payload.seconds,
              remainingSeconds: action.payload.seconds,
              isRunning: true,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          playRobotChime("wake");
          break;

        case "cancel_timer":
          setTimers((prev) =>
            prev.filter((tm) => {
              const matchId = action.payload.timerId && tm.id === action.payload.timerId;
              const matchLabel =
                action.payload.labelQuery &&
                tm.label.toLowerCase().includes(action.payload.labelQuery.toLowerCase());
              return !(matchId || matchLabel);
            })
          );
          break;

        case "save_note":
          setNotes((prev) => [
            {
              id: action.payload.id,
              title: action.payload.title,
              content: action.payload.content,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          playRobotChime("success");
          break;

        case "set_screen_light":
          setLight((prev) => ({
            active: action.payload.active,
            color: action.payload.color ?? prev.color,
            brightness: action.payload.brightness ?? prev.brightness,
          }));
          break;

        case "set_robot_mood":
          if (isLiveRef.current) {
            liveExpressiveMoodRef.current = action.payload.mood;
          }
          setMood(action.payload.mood);
          break;

        case "toggle_camera":
          setCameraActive(action.payload.active);
          break;

        case "open_app":
          setPendingAppLaunch(action.payload);
          if (isLiveRef.current) {
            liveExpressiveMoodRef.current = "excited";
          }
          setMood("excited");
          playRobotChime("wake");
          break;

        case "sing_song":
          if (isLiveRef.current) {
            liveExpressiveMoodRef.current = "singing";
          }
          setMood("singing");
          playRobotMelody(action.payload.melodyStyle);
          if (!isLiveRef.current && action.payload.lyrics) {
            void speakWithTts(action.payload.lyrics, "sing");
          }
          break;

        case "read_aloud":
          if (isLiveRef.current) {
            liveExpressiveMoodRef.current = "reading";
          }
          setMood("reading");
          if (!isLiveRef.current && action.payload.text) {
            void speakWithTts(action.payload.text, "read");
          }
          break;

        case "set_fullscreen_face":
          if (action.payload.active) {
            setIsFullscreenFace(true);
            try {
              void document.documentElement.requestFullscreen?.();
            } catch {
              // ignore fullscreen API restriction
            }
          } else {
            setIsFullscreenFace(false);
            try {
              if (document.fullscreenElement) {
                void document.exitFullscreen?.();
              }
            } catch {
              // ignore
            }
          }
          break;

        case "open_tab":
          if (action.payload.tab === "tasks") {
            setDesktopSideTab("tasks");
            setMobileTab("tasks");
          } else if (action.payload.tab === "tools") {
            setDesktopSideTab("tools");
            setMobileTab("tools");
          } else {
            setMobileTab(action.payload.tab);
          }
          break;

        default:
          break;
      }
    },
    [speakWithTts]
  );

  // Push live context updates when tasks/notes/timers change during an active voice session
  useEffect(() => {
    if (isLiveActive && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "context", state: snapshotRef.current }));
    }
  }, [tasks, notes, timers.length, light, cameraActive, isLiveActive]);

  const stopLiveSession = useCallback(() => {
    isLiveRef.current = false;
    isLiveConnectingRef.current = false;
    liveExpressiveMoodRef.current = null;
    liveUserTranscriptRef.current = "";
    liveAssistantTranscriptRef.current = "";
    setIsLiveActive(false);
    setIsLiveConnecting(false);
    setAudioLevel(0);
    setMood("neutral");

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {
        // ignore
      }
      muteGainRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== "closed") {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      const wsToClose = wsRef.current;
      wsRef.current = null;
      wsToClose.onopen = null;
      wsToClose.onmessage = null;
      wsToClose.onerror = null;
      wsToClose.onclose = null;
      try {
        wsToClose.close();
      } catch {
        // ignore
      }
    }
    playerRef.current?.close();
    playerRef.current = null;
  }, []);

  const startLiveSession = useCallback(async () => {
    if (isLiveRef.current || isLiveConnectingRef.current) return;

    setErrorBanner(null);
    isLiveConnectingRef.current = true;
    setIsLiveConnecting(true);

    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      isLiveConnectingRef.current = false;
      setIsLiveConnecting(false);
      setErrorBanner("المتصفح أو السياق الحالي لا يدعم الوصول إلى الميكروفون للتحدث المباشر.");
      return;
    }

    try {
      // Unlock 24kHz playback AudioContext inside user gesture for mobile browsers
      const player = new Pcm24kPlayer();
      playerRef.current = player;
      await player.unlock();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // Abort cleanly if user stopped while permission dialog was open
      if (!isLiveConnectingRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      if (inputCtx.state === "suspended") {
        await inputCtx.resume();
      }
      inputAudioCtxRef.current = inputCtx;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(
        `${protocol}//${window.location.host}/api/live-ws?voice=${encodeURIComponent(voice)}&lang=${encodeURIComponent(dialect)}`
      );
      wsRef.current = ws;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      const muteGain = inputCtx.createGain();
      muteGain.gain.value = 0;

      micSourceRef.current = source;
      processorRef.current = processor;
      muteGainRef.current = muteGain;

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(inputCtx.destination);

      let wsReadySent = false;
      const markSessionLive = () => {
        if (wsReadySent || wsRef.current !== ws) return;
        wsReadySent = true;
        isLiveConnectingRef.current = false;
        isLiveRef.current = true;
        setIsLiveConnecting(false);
        setIsLiveActive(true);
        setMood("listening");
        setSubtitleText("كنسمع ليك دابا... هضر معايا عادي وتقدر تقاطعني فوقتما بغيتي.");
        playRobotChime("wake");
        navigator.vibrate?.(18);
      };

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        ws.send(JSON.stringify({ type: "context", state: snapshotRef.current }));
        markSessionLive();
      };

      processor.onaudioprocess = (e) => {
        if (!isLiveRef.current || ws.readyState !== WebSocket.OPEN) return;
        const channel = e.inputBuffer.getChannelData(0);

        if (!playerRef.current?.isPlaying()) {
          let sum = 0;
          for (let i = 0; i < channel.length; i += 8) {
            sum += Math.abs(channel[i]);
          }
          const avg = sum / (channel.length / 8);
          setAudioLevel(Math.min(0.65, avg * 5.5));
        }

        const base64 = float32ToPcm16Base64(channel, inputCtx.sampleRate);
        ws.send(JSON.stringify({ type: "audio", data: base64 }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
            reason?: string;
            action?: ZenoClientAction;
          };

          if (msg.type === "ready") {
            markSessionLive();
          } else if (msg.type === "audio" && msg.data) {
            if (!liveExpressiveMoodRef.current) {
              setMood("speaking");
            }
            player.enqueuePcmBase64(msg.data, () => {
              if (isLiveRef.current) {
                liveExpressiveMoodRef.current = null;
                setMood("listening");
                setAudioLevel(0);
              }
            });
          } else if (msg.type === "interrupted") {
            player.stopAll();
            liveExpressiveMoodRef.current = null;
            setMood("listening");
            setAudioLevel(0);
          } else if (msg.type === "inputTranscript" && msg.text) {
            liveUserTranscriptRef.current += msg.text;
            setSubtitleText(`أنت: ${liveUserTranscriptRef.current.trim()}`);
          } else if (msg.type === "outputTranscript" && msg.text) {
            liveAssistantTranscriptRef.current += msg.text;
            setSubtitleText(liveAssistantTranscriptRef.current.trim());
          } else if (msg.type === "turnComplete") {
            const uText = liveUserTranscriptRef.current.trim();
            const aText = liveAssistantTranscriptRef.current.trim();
            if (uText || aText) {
              const stamp = nowTimeLabel();
              setMessages((prev) => [
                ...prev,
                ...(uText
                  ? [{ id: nextId("u"), role: "user" as const, text: uText, timestamp: stamp }]
                  : []),
                ...(aText
                  ? [
                      {
                        id: nextId("a"),
                        role: "assistant" as const,
                        text: aText,
                        timestamp: stamp,
                      },
                    ]
                  : []),
              ]);
            }
            liveUserTranscriptRef.current = "";
            liveAssistantTranscriptRef.current = "";
            if ((uText || aText) && !player.isPlaying()) {
              liveExpressiveMoodRef.current = null;
            }
          } else if (msg.type === "action" && msg.action) {
            applyClientAction(msg.action);
          } else if (msg.type === "error") {
            setErrorBanner(msg.message || "حدث خطأ في الاتصال الصوتي المباشر.");
            stopLiveSession();
          } else if (msg.type === "closed") {
            const wasActive = isLiveRef.current;
            stopLiveSession();
            if (wasActive && msg.reason) {
              setErrorBanner(`انتهت جلسة التحدث المباشر: ${msg.reason}`);
            }
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setErrorBanner("تعذر الاتصال بخدمة التحدث المباشر. يمكنك المتابعة بالكتابة.");
        stopLiveSession();
      };

      ws.onclose = () => {
        if (isLiveRef.current || isLiveConnectingRef.current) {
          stopLiveSession();
        }
      };
    } catch (err) {
      stopLiveSession();
      setErrorBanner(
        err instanceof Error
          ? "يرجى السماح بصلاحية الميكروفون للتحدث المباشر مع زينو، أو استخدم الكتابة أدناه."
          : "تعذر الوصول إلى الميكروفون."
      );
    }
  }, [voice, dialect, applyClientAction, stopLiveSession]);

  useEffect(() => {
    return () => stopLiveSession();
  }, [stopLiveSession]);

  const handleSendMessage = useCallback(
    async (customText?: string, includeCameraFrame = false) => {
      const prompt = (customText ?? inputText).trim();
      if (!prompt && !includeCameraFrame) return;

      if (isLiveRef.current && wsRef.current?.readyState === WebSocket.OPEN && !includeCameraFrame) {
        wsRef.current.send(JSON.stringify({ type: "text", text: prompt }));
        setMessages((prev) => [
          ...prev,
          { id: nextId("u"), role: "user", text: prompt, timestamp: nowTimeLabel() },
        ]);
        if (!customText) setInputText("");
        return;
      }

      setErrorBanner(null);
      if (!customText) setInputText("");

      const frameBase64 = includeCameraFrame ? captureCameraBase64() : null;
      const userMsg: ZenoMessage = {
        id: nextId("u"),
        role: "user",
        text: prompt || "ما الذي تراه الآن أمام الكاميرا؟",
        timestamp: nowTimeLabel(),
        imagePreview: frameBase64 ? `data:image/jpeg;base64,${frameBase64}` : undefined,
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);
      setMood(
        /بحث|قلب|أخبار|ابحث/i.test(userMsg.text)
          ? "researching"
          : /اقرأ|قرا|قصة|مقال/i.test(userMsg.text)
          ? "reading"
          : "thinking"
      );
      setSubtitleText("كنفكر وكنوجد ليك الجواب...");

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: userMsg.text,
            history: messages.slice(-10).map((m) => ({ role: m.role, text: m.text })),
            imageBase64: frameBase64 ?? undefined,
            imageMimeType: frameBase64 ? "image/jpeg" : undefined,
            contextState: snapshotRef.current,
            language: dialect,
          }),
        });

        const rawBody = await res.text();
        let data: {
          reply?: string;
          actions?: ZenoClientAction[];
          sources?: Array<{ title: string; uri: string }>;
          mood?: RobotMood;
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawBody);
        } catch {
          if (!res.ok) {
            throw new Error("تعذر الاتصال بالخادم حالياً. يرجى المحاولة بعد قليل.");
          }
        }

        if (!res.ok) {
          throw new Error(data.error || "تعذر الحصول على رد من زينو.");
        }

        const appLinks: AppLaunchLink[] = [];
        let handledAudioInAction = false;

        if (Array.isArray(data.actions)) {
          data.actions.forEach((act) => {
            if (act.type === "open_app") {
              appLinks.push(act.payload);
            }
            if (act.type === "sing_song" || act.type === "read_aloud") {
              handledAudioInAction = true;
            }
            applyClientAction(act);
          });
        }

        const replyText = data.reply || "تم التنفيذ.";
        setMood(data.mood || "happy");
        setSubtitleText(replyText);

        setMessages((prev) => [
          ...prev,
          {
            id: nextId("a"),
            role: "assistant",
            text: replyText,
            timestamp: nowTimeLabel(),
            actions: data.actions,
            appLinks: appLinks.length > 0 ? appLinks : undefined,
            sources: data.sources,
            mood: data.mood,
          },
        ]);

        if (autoSpeakChat && !handledAudioInAction) {
          const speakMode =
            data.mood === "singing" ? "sing" : data.mood === "reading" ? "read" : "speech";
          void speakWithTts(replyText, speakMode);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "حدث خطأ غير متوقع.";
        setErrorBanner(msg);
        setMood("curious");
        setSubtitleText("واجهت مشكلة بسيطة أثناء تنفيذ الطلب.");
      } finally {
        setIsThinking(false);
      }
    },
    [
      inputText,
      captureCameraBase64,
      messages,
      applyClientAction,
      autoSpeakChat,
      speakWithTts,
      dialect,
    ]
  );

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setErrorBanner("المتصفح لا يدعم تحديد الموقع الجغرافي.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        playRobotChime("success");
      },
      () => {
        setErrorBanner("تم رفض إذن الموقع الجغرافي.");
      }
    );
  };

  const handleTapFace = () => {
    navigator.vibrate?.(15);
    playRobotChime("tap");
    const reactions: Array<{ mood: RobotMood; text: string }> = [
      { mood: "happy", text: "أهلاً بيك! كيفاش نقدر نعاونك دابا؟" },
      { mood: "playful", text: "واش نغنيو، نلعبو، ولا نقادو شي مهمة جديدة؟" },
      { mood: "excited", text: "على الراس والعين! كلشي واجد باش نخدمك." },
    ];
    const pick = reactions[Math.floor(Math.random() * reactions.length)];
    setMood(pick.mood);
    if (!isLiveActive) {
      setSubtitleText(pick.text);
    }
  };

  const enterFullscreenFace = useCallback(async () => {
    setIsFullscreenFace(true);
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fallback to CSS full-viewport overlay if browser blocks native fullscreen
    }
  }, []);

  const exitFullscreenFace = useCallback(async () => {
    setIsFullscreenFace(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreenFace) {
        // Allow user to stay or exit cleanly when Esc is pressed from native fullscreen
        setIsFullscreenFace(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [isFullscreenFace]);

  return (
    <div className="min-h-dvh flex flex-col bg-[#090B10] text-[#F4F6FA] relative overflow-x-hidden">
      {/* Pure Fullscreen Robot Face Mode */}
      {isFullscreenFace && (
        <FullscreenRobotView
          mood={mood}
          audioLevel={audioLevel}
          isLiveActive={isLiveActive}
          isLiveConnecting={isLiveConnecting}
          isThinking={isThinking}
          subtitleText={subtitleText}
          onTapFace={handleTapFace}
          onToggleLive={() => {
            if (isLiveActive) {
              stopLiveSession();
            } else {
              void startLiveSession();
            }
          }}
          onExit={() => void exitFullscreenFace()}
        />
      )}

      <OfflineIndicator />
      {/* Screen Flashlight / Ambient Lamp Overlay */}
      {light.active && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 transition-all duration-300"
          style={{
            backgroundColor: LIGHT_BG[light.color],
            opacity: Math.max(0.25, light.brightness / 100),
          }}
        >
          <div className="bg-black/75 backdrop-blur-md text-white px-6 py-5 rounded-3xl border border-white/15 text-center space-y-4 max-w-xs w-full shadow-2xl">
            <Sun className="w-8 h-8 text-amber-300 mx-auto" />
            <p className="text-sm font-semibold">كشاف الشاشة يعمل الآن ({light.brightness}%)</p>
            <button
              type="button"
              onClick={() => setLight((prev) => ({ ...prev, active: false }))}
              className="w-full min-h-[46px] rounded-xl bg-white text-slate-950 font-semibold text-sm hover:bg-slate-200 transition-colors"
            >
              إطفاء الإضاءة
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-[#090B10]/90 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between gap-8">
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Zeno
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => setDesktopSideTab("tasks")}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              desktopSideTab === "tasks" ? "text-white" : ""
            }`}
          >
            المهام والمؤقتات
          </button>
          <button
            type="button"
            onClick={() => setDesktopSideTab("notes")}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              desktopSideTab === "notes" ? "text-white" : ""
            }`}
          >
            الذاكرة والملاحظات
          </button>
          <button
            type="button"
            onClick={() => setDesktopSideTab("tools")}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              desktopSideTab === "tools" ? "text-white" : ""
            }`}
          >
            التطبيقات والامتيازات
          </button>
          <button
            type="button"
            onClick={() => setCameraActive((c) => !c)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {cameraActive ? "إغلاق الكاميرا" : "رؤية الكاميرا"}
          </button>
        </nav>

        <button
          type="button"
          disabled={isLiveConnecting}
          onClick={() => {
            if (isLiveActive) {
              stopLiveSession();
            } else {
              void startLiveSession();
            }
          }}
          className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
            isLiveActive
              ? "bg-red-500 hover:bg-red-400 text-white"
              : "bg-sky-500 hover:bg-sky-400 text-slate-950"
          }`}
        >
          {isLiveActive
            ? "إنهاء التحدث المباشر"
            : isLiveConnecting
            ? "جارٍ الاتصال..."
            : "تحدث مباشر"}
        </button>
      </header>

      {/* Alert Banners */}
      {(errorBanner || finishedTimerLabel || pendingAppLaunch) && (
        <div className="px-4 sm:px-6 pt-3 max-w-7xl w-full mx-auto space-y-2">
          {pendingAppLaunch && (
            <div className="px-4 py-3 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
                <p className="text-sm font-medium text-sky-100 truncate">
                  جاهز لفتح {pendingAppLaunch.appName}
                  {pendingAppLaunch.query ? ` (${pendingAppLaunch.query})` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pendingAppLaunch.url}
                  target={pendingAppLaunch.url.startsWith("http") ? "_blank" : undefined}
                  rel={pendingAppLaunch.url.startsWith("http") ? "noopener noreferrer" : undefined}
                  onClick={() => setPendingAppLaunch(null)}
                  className="min-h-[36px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>فتح الآن</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPendingAppLaunch(null)}
                  aria-label="إغلاق"
                  className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 text-slate-300 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {finishedTimerLabel && (
            <div className="px-4 py-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-emerald-200">
                انتهى الوقت المحدد للمؤقت: {finishedTimerLabel}
              </p>
              <button
                type="button"
                onClick={() => setFinishedTimerLabel(null)}
                aria-label="إغلاق التنبيه"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 text-emerald-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {errorBanner && (
            <div className="px-4 py-3 rounded-2xl bg-red-500/15 border border-red-400/30 flex items-center justify-between gap-3">
              <p className="text-sm text-red-200">{errorBanner}</p>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="إغلاق الخطأ"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 text-red-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 pb-24 md:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left/Center Robot & Interaction Stage */}
        <section
          className={`lg:col-span-7 flex flex-col gap-4 ${
            mobileTab === "face" || mobileTab === "chat" ? "flex" : "hidden lg:flex"
          }`}
        >
          <div className={mobileTab === "chat" ? "hidden lg:block" : "block"}>
            <RobotFace
              mood={mood}
              audioLevel={audioLevel}
              isLiveActive={isLiveActive}
              isThinking={isThinking}
              cameraActive={cameraActive}
              facingMode={facingMode}
              videoRef={videoRef}
              onTapFace={handleTapFace}
              onToggleCamera={() => setCameraActive((c) => !c)}
              onFlipCamera={() =>
                setFacingMode((m) => (m === "user" ? "environment" : "user"))
              }
              onSnapVision={() => void handleSendMessage("صف لي ما تراه الآن وساعدني به.", true)}
              onEnterFullscreen={() => void enterFullscreenFace()}
              subtitleText={subtitleText}
            />
          </div>

          {/* Primary Voice & Text Controls */}
          <div className="w-full max-w-[560px] mx-auto space-y-3">
            {/* Quick Prompts Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleSendMessage(q)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#121724] hover:bg-[#192033] border border-white/[0.07] text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Thumb-Friendly Direct Talk + Hardware Bar */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isLiveConnecting}
                onClick={() => {
                  if (isLiveActive) {
                    stopLiveSession();
                  } else {
                    void startLiveSession();
                  }
                }}
                className={`flex-1 sm:flex-none min-h-[52px] px-5 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
                  isLiveActive
                    ? "bg-red-500 hover:bg-red-400 text-white shadow-lg shadow-red-500/25"
                    : "bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/20"
                }`}
              >
                {isLiveActive ? (
                  <>
                    <MicOff className="w-5 h-5" />
                    <span>إيقاف التحدث المباشر</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    <span>{isLiveConnecting ? "جارٍ الاتصال..." : "تحدث مباشر مع زينو"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCameraActive((c) => !c)}
                aria-label="تبديل الكاميرا"
                className={`min-h-[52px] min-w-[52px] rounded-2xl border flex items-center justify-center transition-colors shrink-0 ${
                  cameraActive
                    ? "bg-sky-500/15 border-sky-400/40 text-sky-300"
                    : "bg-[#121724] border-white/10 text-slate-300 hover:text-white"
                }`}
              >
                <Camera className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setLight((prev) => ({ ...prev, active: !prev.active }))}
                aria-label="إضاءة الشاشة"
                className={`min-h-[52px] min-w-[52px] rounded-2xl border flex items-center justify-center transition-colors shrink-0 ${
                  light.active
                    ? "bg-amber-400/20 border-amber-400/40 text-amber-300"
                    : "bg-[#121724] border-white/10 text-slate-300 hover:text-white"
                }`}
              >
                <Sun className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => void enterFullscreenFace()}
                aria-label="ملء الشاشة — وجه زينو فقط"
                title="ملء الشاشة"
                className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#121724] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
              >
                <Maximize2 className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setShowTextComposer((s) => !s)}
                aria-label="إظهار أو إخفاء لوحة الكتابة"
                className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#121724] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0 lg:hidden"
              >
                <Keyboard className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <PWAInstallButton compact showGuideFallback />
              <button
                type="button"
                onClick={() => void enterFullscreenFace()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-slate-300 inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                <span>وضع الروبوت الكامل (الوجه فقط)</span>
              </button>
            </div>

            {showTextComposer && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="اطلب أي شيء: ابحث، افتح تطبيقاً، غنِّ لي، اقرأ، أضف مهمة..."
                  className="flex-1 min-h-[48px] px-4 rounded-2xl bg-[#10141F] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isThinking}
                  aria-label="إرسال"
                  className="min-h-[48px] min-w-[48px] rounded-2xl bg-white text-slate-950 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          {/* Conversation History Card */}
          <div
            className={`flex-1 min-h-[220px] max-h-[340px] flex flex-col bg-[#10141F] border border-white/[0.08] rounded-3xl overflow-hidden ${
              mobileTab === "chat" ? "flex min-h-[380px] max-h-none" : "hidden lg:flex"
            }`}
          >
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-300">سجل المحادثة والأدوات</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {messages.length} رسالة
              </span>
            </div>
            <ChatDrawer
              messages={messages}
              isThinking={isThinking}
              onReplayAudio={(text, mode) => void speakWithTts(text, mode)}
            />
          </div>
        </section>

        {/* Right Command Workspace */}
        <aside
          className={`lg:col-span-5 min-h-[520px] lg:h-[calc(100dvh-6.5rem)] ${
            mobileTab === "tasks" || mobileTab === "tools" ? "block" : "hidden lg:block"
          }`}
        >
          <WorkspacePanel
            activeSection={desktopSideTab}
            onChangeSection={(sec) => {
              setDesktopSideTab(sec);
              if (sec === "tools") setMobileTab("tools");
              if (sec === "tasks" || sec === "notes") setMobileTab("tasks");
            }}
            tasks={tasks}
            onAddTask={(title, priority) => {
              setTasks((prev) => [
                {
                  id: `t-${Date.now()}`,
                  title,
                  priority,
                  done: false,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              playRobotChime("success");
            }}
            onToggleTask={(id) =>
              setTasks((prev) =>
                prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
              )
            }
            onDeleteTask={(id) =>
              setTasks((prev) => prev.filter((t) => t.id !== id))
            }
            timers={timers}
            onStartTimer={(label, seconds) => {
              setTimers((prev) => [
                {
                  id: `tm-${Date.now()}`,
                  label,
                  totalSeconds: seconds,
                  remainingSeconds: seconds,
                  isRunning: true,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              playRobotChime("wake");
            }}
            onToggleTimerPause={(id) =>
              setTimers((prev) =>
                prev.map((tm) =>
                  tm.id === id ? { ...tm, isRunning: !tm.isRunning } : tm
                )
              )
            }
            onDeleteTimer={(id) =>
              setTimers((prev) => prev.filter((tm) => tm.id !== id))
            }
            notes={notes}
            onAddNote={(title, content) => {
              setNotes((prev) => [
                {
                  id: `n-${Date.now()}`,
                  title,
                  content,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              playRobotChime("success");
            }}
            onDeleteNote={(id) =>
              setNotes((prev) => prev.filter((n) => n.id !== id))
            }
            light={light}
            onUpdateLight={setLight}
            cameraActive={cameraActive}
            onToggleCamera={() => setCameraActive((c) => !c)}
            voice={voice}
            onChangeVoice={setVoice}
            dialect={dialect}
            onChangeDialect={setDialect}
            autoSpeakChat={autoSpeakChat}
            onToggleAutoSpeakChat={() => setAutoSpeakChat((v) => !v)}
            locationCoords={locationCoords}
            onRequestLocation={handleRequestLocation}
          />
        </aside>
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="التنقل الرئيسي"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#090B10]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-4 items-center px-2"
      >
        <button
          type="button"
          onClick={() => setMobileTab("face")}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            mobileTab === "face" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <Bot className="w-5 h-5" />
          <span>الروبوت</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab("chat")}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            mobileTab === "chat" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <MessageSquare className="w-5 h-5" />
          <span>المحادثة</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileTab("tasks");
            if (desktopSideTab === "tools") setDesktopSideTab("tasks");
          }}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            mobileTab === "tasks" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <CheckSquare className="w-5 h-5" />
          <span>المهام</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileTab("tools");
            setDesktopSideTab("tools");
          }}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            mobileTab === "tools" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <Sliders className="w-5 h-5" />
          <span>الامتيازات</span>
        </button>
      </nav>
    </div>
  );
}
