import { useEffect, useRef } from "react";
import { BookOpen, ExternalLink, Music, Smartphone, Volume2, Wrench } from "lucide-react";
import type { ZenoClientAction, ZenoMessage } from "../types/zeno";

interface ChatDrawerProps {
  messages: ZenoMessage[];
  onReplayAudio: (text: string, mode?: "speech" | "sing" | "read") => void;
  isThinking: boolean;
}

function describeAction(action: ZenoClientAction): string {
  switch (action.type) {
    case "create_task":
      return `تمت إضافة مهمة: ${action.payload.title}`;
    case "complete_task":
      return `تم إنجاز المهمة${action.payload.titleQuery ? `: ${action.payload.titleQuery}` : ""}`;
    case "delete_task":
      return "تم حذف المهمة";
    case "start_timer":
      return `تم تشغيل مؤقت: ${action.payload.label} (${action.payload.seconds} ثانية)`;
    case "cancel_timer":
      return "تم إلغاء المؤقت";
    case "save_note":
      return `تم حفظ ملاحظة: ${action.payload.title}`;
    case "set_screen_light":
      return action.payload.active ? "تم تشغيل إضاءة الشاشة" : "تم إطفاء إضاءة الشاشة";
    case "toggle_camera":
      return action.payload.active ? "تم تشغيل الكاميرا" : "تم إغلاق الكاميرا";
    case "open_app":
      return `تجهيز تطبيق: ${action.payload.appName}`;
    case "sing_song":
      return `أداء غنائي: ${action.payload.title}`;
    case "read_aloud":
      return "وضع القراءة الصوتية";
    case "set_robot_mood":
      return "تفاعل تعبير الوجه";
    default:
      return "تم تنفيذ إجراء";
  }
}

export function ChatDrawer({ messages, onReplayAudio, isThinking }: ChatDrawerProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isThinking]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-8 px-4 text-center space-y-2">
        <p className="text-sm font-medium text-slate-300">
          سجل المحادثة المباشر مع زينو
        </p>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          كل حديث صوتي أو نصي، نتائج البحوث، روابط التطبيقات، والأغاني ستظهر هنا.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
      {messages.map((msg) => {
        const isUser = msg.role === "user";
        const isSong = msg.actions?.some((a) => a.type === "sing_song");
        const isRead = msg.actions?.some((a) => a.type === "read_aloud");
        const replayMode: "speech" | "sing" | "read" = isSong ? "sing" : isRead ? "read" : "speech";

        return (
          <div
            key={msg.id}
            className={`flex flex-col ${isUser ? "items-start" : "items-end"}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                isUser
                  ? "bg-sky-500 text-slate-950 font-medium"
                  : "bg-[#151B29] border border-white/[0.07] text-slate-100"
              }`}
            >
              {msg.imagePreview && (
                <img
                  src={msg.imagePreview}
                  alt="لقطة كاميرا مرسلة لزينو"
                  referrerPolicy="no-referrer"
                  className="w-44 h-32 object-cover rounded-xl mb-2 border border-black/20"
                />
              )}

              <p className="whitespace-pre-wrap">{msg.text}</p>

              {/* App Launch Links */}
              {msg.appLinks && msg.appLinks.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {msg.appLinks.map((app, i) => (
                    <a
                      key={i}
                      href={app.url}
                      target={app.url.startsWith("http") ? "_blank" : undefined}
                      rel={app.url.startsWith("http") ? "noopener noreferrer" : undefined}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>فتح {app.appName}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              )}

              {/* Executed tool summaries */}
              {msg.actions && msg.actions.filter((a) => a.type !== "set_robot_mood" && a.type !== "open_app").length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1">
                  {msg.actions
                    .filter((a) => a.type !== "set_robot_mood" && a.type !== "open_app")
                    .map((action, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 text-xs text-sky-300"
                      >
                        {action.type === "sing_song" ? (
                          <Music className="w-3.5 h-3.5 shrink-0 text-pink-400" />
                        ) : action.type === "read_aloud" ? (
                          <BookOpen className="w-3.5 h-3.5 shrink-0 text-blue-300" />
                        ) : (
                          <Wrench className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{describeAction(action)}</span>
                      </div>
                    ))}
                </div>
              )}

              {/* Grounded web sources */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1">
                  <p className="text-[11px] text-slate-400">مصادر البحث:</p>
                  {msg.sources.slice(0, 4).map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-sky-400 hover:underline truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 mt-1 px-1 text-[11px] text-slate-500">
              <span className="tabular-nums">{msg.timestamp}</span>
              {!isUser && (
                <button
                  type="button"
                  onClick={() => onReplayAudio(msg.text, replayMode)}
                  className="hover:text-sky-400 flex items-center gap-1 transition-colors"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>{isSong ? "استماع للأغنية" : isRead ? "إعادة القراءة" : "استماع"}</span>
                </button>
              )}
            </div>
          </div>
        );
      })}

      {isThinking && (
        <div className="flex justify-end">
          <div className="px-4 py-2.5 rounded-2xl bg-[#151B29] border border-white/[0.07] text-xs text-slate-300">
            زينو يفكر ويبحث...
          </div>
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
