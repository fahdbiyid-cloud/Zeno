import { useState } from "react";
import {
  Camera,
  Check,
  Clock,
  Copy,
  MapPin,
  Pause,
  Play,
  Plus,
  Sun,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type {
  LightColor,
  VoiceOption,
  ZenoDialect,
  ZenoLightState,
  ZenoNote,
  ZenoTask,
  ZenoTimer,
} from "../types/zeno";
import { PWAInstallButton } from "./PWAInstallButton";

interface WorkspacePanelProps {
  activeSection: "tasks" | "notes" | "tools";
  onChangeSection: (section: "tasks" | "notes" | "tools") => void;
  tasks: ZenoTask[];
  onAddTask: (title: string, priority: "normal" | "high") => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  timers: ZenoTimer[];
  onStartTimer: (label: string, seconds: number) => void;
  onToggleTimerPause: (id: string) => void;
  onDeleteTimer: (id: string) => void;
  notes: ZenoNote[];
  onAddNote: (title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
  light: ZenoLightState;
  onUpdateLight: (next: ZenoLightState) => void;
  cameraActive: boolean;
  onToggleCamera: () => void;
  voice: VoiceOption;
  onChangeVoice: (voice: VoiceOption) => void;
  dialect: ZenoDialect;
  onChangeDialect: (dialect: ZenoDialect) => void;
  autoSpeakChat: boolean;
  onToggleAutoSpeakChat: () => void;
  locationCoords: { latitude: number; longitude: number } | null;
  onRequestLocation: () => void;
}

const LIGHT_COLORS: Array<{ id: LightColor; label: string; swatch: string }> = [
  { id: "warm", label: "دافئ", swatch: "#FDE68A" },
  { id: "cool", label: "أبيض", swatch: "#F8FAFC" },
  { id: "sky", label: "سماوي", swatch: "#38BDF8" },
  { id: "emerald", label: "زمردي", swatch: "#34D399" },
  { id: "amber", label: "كهرماني", swatch: "#F59E0B" },
  { id: "red", label: "ليلي", swatch: "#F87171" },
];

const VOICES: Array<{ id: VoiceOption; label: string; desc: string }> = [
  { id: "Zephyr", label: "Zephyr", desc: "دافئ ومتزن" },
  { id: "Puck", label: "Puck", desc: "حيوي وسريع" },
  { id: "Kore", label: "Kore", desc: "واضح وهادئ" },
  { id: "Fenrir", label: "Fenrir", desc: "عميق ورصين" },
  { id: "Charon", label: "Charon", desc: "مباشر وعملي" },
];

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function WorkspacePanel({
  activeSection,
  onChangeSection,
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  timers,
  onStartTimer,
  onToggleTimerPause,
  onDeleteTimer,
  notes,
  onAddNote,
  onDeleteNote,
  light,
  onUpdateLight,
  cameraActive,
  onToggleCamera,
  voice,
  onChangeVoice,
  dialect,
  onChangeDialect,
  autoSpeakChat,
  onToggleAutoSpeakChat,
  locationCoords,
  onRequestLocation,
}: WorkspacePanelProps) {
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<"normal" | "high">("normal");
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddTask(newTaskTitle.trim(), newTaskPriority);
    setNewTaskTitle("");
    setNewTaskPriority("normal");
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteContent.trim()) return;
    onAddNote(newNoteTitle.trim() || "ملاحظة سريعة", newNoteContent.trim());
    setNewNoteTitle("");
    setNewNoteContent("");
  };

  const handleCopyNote = async (note: ZenoNote) => {
    try {
      await navigator.clipboard.writeText(`${note.title}\n${note.content}`);
      setCopiedId(note.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard error
    }
  };

  const pendingCount = tasks.filter((t) => !t.done).length;

  return (
    <div className="flex flex-col h-full bg-[#10141F] border border-white/[0.08] rounded-3xl overflow-hidden">
      {/* Segmented Section Tabs */}
      <div className="p-3 border-b border-white/[0.07] bg-[#0D111A]">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#07090E] border border-white/[0.05]">
          <button
            type="button"
            onClick={() => onChangeSection("tasks")}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              activeSection === "tasks"
                ? "bg-[#1A2233] text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            المهام ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => onChangeSection("notes")}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              activeSection === "notes"
                ? "bg-[#1A2233] text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            الذاكرة ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeSection("tools")}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              activeSection === "tools"
                ? "bg-[#1A2233] text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            الامتيازات
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {activeSection === "tasks" && (
          <>
            {/* Timers Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-400" />
                  <span>المؤقتات النشطة</span>
                </h2>
                <div className="flex items-center gap-1.5">
                  {[
                    { label: "1 د", sec: 60 },
                    { label: "5 د", sec: 300 },
                    { label: "15 د", sec: 900 },
                  ].map((preset) => (
                    <button
                      key={preset.sec}
                      type="button"
                      onClick={() => onStartTimer(`مؤقت ${preset.label}`, preset.sec)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-slate-300 tabular-nums transition-colors whitespace-nowrap"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {timers.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  لا توجد مؤقتات نشطة. قل لزينو: "اضبط مؤقت 5 دقائق".
                </p>
              ) : (
                <div className="space-y-2">
                  {timers.map((tm) => {
                    const pct =
                      tm.totalSeconds > 0
                        ? Math.max(0, Math.min(100, (tm.remainingSeconds / tm.totalSeconds) * 100))
                        : 0;
                    return (
                      <div
                        key={tm.id}
                        className="p-3 rounded-2xl bg-[#151B29] border border-white/[0.06] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-100 truncate">
                              {tm.label}
                            </p>
                            <p className="font-mono text-lg font-semibold text-sky-400 tabular-nums">
                              {formatDuration(tm.remainingSeconds)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onToggleTimerPause(tm.id)}
                              aria-label={tm.isRunning ? "إيقاف مؤقت" : "استئناف مؤقت"}
                              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 flex items-center justify-center transition-colors"
                            >
                              {tm.isRunning ? (
                                <Pause className="w-4 h-4" />
                              ) : (
                                <Play className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTimer(tm.id)}
                              aria-label="حذف المؤقت"
                              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.04] hover:bg-red-500/20 text-slate-400 hover:text-red-300 flex items-center justify-center transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full bg-sky-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Divider */}
            <div className="border-t border-white/[0.07]" />

            {/* Tasks Section */}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-200">قائمة المهام والتذكيرات</h2>

              <form onSubmit={handleCreateTask} className="flex gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="أضف مهمة جديدة..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#080B11] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() =>
                    setNewTaskPriority((p) => (p === "normal" ? "high" : "normal"))
                  }
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors ${
                    newTaskPriority === "high"
                      ? "bg-amber-500/15 border-amber-400/40 text-amber-300"
                      : "bg-[#080B11] border-white/10 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {newTaskPriority === "high" ? "مهمة عاجلة" : "عادية"}
                </button>
                <button
                  type="submit"
                  aria-label="إضافة مهمة"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold flex items-center justify-center transition-colors shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </form>

              {tasks.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  لا توجد مهام حالياً. اطلب من زينو إضافة مهامك بالصوت أو النص.
                </p>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {tasks.map((task) => (
                    <li
                      key={task.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-right min-h-[44px]"
                      >
                        <span
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            task.done
                              ? "bg-emerald-500 border-emerald-500 text-slate-950"
                              : "border-white/20 bg-white/[0.03]"
                          }`}
                        >
                          {task.done && <Check className="w-4 h-4 stroke-[2.5]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-medium truncate ${
                              task.done ? "line-through text-slate-500" : "text-slate-100"
                            }`}
                          >
                            {task.title}
                          </p>
                          {(task.priority === "high" || task.dueTime) && (
                            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                              {task.priority === "high" && (
                                <span className="text-amber-300">أولوية عالية</span>
                              )}
                              {task.priority === "high" && task.dueTime && (
                                <span aria-hidden="true">·</span>
                              )}
                              {task.dueTime && <span>{task.dueTime}</span>}
                            </div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="حذف المهمة"
                        className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        {activeSection === "notes" && (
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-200">ذاكرة زينو والملاحظات</h2>

            <form onSubmit={handleCreateNote} className="space-y-2.5">
              <input
                type="text"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                placeholder="عنوان الملاحظة (اختياري)"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#080B11] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              <textarea
                rows={2}
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder="احفظ معلومة، قائمة تسوق، أو فكرة ليتذكرها زينو..."
                className="w-full p-3.5 rounded-xl bg-[#080B11] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-none"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors"
              >
                حفظ في الذاكرة
              </button>
            </form>

            {notes.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                الذاكرة فارغة. قل لزينو: "احفظ ملاحظة أن رقم سيارتي..." وسيتذكرها دائماً.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {notes.map((note) => (
                  <article key={note.id} className="py-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-100">{note.title}</h3>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyNote(note)}
                          aria-label="نسخ الملاحظة"
                          className="min-h-[38px] min-w-[38px] rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.07] flex items-center justify-center transition-colors"
                        >
                          {copiedId === note.id ? (
                            <Check className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label="حذف الملاحظة"
                          className="min-h-[38px] min-w-[38px] rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {note.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeSection === "tools" && (
          <div className="space-y-6">
            {/* Screen Flashlight & Mood Light */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sun className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-slate-200">إضاءة الشاشة والكشاف</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateLight({ ...light, active: !light.active })}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                    light.active
                      ? "bg-amber-400 text-slate-950"
                      : "bg-white/[0.07] hover:bg-white/[0.12] text-slate-200"
                  }`}
                >
                  {light.active ? "إطفاء الإضاءة" : "تشغيل الإضاءة"}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {LIGHT_COLORS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onUpdateLight({ ...light, active: true, color: item.id })
                    }
                    className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-medium transition-colors ${
                      light.active && light.color === item.id
                        ? "border-white/50 bg-white/10 text-white"
                        : "border-white/[0.07] bg-[#080B11] text-slate-300 hover:bg-white/[0.05]"
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                      style={{ backgroundColor: item.swatch }}
                    />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>شدة السطوع</span>
                  <span className="tabular-nums">{light.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={light.brightness}
                  onChange={(e) =>
                    onUpdateLight({ ...light, brightness: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400 h-2 cursor-pointer"
                />
              </div>
            </section>

            <div className="border-t border-white/[0.07]" />

            {/* Voice Persona */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-slate-200">صوت الروبوت زينو</h2>
                </div>
                <button
                  type="button"
                  onClick={onToggleAutoSpeakChat}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium transition-colors ${
                    autoSpeakChat
                      ? "bg-sky-500/20 text-sky-300 border border-sky-400/30"
                      : "bg-white/[0.06] text-slate-400 border border-transparent"
                  }`}
                >
                  {autoSpeakChat ? "نطق الردود: مفعل" : "نطق الردود: متوقف"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {VOICES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onChangeVoice(v.id)}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-right transition-colors ${
                      voice === v.id
                        ? "bg-sky-500/15 border-sky-400/40 text-white"
                        : "bg-[#080B11] border-white/[0.07] text-slate-300 hover:bg-white/[0.04]"
                    }`}
                  >
                    <p className="text-xs font-semibold font-display">{v.label}</p>
                    <p className="text-[11px] text-slate-400">{v.desc}</p>
                  </button>
                ))}
              </div>

              {/* Dialect / Language Selection */}
              <div className="pt-2 space-y-2">
                <p className="text-xs text-slate-400">اللهجة ولغة الكلام</p>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#07090E] border border-white/[0.05]">
                  {[
                    { id: "darija" as const, label: "الدارجة المغربية" },
                    { id: "ar" as const, label: "العربية الفصحى" },
                    { id: "en" as const, label: "English" },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onChangeDialect(d.id)}
                      className={`min-h-[38px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                        dialect === d.id
                          ? "bg-[#1A2233] text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <div className="border-t border-white/[0.07]" />

            {/* Hardware Privileges */}
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-200">صلاحيات الهاتف والعتاد</h2>

              <PWAInstallButton showGuideFallback />

              <button
                type="button"
                onClick={onToggleCamera}
                className="w-full min-h-[52px] px-4 rounded-2xl bg-[#151B29] hover:bg-[#1B2234] border border-white/[0.06] flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Camera className="w-5 h-5 text-sky-400" />
                  <div className="text-right">
                    <p className="text-sm font-medium text-slate-100">رؤية الكاميرا المباشرة</p>
                    <p className="text-xs text-slate-400">
                      تتيح لزينو رؤية ما أمام هاتفك وتحليله
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-sky-400 shrink-0">
                  {cameraActive ? "مفعلة" : "تشغيل"}
                </span>
              </button>

              <button
                type="button"
                onClick={onRequestLocation}
                className="w-full min-h-[52px] px-4 rounded-2xl bg-[#151B29] hover:bg-[#1B2234] border border-white/[0.06] flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-emerald-400" />
                  <div className="text-right">
                    <p className="text-sm font-medium text-slate-100">مشاركة الموقع الجغرافي</p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {locationCoords
                        ? `${locationCoords.latitude.toFixed(3)}, ${locationCoords.longitude.toFixed(3)}`
                        : "يساعد زينو في أسئلة الطقس والأماكن القريبة"}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-400 shrink-0">
                  {locationCoords ? "متصل" : "تفعيل"}
                </span>
              </button>
            </section>

            <div className="border-t border-white/[0.07]" />

            {/* Direct App Launcher */}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-200">الدخول السريع إلى التطبيقات</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { name: "YouTube", url: "https://www.youtube.com" },
                  { name: "خرائط جوجل", url: "https://www.google.com/maps" },
                  { name: "واتساب", url: "https://wa.me/" },
                  { name: "تيليجرام", url: "https://t.me/" },
                  { name: "Spotify", url: "https://open.spotify.com" },
                  { name: "التقويم", url: "https://calendar.google.com" },
                  { name: "بحث جوجل", url: "https://www.google.com" },
                  { name: "البريد", url: "mailto:" },
                ].map((app) => (
                  <a
                    key={app.name}
                    href={app.url}
                    target={app.url.startsWith("http") ? "_blank" : undefined}
                    rel={app.url.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="min-h-[44px] px-3 rounded-xl bg-[#080B11] hover:bg-white/[0.07] border border-white/[0.07] text-xs font-medium text-slate-200 flex items-center justify-center text-center transition-colors"
                  >
                    {app.name}
                  </a>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
