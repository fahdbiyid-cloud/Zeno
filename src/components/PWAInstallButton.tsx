import { useState } from "react";
import { Download, Share, Smartphone, WifiOff, X } from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
  showGuideFallback?: boolean;
}

export function PWAInstallButton({
  compact = false,
  showGuideFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (!isInstallable && !isIOS && !showGuideFallback) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? "min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            : "w-full min-h-[52px] px-4 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 flex items-center justify-between gap-3 transition-colors"
        }
      >
        {compact ? (
          <>
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>تحميل التطبيق</span>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-sky-400" />
              <div className="text-right">
                <p className="text-sm font-semibold text-white">تثبيت زينو على الهاتف</p>
                <p className="text-xs text-slate-300">
                  {isInstallable
                    ? "نزّله كتطبيق مستقل يخدم بملء الشاشة"
                    : "أضف زينو للشاشة الرئيسية ديال تيليفونك"}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-sky-300 shrink-0 flex items-center gap-1">
              <Download className="w-4 h-4" />
              <span>تثبيت</span>
            </span>
          </>
        )}
      </button>

      {showGuide && (
        <div
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#111622] border border-white/10 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">تثبيت تطبيق Zeno على هاتفك</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="إغلاق"
                className="min-h-[36px] min-w-[36px] rounded-xl hover:bg-white/10 text-slate-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  افتح التطبيق في متصفح <strong>Safari</strong>.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  <span>برك على زر المشاركة</span>
                  <Share className="w-4 h-4 text-sky-400 inline" />
                  <span>في شريط المتصفح.</span>
                </li>
                <li>
                  اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong> ثم <strong>إضافة</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-300 leading-relaxed list-decimal list-inside">
                <li>افتح رابط التطبيق مباشرة في متصفح Chrome أو Edge على هاتفك.</li>
                <li>افتح قائمة المتصفح (النقاط الثلاث أعلى الشاشة).</li>
                <li>
                  اختر <strong>تثبيت التطبيق (Install App)</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              فهمت، شكراً
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>أنت غير متصل بالإنترنت — المهام والملاحظات المحفوظة متوفرة</span>
    </div>
  );
}
