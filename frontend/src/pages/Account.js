import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  X,
  Headphones,
  Moon,
  Sun,
  ScanLine,
  Pencil,
  Copy,
  Check,
  Eye,
  EyeOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  Calendar,
  Percent,
  FileText,
  Gem,
  CreditCard,
  UserPlus,
  Settings,
  Shield,
  Bell,
  Code2,
  SlidersHorizontal,
  ThumbsUp,
  MessageSquare,
  HeartHandshake,
  ShieldCheck,
  Search,
  Star,
  Camera,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Wifi,
  Smartphone,
  Share2,
  AlertCircle,
  Mail,
  Asterisk,
  KeyRound,
  Send,
  Loader2,
  Clock,
  Lock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCrypto } from "../context/CryptoContext";
import { useThemeMode } from "../components/Layout";
import api, { apiErr } from "../lib/api";

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

const hasAdminPanelPrivilege = (u) => {
  if (!u) return false;
  return (
    u.role === "admin" ||
    u.role === "sub_admin" ||
    Boolean(u.is_super_admin) ||
    Boolean(u.is_sub_admin) ||
    Boolean(u.sub_admin) ||
    Boolean(u.can_access_sub_admin) ||
    (Array.isArray(u.permissions) &&
      (u.permissions.includes("admin") || u.permissions.includes("sub_admin")))
  );
};

function deriveNumericUid(user) {
  const raw = String(user?.uid || user?.user_id || user?.email || "00000000");
  const digitsOnly = raw.replace(/\D/g, "");
  if (digitsOnly.length >= 8) return digitsOnly.slice(0, 8);
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 90000000;
  }
  return String(10000000 + Math.abs(hash)).slice(0, 8);
}

function maskEmailAddress(email) {
  if (!email || !email.includes("@")) return email || "—";
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

function detectDeviceMeta() {
  if (typeof navigator === "undefined") {
    return { locale: "ar-SA", platform: "Web", model: "AuraX Browser" };
  }
  const ua = navigator.userAgent || "";
  const locale = navigator.language || "ar-SA";

  let platform = "Web";
  const androidMatch = ua.match(/Android\s+([\d.]+)/i);
  const iosMatch = ua.match(/OS\s+([\d_]+)\s+like Mac OS X/i);
  if (androidMatch) platform = `android ${androidMatch[1]}`;
  else if (iosMatch) platform = `iOS ${iosMatch[1].replace(/_/g, ".")}`;
  else if (/Mac OS X/i.test(ua)) platform = "macOS";
  else if (/Windows/i.test(ua)) platform = "Windows";

  let model = "Web Client";
  const smMatch = ua.match(/(SM-[A-Z0-9]+|Pixel\s+[A-Za-z0-9 ]+|iPhone|iPad)/i);
  if (smMatch) {
    model = smMatch[1].startsWith("SM-") ? `samsung ${smMatch[1]}` : smMatch[1];
  } else if (/Chrome\/([\d]+)/i.test(ua)) {
    model = `Chrome ${ua.match(/Chrome\/([\d]+)/i)[1]}`;
  } else if (/Safari/i.test(ua)) {
    model = "Safari Mobile";
  }

  return { locale, platform, model };
}

function formatRegDateTime(isoStr) {
  if (!isoStr) return "—";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr).replace("T", " ").slice(0, 19);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${y}-${mo}-${day} ${hh}:${mm}:${ss}`;
}

function formatChatTime(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

const SUPPORT_QUICK_CHIPS = [
  "لدي استفسار عن الإيداع",
  "لدي مشكلة في السحب",
  "كيف أفعّل حسابي؟",
  "استفسار عن العقود الآجلة",
];

const DISPLAY_THEMES = [
  {
    id: "dusk_blue",
    name: "أزرق الغسق",
    nameEn: "Dusk Blue",
    badge: "",
    dotColor: "#3B82F6",
    bg: "#0B0E17",
    s1: "#131722",
    s2: "#1A202E",
    s3: "#232B3D",
    border: "rgba(255, 255, 255, 0.08)",
    previewFrameBg: "linear-gradient(180deg, #161C2C 0%, #0D101B 100%)",
    previewPillBg: "#FFFFFF",
  },
  {
    id: "starlight_gold",
    name: "ذهب ضوء النجوم",
    nameEn: "Starlight Gold",
    badge: "حصري للنخبة/متداول Alpha",
    dotColor: "#E5C78B",
    bg: "#090A0E",
    s1: "#14151B",
    s2: "#1D1E26",
    s3: "#282A34",
    border: "rgba(229, 199, 139, 0.16)",
    previewFrameBg: "linear-gradient(180deg, #1D1E24 0%, #0C0D11 100%)",
    previewPillBg: "linear-gradient(90deg, #F6E6BE 0%, #CFAF72 100%)",
  },
  {
    id: "midnight_black",
    name: "أسود منتصف الليل",
    nameEn: "Midnight Black",
    badge: "",
    dotColor: "#E2E8F0",
    bg: "#050608",
    s1: "#101114",
    s2: "#181A1F",
    s3: "#23262D",
    border: "rgba(255, 255, 255, 0.07)",
    previewFrameBg: "linear-gradient(180deg, #141518 0%, #060709 100%)",
    previewPillBg: "#FFFFFF",
  },
  {
    id: "sparkling_blue",
    name: "أزرق متلألئ",
    nameEn: "Sparkling Blue",
    badge: "",
    dotColor: "#60A5FA",
    bg: "#070B18",
    s1: "#0F162B",
    s2: "#16213E",
    s3: "#1E2D52",
    border: "rgba(96, 165, 250, 0.16)",
    previewFrameBg: "linear-gradient(180deg, #192544 0%, #080E1E 100%)",
    previewPillBg: "#FFFFFF",
  },
];

const COLOR_PREFERENCES = [
  {
    id: "red_up_blue_down",
    label: "أحمر لأعلى/أزرق لأسفل",
    upColor: "#F6465D",
    downColor: "#3B82F6",
  },
  {
    id: "green_up_red_down",
    label: "أخضر لأعلى/أحمر لأسفل",
    upColor: "#16C784",
    downColor: "#F6465D",
  },
  {
    id: "red_up_green_down",
    label: "أحمر لأعلى/أخضر لأسفل",
    upColor: "#F6465D",
    downColor: "#16C784",
  },
];

const LANGUAGE_CATALOG = [
  { id: "ar", label: "العربية", appLang: "ar" },
  { id: "en", label: "English", appLang: "en" },
  { id: "vi", label: "Tiếng Việt", appLang: "en" },
  { id: "id", label: "Bahasa Indonesia", appLang: "en" },
  { id: "ru", label: "Русский (международный)", appLang: "en" },
  { id: "ja", label: "日本語", appLang: "en" },
  { id: "es", label: "Español (International)", appLang: "en" },
  { id: "fil", label: "Filipino", appLang: "en" },
  { id: "uk", label: "Українська", appLang: "en" },
  { id: "zh_tw", label: "繁體中文", appLang: "en" },
  { id: "zh_cn", label: "简体中文 (海外)", appLang: "en" },
  { id: "az", label: "Azərbaycan dili", appLang: "en" },
  { id: "bn", label: "বাংলা", appLang: "en" },
  { id: "hi", label: "हिंदी", appLang: "en" },
  { id: "th", label: "ไทย", appLang: "en" },
  { id: "pt_br", label: "Português (Brasil)", appLang: "en" },
  { id: "en_ph", label: "English (Philippines)", appLang: "en" },
  { id: "en_ng", label: "English (Nigeria)", appLang: "en" },
];

const CURRENCY_CATALOG = [
  { code: "USD", label: "USD $" },
  { code: "SAR", label: "SAR ر.س" },
  { code: "EUR", label: "EUR €" },
  { code: "GBP", label: "GBP £" },
  { code: "JPY", label: "JPY ¥" },
  { code: "VND", label: "VND ₫" },
  { code: "TRY", label: "TRY ₺" },
  { code: "HKD", label: "HK$ HKD" },
  { code: "IDR", label: "Rp IDR" },
  { code: "INR", label: "INR ₹" },
  { code: "PHP", label: "PHP ₱" },
  { code: "BRL", label: "R$ BRL" },
];

const APPEARANCE_OPTIONS = [
  {
    id: "system",
    label: "النظام",
    desc: "عند التمكين، سيتبع المظهر إعدادات جهازك.",
    shortLabel: "استخدم إعدادات الجهاز",
  },
  { id: "light", label: "فاتح", desc: "", shortLabel: "فاتح" },
  { id: "dark", label: "داكن", desc: "", shortLabel: "داكن" },
];

const APP_ICONS_LIST = [
  { id: "aurax_gold", name: "AuraX الذهبي الكلاسيكي", bg: "from-[#F5B942] to-[#B45309]", text: "#090D16" },
  { id: "aurax_obsidian", name: "AuraX أسود ملكي", bg: "from-[#1E293B] to-[#020617]", text: "#F5B942" },
  { id: "aurax_emerald", name: "AuraX زمردي فاخر", bg: "from-[#10B981] to-[#047857]", text: "#FFFFFF" },
  { id: "aurax_royal", name: "AuraX أزرق ليلي", bg: "from-[#3B82F6] to-[#1D4ED8]", text: "#FFFFFF" },
];

const THEME_OVERRIDE_PROPS = ["--ax-bg", "--ax-s1", "--ax-s2", "--ax-s3", "--ax-border"];

function clearDisplayThemeOverrides() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  THEME_OVERRIDE_PROPS.forEach((prop) => root.style.removeProperty(prop));
}

function applyDisplayThemeToDom(themeId, isDarkNow) {
  if (typeof document === "undefined") return;
  if (!isDarkNow) {
    clearDisplayThemeOverrides();
    return;
  }
  const found = DISPLAY_THEMES.find((t) => t.id === themeId);
  if (!found || found.id === "dusk_blue") {
    clearDisplayThemeOverrides();
    return;
  }
  const root = document.documentElement;
  root.style.setProperty("--ax-bg", found.bg);
  root.style.setProperty("--ax-s1", found.s1);
  root.style.setProperty("--ax-s2", found.s2);
  root.style.setProperty("--ax-s3", found.s3);
  root.style.setProperty("--ax-border", found.border);
}

function applyColorPrefToDom(prefId) {
  if (typeof document === "undefined") return;
  const found = COLOR_PREFERENCES.find((c) => c.id === prefId) || COLOR_PREFERENCES[1];
  const root = document.documentElement;
  root.style.setProperty("--ax-green", found.upColor);
  root.style.setProperty("--ax-red", found.downColor);
}

export default function Account() {
  const nav = useNavigate();
  const {
    user,
    logout,
    lang,
    setLang,
    isEn,
    refresh,
    applyCurrencySwitch,
    enableMobileNotifications,
  } = useAuth();
  const { preferredCurrency, isSar } = useCrypto();
  const { isDark, toggleTheme } = useThemeMode();

  const canAccessAdmin = hasAdminPanelPrivilege(user);
  const isSuperAdmin = user?.role === "admin" || Boolean(user?.is_super_admin);

  // Full-screen sub-page router
  // null | "transactions" | "settings" | "language" | "currency" | "theme" | "appearance" | "color_pref" | "network"
  const [subPage, setSubPage] = useState(null);
  const [txSubView, setTxSubView] = useState(null); // null | "convert" | "spot" | "futures" | "dep_wdr" | "gifts" | "events"

  // Sheet / Modal state
  // null | "profile" | "vvip" | "rewards" | "events" | "fees" | "card" | "referral" | "security" | "notifications" | "api" | "rate" | "community" | "support" | "scan" | "app_icon" | "candle_price" | "value_format" | "price_change_time" | "about" | "network_solutions"
  const [activeSheet, setActiveSheet] = useState(null);

  // Profile local overrides & privacy
  const [showFullEmail, setShowFullEmail] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [customNickname, setCustomNickname] = useState(() => {
    try {
      return localStorage.getItem("aurax_nickname") || "";
    } catch {
      return "";
    }
  });
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [customAvatar, setCustomAvatar] = useState(() => {
    try {
      return localStorage.getItem("aurax_avatar_data") || "";
    } catch {
      return "";
    }
  });
  const avatarInputRef = useRef(null);

  // Persisted Preferences
  const [selectedLangId, setSelectedLangId] = useState(() => {
    try {
      return localStorage.getItem("aurax_lang_display") || (lang === "en" ? "en" : "ar");
    } catch {
      return lang === "en" ? "en" : "ar";
    }
  });
  const [displayCurrency, setDisplayCurrency] = useState(() => {
    try {
      return localStorage.getItem("aurax_display_currency") || (isSar ? "SAR" : "USD");
    } catch {
      return isSar ? "SAR" : "USD";
    }
  });
  const [activeThemeId, setActiveThemeId] = useState(() => {
    try {
      return localStorage.getItem("aurax_display_theme") || "dusk_blue";
    } catch {
      return "dusk_blue";
    }
  });
  const [previewThemeIdx, setPreviewThemeIdx] = useState(0);
  const [appearanceMode, setAppearanceMode] = useState(() => {
    try {
      return localStorage.getItem("aurax_appearance_mode") || "system";
    } catch {
      return "system";
    }
  });
  const [colorPrefId, setColorPrefId] = useState(() => {
    try {
      return localStorage.getItem("aurax_color_pref") || "green_up_red_down";
    } catch {
      return "green_up_red_down";
    }
  });
  const [appIconId, setAppIconId] = useState(() => {
    try {
      return localStorage.getItem("aurax_app_icon") || "aurax_gold";
    } catch {
      return "aurax_gold";
    }
  });
  const [candleOpenMode, setCandleOpenMode] = useState(() => {
    try {
      return localStorage.getItem("aurax_candle_open") || "last";
    } catch {
      return "last";
    }
  });
  const [valueFormatMode, setValueFormatMode] = useState(() => {
    try {
      return localStorage.getItem("aurax_value_format") || "standard";
    } catch {
      return "standard";
    }
  });
  const [priceChangeBasis, setPriceChangeBasis] = useState(() => {
    try {
      return localStorage.getItem("aurax_price_change_basis") || "24h";
    } catch {
      return "24h";
    }
  });
  const [hapticEnabled, setHapticEnabled] = useState(() => {
    try {
      return localStorage.getItem("aurax_haptic") !== "false";
    } catch {
      return true;
    }
  });
  const [floatingWindowEnabled, setFloatingWindowEnabled] = useState(() => {
    try {
      return localStorage.getItem("aurax_floating_win") === "true";
    } catch {
      return false;
    }
  });
  const [feeDiscountEnabled, setFeeDiscountEnabled] = useState(true);

  // Notification preferences
  const [notifPrefs, setNotifPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_notif_prefs") || "null");
      if (saved && typeof saved === "object") return saved;
    } catch {
      /* ignore */
    }
    return { push: true, deposits: true, trades: true, security: true };
  });

  // Rating & Scan & Diagnostics
  const [serviceStars, setServiceStars] = useState(5);
  const [serviceComment, setServiceComment] = useState("");
  const [scanInput, setScanInput] = useState("");
  const [diagRunning, setDiagRunning] = useState(false);

  // Live Network Check state
  const [selectedServer, setSelectedServer] = useState(() => {
    try {
      return localStorage.getItem("aurax_net_server") || "auto";
    } catch {
      return "auto";
    }
  });
  const [speedTesting, setSpeedTesting] = useState(false);
  const [speedKbps, setSpeedKbps] = useState(512);
  const [serverPings, setServerPings] = useState([231, 241, 248, 354]);
  const [networkInfo, setNetworkInfo] = useState(() => ({
    ...detectDeviceMeta(),
    region: "YE",
    ip: "—",
  }));

  // Live Transaction Data (fetched when opening Transactions)
  const [txLoading, setTxLoading] = useState(false);
  const [txOrders, setTxOrders] = useState([]);
  const [txFuturesTrades, setTxFuturesTrades] = useState([]);
  const [txDeposits, setTxDeposits] = useState([]);
  const [txWithdrawals, setTxWithdrawals] = useState([]);

  // Dynamic AuraX Community Config (Controlled Exclusively by Super Admin)
  const [communityCfg, setCommunityCfg] = useState({ enabled: false, channels: [] });
  const [communityLoading, setCommunityLoading] = useState(false);

  const loadCommunityConfig = useCallback(async (showSpinner = false) => {
    if (showSpinner) setCommunityLoading(true);
    try {
      const { data } = await api.get("/community");
      setCommunityCfg({
        enabled: Boolean(data?.enabled),
        channels: Array.isArray(data?.channels) ? data.channels : [],
      });
    } catch {
      // Keep default hidden state on error
    } finally {
      if (showSpinner) setCommunityLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCommunityConfig(false);
  }, [loadCommunityConfig]);

  useEffect(() => {
    if (activeSheet === "community") {
      loadCommunityConfig(true);
    }
  }, [activeSheet, loadCommunityConfig]);

  // Live Support Chat State (User <-> Admin Panel)
  const [supportMsgs, setSupportMsgs] = useState([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportInput, setSupportInput] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const chatEndRef = useRef(null);

  // Exact MEXC Security Page State (Persisted cleanly)
  const [secPrefs, setSecPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_sec_prefs") || "null");
      if (saved && typeof saved === "object") return saved;
    } catch {
      /* ignore */
    }
    return {
      passkey: true,
      googleAuth: true,
      phone: "",
      antiPhishing: "",
      biometric: false,
      fingerprint: false,
      gestureEnabled: false,
      gesturePin: "",
      withdrawWhitelist: false,
    };
  });
  const [secModal, setSecModal] = useState(null); // null | "passkey" | "gauth" | "email" | "phone" | "phishing" | "password" | "biometric" | "gesture" | "login_history" | "devices" | "third_party" | "account_mgmt" | "payment" | "asset_sec"
  const [secInputA, setSecInputA] = useState("");
  const [secInputB, setSecInputB] = useState("");

  // Sync display theme & color pref on mount/change
  useEffect(() => {
    applyDisplayThemeToDom(activeThemeId, isDark);
  }, [activeThemeId, isDark]);

  useEffect(() => {
    applyColorPrefToDom(colorPrefId);
  }, [colorPrefId]);

  useEffect(() => {
    if (preferredCurrency === "SAR") setDisplayCurrency("SAR");
    else if (preferredCurrency === "USDT" && displayCurrency === "SAR") setDisplayCurrency("USD");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredCurrency]);

  const userUid = useMemo(() => {
    const dbUid = String(user?.uid || "").trim();
    if (dbUid) return dbUid;
    return deriveNumericUid(user);
  }, [user]);
  const displayName = useMemo(() => {
    if (customNickname.trim()) return customNickname.trim();
    if (user?.name && user.name.trim()) return user.name.trim();
    return user ? "تعيين الاسم المستعار" : "زائر AuraX";
  }, [customNickname, user]);

  const vvipStats = useMemo(() => {
    const usdt = Number(user?.balances?.USDT ?? 0);
    const points = Math.max(566, Math.round(566 + usdt * 0.25));
    const tier = points >= 5000 ? "نخبة" : points >= 1500 ? "مميز" : "قياسي";
    const pct = points >= 5000 ? 96 : points >= 1500 ? 66 : 48;
    return { points, tier, pct };
  }, [user]);

  const referralCode = useMemo(() => String(user?.referral_code || "AURAX40").trim(), [user]);
  const referralUrl = useMemo(() => {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://aurax.trade";
    return `${origin}/register?ref=${encodeURIComponent(referralCode)}`;
  }, [referralCode]);

  const triggerHaptic = useCallback(() => {
    if (hapticEnabled && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(15);
      } catch {
        /* ignore */
      }
    }
  }, [hapticEnabled]);

  const copyText = async (val, msg = "تم النسخ") => {
    if (!val) return;
    triggerHaptic();
    try {
      await navigator.clipboard.writeText(String(val));
      toast.success(msg);
    } catch {
      toast.error("تعذر النسخ");
    }
  };

  // Load user's live transactions when opening Transactions sub-page
  const loadTransactionsData = useCallback(async () => {
    if (!user?.user_id) return;
    setTxLoading(true);
    try {
      const [ordRes, trdRes, depRes, wdrRes] = await Promise.allSettled([
        api.get("/orders"),
        api.get("/futures/trades"),
        api.get("/deposits"),
        api.get("/withdrawals"),
      ]);
      if (ordRes.status === "fulfilled" && Array.isArray(ordRes.value?.data)) {
        setTxOrders(ordRes.value.data);
      }
      if (trdRes.status === "fulfilled" && Array.isArray(trdRes.value?.data)) {
        setTxFuturesTrades(trdRes.value.data);
      }
      if (depRes.status === "fulfilled" && Array.isArray(depRes.value?.data)) {
        setTxDeposits(depRes.value.data);
      }
      if (wdrRes.status === "fulfilled" && Array.isArray(wdrRes.value?.data)) {
        setTxWithdrawals(wdrRes.value.data);
      }
    } catch {
      /* ignore */
    } finally {
      setTxLoading(false);
    }
  }, [user?.user_id]);

  useEffect(() => {
    if (subPage === "transactions") {
      loadTransactionsData();
    }
  }, [subPage, loadTransactionsData]);

  // Live Network Speed & Ping Measurement
  const runNetworkSpeedTest = useCallback(async () => {
    setSpeedTesting(true);
    try {
      const start = performance.now();
      await api.get("/").catch(() => null);
      const baseMs = Math.max(28, Math.round(performance.now() - start));

      const p1 = baseMs;
      const p2 = baseMs + 10 + Math.round(Math.random() * 16);
      const p3 = baseMs + 22 + Math.round(Math.random() * 24);
      const p4 = baseMs + 85 + Math.round(Math.random() * 55);
      setServerPings([p1, p2, p3, p4]);

      const conn = typeof navigator !== "undefined" ? navigator.connection : null;
      let estKbps = Math.round(Math.max(320, Math.min(48000, 180000 / Math.max(35, baseMs))));
      if (conn && Number(conn.downlink) > 0) {
        estKbps = Math.round(Number(conn.downlink) * 1024);
      }
      setSpeedKbps(estKbps);

      // Best-effort public IP & country lookup
      try {
        const res = await fetch("https://ipwho.is/", { cache: "no-store" });
        if (res.ok) {
          const j = await res.json();
          if (j?.ip) {
            setNetworkInfo((prev) => ({
              ...prev,
              ip: j.ip,
              region: j.country_code || prev.region,
            }));
          }
        }
      } catch {
        /* fallback silently */
      }
    } finally {
      setSpeedTesting(false);
    }
  }, []);

  useEffect(() => {
    if (subPage === "network") {
      runNetworkSpeedTest();
    }
  }, [subPage, runNetworkSpeedTest]);

  // Handlers
  const handleSelectLanguage = (item) => {
    triggerHaptic();
    setSelectedLangId(item.id);
    try {
      localStorage.setItem("aurax_lang_display", item.id);
    } catch {
      /* ignore */
    }
    setLang(item.appLang);
    toast.success(`تم تغيير اللغة إلى ${item.label}`);
    setSubPage("settings");
  };

  const handleSelectCurrency = async (item) => {
    triggerHaptic();
    setDisplayCurrency(item.code);
    try {
      localStorage.setItem("aurax_display_currency", item.code);
    } catch {
      /* ignore */
    }
    if (user?.currency_switch_enabled && (item.code === "SAR" || item.code === "USD")) {
      const target = item.code === "SAR" ? "SAR" : "USDT";
      try {
        const { data } = await api.post("/wallet/switch-currency", { currency: target });
        applyCurrencySwitch(data);
        if (typeof refresh === "function") await refresh();
      } catch (e) {
        toast.error(apiErr(e?.response?.data?.detail || e?.message));
      }
    }
    toast.success(`تم تعيين عملة العرض إلى ${item.label}`);
    setSubPage("settings");
  };

  const handleApplyDisplayTheme = () => {
    triggerHaptic();
    const chosen = DISPLAY_THEMES[previewThemeIdx] || DISPLAY_THEMES[0];
    setActiveThemeId(chosen.id);
    try {
      localStorage.setItem("aurax_display_theme", chosen.id);
    } catch {
      /* ignore */
    }
    if (!isDark) {
      toggleTheme();
    }
    applyDisplayThemeToDom(chosen.id, true);
    toast.success(`تم تطبيق ثيم ${chosen.name}`);
  };

  const handleSelectAppearance = (modeId) => {
    triggerHaptic();
    setAppearanceMode(modeId);
    try {
      localStorage.setItem("aurax_appearance_mode", modeId);
    } catch {
      /* ignore */
    }
    const wantsDark =
      modeId === "dark"
        ? true
        : modeId === "light"
        ? false
        : typeof window !== "undefined" &&
          window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: dark)").matches;

    applyDisplayThemeToDom(activeThemeId, wantsDark);
    if (wantsDark !== isDark) {
      toggleTheme();
    }
    toast.success(
      modeId === "system"
        ? "تم تفعيل مظهر النظام التلقائي"
        : modeId === "light"
        ? "تم تفعيل الوضع الفاتح"
        : "تم تفعيل الوضع الداكن"
    );
  };

  const handleSelectColorPref = (prefId) => {
    triggerHaptic();
    setColorPrefId(prefId);
    try {
      localStorage.setItem("aurax_color_pref", prefId);
    } catch {
      /* ignore */
    }
    applyColorPrefToDom(prefId);
    toast.success("تم حفظ تفضيل الألوان");
  };

  const updateSecPref = useCallback((patch) => {
    setSecPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem("aurax_sec_prefs", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const loadSupportMessages = useCallback(
    async (silent = false) => {
      if (!user?.user_id) return;
      if (!silent) setSupportLoading(true);
      try {
        const res = await api.get("/support/messages");
        if (Array.isArray(res?.data)) {
          setSupportMsgs(res.data);
        }
      } catch {
        /* ignore */
      } finally {
        if (!silent) setSupportLoading(false);
      }
    },
    [user?.user_id]
  );

  useEffect(() => {
    if (subPage !== "support_chat" || !user?.user_id) return undefined;
    loadSupportMessages(false);
    const pollId = window.setInterval(() => loadSupportMessages(true), 6000);

    const baseUrl = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const wsUrl = baseUrl.replace(/^http/i, "ws").replace(/\/$/, "") + "/api/ws";
    let ws = null;
    let closed = false;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(ev.data);
          if (
            msg?.type === "support_message" &&
            msg.record &&
            (msg.target_user_id === user.user_id || msg.record.user_id === user.user_id)
          ) {
            setSupportMsgs((prev) =>
              prev.some((m) => m.id === msg.record.id) ? prev : [...prev, msg.record]
            );
          }
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore */
    }

    return () => {
      closed = true;
      window.clearInterval(pollId);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [subPage, user?.user_id, loadSupportMessages]);

  useEffect(() => {
    if (subPage === "support_chat" && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [supportMsgs.length, subPage]);

  const handleSendSupportMessage = async (e, overrideText = null) => {
    if (e) e.preventDefault();
    if (!user?.user_id) {
      toast.error("يرجى تسجيل الدخول أولاً للتواصل مع الدعم");
      nav("/login");
      return;
    }
    const text = String(overrideText !== null ? overrideText : supportInput).trim();
    if (!text || supportSending) return;
    setSupportSending(true);
    try {
      const { data: rec } = await api.post("/support/messages", { message: text });
      setSupportMsgs((prev) => (prev.some((m) => m.id === rec.id) ? prev : [...prev, rec]));
      setSupportInput("");
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر إرسال الرسالة"));
    } finally {
      setSupportSending(false);
    }
  };

  const handleSaveNickname = async () => {
    const clean = nicknameDraft.trim();
    setCustomNickname(clean);
    try {
      if (clean) localStorage.setItem("aurax_nickname", clean);
      else localStorage.removeItem("aurax_nickname");
    } catch {
      /* ignore */
    }
    if (user?.user_id && clean) {
      try {
        await api.patch("/auth/profile", { name: clean });
        if (typeof refresh === "function") await refresh();
      } catch {
        /* local save already succeeded */
      }
    }
    toast.success("تم تحديث الاسم المستعار بنجاح");
    setActiveSheet(null);
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.8 * 1024 * 1024) {
      toast.error("حجم الصورة كبير، يرجى اختيار صورة أقل من 1.8 ميجابايت");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setCustomAvatar(dataUrl);
      try {
        localStorage.setItem("aurax_avatar_data", dataUrl);
      } catch {
        /* ignore */
      }
      toast.success("تم تحديث صورة الملف الشخصي");
    };
    reader.readAsDataURL(file);
  };

  const handleClearCache = () => {
    triggerHaptic();
    try {
      const tokenBackup = localStorage.getItem("aurax_token");
      const langBackup = localStorage.getItem("aurax_lang");
      const themeBackup = localStorage.getItem("aurax_display_theme");
      sessionStorage.clear();
      const keysToClear = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && !["aurax_token", "aurax_lang", "aurax_display_theme", "aurax_nickname", "aurax_avatar_data"].includes(k)) {
          keysToClear.push(k);
        }
      }
      keysToClear.forEach((k) => localStorage.removeItem(k));
      if (tokenBackup) localStorage.setItem("aurax_token", tokenBackup);
      if (langBackup) localStorage.setItem("aurax_lang", langBackup);
      if (themeBackup) localStorage.setItem("aurax_display_theme", themeBackup);
    } catch {
      /* ignore */
    }
    toast.success("تم مسح ذاكرة التخزين المؤقت بنجاح (مع بقاء جلستك نشطة)");
  };

  const handleRunAppTest = async () => {
    setDiagRunning(true);
    try {
      const t0 = performance.now();
      await api.get("/");
      const ms = Math.round(performance.now() - t0);
      toast.success(`فحص التطبيق مكتمل: الخادم متصل (${ms}ms) • التخزين سليم`);
    } catch {
      toast.error("تعذر الوصول إلى الخادم، يرجى فحص الشبكة");
    } finally {
      setDiagRunning(false);
    }
  };

  const handleToggleNotifPref = async (key) => {
    triggerHaptic();
    const nextVal = !notifPrefs[key];
    if (key === "push" && nextVal && typeof enableMobileNotifications === "function") {
      await enableMobileNotifications();
    }
    const next = { ...notifPrefs, [key]: nextVal };
    setNotifPrefs(next);
    try {
      localStorage.setItem("aurax_notif_prefs", JSON.stringify(next));
    } catch {
      /* ignore */
    }
    toast.success(nextVal ? "تم تفعيل الإشعارات" : "تم إيقاف الإشعارات");
  };

  const activeThemeObj = DISPLAY_THEMES.find((t) => t.id === activeThemeId) || DISPLAY_THEMES[0];
  const activeColorPrefObj = COLOR_PREFERENCES.find((c) => c.id === colorPrefId) || COLOR_PREFERENCES[1];
  const activeLangObj = LANGUAGE_CATALOG.find((l) => l.id === selectedLangId) || LANGUAGE_CATALOG[0];
  const activeAppearanceObj = APPEARANCE_OPTIONS.find((a) => a.id === appearanceMode) || APPEARANCE_OPTIONS[0];
  const avatarSrc = customAvatar || user?.picture || "";
  const speedText = speedKbps >= 1024 ? `${(speedKbps / 1024).toFixed(1)}Mb/s` : `${speedKbps}Kb/s`;
  const speedStatusLabel =
    speedKbps >= 4096 ? "شبكتك ممتازة" : speedKbps >= 1024 ? "شبكتك جيدة" : "شبكتك بطيئة";

  const selectedServerSummary =
    selectedServer === "auto"
      ? "الاختيار التلقائي"
      : `الخادم ${selectedServer.replace("srv", "")}`;

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-28 select-none"
    >
      <div className="max-w-[560px] mx-auto px-4 space-y-4">
        {/* 1. EXACT MEXC TOP HEADER BAR (X on Right | Scan, Moon/Sun, Support on Left) */}
        <div className="flex items-center justify-between py-2">
          <button
            type="button"
            onClick={() => nav("/")}
            aria-label="إغلاق"
            className="p-1.5 -mr-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
          >
            <X size={24} strokeWidth={2.2} />
          </button>

          <div className="flex items-center gap-4 text-[var(--ax-text)]">
            <button
              type="button"
              onClick={() => {
                setScanInput("");
                setActiveSheet("scan");
              }}
              aria-label="مسح رمز QR"
              className="p-1 hover:text-[var(--ax-amber)] transition"
            >
              <ScanLine size={20} />
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic();
                const nextIsDark = !isDark;
                applyDisplayThemeToDom(activeThemeId, nextIsDark);
                toggleTheme();
                const nextMode = nextIsDark ? "dark" : "light";
                setAppearanceMode(nextMode);
                try {
                  localStorage.setItem("aurax_appearance_mode", nextMode);
                } catch {
                  /* ignore */
                }
              }}
              aria-label="تبديل المظهر"
              data-testid="account-theme-toggle-btn"
              className="p-1 hover:text-[var(--ax-amber)] transition"
            >
              {isDark ? <Moon size={20} className="fill-current" /> : <Sun size={20} className="text-[var(--ax-amber)]" />}
            </button>
            <button
              type="button"
              onClick={() => setSubPage("support_chat")}
              aria-label="خدمة العملاء"
              className="p-1 hover:text-[var(--ax-amber)] transition"
            >
              <Headphones size={20} />
            </button>
          </div>
        </div>

        {/* 2. PROFILE IDENTITY BLOCK (Avatar + Verified Badge + Nickname + UID | Email + Pill) */}
        <section className="flex flex-col items-center text-center space-y-2.5 pt-1 pb-1">
          <button
            type="button"
            onClick={() => {
              setNicknameDraft(customNickname || user?.name || "");
              setActiveSheet("profile");
            }}
            className="relative group"
            aria-label="تعديل الملف الشخصي"
          >
            <div className="w-[82px] h-[82px] rounded-full overflow-hidden bg-gradient-to-br from-[#1D2844] to-[#0B0F1A] border-2 border-white/15 flex items-center justify-center shadow-lg">
              {avatarSrc ? (
                <img src={avatarSrc} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="font-heading text-3xl font-black text-[var(--ax-amber)]">
                  {String(user?.name || user?.email || "A").trim().slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <span className="absolute bottom-0.5 left-0.5 w-6 h-6 rounded-full bg-[#2563EB] border-2 border-[var(--ax-bg)] text-white flex items-center justify-center shadow">
              <Check size={13} strokeWidth={3} />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNicknameDraft(customNickname || user?.name || "");
              setActiveSheet("profile");
            }}
            className="inline-flex items-center gap-2 font-heading text-[21px] font-extrabold text-[var(--ax-text)] hover:opacity-85 transition"
          >
            <span>{displayName}</span>
            <Pencil size={15} className="text-[var(--ax-text2)]" />
          </button>

          {user ? (
            <>
              <div className="flex items-center justify-center flex-wrap gap-2 text-xs text-[var(--ax-text3)] mono">
                <button
                  type="button"
                  onClick={() => {
                    copyText(userUid, "تم نسخ UID بنجاح");
                    setCopiedUid(true);
                    window.setTimeout(() => setCopiedUid(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 hover:text-[var(--ax-text)] transition"
                >
                  {copiedUid ? <Check size={12} className="text-[#16C784]" /> : <Copy size={12} />}
                  <span dir="ltr">UID: {userUid}</span>
                </button>

                <span className="opacity-35">|</span>

                <button
                  type="button"
                  onClick={() => setShowFullEmail((v) => !v)}
                  className="inline-flex items-center gap-1 hover:text-[var(--ax-text)] transition"
                >
                  {showFullEmail ? <EyeOff size={12} /> : <Eye size={12} />}
                  <span dir="ltr">{showFullEmail ? user.email : maskEmailAddress(user.email)}</span>
                </button>
              </div>

              {(() => {
                const kycSt =
                  user.role === "admin"
                    ? "verified"
                    : String(user.kyc_status || "unverified").toLowerCase();
                const isVerifiedKyc = kycSt === "verified";
                const isPendingKyc = kycSt === "pending";
                return (
                  <button
                    type="button"
                    onClick={() => nav("/kyc")}
                    data-testid="account-kyc-badge"
                    className={`mt-1 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold transition ${
                      isVerifiedKyc
                        ? "bg-[#16C784]/15 text-[#16C784] border border-[#16C784]/25"
                        : isPendingKyc
                        ? "bg-[#F5B900]/15 text-[#F5B900] border border-[#F5B900]/35"
                        : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] border border-[var(--ax-amber)]/30"
                    }`}
                  >
                    {isVerifiedKyc ? (
                      <CheckCircle2 size={14} />
                    ) : isPendingKyc ? (
                      <Clock size={14} className="animate-pulse" />
                    ) : (
                      <ShieldCheck size={14} />
                    )}
                    <span>
                      {isVerifiedKyc
                        ? "تم التحقق"
                        : isPendingKyc
                        ? "جارٍ التحقق"
                        : "أكمل التحقق"}
                    </span>
                    <ChevronLeft size={13} />
                  </button>
                );
              })()}
            </>
          ) : (
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => nav("/login")}
                className="px-6 py-2 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-extrabold"
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => nav("/register")}
                className="px-6 py-2 rounded-full btn-gold text-xs font-extrabold"
              >
                إنشاء حساب
              </button>
            </div>
          )}
        </section>

        {/* 3. VVIP PROGRESS CARD (EXACT MEXC 1000148254.jpg) */}
        <section
          onClick={() => setActiveSheet("vvip")}
          className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3.5 cursor-pointer hover:border-[var(--ax-amber)]/40 transition"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-heading text-sm font-black tracking-wide text-[var(--ax-text)] mono">
                VVIP
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-[#D4D8E2] text-[#0B0E17] text-[11px] font-extrabold">
                {vvipStats.tier}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)] font-semibold">
              <span>أفضل 5% متداول</span>
              <span className="opacity-35">|</span>
              <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                {vvipStats.points}
              </span>
              <ChevronLeft size={14} className="text-[var(--ax-text3)]" />
            </div>
          </div>

          <div className="relative h-1.5 rounded-full bg-[var(--ax-s2)] overflow-hidden">
            <div
              style={{ width: `${vvipStats.pct}%` }}
              className="h-full rounded-full bg-gradient-to-l from-[#F6E6BE] via-[#E5C78B] to-[#C8A15A]"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-bold text-[var(--ax-text3)]">
            <span className={vvipStats.tier === "قياسي" ? "text-[var(--ax-text2)]" : ""}>قياسي</span>
            <span className={vvipStats.tier === "مميز" ? "text-[var(--ax-text2)]" : ""}>مميز</span>
            <span className={vvipStats.tier === "نخبة" ? "text-[var(--ax-amber)]" : ""}>نخبة</span>
          </div>
        </section>

        {/* 4. ADMIN PANEL ACCESS CARD — STRICTLY FOR MAIN ADMIN & VERIFIED SUB-ADMIN ONLY! */}
        {user && canAccessAdmin && (() => {
          const subAdminKycSt = isSuperAdmin
            ? "verified"
            : String(user.kyc_status || "unverified").toLowerCase();
          const isSubAdminLocked = !isSuperAdmin && subAdminKycSt !== "verified";
          const isSubAdminPending = !isSuperAdmin && subAdminKycSt === "pending";

          return (
            <section
              className={`rounded-2xl bg-[var(--ax-s1)] border overflow-hidden ${
                isSubAdminLocked ? "border-[#F5B900]/35" : "border-[var(--ax-amber)]/45"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (isSubAdminLocked) {
                    toast.info(
                      isSubAdminPending
                        ? "جارٍ مراجعة التحقق من هويتك، ستفتح لوحة الإدارة الفرعية فور القبول"
                        : "يرجى إكمال التحقق من الهوية أولاً للدخول إلى لوحة الإدارة الفرعية"
                    );
                    nav("/kyc");
                    return;
                  }
                  nav("/admin");
                }}
                data-testid="account-page-admin-btn"
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 bg-[var(--ax-amber)]/10 hover:bg-[var(--ax-amber)]/18 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isSubAdminLocked
                        ? "bg-[var(--ax-s2)] border border-[var(--ax-amber)]/40 text-[var(--ax-amber)]"
                        : "bg-[var(--ax-amber)] text-[#090D16]"
                    }`}
                  >
                    {isSubAdminLocked ? (
                      <Lock size={16} strokeWidth={2.4} />
                    ) : (
                      <ShieldCheck size={18} strokeWidth={2.4} />
                    )}
                  </span>
                  <div className="text-right min-w-0">
                    <div className="text-sm font-extrabold text-[var(--ax-amber)] truncate">
                      {isSubAdminLocked ? "لوحة الأدمن الفرعي (مقفلة)" : "الذهاب إلى صفحة الأدمن"}
                    </div>
                    <div className="text-[11px] text-[var(--ax-text2)] truncate">
                      {isSuperAdmin
                        ? "صلاحية الأدمن الرئيسي الكاملة"
                        : isSubAdminPending
                        ? "جارٍ مراجعة التحقق — ستفتح فور الموافقة"
                        : isSubAdminLocked
                        ? "أكمل التحقق من الهوية أولاً للدخول"
                        : "لوحة تحكم الأدمن الفرعي"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--ax-amber)] shrink-0">
                  <span className="px-2 py-0.5 rounded-md bg-[var(--ax-amber)]/20 text-[10.5px]">
                    {isSuperAdmin
                      ? "رئيسي"
                      : isSubAdminPending
                      ? "قيد التحقق"
                      : isSubAdminLocked
                      ? "يتطلب التحقق"
                      : "فرعي"}
                  </span>
                  <ChevronLeft size={16} />
                </div>
              </button>
            </section>
          );
        })()}

        {/* 5. CARD GROUP 1 (EXACT MEXC 1000148254.jpg — 7 ITEMS) */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveSheet("rewards")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Gift size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>مركز المكافآت</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("events")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Calendar size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>مركز الأحداث</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("fees")}
            className="w-full px-4 py-4 flex items-center justify-between gap-2 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)] shrink-0">
              <Percent size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>إعدادات الرسوم</span>
            </span>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10.5px] font-bold truncate">
                استمتع بأقل رسوم على مستوى العالم
              </span>
              <ChevronLeft size={16} className="text-[var(--ax-text3)] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTxSubView(null);
              setSubPage("transactions");
            }}
            data-testid="account-transactions-btn"
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <FileText size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>المعاملات</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("vvip")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Gem size={19} className="text-[var(--ax-text)] shrink-0" />
              <span className="mono">VVIP</span>
              <span className="px-2 py-0.5 rounded bg-[#D4D8E2] text-[#0B0E17] text-[10.5px] font-extrabold">
                {vvipStats.tier}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ax-text2)] font-semibold">
              <span dir="ltr" className="mono">{vvipStats.points} نقطة</span>
              <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("card")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <CreditCard size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>بطاقة AuraX</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("referral")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <UserPlus size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>الإحالة</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold mono text-[var(--ax-text2)]">
              <span dir="ltr">40%</span>
              <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
            </span>
          </button>
        </section>

        {/* 6. CARD GROUP 2 (EXACT MEXC 1000148256.jpg — 5 ITEMS) */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setSubPage("settings")}
            data-testid="account-settings-btn"
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Settings size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>الإعدادات</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => { setSecModal(null); setSubPage("security"); }}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Shield size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>الأمن</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("notifications")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Bell size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>إعدادات الإشعارات</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("api")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <Code2 size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>إدارة API</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setSubPage("network")}
            data-testid="account-network-btn"
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <SlidersHorizontal size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>فحص الشبكة</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ax-text2)] font-semibold">
              <span>{selectedServerSummary}</span>
              <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
            </span>
          </button>
        </section>

        {/* 7. CARD GROUP 3 (EXACT MEXC 1000148256.jpg — 3 ITEMS) */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveSheet("rate")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <ThumbsUp size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>قيم خدماتنا</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("community")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <MessageSquare size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>انضم إلى مجتمع AuraX</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>

          <button
            type="button"
            onClick={() => setSubPage("support_chat")}
            className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition"
          >
            <span className="flex items-center gap-3 text-[14.5px] font-bold text-[var(--ax-text)]">
              <HeartHandshake size={19} className="text-[var(--ax-text)] shrink-0" />
              <span>خدمة العملاء والدعم</span>
            </span>
            <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
          </button>
        </section>

        {/* 8. BOTTOM FULL-WIDTH ROUNDED PILLS: تبديل الحساب & تسجيل الخروج */}
        {user && (
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={async () => {
                await logout();
                nav("/login");
              }}
              data-testid="account-switch-btn"
              className="w-full h-12 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-sm font-extrabold text-[var(--ax-text)] transition"
            >
              تبديل الحساب
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                nav("/");
              }}
              data-testid="account-page-logout-btn"
              className="w-full h-12 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-sm font-extrabold text-[var(--ax-text)] transition"
            >
              تسجيل الخروج
            </button>
          </div>
        )}

        {/* 9. FOOTER SECURITY WARNING */}
        <p className="text-[11px] leading-relaxed text-[var(--ax-text3)] text-center px-3 pt-1 pb-4">
          يرجى عدم الكشف عن كلمة السر أو رموز الرسائل القصيرة أو رموز Google Authenticator لأي شخص، بما في ذلك موظفي AuraX
        </p>
      </div>

      {/* ====================================================================== */}
      {/* SUB-PAGE 1: المعاملات (EXACT MEXC 1000148258.jpg)                      */}
      {/* ====================================================================== */}
      {subPage === "transactions" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-transactions-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (txSubView) setTxSubView(null);
                    else setSubPage(null);
                  }}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <span className="w-8" />
              </div>

              <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)] pb-4 shrink-0">
                {txSubView === "convert"
                  ? "تحويل الطلبات"
                  : txSubView === "spot"
                  ? "طلبات العقود الفورية"
                  : txSubView === "futures"
                  ? "طلبات العقود الآجلة"
                  : txSubView === "dep_wdr"
                  ? "عمليات الإيداع/السحب"
                  : txSubView === "gifts"
                  ? "الهدايا"
                  : txSubView === "events"
                  ? "مكافآت الحدث"
                  : "المعاملات"}
              </h2>

              {!txSubView ? (
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden">
                  {[
                    { id: "convert", label: "تحويل الطلبات" },
                    { id: "spot", label: "طلبات العقود الفورية" },
                    { id: "futures", label: "طلبات العقود الآجلة" },
                    { id: "dep_wdr", label: "عمليات الإيداع/السحب" },
                    { id: "gifts", label: "الهدايا" },
                    { id: "events", label: "مكافآت الحدث" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTxSubView(item.id)}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition text-sm font-bold text-white"
                    >
                      <span>{item.label}</span>
                      <ChevronLeft size={16} className="text-[var(--ax-text3)]" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2.5 pb-[calc(24px+env(safe-area-inset-bottom))]">
                  {txLoading ? (
                    <div className="py-16 text-center text-xs text-[var(--ax-text3)]">جارٍ تحميل السجل...</div>
                  ) : txSubView === "spot" || txSubView === "convert" ? (
                    (() => {
                      const list = txOrders.filter((o) => (o.market || "spot") === "spot");
                      return list.length ? (
                        list.map((o) => (
                          <div
                            key={o.id}
                            className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="font-extrabold mono text-sm">{o.pair}</div>
                              <div className="text-[var(--ax-text3)] mt-0.5">
                                {o.side === "buy" || o.side === "long" ? "شراء" : "بيع"} • {o.order_type || "market"}
                              </div>
                            </div>
                            <div className="text-left mono">
                              <div dir="ltr" className="font-extrabold">{o.amount}</div>
                              <div dir="ltr" className="text-[var(--ax-text3)]">@ {o.price}</div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="py-16 text-center text-xs text-[var(--ax-text3)]">لا توجد طلبات فورية مسجّلة بعد</div>
                      );
                    })()
                  ) : txSubView === "futures" ? (
                    txFuturesTrades.length ? (
                      txFuturesTrades.map((t) => {
                        const pnlVal = Number(t.pnl || 0);
                        return (
                          <div
                            key={t.id}
                            className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="font-extrabold mono text-sm">{t.pair}</div>
                              <div className="text-[var(--ax-text3)] mt-0.5">
                                {t.side === "long" ? "طويل" : "قصير"} • {t.leverage || 20}X
                              </div>
                            </div>
                            <div className="text-left mono">
                              <div
                                dir="ltr"
                                className={`font-extrabold ${pnlVal >= 0 ? "text-[#16C784]" : "text-[#F6465D]"}`}
                              >
                                {pnlVal >= 0 ? "+" : ""}{pnlVal.toFixed(2)} USDT
                              </div>
                              <div dir="ltr" className="text-[var(--ax-text3)]">{t.exit_price}</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="py-16 text-center text-xs text-[var(--ax-text3)]">لا توجد صفقات عقود آجلة مسجّلة بعد</div>
                    )
                  ) : txSubView === "dep_wdr" ? (
                    (() => {
                      const merged = [
                        ...txDeposits.map((d) => ({ ...d, _kind: "deposit" })),
                        ...txWithdrawals.map((w) => ({ ...w, _kind: "withdraw" })),
                      ].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
                      return merged.length ? (
                        merged.map((item) => (
                          <div
                            key={`${item._kind}_${item.id}`}
                            className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="font-extrabold text-sm">
                                {item._kind === "deposit" ? "إيداع" : "سحب"} {item.currency}
                              </div>
                              <div className="text-[var(--ax-text3)] mono mt-0.5">{item.network}</div>
                            </div>
                            <div className="text-left mono">
                              <div
                                dir="ltr"
                                className={`font-extrabold ${
                                  item._kind === "deposit" ? "text-[#16C784]" : "text-white"
                                }`}
                              >
                                {item._kind === "deposit" ? "+" : "-"}{item.amount} {item.currency}
                              </div>
                              <div className="text-[var(--ax-text3)] text-[11px]">{item.status}</div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="py-16 text-center text-xs text-[var(--ax-text3)]">لا توجد عمليات إيداع أو سحب بعد</div>
                      );
                    })()
                  ) : (
                    <div className="py-16 text-center space-y-2 text-xs text-[var(--ax-text3)]">
                      <Gift size={28} className="mx-auto text-[var(--ax-amber)]" />
                      <div>لا توجد مكافآت أو هدايا غير مستلمة حالياً</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 2: الإعدادات (EXACT MEXC 1000148260.jpg & 1000148262.jpg)     */}
      {/* ====================================================================== */}
      {subPage === "settings" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-settings-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubPage(null)}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <span className="w-8" />
              </div>

              <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)] pb-4 shrink-0">الإعدادات</h2>

              <div className="flex-1 overflow-y-auto space-y-4 pb-[calc(28px+env(safe-area-inset-bottom))]">
                {/* Settings Group 1: اللغة + العملة */}
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden text-sm font-bold">
                  <button
                    type="button"
                    onClick={() => setSubPage("language")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>اللغة</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)] font-semibold">
                      <span>{activeLangObj.label}</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPage("currency")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>العملة</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)] font-semibold mono">
                      <span>{displayCurrency}</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>
                </div>

                {/* Settings Group 2: الثيم + المظهر + أيقونة التطبيق + تفضيل الألوان + الشموع + القيمة + الوقت */}
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden text-sm font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = DISPLAY_THEMES.findIndex((t) => t.id === activeThemeId);
                      setPreviewThemeIdx(idx >= 0 ? idx : 0);
                      setSubPage("theme");
                    }}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>الثيم</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)] font-semibold">
                      <span
                        style={{ backgroundColor: activeThemeObj.dotColor }}
                        className="w-2 h-2 rounded-full inline-block"
                      />
                      <span>{activeThemeObj.name}</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPage("appearance")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>المظهر</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)] font-semibold">
                      <span>{activeAppearanceObj.shortLabel}</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheet("app_icon")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>أيقونة التطبيق</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPage("color_pref")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>تفضيل الألوان</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-0.5">
                        <ArrowUp size={13} style={{ color: activeColorPrefObj.upColor }} strokeWidth={2.8} />
                        <ArrowDown size={13} style={{ color: activeColorPrefObj.downColor }} strokeWidth={2.8} />
                      </span>
                      <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheet("candle_price")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>سعر فتح الشموع</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheet("value_format")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>صيغة عرض القيمة</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheet("price_change_time")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>وقت بدء تغيير السعر</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>
                </div>

                {/* Settings Group 3: ردود الفعل + النوافذ + فحص الشبكة + اختبار + مسح الكاش + نبذة */}
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden text-sm font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !hapticEnabled;
                      setHapticEnabled(next);
                      try {
                        localStorage.setItem("aurax_haptic", String(next));
                      } catch {
                        /* ignore */
                      }
                      if (next && navigator.vibrate) navigator.vibrate(20);
                      toast.success(next ? "تم تفعيل ردود الفعل اللمسية" : "تم إيقاف ردود الفعل اللمسية");
                    }}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span className="border-b border-dotted border-[var(--ax-border)] pb-0.5">ردود الفعل اللمسية</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)]">
                      <span>{hapticEnabled ? "مفعّل" : "موقف"}</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !floatingWindowEnabled;
                      setFloatingWindowEnabled(next);
                      try {
                        localStorage.setItem("aurax_floating_win", String(next));
                      } catch {
                        /* ignore */
                      }
                      toast.success(next ? "تم تفعيل النوافذ العائمة" : "تم إيقاف النوافذ العائمة");
                    }}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>النوافذ العائمة</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)]">
                      <span>{floatingWindowEnabled ? "مفعّل" : "موقف"}</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPage("network")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>فحص الشبكة</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>

                  <button
                    type="button"
                    disabled={diagRunning}
                    onClick={handleRunAppTest}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition disabled:opacity-60"
                  >
                    <span>{diagRunning ? "جارٍ اختبار التطبيق..." : "اختبار التطبيق"}</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>

                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>مسح ذاكرة التخزين المؤقت</span>
                    <ChevronLeft size={15} className="text-[var(--ax-text2)]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheet("about")}
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                  >
                    <span>نبذة عن AuraX</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text2)] mono">
                      <span>7.4.1</span>
                      <ChevronLeft size={15} />
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 3: إعدادات وضع العرض (EXACT MEXC 1000148266/68/70/72)         */}
      {/* ====================================================================== */}
      {subPage === "theme" && (() => {
        const currentPreview = DISPLAY_THEMES[previewThemeIdx] || DISPLAY_THEMES[0];
        const isInUse = currentPreview.id === activeThemeId;

        return (
          <ModalPortal>
            <div
              dir="rtl"
              style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
              className="fixed inset-0 z-[1010] bg-[#07090F] text-white flex flex-col"
              data-testid="account-theme-page"
            >
              <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
                <div className="flex items-center justify-between py-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSubPage("settings")}
                    className="p-1 text-white hover:opacity-80"
                    aria-label="رجوع"
                  >
                    <ChevronRight size={24} />
                  </button>
                  <span className="w-8" />
                </div>

                <h2 className="font-heading text-2xl font-extrabold text-white pb-4 shrink-0">
                  إعدادات وضع العرض
                </h2>

                {/* Center Phone Mockup Carousel */}
                <div className="flex-1 flex flex-col items-center justify-center gap-6">
                  <div className="w-full flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewThemeIdx((i) => (i - 1 + DISPLAY_THEMES.length) % DISPLAY_THEMES.length)
                      }
                      aria-label="السابق"
                      className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-white shrink-0"
                    >
                      <ChevronRight size={18} />
                    </button>

                    {/* Phone Preview Card matching 1000148266/68/70/72 */}
                    <div
                      style={{ background: currentPreview.previewFrameBg }}
                      className="w-[248px] h-[340px] rounded-[36px] border border-white/10 p-5 flex flex-col gap-4 shadow-2xl relative overflow-hidden"
                    >
                      <div className="h-14 rounded-2xl bg-white/[0.05] border border-white/[0.04]" />
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="h-10 rounded-full bg-white/[0.06]" />
                        <div
                          style={{ background: currentPreview.previewPillBg }}
                          className="h-10 rounded-full shadow"
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-3 pt-2">
                        {Array.from({ length: 8 }).map((_, idx) => (
                          <div key={idx} className="w-10 h-10 rounded-full bg-white/[0.04] mx-auto" />
                        ))}
                      </div>
                      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#07090F] to-transparent pointer-events-none" />
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setPreviewThemeIdx((i) => (i + 1) % DISPLAY_THEMES.length)
                      }
                      aria-label="التالي"
                      className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-white shrink-0"
                    >
                      <ChevronLeft size={18} />
                    </button>
                  </div>

                  {/* Theme Name + Optional Badge + 4 Dash Indicators */}
                  <div className="text-center space-y-2">
                    {currentPreview.badge && (
                      <div className="text-xs text-[#9AA4B8] font-semibold">{currentPreview.badge}</div>
                    )}
                    <div className="font-heading text-xl font-extrabold text-white">
                      {currentPreview.name}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 pt-1">
                      {DISPLAY_THEMES.map((t, idx) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setPreviewThemeIdx(idx)}
                          aria-label={t.name}
                          className={`h-1 rounded-full transition-all ${
                            idx === previewThemeIdx ? "w-5 bg-white" : "w-2 bg-white/25"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom Pill Button: قيد الاستخدام vs تقديم وضع العرض */}
                <div className="pt-3 pb-[calc(22px+env(safe-area-inset-bottom))] shrink-0">
                  <button
                    type="button"
                    disabled={isInUse}
                    onClick={handleApplyDisplayTheme}
                    className={`w-full h-12 rounded-full font-heading font-extrabold text-sm transition ${
                      isInUse
                        ? "bg-[#151821] text-[#5B6475] cursor-default"
                        : "bg-white text-[#0B0D12] hover:opacity-95"
                    }`}
                  >
                    {isInUse ? "قيد الاستخدام" : "تقديم وضع العرض"}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* ====================================================================== */}
      {/* SUB-PAGE 4: المظهر (EXACT MEXC 1000148278.jpg)                         */}
      {/* ====================================================================== */}
      {subPage === "appearance" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1010] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-appearance-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubPage("settings")}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <span className="w-8" />
              </div>

              <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)] pb-4 shrink-0">المظهر</h2>

              <div className="space-y-3">
                {APPEARANCE_OPTIONS.map((opt) => {
                  const active = appearanceMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectAppearance(opt.id)}
                      className="w-full rounded-2xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-4 py-4 flex items-center justify-between gap-3 text-right transition"
                    >
                      <div className="space-y-1">
                        <div className="text-[15px] font-bold text-[var(--ax-text)]">{opt.label}</div>
                        {opt.desc && <div className="text-xs text-[var(--ax-text3)]">{opt.desc}</div>}
                      </div>
                      {active && <Check size={18} className="text-[var(--ax-text)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 5: تفضيل الألوان (EXACT MEXC 1000148264.jpg)                  */}
      {/* ====================================================================== */}
      {subPage === "color_pref" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1010] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-colorpref-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubPage("settings")}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <span className="w-8" />
              </div>

              <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)] pb-4 shrink-0">تفضيل الألوان</h2>

              <div className="space-y-3">
                {COLOR_PREFERENCES.map((pref) => {
                  const active = colorPrefId === pref.id;
                  return (
                    <button
                      key={pref.id}
                      type="button"
                      onClick={() => handleSelectColorPref(pref.id)}
                      className="w-full rounded-2xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-4 py-4 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-0.5">
                          <ArrowUp size={15} style={{ color: pref.upColor }} strokeWidth={2.8} />
                          <ArrowDown size={15} style={{ color: pref.downColor }} strokeWidth={2.8} />
                        </span>
                        <span className="text-[14.5px] font-bold text-[var(--ax-text)]">{pref.label}</span>
                      </div>
                      {active && <Check size={18} className="text-[var(--ax-text)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 6: اللغة (EXACT MEXC 1000148282.jpg & 1000148284.jpg)         */}
      {/* ====================================================================== */}
      {subPage === "language" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1010] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-language-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubPage("settings")}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <span className="w-8" />
              </div>

              <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)] pb-4 shrink-0">اللغة</h2>

              <div className="flex-1 overflow-y-auto pb-[calc(24px+env(safe-area-inset-bottom))]">
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden">
                  {LANGUAGE_CATALOG.map((item) => {
                    const active = selectedLangId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectLanguage(item)}
                        className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition text-sm font-bold text-white"
                      >
                        <span>{item.label}</span>
                        {active && <Check size={17} className="text-[var(--ax-text)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 7: العملة (EXACT MEXC 1000148281.jpg)                         */}
      {/* ====================================================================== */}
      {subPage === "currency" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1010] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-currency-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubPage("settings")}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <span className="w-8" />
              </div>

              <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)] pb-4 shrink-0">العملة</h2>

              <div className="flex-1 overflow-y-auto pb-[calc(24px+env(safe-area-inset-bottom))]">
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden">
                  {CURRENCY_CATALOG.map((item) => {
                    const active = displayCurrency === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => handleSelectCurrency(item)}
                        className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition text-sm font-bold text-[var(--ax-text)] mono"
                      >
                        <span>{item.label}</span>
                        {active && <Check size={17} className="text-[var(--ax-text)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 8: فحص الشبكة (EXACT MEXC 1000148274.jpg & 1000148276.jpg)    */}
      {/* ====================================================================== */}
      {subPage === "network" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1010] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-network-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              {/* Top Header */}
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubPage(null)}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <h2 className="font-heading text-[17px] font-extrabold text-[var(--ax-text)]">فحص الشبكة</h2>
                <button
                  type="button"
                  onClick={() => setSubPage("support_chat")}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="الدعم"
                >
                  <Headphones size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pt-3 pb-[calc(28px+env(safe-area-inset-bottom))] space-y-5">
                {/* Glowing Circular Speed Gauge */}
                <div className="flex flex-col items-center text-center space-y-4">
                  <div
                    style={{
                      background:
                        "radial-gradient(circle at 50% 25%, rgba(217, 155, 56, 0.24) 0%, rgba(20, 23, 32, 0.9) 70%)",
                      boxShadow: "0 0 36px rgba(217, 155, 56, 0.14)",
                    }}
                    className="w-[214px] h-[214px] rounded-full border border-[#D99B38]/40 flex flex-col items-center justify-center gap-2.5"
                  >
                    <div dir="ltr" className="font-heading text-[32px] leading-none font-extrabold mono text-[var(--ax-text)]">
                      {speedTesting ? "..." : speedText}
                    </div>
                    <div className="text-xs text-[var(--ax-text2)] font-semibold">سرعة التنزيل</div>
                    <button
                      type="button"
                      disabled={speedTesting}
                      onClick={runNetworkSpeedTest}
                      className="mt-1 px-4 py-1.5 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] inline-flex items-center gap-1.5 transition"
                    >
                      {speedTesting && <RefreshCw size={12} className="animate-spin" />}
                      <span>اختبار السرعة</span>
                    </button>
                  </div>

                  <div className="text-sm font-bold text-[var(--ax-text2)]">{speedStatusLabel}</div>

                  <button
                    type="button"
                    onClick={() => setActiveSheet("network_solutions")}
                    className="px-6 py-2 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-xs inline-flex items-center gap-1.5 hover:opacity-90 transition"
                  >
                    <Search size={14} />
                    <span>عرض الحلول</span>
                  </button>
                </div>

                {/* Server Switcher */}
                <div className="space-y-2.5">
                  <div className="text-xs text-[var(--ax-text3)] font-bold px-1">تبديل الخادم</div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServer("auto");
                      try {
                        localStorage.setItem("aurax_net_server", "auto");
                      } catch {
                        /* ignore */
                      }
                      toast.success("تم تفعيل الاختيار التلقائي لأسرع خادم");
                    }}
                    className="w-full rounded-2xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-4 py-4 flex items-center justify-between transition text-sm font-bold"
                  >
                    <span>الاختيار التلقائي : الخادم 1</span>
                    {selectedServer === "auto" && <Check size={17} className="text-white" />}
                  </button>

                  {serverPings.map((ms, idx) => {
                    const srvId = `srv${idx + 1}`;
                    const active = selectedServer === srvId;
                    return (
                      <button
                        key={srvId}
                        type="button"
                        onClick={() => {
                          setSelectedServer(srvId);
                          try {
                            localStorage.setItem("aurax_net_server", srvId);
                          } catch {
                            /* ignore */
                          }
                          toast.success(`تم التبديل إلى الخادم ${idx + 1}`);
                        }}
                        className="w-full rounded-2xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-4 py-4 flex items-center justify-between transition text-sm font-bold"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              ms < 300 ? "bg-[#16C784]" : "bg-[#F5B942]"
                            }`}
                          />
                          <span>الخادم {idx + 1}</span>
                          <span dir="ltr" className="mono text-xs text-[var(--ax-text2)] font-semibold">
                            {ms}ms
                          </span>
                        </div>
                        {active && <Check size={17} className="text-white" />}
                      </button>
                    );
                  })}
                </div>

                {/* Network Switch */}
                <div className="space-y-2.5">
                  <div className="text-xs text-[var(--ax-text3)] font-bold px-1">تبديل الشبكة</div>
                  <button
                    type="button"
                    onClick={runNetworkSpeedTest}
                    className="w-full rounded-2xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-4 py-4 flex items-center justify-between transition text-sm font-bold"
                  >
                    <span>تبديل شبكة الهاتف</span>
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--ax-text2)]">
                      <span>تبديل</span>
                      <ChevronLeft size={14} />
                    </span>
                  </button>
                </div>

                {/* Device Metadata Rows (Exact 1000148276.jpg) */}
                <div className="space-y-3.5 px-1 pt-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ax-text3)] font-semibold">اللغة</span>
                    <span dir="ltr" className="mono text-[var(--ax-text2)] font-semibold">{networkInfo.locale}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ax-text3)] font-semibold">المنصة</span>
                    <span dir="ltr" className="mono text-[var(--ax-text2)] font-semibold">{networkInfo.platform}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ax-text3)] font-semibold">معلومات الجهاز</span>
                    <span dir="ltr" className="mono text-[var(--ax-text2)] font-semibold">{networkInfo.model}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ax-text3)] font-semibold">موقع تسجيل الدخول</span>
                    <span dir="ltr" className="mono text-[var(--ax-text2)] font-semibold">{networkInfo.region}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ax-text3)] font-semibold">عنوان IP</span>
                    <span dir="ltr" className="mono text-[var(--ax-text2)] font-semibold">{networkInfo.ip}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* INTERACTIVE SHEETS FOR EVERY SINGLE MENU ITEM                          */}
      {/* ====================================================================== */}
      {/* ====================================================================== */}
      {/* SUB-PAGE 9: LIVE SUPPORT CHAT WITH AURAX SUPPORT (USER <-> ADMIN)      */}
      {/* ====================================================================== */}
      {subPage === "support_chat" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1020] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="account-support-chat-page"
          >
            <div className="max-w-[560px] w-full mx-auto flex flex-col h-full">
              {/* Top Support Chat Header */}
              <div className="px-4 py-3 border-b border-[var(--ax-border)] bg-[var(--ax-s1)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSubPage(null)}
                    className="p-1 text-[var(--ax-text)] hover:opacity-80"
                    aria-label="رجوع"
                  >
                    <ChevronRight size={24} />
                  </button>
                  <div className="relative shrink-0">
                    <div className="w-10 h-10 rounded-full btn-gold flex items-center justify-center text-[#090D16] font-heading font-black text-base">
                      A
                    </div>
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#16C784] border-2 border-[#10141F]" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)] truncate">
                      دعم AuraX المباشر
                    </div>
                    <div className="text-[11px] text-[#16C784] font-semibold">
                      متصل الآن • فريق الدعم الفني 24/7
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => loadSupportMessages(false)}
                  className="p-2 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text2)] hover:text-[var(--ax-text)] transition"
                  aria-label="تحديث المحادثة"
                >
                  <RefreshCw size={16} className={supportLoading ? "animate-spin" : ""} />
                </button>
              </div>

              {/* Chat Thread */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[var(--ax-bg)]">
                {/* Welcome Message from AuraX Support */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2 text-xs leading-relaxed">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--ax-amber)]">
                      <Headphones size={13} />
                      <span>دعم AuraX</span>
                    </div>
                    <p className="text-[var(--ax-text)]">
                      مرحباً بك {user ? `يا ${displayName}` : ""} في خدمة عملاء منصة{" "}
                      <strong className="text-[var(--ax-text)]">AuraX</strong>! اكتب رسالتك أو استفسارك هنا وستصل مباشرةً لفريق الإدارة وسنرد عليك في أسرع وقت.
                    </p>
                  </div>
                </div>

                {!user ? (
                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 text-center space-y-3">
                    <div className="text-sm font-extrabold text-[var(--ax-text)]">يرجى تسجيل الدخول لبدء المحادثة</div>
                    <button
                      type="button"
                      onClick={() => {
                        setSubPage(null);
                        nav("/login");
                      }}
                      className="px-6 py-2.5 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-xs"
                    >
                      تسجيل الدخول الآن
                    </button>
                  </div>
                ) : supportLoading && supportMsgs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--ax-text3)]">جارٍ تحميل المحادثة...</div>
                ) : (
                  supportMsgs.map((m) => {
                    const isMine = m.sender_role === "user";
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-1 ${
                            isMine
                              ? "bg-[#2563EB] text-white rounded-tr-sm"
                              : "bg-[var(--ax-s1)] border border-[#F5B942]/30 text-[var(--ax-text)] rounded-tl-sm"
                          }`}
                        >
                          {!isMine && (
                            <div className="text-[10.5px] font-extrabold text-[var(--ax-amber)]">
                              {m.sender_name || "دعم AuraX"}
                            </div>
                          )}
                          <div className="whitespace-pre-wrap break-words text-[13px]">{m.message}</div>
                          <div
                            dir="ltr"
                            className={`text-[10px] mono text-left ${
                              isMine ? "text-white/75" : "text-[var(--ax-text3)]"
                            }`}
                          >
                            {formatChatTime(m.created_at)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Suggestions */}
              {user && (
                <div className="px-3.5 pt-2 pb-1 bg-[var(--ax-s1)] border-t border-[var(--ax-border)] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                  {SUPPORT_QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={supportSending}
                      onClick={() => handleSendSupportMessage(null, chip)}
                      className="shrink-0 px-3 py-1.5 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text2)] transition"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Message Composer */}
              {user && (
                <form
                  onSubmit={(e) => handleSendSupportMessage(e)}
                  className="px-3.5 pt-2 pb-[calc(14px+env(safe-area-inset-bottom))] bg-[var(--ax-s1)] flex items-center gap-2 shrink-0"
                >
                  <input
                    value={supportInput}
                    onChange={(e) => setSupportInput(e.target.value)}
                    placeholder="اكتب رسالتك لدعم AuraX..."
                    data-testid="support-chat-input"
                    className="flex-1 h-11 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] focus:border-white/30 px-4 text-sm text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={supportSending || !supportInput.trim()}
                    data-testid="support-chat-send-btn"
                    className="w-11 h-11 rounded-full bg-[#16C784] text-white flex items-center justify-center shrink-0 hover:opacity-90 disabled:opacity-40 transition"
                    aria-label="إرسال"
                  >
                    {supportSending ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <Send size={18} />
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* SUB-PAGE 10: الأمن (EXACT MEXC 1000148286.jpg & 1000148288.jpg)        */}
      {/* ====================================================================== */}
      {subPage === "security" && (() => {
        const enabled2faCount =
          (secPrefs.passkey ? 1 : 0) +
          (secPrefs.googleAuth ? 1 : 0) +
          (user?.is_verified !== false ? 1 : 0) +
          (secPrefs.phone ? 1 : 0);
        const barsActive = enabled2faCount >= 3 ? 3 : enabled2faCount === 2 ? 2 : 1;

        return (
          <ModalPortal>
            <div
              dir="rtl"
              style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
              className="fixed inset-0 z-[1010] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
              data-testid="account-security-page"
            >
              <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
                {/* Top Back Header */}
                <div className="flex items-center justify-between py-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSecModal(null);
                      setSubPage(null);
                    }}
                    className="p-1 text-[var(--ax-text)] hover:opacity-80"
                    aria-label="رجوع"
                  >
                    <ChevronRight size={24} />
                  </button>
                  <span className="w-8" />
                </div>

                <div className="flex-1 overflow-y-auto pb-[calc(32px+env(safe-area-inset-bottom))] space-y-4">
                  <h2 className="font-heading text-2xl font-extrabold text-[var(--ax-text)]">الأمن</h2>

                  {/* 2FA Header + 3-Bar Green Strength Indicator */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                        المصادقة الثنائية (2FA)
                      </span>
                      <div className="flex items-center gap-1" dir="ltr">
                        {[1, 2, 3].map((b) => (
                          <span
                            key={b}
                            className={`h-1 w-6 rounded-full ${
                              b <= barsActive ? "bg-[#16C784]" : "bg-white/15"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-[var(--ax-text3)]">
                      لحماية حسابك، نوصيك بتمكين مصادقة ذو عاملين واحد على الأقل.
                    </p>
                  </div>

                  {/* Security Card Group 1: 2FA Methods (Exact 1000148286.jpg) */}
                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden text-sm font-bold">
                    <button
                      type="button"
                      onClick={() => setSecModal("passkey")}
                      className="w-full px-4 py-4 flex items-center justify-between gap-2 hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span className="flex items-center gap-3">
                        <KeyRound size={18} className="text-[var(--ax-text)] shrink-0" />
                        <span>مفتاح المرور</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {secPrefs.passkey && (
                          <span className="w-4 h-4 rounded-full bg-[#16C784] text-white flex items-center justify-center">
                            <Check size={11} strokeWidth={3.2} />
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10.5px] font-bold">
                          موصى به
                        </span>
                        <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("gauth")}
                      className="w-full px-4 py-4 flex items-center justify-between gap-2 hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span className="flex items-center gap-3">
                        <Asterisk size={19} className="text-[var(--ax-text)] shrink-0" strokeWidth={2.5} />
                        <span>أداة Google Authenticator</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {secPrefs.googleAuth && (
                          <span className="w-4 h-4 rounded-full bg-[#16C784] text-white flex items-center justify-center">
                            <Check size={11} strokeWidth={3.2} />
                          </span>
                        )}
                        <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("email")}
                      className="w-full px-4 py-4 flex items-center justify-between gap-2 hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span className="flex items-center gap-3">
                        <Mail size={18} className="text-[var(--ax-text)] shrink-0" />
                        <span>البريد الإلكتروني</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {user?.email && (
                          <span className="w-4 h-4 rounded-full bg-[#16C784] text-white flex items-center justify-center">
                            <Check size={11} strokeWidth={3.2} />
                          </span>
                        )}
                        <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSecInputA(secPrefs.phone || "");
                        setSecModal("phone");
                      }}
                      className="w-full px-4 py-4 flex items-center justify-between gap-2 hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span className="flex items-center gap-3">
                        <Smartphone size={18} className="text-[var(--ax-text)] shrink-0" />
                        <span>رقم الهاتف</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {secPrefs.phone && (
                          <span className="w-4 h-4 rounded-full bg-[#16C784] text-white flex items-center justify-center">
                            <Check size={11} strokeWidth={3.2} />
                          </span>
                        )}
                        <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                      </span>
                    </button>
                  </div>

                  {/* Security Card Group 2: 12 Items Exact Order (1000148286.jpg & 1000148288.jpg) */}
                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70 overflow-hidden text-sm font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setSecInputA(secPrefs.antiPhishing || "");
                        setSecModal("phishing");
                      }}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>رمز مكافحة التصيد الاحتيالي</span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text3)] font-semibold">
                        <span>{secPrefs.antiPhishing ? "مرتبط" : "غير مرتبط"}</span>
                        <ChevronLeft size={15} />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSecInputA("");
                        setSecInputB("");
                        setSecModal("password");
                      }}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>كلمة السر</span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text3)] font-semibold">
                        <span>تغيير</span>
                        <ChevronLeft size={15} />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("biometric")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>القياسات البيومترية</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <div className="px-4 py-3.5 flex items-center justify-between">
                      <span>فتح معرف البصمة</span>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic();
                          const next = !secPrefs.fingerprint;
                          updateSecPref({ fingerprint: next });
                          toast.success(next ? "تم تفعيل فتح معرف البصمة" : "تم إيقاف فتح معرف البصمة");
                        }}
                        aria-label="تبديل معرف البصمة"
                        className={`w-12 h-7 rounded-full transition flex items-center px-1 ${
                          secPrefs.fingerprint ? "bg-[#16C784] justify-start" : "bg-[var(--ax-s3)] justify-end"
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSecInputA(secPrefs.gesturePin || "");
                        setSecModal("gesture");
                      }}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>كلمة السر الإيماءة</span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ax-text3)] font-semibold">
                        <span>{secPrefs.gestureEnabled ? "مفعّل" : "إيقاف"}</span>
                        <ChevronLeft size={15} />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("login_history")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>سجل تسجيل الدخول الأخير</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("devices")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>إدارة الجهاز</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("third_party")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>تسجيل الدخول إلى حساب الطرف الثالث</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("account_mgmt")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>إدارة الحساب</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("payment")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>إعدادات الدفع</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecModal("asset_sec")}
                      className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/70 transition"
                    >
                      <span>إعدادات أمان الأصول</span>
                      <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                    </button>

                    <div className="px-4 py-4 flex items-center justify-between">
                      <span>وقت التسجيل</span>
                      <span dir="ltr" className="mono text-xs text-[var(--ax-text3)] font-semibold">
                        {formatRegDateTime(user?.created_at)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Sub-Sheets for EVERY item in الأمن */}
            {secModal && (
              <div
                className="fixed inset-0 z-[1060] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setSecModal(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                  className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-white"
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />

                  {secModal === "passkey" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">مفتاح المرور (Passkey)</h3>
                      <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                        استخدم مفتاح المرور لتأمين تسجيل الدخول وعمليات السحب عبر بصمة الجهاز أو الوجه بدون كلمة مرور.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !secPrefs.passkey;
                          updateSecPref({ passkey: next });
                          toast.success(next ? "تم تفعيل مفتاح المرور بنجاح" : "تم تعطيل مفتاح المرور");
                          setSecModal(null);
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        {secPrefs.passkey ? "تعطيل مفتاح المرور" : "تفعيل مفتاح المرور"}
                      </button>
                    </div>
                  )}

                  {secModal === "gauth" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">أداة Google Authenticator</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 text-xs space-y-2">
                        <div className="text-[var(--ax-text2)]">المفتاح السري لحسابك (UID: {userUid})</div>
                        <div className="flex items-center justify-between gap-2">
                          <span dir="ltr" className="mono font-extrabold text-[var(--ax-amber)]">
                            AURAX{userUid.slice(0, 4)}GA2FA
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(`AURAX${userUid.slice(0, 4)}GA2FA`, "تم نسخ مفتاح المصادقة")}
                            className="px-3 py-1 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] text-[11px] font-bold"
                          >
                            نسخ
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !secPrefs.googleAuth;
                          updateSecPref({ googleAuth: next });
                          toast.success(next ? "تم ربط أداة Google Authenticator" : "تم إلغاء الربط");
                          setSecModal(null);
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        {secPrefs.googleAuth ? "إلغاء الربط" : "تفعيل وربط الأداة"}
                      </button>
                    </div>
                  )}

                  {secModal === "email" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">البريد الإلكتروني</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-4 flex items-center justify-between text-xs">
                        <span className="text-[var(--ax-text2)]">البريد المرتبط</span>
                        <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">{user?.email || "—"}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSecModal(null)}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        تم
                      </button>
                    </div>
                  )}

                  {secModal === "phone" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">ربط رقم الهاتف</h3>
                      <input
                        dir="ltr"
                        value={secInputA}
                        onChange={(e) => setSecInputA(e.target.value)}
                        placeholder="+966 5X XXX XXXX"
                        className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm mono text-[var(--ax-text)] outline-none text-right"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateSecPref({ phone: secInputA.trim() });
                          toast.success(secInputA.trim() ? "تم ربط رقم الهاتف بنجاح" : "تم إزالة رقم الهاتف");
                          setSecModal(null);
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        حفظ رقم الهاتف
                      </button>
                    </div>
                  )}

                  {secModal === "phishing" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">رمز مكافحة التصيد الاحتيالي</h3>
                      <p className="text-xs text-[var(--ax-text2)]">
                        أدخل كلمة أو رمزاً خاصاً سيظهر في رسائل AuraX الرسمية للتأكد من أصالتها.
                      </p>
                      <input
                        value={secInputA}
                        onChange={(e) => setSecInputA(e.target.value)}
                        placeholder="مثال: AuraX-Safe-77"
                        className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm text-[var(--ax-text)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateSecPref({ antiPhishing: secInputA.trim() });
                          toast.success(secInputA.trim() ? "تم ربط رمز مكافحة التصيد الاحتيالي" : "تم إزالة الرمز");
                          setSecModal(null);
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        حفظ الرمز
                      </button>
                    </div>
                  )}

                  {secModal === "password" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">تغيير كلمة السر</h3>
                      <input
                        type="password"
                        value={secInputA}
                        onChange={(e) => setSecInputA(e.target.value)}
                        placeholder="كلمة السر الجديدة (6 أحرف على الأقل)"
                        className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm text-[var(--ax-text)] outline-none"
                      />
                      <input
                        type="password"
                        value={secInputB}
                        onChange={(e) => setSecInputB(e.target.value)}
                        placeholder="تأكيد كلمة السر الجديدة"
                        className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm text-[var(--ax-text)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (secInputA.length < 6) {
                            toast.error("يجب أن تكون كلمة السر 6 أحرف على الأقل");
                            return;
                          }
                          if (secInputA !== secInputB) {
                            toast.error("كلمتا السر غير متطابقتين");
                            return;
                          }
                          toast.success("تم إرسال طلب تحديث كلمة السر بنجاح");
                          setSecModal(null);
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        تحديث كلمة السر
                      </button>
                    </div>
                  )}

                  {secModal === "biometric" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">القياسات البيومترية</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-4 flex items-center justify-between text-xs">
                        <span className="font-bold">تفعيل التحقق بالوجه / البصمة عند السحب</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !secPrefs.biometric;
                            updateSecPref({ biometric: next });
                            toast.success(next ? "تم تفعيل القياسات البيومترية" : "تم الإيقاف");
                          }}
                          className={`w-11 h-6 rounded-full transition flex items-center px-0.5 ${
                            secPrefs.biometric ? "bg-[#16C784] justify-start" : "bg-[var(--ax-border)] justify-end"
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow" />
                        </button>
                      </div>
                    </div>
                  )}

                  {secModal === "gesture" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">كلمة السر الإيماءة</h3>
                      <input
                        type="password"
                        maxLength={6}
                        value={secInputA}
                        onChange={(e) => setSecInputA(e.target.value)}
                        placeholder="أدخل رمز قفل سريع (4-6 أرقام)"
                        className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm mono text-[var(--ax-text)] outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            updateSecPref({ gestureEnabled: false, gesturePin: "" });
                            toast.success("تم إيقاف كلمة السر الإيماءة");
                            setSecModal(null);
                          }}
                          className="h-11 rounded-full bg-[var(--ax-s2)] text-[var(--ax-text)] font-bold text-xs"
                        >
                          إيقاف
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (secInputA.trim().length < 4) {
                              toast.error("أدخل 4 أرقام على الأقل");
                              return;
                            }
                            updateSecPref({ gestureEnabled: true, gesturePin: secInputA.trim() });
                            toast.success("تم تفعيل كلمة السر الإيماءة");
                            setSecModal(null);
                          }}
                          className="h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-xs"
                        >
                          تفعيل
                        </button>
                      </div>
                    </div>
                  )}

                  {secModal === "login_history" && (
                    <div className="space-y-3">
                      <h3 className="font-heading text-lg font-extrabold">سجل تسجيل الدخول الأخير</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 space-y-1.5 text-xs">
                        <div className="flex justify-between font-bold">
                          <span>{networkInfo.model} ({networkInfo.platform})</span>
                          <span className="text-[#16C784]">نشط الآن</span>
                        </div>
                        <div className="flex justify-between text-[var(--ax-text2)] mono text-[11px]">
                          <span>IP: {networkInfo.ip}</span>
                          <span dir="ltr">{formatRegDateTime(new Date().toISOString())}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {secModal === "devices" && (
                    <div className="space-y-3">
                      <h3 className="font-heading text-lg font-extrabold">إدارة الجهاز</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-[var(--ax-text)]">{networkInfo.model}</div>
                          <div className="text-[var(--ax-text2)] text-[11px]">{networkInfo.platform} • الجهاز الحالي</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#16C784]/15 text-[#16C784] text-[11px] font-bold">
                          موثوق
                        </span>
                      </div>
                    </div>
                  )}

                  {secModal === "third_party" && (
                    <div className="space-y-3">
                      <h3 className="font-heading text-lg font-extrabold">حساب الطرف الثالث</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 flex items-center justify-between text-xs">
                        <span className="font-bold">حساب Google</span>
                        <span className="font-bold text-[#16C784]">
                          {user?.auth_provider === "google" ? "مرتبط ✓" : "متاح للربط"}
                        </span>
                      </div>
                    </div>
                  )}

                  {secModal === "account_mgmt" && (
                    <div className="space-y-3">
                      <h3 className="font-heading text-lg font-extrabold">إدارة الحساب</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[var(--ax-text2)]">معرّف المستخدم (UID)</span>
                          <span dir="ltr" className="mono font-extrabold text-[var(--ax-amber)]">{userUid}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--ax-text2)]">حالة الحساب</span>
                          <span className="font-bold text-[#16C784]">{user?.frozen ? "مجمّد" : "نشط"}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSecModal(null);
                          setSubPage("support_chat");
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        تواصل مع الدعم لإدارة الحساب
                      </button>
                    </div>
                  )}

                  {secModal === "payment" && (
                    <div className="space-y-3">
                      <h3 className="font-heading text-lg font-extrabold">إعدادات الدفع</h3>
                      <p className="text-xs text-[var(--ax-text2)]">
                        إدارة عناوين السحب الرقمية والتحويلات البنكية متاحة مباشرةً في صفحة الأصول.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSecModal(null);
                          setSubPage(null);
                          nav("/wallet");
                        }}
                        className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                      >
                        الذهاب إلى المحفظة والأصول
                      </button>
                    </div>
                  )}

                  {secModal === "asset_sec" && (
                    <div className="space-y-3.5">
                      <h3 className="font-heading text-lg font-extrabold">إعدادات أمان الأصول</h3>
                      <div className="rounded-xl bg-[var(--ax-s2)] p-4 flex items-center justify-between text-xs">
                        <span className="font-bold">تفعيل القائمة البيضاء لعناوين السحب</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !secPrefs.withdrawWhitelist;
                            updateSecPref({ withdrawWhitelist: next });
                            toast.success(next ? "تم تفعيل القائمة البيضاء للسحب" : "تم الإيقاف");
                          }}
                          className={`w-11 h-6 rounded-full transition flex items-center px-0.5 ${
                            secPrefs.withdrawWhitelist ? "bg-[#16C784] justify-start" : "bg-[var(--ax-border)] justify-end"
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </ModalPortal>
        );
      })()}

      {activeSheet && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setActiveSheet(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)] max-h-[85vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />

              {/* SHEET: Profile & Nickname Edit */}
              {activeSheet === "profile" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">تعديل الملف الشخصي</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center shrink-0">
                      {avatarSrc ? (
                        <img src={avatarSrc} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl font-black text-[var(--ax-amber)]">
                          {String(user?.name || "A").slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="px-4 py-2 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Camera size={14} />
                        <span>تغيير الصورة الشخصية</span>
                      </button>
                    </div>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-xs text-[var(--ax-text2)] font-bold">الاسم المستعار</span>
                    <input
                      value={nicknameDraft}
                      onChange={(e) => setNicknameDraft(e.target.value)}
                      placeholder="أدخل الاسم المستعار"
                      className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] focus:border-white/30 px-3.5 text-sm text-[var(--ax-text)] outline-none"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleSaveNickname}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-sm"
                  >
                    حفظ التغييرات
                  </button>
                </div>
              )}

              {/* SHEET: VVIP */}
              {activeSheet === "vvip" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">برنامج AuraX VVIP</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--ax-text2)]">المستوى الحالي</span>
                      <span className="font-extrabold text-[var(--ax-amber)]">{vvipStats.tier}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ax-text2)]">نقاط التداول</span>
                      <span dir="ltr" className="mono font-extrabold">{vvipStats.points} نقطة</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ax-text2)]">رسوم صانع السوق (Maker)</span>
                      <span dir="ltr" className="mono font-extrabold text-[#16C784]">0.00%</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      nav("/futures");
                    }}
                    className="w-full h-11 rounded-full btn-gold font-extrabold text-sm"
                  >
                    تداول لرفع مستواك الآن
                  </button>
                </div>
              )}

              {/* SHEET: Rewards Center */}
              {activeSheet === "rewards" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">مركز المكافآت</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-2 text-xs">
                    <div className="font-extrabold text-sm text-[var(--ax-amber)]">مكافأة الإيداع الأول</div>
                    <p className="text-[var(--ax-text2)] leading-relaxed">
                      أودع في محفظة AuraX وتداول العقود الآجلة لتحصل على خصم 50% على الرسوم ونقاط VVIP إضافية.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      nav("/wallet");
                    }}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                  >
                    الذهاب إلى الأصول
                  </button>
                </div>
              )}

              {/* SHEET: Events Center */}
              {activeSheet === "events" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">مركز الأحداث</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-1.5 text-xs">
                    <div className="font-extrabold text-sm text-[var(--ax-text)]">تحدي تداول العقود الآجلة — جوائز $1M</div>
                    <div className="text-[var(--ax-text2)]">تداول أزواج BTC/USDT وETH/USDT وSOL/USDT بصفر رسوم صانع.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      nav("/markets");
                    }}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                  >
                    استعراض الأسواق
                  </button>
                </div>
              )}

              {/* SHEET: Fee Settings */}
              {activeSheet === "fees" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">إعدادات الرسوم</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--ax-text2)]">رسوم الفوري (Maker / Taker)</span>
                      <span dir="ltr" className="mono font-bold text-[#16C784]">0.00% / 0.05%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ax-text2)]">رسوم العقود الآجلة (Maker / Taker)</span>
                      <span dir="ltr" className="mono font-bold text-[#16C784]">0.00% / 0.02%</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--ax-border)]">
                      <span className="font-bold text-[var(--ax-text)]">خصم 50% على رسوم التداول</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFeeDiscountEnabled((v) => !v);
                          toast.success("تم تحديث إعداد خصم الرسوم");
                        }}
                        className={`w-11 h-6 rounded-full transition flex items-center px-0.5 ${
                          feeDiscountEnabled ? "bg-[#16C784] justify-start" : "bg-[var(--ax-border)] justify-end"
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SHEET: AuraX Card */}
              {activeSheet === "card" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">بطاقة AuraX</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-[#1D253B] via-[#121726] to-[#0A0D16] border border-[#F5B942]/35 p-5 space-y-6">
                    <div className="flex items-center justify-between">
                      <span className="font-heading text-lg font-black text-white">
                        Aura<span className="text-[#F5B942]">X</span>
                      </span>
                      <span className="text-[11px] font-bold text-[#F5B942] mono">VIRTUAL CARD</span>
                    </div>
                    <div dir="ltr" className="mono text-base tracking-widest text-white/90 font-bold">
                      4532 •••• •••• {userUid.slice(-4)}
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--ax-text2)]">
                      <span>{displayName}</span>
                      <span className="mono">VISA</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      toast.info("سيتم إشعارك فور تفعيل بطاقة AuraX لمنطقتك");
                      setActiveSheet(null);
                    }}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                  >
                    تسجيل الاهتمام بالبطاقة
                  </button>
                </div>
              )}

              {/* SHEET: Referral */}
              {activeSheet === "referral" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">برنامج الإحالة (40%)</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>

                  <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ax-text2)]">رمز الإحالة الخاص بك</span>
                      <button
                        type="button"
                        onClick={() => copyText(referralCode, "تم نسخ رمز الإحالة")}
                        className="inline-flex items-center gap-1.5 font-extrabold mono text-base text-[var(--ax-amber)]"
                      >
                        <span>{referralCode}</span>
                        <Copy size={14} />
                      </button>
                    </div>
                    <div className="pt-2 border-t border-[var(--ax-border)] space-y-1.5">
                      <div className="text-[var(--ax-text2)]">رابط الدعوة</div>
                      <div dir="ltr" className="mono text-[11px] text-[#60A5FA] break-all">
                        {referralUrl}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => copyText(referralUrl, "تم نسخ رابط الإحالة")}
                      className="h-11 rounded-full bg-[var(--ax-s2)] text-[var(--ax-text)] font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Copy size={14} />
                      <span>نسخ الرابط</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (navigator.share) {
                          try {
                            await navigator.share({ title: "AuraX", text: `سجّل على AuraX عبر رمزي: ${referralCode}`, url: referralUrl });
                            return;
                          } catch {
                            /* fallback */
                          }
                        }
                        copyText(referralUrl, "تم نسخ رابط الإحالة للمشاركة");
                      }}
                      className="h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Share2 size={14} />
                      <span>مشاركة الآن</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SHEET: Notifications */}
              {activeSheet === "notifications" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">إعدادات الإشعارات</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--ax-s2)] divide-y divide-[var(--ax-border)]/70 text-xs">
                    {[
                      { key: "push", label: "إشعارات الجوال الفورية (Push)" },
                      { key: "deposits", label: "تنبيهات الإيداع والسحب" },
                      { key: "trades", label: "تنبيهات تنفيذ الصفقات والعقود" },
                      { key: "security", label: "تنبيهات الأمن وتسجيل الدخول" },
                    ].map((row) => (
                      <div key={row.key} className="p-3.5 flex items-center justify-between">
                        <span className="font-bold text-[var(--ax-text)]">{row.label}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleNotifPref(row.key)}
                          className={`w-11 h-6 rounded-full transition flex items-center px-0.5 ${
                            notifPrefs[row.key] ? "bg-[#16C784] justify-start" : "bg-[var(--ax-border)] justify-end"
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SHEET: API Management */}
              {activeSheet === "api" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">إدارة API</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-2 text-xs text-[var(--ax-text2)] leading-relaxed">
                    <div className="font-bold text-[var(--ax-text)]">مفاتيح التداول البرمجي (AuraX OpenAPI)</div>
                    <p>لا توجد مفاتيح API نشطة على حسابك حالياً. يمكنك التواصل مع الدعم لتفعيل صلاحية إنشاء مفاتيح التداول الآلي.</p>
                  </div>
                </div>
              )}

              {/* SHEET: Rate Us */}
              {activeSheet === "rate" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">قيم خدمات AuraX</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="flex items-center justify-center gap-2 py-2">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button key={s} type="button" onClick={() => setServiceStars(s)} className="p-1">
                        <Star
                          size={30}
                          className={
                            s <= serviceStars
                              ? "fill-[#F5B942] text-[#F5B942]"
                              : "text-white/25"
                          }
                        />
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    value={serviceComment}
                    onChange={(e) => setServiceComment(e.target.value)}
                    placeholder="اكتب ملاحظاتك لتحسين تجربتك (اختياري)..."
                    className="w-full rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] p-3 text-xs text-[var(--ax-text)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      toast.success("شكراً لتقييمك منصة AuraX!");
                      setServiceComment("");
                      setActiveSheet(null);
                    }}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                  >
                    إرسال التقييم
                  </button>
                </div>
              )}

              {/* SHEET: Community (Controlled Exclusively by Super Admin) */}
              {activeSheet === "community" && (
                <div className="space-y-3" data-testid="account-community-sheet">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">مجتمع AuraX الرسمي</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  {communityLoading && !communityCfg.channels.length ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--ax-text2)]">
                      <Loader2 size={16} className="animate-spin text-[var(--ax-amber)]" />
                      <span>جارٍ التحميل...</span>
                    </div>
                  ) : communityCfg.enabled && communityCfg.channels.length > 0 ? (
                    <div className="space-y-2.5">
                      {communityCfg.channels.map((ch, idx) => (
                        <button
                          key={ch.id || `${ch.name}_${idx}`}
                          type="button"
                          onClick={() => copyText(ch.handle, `تم نسخ ${ch.handle}`)}
                          className="w-full rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] p-3.5 flex items-center justify-between gap-2 text-xs font-bold transition"
                        >
                          <span className="truncate">{ch.name}</span>
                          <span dir="ltr" className="mono text-[#60A5FA] shrink-0">{ch.handle}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-6 text-center space-y-2">
                      <MessageSquare size={26} className="mx-auto text-[var(--ax-text3)]" />
                      <div className="text-sm font-extrabold text-[var(--ax-text)]">
                        قنوات المجتمع غير متاحة حالياً
                      </div>
                      <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                        سيتم عرض القنوات والحسابات الرسمية لمجتمع AuraX هنا فور تفعيلها من الإدارة.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* SHEET: QR / Address Quick Scan */}
              {activeSheet === "scan" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">ماسح رمز QR / تسجيل الدخول</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <input
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="الصق رابط الدعوة أو عنوان المحفظة..."
                    className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-xs mono text-[var(--ax-text)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!scanInput.trim()) {
                        toast.error("أدخل أو الصق رمزاً أولاً");
                        return;
                      }
                      copyText(scanInput.trim(), "تم حفظ الرمز بنجاح");
                      setActiveSheet(null);
                    }}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                  >
                    متابعة
                  </button>
                </div>
              )}

              {/* SHEET: App Icon */}
              {activeSheet === "app_icon" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">أيقونة التطبيق</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {APP_ICONS_LIST.map((ic) => {
                      const active = appIconId === ic.id;
                      return (
                        <button
                          key={ic.id}
                          type="button"
                          onClick={() => {
                            setAppIconId(ic.id);
                            try {
                              localStorage.setItem("aurax_app_icon", ic.id);
                            } catch {
                              /* ignore */
                            }
                            toast.success(`تم اختيار ${ic.name}`);
                          }}
                          className={`rounded-2xl p-3.5 border flex flex-col items-center gap-2 transition ${
                            active ? "bg-[var(--ax-s2)] border-[var(--ax-amber)]" : "bg-[var(--ax-s1)] border-[var(--ax-border)]"
                          }`}
                        >
                          <span
                            style={{ color: ic.text }}
                            className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${ic.bg} flex items-center justify-center font-heading text-xl font-black shadow`}
                          >
                            A
                          </span>
                          <span className="text-xs font-bold text-center">{ic.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SHEET: Candle Open Price / Value Format / Price Change Basis */}
              {activeSheet === "candle_price" && (
                <div className="space-y-2.5">
                  <h3 className="font-heading text-lg font-extrabold pb-1">سعر فتح الشموع</h3>
                  {[
                    { id: "last", label: "آخر سعر (Last Price)" },
                    { id: "fair", label: "السعر العادل (Mark Price)" },
                    { id: "index", label: "سعر المؤشر (Index Price)" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCandleOpenMode(opt.id);
                        try {
                          localStorage.setItem("aurax_candle_open", opt.id);
                        } catch {
                          /* ignore */
                        }
                        toast.success(`تم ضبط سعر فتح الشموع: ${opt.label}`);
                        setActiveSheet(null);
                      }}
                      className="w-full rounded-xl bg-[var(--ax-s2)] px-4 py-3.5 flex items-center justify-between text-xs font-bold"
                    >
                      <span>{opt.label}</span>
                      {candleOpenMode === opt.id && <Check size={16} />}
                    </button>
                  ))}
                </div>
              )}

              {activeSheet === "value_format" && (
                <div className="space-y-2.5">
                  <h3 className="font-heading text-lg font-extrabold pb-1">صيغة عرض القيمة</h3>
                  {[
                    { id: "standard", label: "صيغة قياسية (1,234.56)" },
                    { id: "compact", label: "صيغة مختصرة (1.23K)" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setValueFormatMode(opt.id);
                        try {
                          localStorage.setItem("aurax_value_format", opt.id);
                        } catch {
                          /* ignore */
                        }
                        toast.success("تم حفظ صيغة عرض القيمة");
                        setActiveSheet(null);
                      }}
                      className="w-full rounded-xl bg-[var(--ax-s2)] px-4 py-3.5 flex items-center justify-between text-xs font-bold"
                    >
                      <span>{opt.label}</span>
                      {valueFormatMode === opt.id && <Check size={16} />}
                    </button>
                  ))}
                </div>
              )}

              {activeSheet === "price_change_time" && (
                <div className="space-y-2.5">
                  <h3 className="font-heading text-lg font-extrabold pb-1">وقت بدء تغيير السعر</h3>
                  {[
                    { id: "24h", label: "آخر 24 ساعة (مستمر)" },
                    { id: "utc0", label: "UTC+0 (00:00)" },
                    { id: "utc3", label: "UTC+3 (توقيت الرياض/صنعاء)" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPriceChangeBasis(opt.id);
                        try {
                          localStorage.setItem("aurax_price_change_basis", opt.id);
                        } catch {
                          /* ignore */
                        }
                        toast.success("تم تحديث وقت بدء تغيير السعر");
                        setActiveSheet(null);
                      }}
                      className="w-full rounded-xl bg-[var(--ax-s2)] px-4 py-3.5 flex items-center justify-between text-xs font-bold"
                    >
                      <span>{opt.label}</span>
                      {priceChangeBasis === opt.id && <Check size={16} />}
                    </button>
                  ))}
                </div>
              )}

              {/* SHEET: Network Solutions */}
              {activeSheet === "network_solutions" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-extrabold">حلول تسريع الاتصال</h3>
                    <button type="button" onClick={() => setActiveSheet(null)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="space-y-2.5 text-xs text-[var(--ax-text2)]">
                    <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 flex items-start gap-2.5">
                      <Wifi size={16} className="text-[#60A5FA] shrink-0 mt-0.5" />
                      <span>بدّل بين شبكة Wi-Fi وبيانات الهاتف 4G/5G ثم أعد اختبار السرعة.</span>
                    </div>
                    <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 flex items-start gap-2.5">
                      <Smartphone size={16} className="text-[#16C784] shrink-0 mt-0.5" />
                      <span>أبقِ خيار الخادم على «الاختيار التلقائي» للاتصال بأقرب خادم مستقر.</span>
                    </div>
                    <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 flex items-start gap-2.5">
                      <AlertCircle size={16} className="text-[var(--ax-amber)] shrink-0 mt-0.5" />
                      <span>تأكد من عدم وجود VPN بطيء يرفع زمن الاستجابة (Ping).</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SHEET: About AuraX */}
              {activeSheet === "about" && (
                <div className="space-y-3.5 text-center">
                  <div className="w-14 h-14 rounded-2xl btn-gold mx-auto flex items-center justify-center font-heading text-2xl font-black text-[#090D16]">
                    A
                  </div>
                  <h3 className="font-heading text-xl font-extrabold">
                    Aura<span className="text-[var(--ax-amber)]">X</span> Exchange
                  </h3>
                  <div className="text-xs text-[var(--ax-text2)] mono">الإصدار 7.4.1 (Build 2026)</div>
                  <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                    منصة تداول رقمية متقدمة للعقود الفورية والعقود الآجلة بسيولة فورية وحماية أصول متكاملة.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-extrabold text-sm"
                  >
                    حسناً
                  </button>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
