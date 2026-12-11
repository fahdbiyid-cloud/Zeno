import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Minimize2, Music, Sparkles } from "lucide-react";
import type { RobotMood } from "../types/zeno";

interface FullscreenRobotViewProps {
  mood: RobotMood;
  audioLevel: number;
  isLiveActive: boolean;
  isLiveConnecting?: boolean;
  isThinking: boolean;
  subtitleText: string;
  onTapFace: () => void;
  onToggleLive: () => void;
  onExit: () => void;
}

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

export function FullscreenRobotView({
  mood,
  audioLevel,
  isLiveActive,
  isLiveConnecting = false,
  isThinking,
  subtitleText,
  onTapFace,
  onToggleLive,
  onExit,
}: FullscreenRobotViewProps) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [readStep, setReadStep] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const revealControlsBriefly = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3500);
  };

  useEffect(() => {
    revealControlsBriefly();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  // Natural blinking
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, 2200 + Math.random() * 3200);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  // Context-aware gaze animation
  useEffect(() => {
    if (mood === "reading") {
      const interval = window.setInterval(() => setReadStep((s) => (s + 1) % 6), 360);
      return () => window.clearInterval(interval);
    }
    if (mood === "thinking" || isThinking) {
      setGaze({ x: 12, y: -10 });
      return;
    }
    if (mood === "researching") {
      const interval = window.setInterval(() => {
        setGaze({
          x: Math.cos(Date.now() / 400) * 14,
          y: Math.sin(Date.now() / 400) * 8,
        });
      }, 180);
      return () => window.clearInterval(interval);
    }
    if (mood === "sleep") {
      setGaze({ x: 0, y: 8 });
      return;
    }
    const interval = window.setInterval(() => {
      if (Math.random() > 0.5) {
        setGaze({
          x: (Math.random() - 0.5) * 18,
          y: (Math.random() - 0.5) * 10,
        });
      } else {
        setGaze({ x: 0, y: 0 });
      }
    }, 2600);
    return () => window.clearInterval(interval);
  }, [mood, isThinking]);

  const effectiveGaze =
    mood === "reading"
      ? { x: -18 + (readStep % 5) * 9, y: readStep === 5 ? 6 : 0 }
      : gaze;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    revealControlsBriefly();
    if (!stageRef.current || mood === "reading") return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 26;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 18;
    setGaze({ x: nx, y: ny });
  };

  const accent = MOOD_ACCENT[mood] || "#38BDF8";
  const effectiveLevel = Math.min(1, Math.max(0, audioLevel));
  const bars = 21;

  const renderEyebrow = (side: "left" | "right") => {
    let rotate = 0;
    let translateY = 0;

    if (mood === "curious" || mood === "playful") {
      rotate = side === "right" ? -12 : 6;
      translateY = side === "right" ? -10 : 4;
    } else if (mood === "surprised" || mood === "excited") {
      translateY = -14;
      rotate = side === "left" ? -6 : 6;
    } else if (mood === "thinking" || mood === "researching" || mood === "reading") {
      rotate = side === "left" ? 8 : -8;
      translateY = 4;
    } else if (mood === "happy" || mood === "celebrating" || mood === "singing") {
      translateY = -8;
      rotate = side === "left" ? -5 : 5;
    } else if (mood === "sleep") {
      translateY = 10;
    }

    return (
      <div
        className="w-16 sm:w-24 h-2 sm:h-2.5 rounded-full transition-all duration-300 opacity-80"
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
        <div className="flex flex-col items-center gap-3">
          {renderEyebrow(side)}
          <div
            className="w-24 sm:w-36 h-3 rounded-full transition-all duration-150"
            style={{
              backgroundColor: accent,
              boxShadow: `0 0 24px ${accent}66`,
            }}
          />
        </div>
      );
    }

    if (isHappyArc) {
      return (
        <div className="flex flex-col items-center gap-2">
          {renderEyebrow(side)}
          <svg
            viewBox="0 0 120 68"
            className="w-28 sm:w-40 h-16 sm:h-24 transition-transform duration-200"
            style={{
              transform: `translate(${effectiveGaze.x * 0.5}px, ${effectiveGaze.y * 0.5}px)`,
              filter: `drop-shadow(0 0 20px ${accent}66)`,
            }}
          >
            <path
              d="M 14 52 Q 60 8 106 52"
              fill="none"
              stroke={accent}
              strokeWidth="12"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );
    }

    const scaleBoost = 1 + effectiveLevel * 0.08;
    const sizeClass = isSurprised || isExcited
      ? "w-24 h-28 sm:w-36 sm:h-40"
      : isListening
      ? "w-24 h-26 sm:w-32 sm:h-36"
      : isReading
      ? "w-22 h-18 sm:w-32 sm:h-24"
      : "w-22 h-22 sm:w-32 sm:h-32";

    return (
      <div className="flex flex-col items-center gap-3">
        {renderEyebrow(side)}
        <div
          className={`relative flex items-center justify-center transition-all duration-200 ${sizeClass} ${
            isSurprised ? "rounded-full" : "rounded-[34px] sm:rounded-[44px]"
          }`}
          style={{
            backgroundColor: accent,
            boxShadow: `0 0 45px ${accent}55, inset 0 4px 12px rgba(255,255,255,0.45)`,
            transform: `translate(${effectiveGaze.x}px, ${effectiveGaze.y}px) scale(${scaleBoost})`,
          }}
        >
          {isResearching && (
            <div className="absolute inset-3 rounded-full border-4 border-[#04060A]/45 animate-ping" />
          )}

          {isExcited ? (
            <Sparkles className="w-10 h-10 sm:w-14 sm:h-14 text-[#04060A]/85" />
          ) : (
            <div
              className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-white/85 transition-transform duration-150"
              style={{
                transform: `translate(${effectiveGaze.x * 0.4 - 8}px, ${
                  effectiveGaze.y * 0.4 - 10
                }px)`,
              }}
            />
          )}
        </div>
      </div>
    );
  };

  const renderMouth = () => {
    if (effectiveLevel > 0.03 || mood === "speaking" || mood === "singing") {
      return (
        <div dir="ltr" className="h-16 sm:h-20 flex items-center justify-center gap-2 sm:gap-2.5">
          {Array.from({ length: bars }).map((_, idx) => {
            const centerDist = Math.abs(idx - (bars - 1) / 2);
            const envelope = Math.max(0.2, 1 - centerDist / (bars / 2));
            const activeAmp =
              effectiveLevel > 0.03
                ? effectiveLevel
                : mood === "singing"
                ? 0.48
                : 0.25;
            const wave =
              8 + activeAmp * 48 * envelope * (0.65 + ((idx * 37) % 10) / 22);

            return (
              <span
                key={idx}
                className="w-2 sm:w-2.5 rounded-full transition-all duration-100"
                style={{
                  height: `${Math.round(wave)}px`,
                  backgroundColor: accent,
                  boxShadow: `0 0 12px ${accent}55`,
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
          className="w-11 h-12 sm:w-14 sm:h-16 rounded-full border-[6px] transition-all duration-200"
          style={{ borderColor: accent }}
        />
      );
    }

    if (mood === "happy" || mood === "celebrating" || mood === "excited") {
      return (
        <svg viewBox="0 0 140 48" className="w-32 sm:w-44 h-12">
          <path
            d="M 20 12 Q 70 46 120 12"
            fill="none"
            stroke={accent}
            strokeWidth="8"
            strokeLinecap="round"
          />
        </svg>
      );
    }

    if (mood === "playful") {
      return (
        <svg viewBox="0 0 140 48" className="w-32 sm:w-44 h-12">
          <path
            d="M 28 24 Q 76 42 114 12"
            fill="none"
            stroke={accent}
            strokeWidth="8"
            strokeLinecap="round"
          />
        </svg>
      );
    }

    return (
      <div
        className="w-28 sm:w-36 h-2.5 rounded-full opacity-80"
        style={{ backgroundColor: accent }}
      />
    );
  };

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onClick={() => {
        revealControlsBriefly();
        onTapFace();
      }}
      className="fixed inset-0 z-[60] bg-[#04060A] flex flex-col items-center justify-center select-none overflow-hidden cursor-pointer"
    >
      {/* Ambient OLED Aura */}
      <div
        className="pointer-events-none absolute top-1/4 w-[70vw] max-w-[520px] h-[40vh] rounded-full blur-[110px] opacity-20 transition-colors duration-500"
        style={{ backgroundColor: accent }}
      />

      {/* Singing musical icons */}
      {mood === "singing" && (
        <div className="pointer-events-none absolute top-14 inset-x-10 flex justify-between text-pink-400/80 animate-bounce">
          <Music className="w-8 h-8" />
          <Music className="w-7 h-7" />
        </div>
      )}

      {/* Subtle Scanning Beam when thinking/reading/researching */}
      {(isThinking || mood === "thinking" || mood === "researching" || mood === "reading") && (
        <div
          className="pointer-events-none absolute inset-x-0 h-28 animate-zeno-scan"
          style={{
            background: `linear-gradient(to bottom, transparent, ${accent}22, transparent)`,
          }}
        />
      )}

      {/* Pure Robot Face Centered */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-12 sm:gap-16 px-6 w-full">
        <div dir="ltr" className="relative flex items-center justify-center gap-16 sm:gap-28 animate-zeno-float">
          {renderEye("left")}
          {renderEye("right")}

          {(mood === "happy" ||
            mood === "celebrating" ||
            mood === "singing" ||
            mood === "playful") && (
            <>
              <span
                className="pointer-events-none absolute -bottom-5 left-1 w-12 h-5 rounded-full blur-md opacity-35"
                style={{ backgroundColor: accent }}
              />
              <span
                className="pointer-events-none absolute -bottom-5 right-1 w-12 h-5 rounded-full blur-md opacity-35"
                style={{ backgroundColor: accent }}
              />
            </>
          )}
        </div>

        {/* Equalizer Mouth */}
        <div className="h-20 flex items-center justify-center">{renderMouth()}</div>
      </div>

      {/* Subtle Bottom Edge Controls (fade out cleanly when idle so it looks 100% like a real robot) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed bottom-6 inset-x-6 z-20 flex flex-col items-center gap-3 transition-opacity duration-300 ${
          controlsVisible || isLiveActive ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {(isLiveActive || isThinking) && subtitleText && (
          <p className="text-xs sm:text-sm text-slate-300/85 text-center max-w-md line-clamp-2 px-4">
            {subtitleText}
          </p>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isLiveConnecting}
            onClick={onToggleLive}
            aria-label={isLiveActive ? "إيقاف التحدث المباشر" : "تحدث مباشر"}
            className={`min-h-[48px] px-5 rounded-full font-semibold text-xs sm:text-sm flex items-center gap-2 transition-all disabled:opacity-60 ${
              isLiveActive
                ? "bg-red-500/90 text-white shadow-lg shadow-red-500/30"
                : "bg-white/10 hover:bg-white/20 text-white backdrop-blur-md border border-white/15"
            }`}
          >
            {isLiveActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>
              {isLiveActive
                ? "إيقاف الصوت"
                : isLiveConnecting
                ? "جارٍ الاتصال..."
                : "تحدث مباشر"}
            </span>
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="الخروج من ملء الشاشة"
            className="min-h-[48px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 backdrop-blur-md border border-white/15 text-xs font-medium flex items-center gap-2 transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </div>
    </div>
  );
}
