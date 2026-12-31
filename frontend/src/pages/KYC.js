import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  ShieldCheck,
  CreditCard,
  Car,
  BookOpen,
  Camera,
  Upload,
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lock,
  Sparkles,
  X,
  RefreshCw,
  ScanFace,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";

const COUNTRIES = [
  { code: "SA", ar: "المملكة العربية السعودية", en: "Saudi Arabia", flag: "🇸🇦" },
  { code: "YE", ar: "اليمن", en: "Yemen", flag: "🇾🇪" },
  { code: "AE", ar: "الإمارات العربية المتحدة", en: "United Arab Emirates", flag: "🇦🇪" },
  { code: "KW", ar: "الكويت", en: "Kuwait", flag: "🇰🇼" },
  { code: "QA", ar: "قطر", en: "Qatar", flag: "🇶🇦" },
  { code: "BH", ar: "البحرين", en: "Bahrain", flag: "🇧🇭" },
  { code: "OM", ar: "عُمان", en: "Oman", flag: "🇴🇲" },
  { code: "EG", ar: "مصر", en: "Egypt", flag: "🇪🇬" },
  { code: "JO", ar: "الأردن", en: "Jordan", flag: "🇯🇴" },
  { code: "IQ", ar: "العراق", en: "Iraq", flag: "🇮🇶" },
  { code: "MA", ar: "المغرب", en: "Morocco", flag: "🇲🇦" },
  { code: "DZ", ar: "الجزائر", en: "Algeria", flag: "🇩🇿" },
  { code: "TN", ar: "تونس", en: "Tunisia", flag: "🇹🇳" },
  { code: "LY", ar: "ليبيا", en: "Libya", flag: "🇱🇾" },
  { code: "SD", ar: "السودان", en: "Sudan", flag: "🇸🇩" },
  { code: "PS", ar: "فلسطين", en: "Palestine", flag: "🇵🇸" },
  { code: "LB", ar: "لبنان", en: "Lebanon", flag: "🇱🇧" },
  { code: "SY", ar: "سوريا", en: "Syria", flag: "🇸🇾" },
  { code: "TR", ar: "تركيا", en: "Turkey", flag: "🇹🇷" },
  { code: "GB", ar: "المملكة المتحدة", en: "United Kingdom", flag: "🇬🇧" },
  { code: "US", ar: "الولايات المتحدة", en: "United States", flag: "🇺🇸" },
  { code: "DE", ar: "ألمانيا", en: "Germany", flag: "🇩🇪" },
  { code: "FR", ar: "فرنسا", en: "France", flag: "🇫🇷" },
  { code: "CA", ar: "كندا", en: "Canada", flag: "🇨🇦" },
  { code: "MY", ar: "ماليزيا", en: "Malaysia", flag: "🇲🇾" },
  { code: "ID", ar: "إندونيسيا", en: "Indonesia", flag: "🇮🇩" },
  { code: "PK", ar: "باكستان", en: "Pakistan", flag: "🇵🇰" },
  { code: "IN", ar: "الهند", en: "India", flag: "🇮🇳" },
];

const DOC_TYPES = [
  {
    id: "id_card",
    titleAr: "بطاقة الهوية الوطنية الحكومية",
    titleEn: "Government-Issued National ID",
    descAr: "الواجهة الأمامية + الواجهة الخلفية + صورة سيلفي",
    descEn: "Front side + Back side + Selfie",
    tagAr: "الأكثر استخداماً",
    tagEn: "Recommended",
    icon: CreditCard,
    needsBack: true,
  },
  {
    id: "driver_license",
    titleAr: "رخصة القيادة",
    titleEn: "Driver's License",
    descAr: "صورة واحدة واضحة للرخصة + صورة سيلفي",
    descEn: "Single clear photo + Selfie",
    tagAr: "",
    tagEn: "",
    icon: Car,
    needsBack: false,
  },
  {
    id: "passport",
    titleAr: "جواز السفر",
    titleEn: "Passport",
    descAr: "صورة واحدة لصفحة البيانات + صورة سيلفي",
    descEn: "Single photo of bio page + Selfie",
    tagAr: "",
    tagEn: "",
    icon: BookOpen,
    needsBack: false,
  },
];

function compressImageFromSource(imgEl, maxDim = 1280, quality = 0.82) {
  const w = imgEl.videoWidth || imgEl.naturalWidth || imgEl.width || 1000;
  const h = imgEl.videoHeight || imgEl.naturalHeight || imgEl.height || 750;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(imgEl, 0, 0, targetW, targetH);
  return canvas.toDataURL("image/jpeg", quality);
}

function fileToCompressedDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No file selected"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(compressImageFromSource(img, 1280, 0.82));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("تعذر تحميل الملف"));
    reader.readAsDataURL(file);
  });
}

function LiveCameraModal({
  open,
  title,
  subtitle,
  mode = "document", // "document" | "selfie"
  onCapture,
  onClose,
  isEn = false,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const [facingMode, setFacingMode] = useState(mode === "selfie" ? "user" : "environment");
  const [cameraError, setCameraError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          /* ignore */
        }
      });
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      return undefined;
    }
    let cancelled = false;
    setCameraReady(false);
    setCameraError("");

    const startCam = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          isEn
            ? "Direct camera stream unavailable. Use the button below to capture or upload."
            : "الكاميرا المباشرة غير متاحة في هذا المتصفح، استخدم زر الكاميرا/الرفع بالأسفل."
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            isEn
              ? "Please allow camera permission or tap the capture button below."
              : "يرجى السماح بصلاحية الكاميرا أو استخدام زر فتح الكاميرا / الاستوديو بالأسفل."
          );
        }
      }
    };

    startCam();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, isEn, stopStream]);

  useEffect(() => {
    setFacingMode(mode === "selfie" ? "user" : "environment");
  }, [mode]);

  if (!open) return null;

  const handleSnap = () => {
    const vid = videoRef.current;
    if (!vid || !cameraReady) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const dataUrl = compressImageFromSource(vid, 1280, 0.84);
      stopStream();
      onCapture(dataUrl);
    } catch {
      toast.error(isEn ? "Capture failed, please retry" : "تعذر التقاط الصورة، حاول مجدداً");
    }
  };

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      stopStream();
      onCapture(dataUrl);
    } catch {
      toast.error(isEn ? "Invalid image file" : "تعذر معالجة الصورة المختارة");
    }
  };

  const isSelfie = mode === "selfie";

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="fixed inset-0 z-[1100] bg-[#06080D] text-white flex flex-col justify-between"
      style={{
        paddingTop: "max(12px, env(safe-area-inset-top))",
        paddingBottom: "max(18px, env(safe-area-inset-bottom))",
      }}
    >
      {/* Top Bar */}
      <div className="px-4 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
        >
          <X size={18} />
        </button>

        <div className="text-center min-w-0">
          <div className="text-sm font-extrabold truncate">{title}</div>
          <div className="text-[11px] text-[#9AA4B8] truncate">{subtitle}</div>
        </div>

        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === "user" ? "environment" : "user"))}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
          title={isEn ? "Switch Camera" : "تبديل الكاميرا"}
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Viewfinder Area */}
      <div className="relative flex-1 mx-4 my-2 rounded-3xl overflow-hidden bg-[#0D111A] border border-white/10 flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted
          className={`w-full h-full object-cover ${isSelfie && facingMode === "user" ? "scale-x-[-1]" : ""}`}
        />

        {/* MEXC-Style Guide Frame Overlay */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-5">
          {isSelfie ? (
            <div className="relative w-60 h-76 sm:w-64 sm:h-80 rounded-[999px] border-2 border-[#F5B900] shadow-[0_0_0_9999px_rgba(6,8,13,0.62)]">
              <div className="absolute inset-2 rounded-[999px] border border-dashed border-[#12B76A]/80 animate-pulse" />
            </div>
          ) : (
            <div className="relative w-full max-w-[340px] aspect-[1.58/1] rounded-2xl border border-white/25 shadow-[0_0_0_9999px_rgba(6,8,13,0.62)]">
              <span className="absolute -top-0.5 -left-0.5 w-7 h-7 border-t-[3px] border-l-[3px] border-[#F5B900] rounded-tl-xl" />
              <span className="absolute -top-0.5 -right-0.5 w-7 h-7 border-t-[3px] border-r-[3px] border-[#F5B900] rounded-tr-xl" />
              <span className="absolute -bottom-0.5 -left-0.5 w-7 h-7 border-b-[3px] border-l-[3px] border-[#F5B900] rounded-bl-xl" />
              <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 border-b-[3px] border-r-[3px] border-[#F5B900] rounded-br-xl" />
              <div className="absolute inset-x-3 top-1/2 h-[1.5px] bg-gradient-to-r from-transparent via-[#F5B900] to-transparent opacity-80 animate-pulse" />
            </div>
          )}
        </div>

        {cameraError && (
          <div className="absolute inset-0 bg-[#0A0E17]/95 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[#F5B900]/15 border border-[#F5B900]/30 text-[#F5B900] flex items-center justify-center">
              <Camera size={26} />
            </div>
            <p className="text-xs text-[#CBD5E1] leading-relaxed max-w-xs">{cameraError}</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-5 py-2.5 rounded-xl bg-[#F5B900] text-[#090D16] text-xs font-extrabold"
            >
              {isEn ? "Open Phone Camera / Gallery" : "فتح كاميرا الهاتف / اختيار صورة"}
            </button>
          </div>
        )}
      </div>

      {/* Bottom Shutter Controls */}
      <div className="px-5 pt-2 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Upload size={15} />
          <span>{isEn ? "Gallery" : "من الجهاز"}</span>
        </button>

        <button
          type="button"
          onClick={handleSnap}
          aria-label="Capture"
          className="w-16 h-16 rounded-full border-4 border-[#F5B900] p-1 flex items-center justify-center active:scale-95 transition"
        >
          <span className="w-full h-full rounded-full bg-white" />
        </button>

        <div className="w-20 text-left text-[10.5px] text-[#9AA4B8] font-semibold">
          {isSelfie ? (isEn ? "Face inside oval" : "الوجه داخل الإطار") : isEn ? "Keep steady" : "ثبّت الوثيقة"}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture={isSelfie ? "user" : "environment"}
        onChange={handleFilePicked}
        className="hidden"
      />
    </div>
  );
}

export default function KYC() {
  const { user, refresh, isEn } = useAuth();
  const navigate = useNavigate();

  const effectiveStatus = useMemo(() => {
    if (!user) return "unverified";
    if (user.role === "admin") return "verified";
    return String(user.kyc_status || "unverified").toLowerCase();
  }, [user]);

  const [step, setStep] = useState(1); // 1=Country&Doc, 2=DocPhotos, 3=Selfie, 4=Submitting
  const [selectedCountry, setSelectedCountry] = useState(COUNTRIES[0]);
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [docType, setDocType] = useState("id_card");

  const [frontImage, setFrontImage] = useState("");
  const [backImage, setBackImage] = useState("");
  const [selfieImage, setSelfieImage] = useState("");
  const [cameraTarget, setCameraTarget] = useState(null); // null | "front" | "back" | "selfie"
  const [submitting, setSubmitting] = useState(false);
  const [serverSub, setServerSub] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get("/kyc/status");
        if (active && data?.submission) setServerSub(data.submission);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const activeDocMeta = useMemo(
    () => DOC_TYPES.find((d) => d.id === docType) || DOC_TYPES[0],
    [docType]
  );

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) => c.ar.includes(q) || c.en.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  const canContinueStep2 = activeDocMeta.needsBack
    ? Boolean(frontImage && backImage)
    : Boolean(frontImage);

  const handleFinalSubmit = async () => {
    if (!frontImage || (activeDocMeta.needsBack && !backImage) || !selfieImage) {
      toast.error(isEn ? "Please capture all required photos first" : "يرجى التقاط جميع الصور المطلوبة أولاً");
      return;
    }
    setSubmitting(true);
    setStep(4);
    try {
      await api.post("/kyc/submit", {
        country: isEn ? selectedCountry.en : selectedCountry.ar,
        doc_type: docType,
        front_image: frontImage,
        back_image: activeDocMeta.needsBack ? backImage : "",
        selfie_image: selfieImage,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      window.setTimeout(() => {
        toast.success(
          isEn
            ? "Verification submitted! Review is now in progress."
            : "تم إرسال بيانات التحقق بنجاح! طلبك الآن قيد المراجعة."
        );
        navigate("/", { replace: true });
      }, 1700);
    } catch (err) {
      setSubmitting(false);
      setStep(3);
      toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر إرسال طلب التحقق"));
    }
  };

  // ============================================================================
  // STATE A: ALREADY VERIFIED
  // ============================================================================
  if (effectiveStatus === "verified") {
    return (
      <div
        dir={isEn ? "ltr" : "rtl"}
        style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}
        className="min-h-[100dvh] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
      >
        <div className="max-w-[540px] w-full mx-auto px-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between py-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-9 h-9 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center"
            >
              {isEn ? <ChevronLeft size={19} /> : <ChevronRight size={19} />}
            </button>
            <span className="text-sm font-extrabold">{isEn ? "Identity Verification" : "التحقق من الهوية"}</span>
            <span className="w-9" />
          </div>

          <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-5">
            <div className="w-24 h-24 rounded-full bg-[#16C784]/15 border-2 border-[#16C784]/40 flex items-center justify-center shadow-[0_0_40px_rgba(22,199,132,0.2)]">
              <CheckCircle2 size={48} className="text-[#16C784]" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#16C784]/15 border border-[#16C784]/30 text-[#16C784] text-xs font-extrabold">
                <ShieldCheck size={14} />
                <span>{isEn ? "Verified" : "تم التحقق"}</span>
              </div>
              <h1 className="text-xl font-black">{isEn ? "Identity Verified Successfully" : "تم التحقق من هويتك بنجاح"}</h1>
              <p className="text-xs text-[var(--ax-text2)] max-w-xs mx-auto leading-relaxed">
                {isEn
                  ? "Your account has full access to Spot trading, Perpetual Futures, Deposits, and Withdrawals."
                  : "حسابك موثّق بالكامل ويمكنك التداول الفوري والعقود الآجلة والإيداع والسحب بحرية تامة."}
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/", { replace: true })}
              className="w-full max-w-xs h-12 rounded-xl bg-[#F5B900] text-[#090D16] font-extrabold text-sm shadow-lg"
            >
              {isEn ? "Go to Home" : "العودة للصفحة الرئيسية"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // STATE B: PENDING REVIEW ("جارٍ عملية التحقق")
  // ============================================================================
  if (effectiveStatus === "pending" && step !== 4) {
    const docLabel =
      DOC_TYPES.find((d) => d.id === serverSub?.doc_type)?.[isEn ? "titleEn" : "titleAr"] ||
      (isEn ? "Identity Document" : "وثيقة الهوية");
    return (
      <div
        dir={isEn ? "ltr" : "rtl"}
        style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}
        className="min-h-[100dvh] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
      >
        <div className="max-w-[540px] w-full mx-auto px-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between py-2">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="w-9 h-9 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center"
            >
              {isEn ? <ChevronLeft size={19} /> : <ChevronRight size={19} />}
            </button>
            <span className="text-sm font-extrabold">{isEn ? "Verification Status" : "حالة التحقق من الهوية"}</span>
            <span className="w-9" />
          </div>

          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-5">
            <div className="relative w-24 h-24 rounded-full bg-[#F5B900]/15 border-2 border-[#F5B900]/45 flex items-center justify-center shadow-[0_0_40px_rgba(245,185,0,0.2)]">
              <Clock size={44} className="text-[#F5B900] animate-pulse" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#F5B900]/15 border border-[#F5B900]/35 text-[#F5B900] text-xs font-extrabold">
                <Sparkles size={13} />
                <span>{isEn ? "Under Review" : "جارٍ عملية التحقق"}</span>
              </div>
              <h1 className="text-xl font-black">{isEn ? "Verification In Progress" : "جارٍ مراجعة بيانات التحقق"}</h1>
              <p className="text-xs text-[var(--ax-text2)] max-w-sm mx-auto leading-relaxed">
                {isEn
                  ? "We received your identity documents and selfie. Trading, deposits, and withdrawals will be unlocked immediately once approved."
                  : "تم استلام صور الهوية وصورة السيلفي بنجاح. طلبك قيد المراجعة الآن، وسيتم فتح التداول والإيداع والسحب فور إتمام التحقق."}
              </p>
            </div>

            {serverSub && (
              <div className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">{isEn ? "Country" : "الدولة"}</span>
                  <span className="font-extrabold">{serverSub.country}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">{isEn ? "Document" : "نوع الوثيقة"}</span>
                  <span className="font-extrabold">{docLabel}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">{isEn ? "Status" : "الحالة"}</span>
                  <span className="font-extrabold text-[#F5B900]">{isEn ? "Verifying..." : "جارٍ التحقق"}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate("/", { replace: true })}
              className="w-full max-w-sm h-12 rounded-xl bg-[#F5B900] text-[#090D16] font-extrabold text-sm"
            >
              {isEn ? "Back to Home" : "العودة للصفحة الرئيسية"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // STATE C: STEP 4 — "جارٍ إكمال التحقق..." ANIMATION SCREEN
  // ============================================================================
  if (step === 4) {
    return (
      <div
        dir={isEn ? "ltr" : "rtl"}
        className="min-h-[100dvh] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col items-center justify-center p-6 text-center space-y-5"
      >
        <div className="relative w-24 h-24 rounded-full bg-[#F5B900]/15 border-2 border-[#F5B900] flex items-center justify-center">
          <Loader2 size={44} className="text-[#F5B900] animate-spin" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-black text-[var(--ax-text)]">
            {isEn ? "Completing Verification..." : "جارٍ إكمال التحقق..."}
          </h2>
          <p className="text-xs text-[var(--ax-text2)] max-w-xs mx-auto leading-relaxed">
            {isEn
              ? "Encrypting and securely submitting your identity documents for review."
              : "يتم الآن تشفير صور الوثيقة والسيلفي وإرسالها بأعلى معايير الأمان، سيتم توجيهك للصفحة الرئيسية..."}
          </p>
        </div>
      </div>
    );
  }

  // ============================================================================
  // MAIN 3-STEP MEXC-EXACT KYC WIZARD
  // ============================================================================
  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      style={{
        paddingTop: "max(12px, env(safe-area-inset-top))",
        paddingBottom: "max(24px, env(safe-area-inset-bottom))",
      }}
      className="min-h-[100dvh] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
    >
      <div className="max-w-[540px] w-full mx-auto px-4 flex-1 flex flex-col space-y-5">
        {/* Sticky Header + Progress Bar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between py-1">
            <button
              type="button"
              onClick={() => (step > 1 ? setStep((s) => s - 1) : navigate(-1))}
              className="w-9 h-9 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center hover:border-[#F5B900]/50 transition"
            >
              {isEn ? <ChevronLeft size={19} /> : <ChevronRight size={19} />}
            </button>

            <div className="text-center">
              <div className="text-sm font-extrabold">{isEn ? "Identity Verification (KYC)" : "التحقق من الهوية"}</div>
              <div className="text-[10.5px] text-[var(--ax-text3)] mono">
                {isEn ? `Step ${step} of 3` : `الخطوة ${step} من 3`}
              </div>
            </div>

            <div className="w-9 h-9 rounded-full bg-[#F5B900]/12 border border-[#F5B900]/25 text-[#F5B900] flex items-center justify-center">
              <ShieldCheck size={17} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx <= step ? "bg-[#F5B900]" : "bg-[var(--ax-s2)]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Rejection Notice if Previously Rejected */}
        {effectiveStatus === "rejected" && (
          <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-3.5 flex items-start gap-2.5 text-xs">
            <AlertTriangle size={17} className="text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-extrabold text-rose-400">
                {isEn ? "Previous verification was rejected" : "تم رفض طلب التحقق السابق"}
              </div>
              <div className="text-[var(--ax-text2)] leading-relaxed">
                {user?.kyc_rejection_reason ||
                  (isEn
                    ? "Please recapture clear, glare-free photos of your document and selfie."
                    : "يرجى إعادة تصوير الوثيقة وصورة السيلفي بوضوح وإضاءة جيدة والمحاولة مجدداً.")}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 1: COUNTRY + DOCUMENT TYPE SELECTION (EXACT MEXC)           */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className="flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="text-xl font-black">
                  {isEn ? "Select Country & Document Type" : "اختر الدولة وطريقة التوثيق"}
                </h1>
                <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                  {isEn
                    ? "Choose your issuing country and an official government document to unlock full trading, deposits, and withdrawals."
                    : "اختر الدولة المُصدرة والوثيقة الرسمية المتاحة لديك لإكمال التوثيق وتفعيل التداول والإيداع والسحب."}
                </p>
              </div>

              {/* Country Selector */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[var(--ax-text2)]">
                  {isEn ? "Issuing Country / Region" : "الدولة / المنطقة"}
                </div>
                <button
                  type="button"
                  onClick={() => setCountryModalOpen(true)}
                  data-testid="kyc-country-selector"
                  className="w-full h-13 px-4 py-3 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[#F5B900]/60 flex items-center justify-between gap-2 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl leading-none">{selectedCountry.flag}</span>
                    <span className="text-sm font-extrabold truncate">
                      {isEn ? selectedCountry.en : selectedCountry.ar}
                    </span>
                  </div>
                  <ChevronDown size={16} className="text-[var(--ax-text3)] shrink-0" />
                </button>
              </div>

              {/* Document Type Cards */}
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold text-[var(--ax-text2)]">
                  {isEn ? "Select Verification Document" : "طريقة التوثيق المتاحة لديك"}
                </div>

                <div className="space-y-2.5">
                  {DOC_TYPES.map((item) => {
                    const IconComp = item.icon;
                    const active = docType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setDocType(item.id);
                          setFrontImage("");
                          setBackImage("");
                        }}
                        data-testid={`kyc-doc-${item.id}`}
                        className={`w-full p-4 rounded-2xl border text-start flex items-center justify-between gap-3 transition ${
                          active
                            ? "bg-[#F5B900]/10 border-[#F5B900] shadow-[0_0_24px_rgba(245,185,0,0.12)]"
                            : "bg-[var(--ax-s1)] border-[var(--ax-border)] hover:border-[var(--ax-text3)]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                              active
                                ? "bg-[#F5B900] text-[#090D16]"
                                : "bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                            }`}
                          >
                            <IconComp size={20} />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-extrabold text-[var(--ax-text)]">
                                {isEn ? item.titleEn : item.titleAr}
                              </span>
                              {item.tagAr && (
                                <span className="px-2 py-0.5 rounded-md bg-[#F5B900]/20 text-[#F5B900] text-[10px] font-extrabold">
                                  {isEn ? item.tagEn : item.tagAr}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--ax-text3)]">
                              {isEn ? item.descEn : item.descAr}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            active ? "border-[#F5B900] bg-[#F5B900]" : "border-[var(--ax-border)]"
                          }`}
                        >
                          {active && <span className="w-2 h-2 rounded-full bg-[#090D16]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 flex items-center gap-2.5 text-[11px] text-[var(--ax-text3)]">
                <Lock size={15} className="text-[#16C784] shrink-0" />
                <span>
                  {isEn
                    ? "Your documents are end-to-end encrypted and used strictly for identity verification."
                    : "جميع صورك وبياناتك مشفّرة بالكامل وفق أعلى المعايير العالمية وتُستخدم لأغراض التوثيق فقط."}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              data-testid="kyc-step1-next"
              className="w-full h-12 rounded-xl bg-[#F5B900] hover:brightness-105 text-[#090D16] font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              <span>{isEn ? "Continue" : "متابعة"}</span>
              {isEn ? <ArrowRight size={16} /> : <ChevronLeft size={17} />}
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 2: DOCUMENT CAPTURE (FRONT + BACK FOR ID, SINGLE FOR DL/PP) */}
        {/* ================================================================ */}
        {step === 2 && (
          <div className="flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-xl font-black">
                  {isEn
                    ? `Capture ${activeDocMeta.titleEn}`
                    : `تصوير ${activeDocMeta.titleAr}`}
                </h1>
                <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                  {activeDocMeta.needsBack
                    ? isEn
                      ? "Please capture clear photos of both the front and back sides of your National ID card."
                      : "يرجى تصوير الواجهة الأمامية والواجهة الخلفية لبطاقة الهوية الوطنية بوضوح كامل وبدون انعكاس ضوئي."
                    : isEn
                    ? "Please capture one clear photo showing all details of your document."
                    : "يرجى تصوير صورة واحدة واضحة تُظهر كامل بيانات الوثيقة بوضوح دون قص أو وهج."}
                </p>
              </div>

              {/* Front Side Capture Card */}
              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#F5B900]/15 text-[#F5B900] text-xs font-extrabold mono flex items-center justify-center">
                      1
                    </span>
                    <span className="text-xs font-extrabold">
                      {activeDocMeta.needsBack
                        ? isEn
                          ? "Front Side of National ID"
                          : "الواجهة الأمامية للبطاقة"
                        : isEn
                        ? `Photo of ${activeDocMeta.titleEn}`
                        : `صورة ${activeDocMeta.titleAr}`}
                    </span>
                  </div>
                  {frontImage && (
                    <span className="text-[11px] font-extrabold text-[#16C784] inline-flex items-center gap-1">
                      <CheckCircle2 size={13} /> {isEn ? "Captured" : "تم التصوير"}
                    </span>
                  )}
                </div>

                {frontImage ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#16C784]/40 bg-black aspect-[1.6/1]">
                    <img src={frontImage} alt="Front document" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setCameraTarget("front")}
                      className="absolute bottom-2.5 left-2.5 px-3 py-1.5 rounded-lg bg-black/80 text-white text-[11px] font-bold inline-flex items-center gap-1.5 border border-white/15"
                    >
                      <RotateCcw size={12} /> {isEn ? "Retake" : "إعادة التصوير"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCameraTarget("front")}
                    data-testid="kyc-capture-front-btn"
                    className="w-full aspect-[1.75/1] rounded-xl border-2 border-dashed border-[var(--ax-border)] hover:border-[#F5B900] bg-[var(--ax-s2)]/60 flex flex-col items-center justify-center gap-2 transition"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#F5B900]/15 text-[#F5B900] flex items-center justify-center">
                      <Camera size={22} />
                    </div>
                    <span className="text-xs font-extrabold text-[var(--ax-text)]">
                      {activeDocMeta.needsBack
                        ? isEn
                          ? "Tap to Capture Front Side"
                          : "اضغط لتصوير الواجهة الأمامية"
                        : isEn
                        ? "Tap to Capture Document"
                        : "اضغط لتصوير الوثيقة"}
                    </span>
                    <span className="text-[10.5px] text-[var(--ax-text3)]">
                      {isEn ? "Live Camera or Upload" : "الكاميرا المباشرة أو اختيار صورة"}
                    </span>
                  </button>
                )}
              </div>

              {/* Back Side Capture Card (ONLY for National ID Card) */}
              {activeDocMeta.needsBack && (
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#F5B900]/15 text-[#F5B900] text-xs font-extrabold mono flex items-center justify-center">
                        2
                      </span>
                      <span className="text-xs font-extrabold">
                        {isEn ? "Back Side of National ID" : "الواجهة الخلفية للبطاقة"}
                      </span>
                    </div>
                    {backImage && (
                      <span className="text-[11px] font-extrabold text-[#16C784] inline-flex items-center gap-1">
                        <CheckCircle2 size={13} /> {isEn ? "Captured" : "تم التصوير"}
                      </span>
                    )}
                  </div>

                  {backImage ? (
                    <div className="relative rounded-xl overflow-hidden border border-[#16C784]/40 bg-black aspect-[1.6/1]">
                      <img src={backImage} alt="Back document" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setCameraTarget("back")}
                        className="absolute bottom-2.5 left-2.5 px-3 py-1.5 rounded-lg bg-black/80 text-white text-[11px] font-bold inline-flex items-center gap-1.5 border border-white/15"
                      >
                        <RotateCcw size={12} /> {isEn ? "Retake" : "إعادة التصوير"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCameraTarget("back")}
                      data-testid="kyc-capture-back-btn"
                      className="w-full aspect-[1.75/1] rounded-xl border-2 border-dashed border-[var(--ax-border)] hover:border-[#F5B900] bg-[var(--ax-s2)]/60 flex flex-col items-center justify-center gap-2 transition"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#F5B900]/15 text-[#F5B900] flex items-center justify-center">
                        <Camera size={22} />
                      </div>
                      <span className="text-xs font-extrabold text-[var(--ax-text)]">
                        {isEn ? "Tap to Capture Back Side" : "اضغط لتصوير الواجهة الخلفية"}
                      </span>
                      <span className="text-[10.5px] text-[var(--ax-text3)]">
                        {isEn ? "Live Camera or Upload" : "الكاميرا المباشرة أو اختيار صورة"}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!canContinueStep2}
              onClick={() => setStep(3)}
              data-testid="kyc-step2-next"
              className="w-full h-12 rounded-xl bg-[#F5B900] hover:brightness-105 disabled:opacity-40 text-[#090D16] font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              <span>{isEn ? "Continue to Selfie" : "متابعة لصورة السيلفي"}</span>
              {isEn ? <ArrowRight size={16} /> : <ChevronLeft size={17} />}
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 3: BIOMETRIC SELFIE CAPTURE (EXACT MEXC)                    */}
        {/* ================================================================ */}
        {step === 3 && (
          <div className="flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-xl font-black">
                  {isEn ? "Face Verification (Selfie)" : "التحقق من الوجه (صورة سيلفي)"}
                </h1>
                <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                  {isEn
                    ? "Take a clear live selfie with your face centered inside the oval frame. Avoid sunglasses, hats, or dim lighting."
                    : "التقط صورة سيلفي واضحة لوجهك داخل الإطار البيضاوي بإضاءة جيدة وبدون نظارات شمسية أو قبعة."}
                </p>
              </div>

              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 flex flex-col items-center space-y-4">
                {selfieImage ? (
                  <div className="relative w-52 h-64 rounded-[999px] overflow-hidden border-2 border-[#16C784] shadow-[0_0_30px_rgba(22,199,132,0.2)]">
                    <img src={selfieImage} alt="Selfie" className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCameraTarget("selfie")}
                    data-testid="kyc-capture-selfie-btn"
                    className="w-52 h-64 rounded-[999px] border-2 border-dashed border-[#F5B900] bg-[var(--ax-s2)]/70 hover:bg-[#F5B900]/10 flex flex-col items-center justify-center gap-3 transition"
                  >
                    <div className="w-16 h-16 rounded-full bg-[#F5B900]/15 text-[#F5B900] flex items-center justify-center">
                      <ScanFace size={34} />
                    </div>
                    <span className="text-xs font-extrabold text-[var(--ax-text)] px-4 text-center">
                      {isEn ? "Tap to Take Selfie" : "اضغط لالتقاط صورة سيلفي"}
                    </span>
                  </button>
                )}

                {selfieImage && (
                  <button
                    type="button"
                    onClick={() => setCameraTarget("selfie")}
                    className="px-4 py-2 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw size={13} /> {isEn ? "Retake Selfie" : "إعادة التقاط السيلفي"}
                  </button>
                )}

                <div className="w-full grid grid-cols-3 gap-2 text-center text-[10.5px] text-[var(--ax-text3)] pt-2 border-t border-[var(--ax-border)]/60">
                  <div>{isEn ? "Good Lighting" : "إضاءة واضحة"}</div>
                  <div>{isEn ? "Look Straight" : "انظر مباشرة"}</div>
                  <div>{isEn ? "No Glasses" : "بدون نظارات"}</div>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!selfieImage || submitting}
              onClick={handleFinalSubmit}
              data-testid="kyc-submit-btn"
              className="w-full h-12 rounded-xl bg-[#F5B900] hover:brightness-105 disabled:opacity-40 text-[#090D16] font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              <ShieldCheck size={17} />
              <span>{isEn ? "Submit Verification" : "إرسال وإكمال التحقق"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Country Search Picker Modal */}
      {countryModalOpen && (
        <div
          onClick={() => setCountryModalOpen(false)}
          className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-sm flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir={isEn ? "ltr" : "rtl"}
            className="w-full max-w-[540px] h-[75dvh] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 flex flex-col gap-3"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold">{isEn ? "Select Country" : "اختر الدولة"}</span>
              <button
                type="button"
                onClick={() => setCountryModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[var(--ax-s2)] flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>
            <div className="relative">
              <Search
                size={15}
                className={`absolute ${isEn ? "left-3" : "right-3"} top-1/2 -translate-y-1/2 text-[var(--ax-text3)]`}
              />
              <input
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder={isEn ? "Search country..." : "ابحث عن دولتك..."}
                className={`w-full h-10 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] ${
                  isEn ? "pl-9 pr-3" : "pr-9 pl-3"
                } text-xs outline-none focus:border-[#F5B900]`}
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/45">
              {filteredCountries.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    setSelectedCountry(c);
                    setCountryModalOpen(false);
                    setCountrySearch("");
                  }}
                  className="w-full py-3 px-2 flex items-center justify-between hover:bg-[var(--ax-s2)] rounded-xl transition"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">{c.flag}</span>
                    <span className="text-xs font-extrabold">{isEn ? c.en : c.ar}</span>
                  </div>
                  {selectedCountry.code === c.code && <CheckCircle2 size={16} className="text-[#F5B900]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Live Camera Viewfinder Modal */}
      <LiveCameraModal
        open={Boolean(cameraTarget)}
        mode={cameraTarget === "selfie" ? "selfie" : "document"}
        title={
          cameraTarget === "selfie"
            ? isEn
              ? "Live Selfie Capture"
              : "التقاط صورة السيلفي"
            : cameraTarget === "back"
            ? isEn
              ? "Capture Back Side"
              : "تصوير الواجهة الخلفية"
            : isEn
            ? "Capture Front Side"
            : "تصوير الواجهة الأمامية"
        }
        subtitle={
          cameraTarget === "selfie"
            ? isEn
              ? "Position your face inside the golden oval"
              : "ضع وجهك داخل الإطار الذهبي بوضوح"
            : isEn
            ? "Align all four corners of the document inside the frame"
            : "اجعل زوايا الوثيقة الأربعة داخل الإطار الذهبي"
        }
        isEn={isEn}
        onClose={() => setCameraTarget(null)}
        onCapture={(imgDataUrl) => {
          if (cameraTarget === "front") setFrontImage(imgDataUrl);
          else if (cameraTarget === "back") setBackImage(imgDataUrl);
          else if (cameraTarget === "selfie") setSelfieImage(imgDataUrl);
          setCameraTarget(null);
        }}
      />
    </div>
  );
}
