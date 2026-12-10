import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Maximize2, Music, RefreshCw, Sparkles } from "lucide-react";
import type { RobotMood } from "../types/zeno";

interface RobotFaceProps {
  mood: RobotMood;
  audioLevel: number;
  isLiveActive: boolean;
  isThinking: boolean;
  cameraActive: boolean;
  facingMode: "user" | "environment";
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onTapFace: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onSnapVision: () => void;
  onEnterFullscreen: () => void;
  subtitleText: string;
}

const MOOD_LABEL_AR: Record<RobotMood, string> = {
  neutral: "جاهز للاستماع",
  happy: "سعيد بمساعدتك",
  curious: "فضولي ومهتم",
  thinking: "يفكر بعمق",
  speaking: "يتحدث معك",
  listening: "يستمع إليك مباشرة",
  surprised: "مندهش",
  celebrating: "ممتاز! تم الإنجاز",
  sleep: "في وضع الاستعداد",
  singing: "يغني لك الآن",
  reading: "يقرأ بتركيز",
  researching: "يبحث ويحلل المصادر",
  playful: "في مزاج مرح",
  excited: "متحمس جداً",
};

const MOOD_ACCENT: Record<RobotMood, string> = {
  neutral: "#38BDF8",
  happy: "#38BDF8",
  curious: "#F59E0B",
  thinking: "#A78BFA",
  speaking: "#38BDF8",
  listening: "#34D399",
  surprised: "#FBBF24",
  celebrating: "#34D399",
  sleep: "#64748B",
  singing: "#F472B6",
  reading: "#60A5FA",
  researching: "#2DD4BF",
  playful: "#FB923C",
  excited: "#FACC15",
};

export function RobotFace({
  mood,
  audioLevel,
  isLiveActive,
  isThinking,
  cameraActive,
  facingMode,
  videoRef,
  onTapFace,
  onToggleCamera,
  onFlipCamera,
  onSnapVision,
  onEnterFullscreen,
  subtitleText,
}: RobotFaceProps) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [readStep, setReadStep] = useState(0);
  const visorRef = useRef<HTMLDivElement>(null);

  // Natural randomized blinking
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      const delay = 2300 + Math.random() * 3200;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  // Context-aware eye movement (reading scans left-right, researching scans circularly, thinking glances up)
  useEffect(() => {
    if (mood === "reading") {
      const interval = window.setInterval(() => {
        setReadStep((s) => (s + 1) % 6);
      }, 360);
      return () => window.clearInterval(interval);
    }
    if (mood === "thinking" || isThinking) {
      setGaze({ x: 7, y: -6 });
      return;
    }
    if (mood === "researching") {
      const interval = window.setInterval(() => {
        setGaze({
          x: Math.cos(Date.now() / 400) * 7,
          y: Math.sin(Date.now() / 400) * 4,
        });
      }, 180);
      return () => window.clearInterval(interval);
    }
    if (mood === "sleep") {
      setGaze({ x: 0, y: 4 });
      return;
    }
    const interval = window.setInterval(() => {
      if (Math.random() > 0.52) {
        setGaze({
          x: (Math.random() - 0.5) * 9,
          y: (Math.random() - 0.5) * 5,
        });
      } else {
        setGaze({ x: 0, y: 0 });
      }
    }, 2600);
    return () => window.clearInterval(interval);
  }, [mood, isThinking]);

  const effectiveGaze =
    mood === "reading"
      ? { x: -9 + (readStep % 5) * 4.5, y: readStep === 5 ? 3 : 0 }
      : gaze;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!visorRef.current || mood === "reading") return;
    const rect = visorRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 10;
    setGaze({ x: nx, y: ny });
  };

  const accent = MOOD_ACCENT[mood] || "#38BDF8";
  const effectiveLevel = Math.min(1, Math.max(0, audioLevel));
  const bars = 15;

  const renderEyebrow = (side: "left" | "right") => {
    let rotate = 0;
    let translateY = 0;

    if (mood === "curious" || mood === "playful") {
      rotate = side === "right" ? -12 : 6;
      translateY = side === "right" ? -6 : 2;
    } else if (mood === "surprised" || mood === "excited") {
      translateY = -8;
      rotate = side === "left" ? -6 : 6;
    } else if (mood === "thinking" || mood === "researching" || mood === "reading") {
      rotate = side === "left" ? 8 : -8;
      translateY = 2;
    } else if (mood === "happy" || mood === "celebrating" || mood === "singing") {
      translateY = -4;
      rotate = side === "left" ? -5 : 5;
    } else if (mood === "sleep") {
      translateY = 6;
    }

    return (
      <div
        className="w-10 h-1.5 rounded-full transition-all duration-300 opacity-75"
        style={{
          backgroundColor: accent,
          transform: `translateY(${translateY}px) rotate(${rotate}deg)`,
        }}
      />
    );
  };

  const renderEye = (side: "left" | "right") => {
    const isHappyArc = mood === "happy" || mood === "celebrating" || mood === "singing";
    const isWinking = mood === "playful" && side === "right";
    const isSleep = mood === "sleep" || isBlinking;
    const isSurprised = mood === "surprised";
    const isExcited = mood === "excited";
    const isListening = mood === "listening" || isLiveActive;
    const isResearching = mood === "researching";
    const isReading = mood === "reading";

    if (isSleep || isWinking) {
      return (
        <div className="flex flex-col items-center gap-2">
          {renderEyebrow(side)}
          <div
            className="w-14 sm:w-16 h-2 rounded-full transition-all duration-150"
            style={{
              backgroundColor: accent,
              boxShadow: `0 0 14px ${accent}66`,
            }}
          />
        </div>
      );
    }

    if (isHappyArc) {
      return (
        <div className="flex flex-col items-center gap-1.5">
          {renderEyebrow(side)}
          <svg
            viewBox="0 0 72 40"
            className="w-16 sm:w-20 h-10 transition-transform duration-200"
            style={{
              transform: `translate(${effectiveGaze.x * 0.5}px, ${effectiveGaze.y * 0.5}px)`,
              filter: `drop-shadow(0 0 12px ${accent}66)`,
            }}
          >
            <path
              d="M 10 30 Q 36 4 62 30"
              fill="none"
              stroke={accent}
              strokeWidth="7"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );
    }

    const eyeHeight = isSurprised || isExcited ? 64 : isListening ? 58 : isReading ? 42 : 50;
    const eyeWidth = isSurprised || isExcited ? 58 : 52;
    const scaleBoost = 1 + effectiveLevel * 0.08;

    return (
      <div className="flex flex-col items-center gap-2">
        {renderEyebrow(side)}
        <div
          className={`relative flex items-center justify-center transition-all duration-200 ${
            isSurprised ? "rounded-full" : "rounded-[22px]"
          }`}
          style={{
            width: `${eyeWidth}px`,
            height: `${eyeHeight}px`,
            backgroundColor: accent,
            boxShadow: `0 0 24px ${accent}50, inset 0 2px 6px rgba(255,255,255,0.45)`,
            transform: `translate(${effectiveGaze.x}px, ${effectiveGaze.y}px) scale(${scaleBoost})`,
          }}
        >
          {/* Research radar ring */}
          {isResearching && (
            <div className="absolute inset-2 rounded-full border-2 border-[#07090E]/50 animate-ping" />
          )}

          {/* Pupil / Optical reflection */}
          {isExcited ? (
            <Sparkles
              className="w-6 h-6 text-[#07090E]/85 transition-transform duration-150"
              style={{
                transform: `translate(${effectiveGaze.x * 0.25}px, ${effectiveGaze.y * 0.25}px)`,
              }}
            />
          ) : (
            <div
              className={`rounded-full bg-white/85 transition-all duration-150 ${
                isSurprised ? "w-4 h-4" : "w-3.5 h-3.5"
              }`}
              style={{
                transform: `translate(${effectiveGaze.x * 0.45 - 4}px, ${
                  effectiveGaze.y * 0.45 - 6
                }px)`,
              }}
            />
          )}

          {mood === "curious" && side === "right" && (
            <div className="absolute -top-2 inset-x-1 h-2 bg-[#0E121B] rounded-full rotate-6" />
          )}
        </div>
      </div>
    );
  };

  const renderMouth = () => {
    if (effectiveLevel > 0.03 || mood === "speaking" || mood === "singing") {
      return (
        <div dir="ltr" className="relative z-10 h-9 flex items-center justify-center gap-1.5">
          {Array.from({ length: bars }).map((_, idx) => {
            const centerDist = Math.abs(idx - (bars - 1) / 2);
            const envelope = Math.max(0.2, 1 - centerDist / (bars / 2));
            const activeAmp =
              effectiveLevel > 0.03
                ? effectiveLevel
                : mood === "singing"
                ? 0.45
                : 0.25;
            const wave =
              5 + activeAmp * 22 * envelope * (0.65 + ((idx * 37) % 10) / 22);

            return (
              <span
                key={idx}
                className="w-1.5 rounded-full transition-all duration-100"
                style={{
                  height: `${Math.round(wave)}px`,
                  backgroundColor: accent,
                }}
              />
            );
          })}
        </div>
      );
    }

    if (mood === "surprised") {
      return (
        <div
          className="w-6 h-7 rounded-full border-4 transition-all duration-200"
          style={{ borderColor: accent }}
        />
      );
    }

    if (mood === "happy" || mood === "celebrating" || mood === "excited") {
      return (
        <svg viewBox="0 0 80 28" className="w-20 h-7">
          <path
            d="M 14 8 Q 40 28 66 8"
            fill="none"
            stroke={accent}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </svg>
      );
    }

    if (mood === "playful") {
      return (
        <svg viewBox="0 0 80 28" className="w-20 h-7">
          <path
            d="M 18 14 Q 44 26 64 8"
            fill="none"
            stroke={accent}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </svg>
      );
    }

    return (
      <div
        className="w-16 h-1.5 rounded-full opacity-75 transition-all duration-200"
        style={{ backgroundColor: accent }}
      />
    );
  };

  return (
    <div className="flex flex-col items-center w-full">
      {/* Robot Chassis Visor */}
      <div
        ref={visorRef}
        onPointerMove={handlePointerMove}
        onClick={onTapFace}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onTapFace();
          }
        }}
        aria-label="وجه الروبوت زينو — اضغط للتفاعل"
        className="group relative w-full max-w-[440px] aspect-[16/11] rounded-[32px] bg-[#0D111A] border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <div className="absolute inset-2.5 rounded-[24px] bg-[#07090E] border border-white/[0.06] overflow-hidden flex flex-col items-center justify-between py-5 px-6">
          {/* Ambient top visor glow */}
          <div
            className="pointer-events-none absolute -top-20 inset-x-10 h-40 rounded-full blur-3xl opacity-25 transition-colors duration-500"
            style={{ backgroundColor: accent }}
          />

          {/* Singing floating musical notes */}
          {mood === "singing" && (
            <div className="pointer-events-none absolute top-10 inset-x-8 flex justify-between text-pink-400/80 animate-bounce">
              <Music className="w-5 h-5" />
              <Music className="w-4 h-4" />
            </div>
          )}

          {/* Thinking / Researching / Reading scan beam */}
          {(isThinking || mood === "thinking" || mood === "researching" || mood === "reading") && (
            <div
              className="pointer-events-none absolute inset-x-0 h-16 animate-zeno-scan"
              style={{
                background: `linear-gradient(to bottom, transparent, ${accent}24, transparent)`,
              }}
            />
          )}

          {/* Top subtle status row inside visor (plain unboxed text) */}
          <div className="relative z-10 w-full flex items-center justify-between text-xs text-slate-400">
            <span className="font-display font-semibold tracking-wide text-slate-300">
              ZENO
            </span>
            <span className="text-[12px] text-slate-300">
              {isThinking ? "يعالج الطلب..." : MOOD_LABEL_AR[mood]}
            </span>
          </div>

          {/* Eyes + Cheeks Stage */}
          <div
            dir="ltr"
            className="relative z-10 flex items-center justify-center gap-12 sm:gap-16 my-auto animate-zeno-float"
          >
            {renderEye("left")}
            {renderEye("right")}

            {/* Subtle warm cheek glow on happy/singing/celebrating/playful */}
            {(mood === "happy" ||
              mood === "celebrating" ||
              mood === "singing" ||
              mood === "playful") && (
              <>
                <span
                  className="pointer-events-none absolute -bottom-3 left-0 w-7 h-3 rounded-full blur-sm opacity-35"
                  style={{ backgroundColor: accent }}
                />
                <span
                  className="pointer-events-none absolute -bottom-3 right-0 w-7 h-3 rounded-full blur-sm opacity-35"
                  style={{ backgroundColor: accent }}
                />
              </>
            )}
          </div>

          {/* Dynamic Mouth / Audio Equalizer */}
          <div className="relative z-10 h-9 flex items-center justify-center">
            {renderMouth()}
          </div>
        </div>

        {/* Camera Picture-in-Picture Feed when active */}
        {cameraActive && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-4 left-4 z-20 w-28 sm:w-32 aspect-[4/3] rounded-2xl overflow-hidden border border-white/20 bg-black shadow-xl"
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                facingMode === "user" ? "-scale-x-100" : ""
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={onFlipCamera}
                title="تبديل الكاميرا"
                className="min-h-[28px] min-w-[28px] rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onSnapVision}
                title="اسأل زينو عما يراه"
                className="min-h-[28px] px-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-semibold flex items-center gap-1 transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>افحص</span>
              </button>
              <button
                type="button"
                onClick={onToggleCamera}
                title="إغلاق الكاميرا"
                className="min-h-[28px] min-w-[28px] rounded-lg bg-white/15 hover:bg-red-500/80 text-white flex items-center justify-center transition-colors"
              >
                <CameraOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Quick camera corner trigger when off */}
        {!cameraActive && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCamera();
            }}
            aria-label="تفعيل رؤية الكاميرا"
            className="absolute bottom-4 left-4 z-20 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 flex items-center justify-center transition-colors"
          >
            <Camera className="w-4 h-4" />
          </button>
        )}

        {/* Fullscreen pure-face mode trigger */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEnterFullscreen();
          }}
          aria-label="ملء الشاشة — عرض وجه زينو فقط"
          title="ملء الشاشة (وجه الروبوت فقط)"
          className="absolute bottom-4 right-4 z-20 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 flex items-center justify-center transition-colors"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Live Spoken / Assistant Subtitle Strip */}
      <div className="mt-4 w-full max-w-[480px] min-h-[54px] px-4 py-2.5 rounded-2xl bg-[#111622] border border-white/[0.07] flex items-center justify-center text-center">
        <p className="text-sm sm:text-[15px] leading-relaxed text-slate-200 line-clamp-3">
          {subtitleText || "اضغط على زر التحدث المباشر بالأسفل أو اكتب لي، وسأنفذ مهامك فوراً."}
        </p>
      </div>
    </div>
  );
}
