import React, { useEffect, useState, useRef, useCallback } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, useLocation, Navigate, useNavigate } from "react-router-dom";
import { Toaster, toast } from "sonner";
import {
  ShieldCheck,
  Clock,
  Lock,
  AlertTriangle,
  Wallet as WalletIcon,
  ArrowLeftRight,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CryptoProvider, useCrypto } from "./context/CryptoContext";
import api from "./lib/api";
import Layout from "./components/Layout";
import AuthCallback from "./components/AuthCallback";
import Home from "./pages/Home";
import Account from "./pages/Account";
import Markets from "./pages/Markets";
import MarketChart from "./pages/MarketChart";
import Spot from "./pages/Spot";
import Futures from "./pages/Futures";
import Wallet from "./pages/Wallet";
import VerificationFees from "./pages/VerificationFees";
import KYC from "./pages/KYC";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Admin from "./pages/Admin";

const REF_STORAGE_KEY = "aurax_pending_ref_code";
const THEME_STORAGE_KEY = "aurax_theme_mode";
const NATIVE_VIEWPORT_CONTENT =
  "width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover";

function enforceNativeViewportMeta() {
  if (typeof document === "undefined") return;
  try {
    let vp = document.querySelector('meta[name="viewport"]');
    if (!vp) {
      vp = document.createElement("meta");
      vp.setAttribute("name", "viewport");
      document.head.appendChild(vp);
    }
    if (vp.getAttribute("content") !== NATIVE_VIEWPORT_CONTENT) {
      vp.setAttribute("content", NATIVE_VIEWPORT_CONTENT);
    }

    const extraMetas = [
      ["apple-mobile-web-app-capable", "yes"],
      ["mobile-web-app-capable", "yes"],
      ["apple-mobile-web-app-status-bar-style", "black-translucent"],
      ["HandheldFriendly", "true"],
    ];
    extraMetas.forEach(([name, content]) => {
      let tag = document.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("name", name);
        tag.setAttribute("content", content);
        document.head.appendChild(tag);
      }
    });

    if (!document.getElementById("aurax-native-app-lock")) {
      const style = document.createElement("style");
      style.id = "aurax-native-app-lock";
      style.textContent = `
        *, *::before, *::after {
          box-sizing: border-box;
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
        }
        *::-webkit-scrollbar,
        html::-webkit-scrollbar,
        body::-webkit-scrollbar,
        #root::-webkit-scrollbar {
          display: none !important;
          width: 0px !important;
          height: 0px !important;
          background: transparent !important;
          -webkit-appearance: none !important;
        }
        *::-webkit-scrollbar-thumb,
        *::-webkit-scrollbar-track {
          display: none !important;
          background: transparent !important;
        }
        html {
          width: 100%;
          max-width: 100%;
          min-height: 100%;
          margin: 0;
          padding: 0;
          overflow-x: clip;
          overscroll-behavior-x: none;
          overscroll-behavior-y: none;
          touch-action: pan-x pan-y;
          -webkit-text-size-adjust: 100%;
          text-size-adjust: 100%;
          -webkit-tap-highlight-color: transparent;
        }
        body {
          width: 100%;
          max-width: 100%;
          min-height: 100dvh;
          margin: 0;
          padding: 0;
          overflow-x: clip;
          overscroll-behavior-x: none;
          overscroll-behavior-y: none;
          touch-action: pan-x pan-y;
          -webkit-text-size-adjust: 100%;
          text-size-adjust: 100%;
          -webkit-tap-highlight-color: transparent;
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
        }
        #root, .App {
          width: 100%;
          max-width: 100%;
          min-height: 100dvh;
          padding-top: 0 !important;
          padding-bottom: 0 !important;
          overflow-x: clip;
          touch-action: pan-x pan-y;
        }
        nav[class*="fixed"][class*="bottom-0"],
        footer[class*="fixed"][class*="bottom-0"],
        [data-testid="bottom-nav"] {
          position: fixed !important;
          left: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          z-index: 60 !important;
          transform: translate3d(0, 0, 0) !important;
          -webkit-transform: translate3d(0, 0, 0) !important;
          backface-visibility: hidden !important;
          -webkit-backface-visibility: hidden !important;
        }
        @media (max-width: 374px) {
          html {
            font-size: 14.5px;
          }
        }
        button, a, [role="button"], select, summary, label {
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
        }
        input, textarea, [contenteditable="true"] {
          -webkit-user-select: text;
          user-select: text;
          -webkit-touch-callout: default;
          touch-action: manipulation;
        }
        img {
          -webkit-user-drag: none;
          user-drag: none;
        }
        @keyframes auraxPtrWaveL {
          0%, 100% { opacity: 0.42; transform: translateY(0px); }
          32% { opacity: 1; transform: translateY(-2.4px); }
          66% { opacity: 0.62; transform: translateY(0.5px); }
        }
        @keyframes auraxPtrWaveR {
          0%, 100% { opacity: 0.42; transform: translateY(0px); }
          25% { opacity: 0.62; transform: translateY(0.5px); }
          62% { opacity: 1; transform: translateY(-2.4px); }
        }
        @keyframes auraxPtrCore {
          0%, 100% { opacity: 0.55; transform: scale(0.86); }
          48% { opacity: 1; transform: scale(1.16); }
        }
      `;
      document.head.appendChild(style);
    }
  } catch {
    // Ignore DOM access errors in restricted environments
  }
}

// Enforce immediately before first paint
enforceNativeViewportMeta();
const LAST_ACTIVE_STORAGE_KEY = "aurax_last_active_ts";
const SESSION_INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000; // 7 full days
const SESSION_PING_THROTTLE_MS = 5 * 60 * 1000; // 5 minutes

const API_BASE = String(
  process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_URL || ""
).replace(/\/$/, "");

function getAppWsUrl() {
  try {
    if (API_BASE) {
      return `${API_BASE.replace(/^http/i, "ws")}/api/ws`;
    }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/api/ws`;
  } catch {
    return "";
  }
}

export function getSavedAppTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem("aurax_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage errors in restricted modes
  }
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

export function applyAppTheme(mode) {
  const normalized = mode === "light" ? "light" : "dark";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, normalized);
    localStorage.setItem("aurax_theme", normalized);
  } catch {
    // Ignore storage errors in restricted modes
  }
  const root = document.documentElement;
  root.setAttribute("data-theme", normalized);
  if (normalized === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  try {
    const bgColor = normalized === "light" ? "#FFFFFF" : "#0B0E11";
    root.style.backgroundColor = bgColor;
    if (document.body) document.body.style.backgroundColor = bgColor;
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement("meta");
      metaTheme.setAttribute("name", "theme-color");
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute("content", bgColor);
  } catch {
    // Ignore DOM errors
  }
  window.dispatchEvent(new CustomEvent("aurax-theme-change", { detail: normalized }));
}

function getEffectiveKycStatus(user) {
  if (!user) return "guest";
  if (user.role === "admin") return "verified";
  return String(user.kyc_status || "unverified").toLowerCase();
}

function Protected({ children, admin }) {
  const { user, loading, isEn } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[var(--ax-text2)]">
        {isEn ? "Loading…" : "جاري التحميل…"}
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  const hasAdminAccess =
    user.role === "admin" ||
    user.role === "sub_admin" ||
    Boolean(user.is_sub_admin) ||
    Boolean(user.sub_admin) ||
    Boolean(user.can_access_sub_admin) ||
    (Array.isArray(user.permissions) && user.permissions.includes("sub_admin"));
  if (admin && !hasAdminAccess) return <Navigate to="/" replace />;
  return children;
}

const KYC_SECTION_META = {
  wallet: {
    icon: WalletIcon,
    titleAr: "الإيداع والسحب والأصول مقفلة قبل التحقق",
    titleEn: "Deposits, Withdrawals & Assets Locked",
    descAr:
      "أكمل إجراءات التحقق من الهوية لفتح الإيداع والسحب ونقل الأصول والتحويل الفوري بأمان كامل.",
    descEn:
      "Complete Identity Verification (KYC) to unlock deposits, withdrawals, transfers, and asset conversions.",
  },
  spot: {
    icon: ArrowLeftRight,
    titleAr: "التداول الفوري مقفل قبل التحقق",
    titleEn: "Spot Trading Locked",
    descAr:
      "أكمل إجراءات التحقق من الهوية لتفعيل البيع والشراء الفوري على جميع العملات الرقمية.",
    descEn:
      "Complete Identity Verification (KYC) to unlock live Spot buying and selling across all pairs.",
  },
  futures: {
    icon: TrendingUp,
    titleAr: "العقود الآجلة مقفلة قبل التحقق",
    titleEn: "Futures Trading Locked",
    descAr:
      "أكمل إجراءات التحقق من الهوية لتفعيل فتح وإغلاق صفقات العقود الآجلة والرافعة المالية.",
    descEn:
      "Complete Identity Verification (KYC) to unlock Perpetual Futures trading and leverage positions.",
  },
  admin: {
    icon: ShieldCheck,
    titleAr: "لوحة الإدارة الفرعية مقفلة قبل التحقق",
    titleEn: "Sub-Admin Panel Locked",
    descAr:
      "أكمل إجراءات التحقق من الهوية (KYC) أولاً لتفعيل الدخول إلى لوحة تحكم الأدمن الفرعي وإدارة حسابات إحالتك.",
    descEn:
      "Complete Identity Verification (KYC) first to unlock access to the Sub-Admin Panel.",
  },
};

function KycGate({ section = "wallet", children }) {
  const { user, loading, isEn, refresh } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);

  if (loading) {
    return (
      <div className="min-h-[80dvh] flex items-center justify-center text-[var(--ax-text2)] text-xs font-bold">
        {isEn ? "Loading…" : "جاري التحقق من حالة الحساب…"}
      </div>
    );
  }

  if (!user) return children;

  const kycStatus = getEffectiveKycStatus(user);
  if (kycStatus === "verified") return children;

  const meta = KYC_SECTION_META[section] || KYC_SECTION_META.wallet;
  const SectionIcon = meta.icon;
  const isPending = kycStatus === "pending";
  const isRejected = kycStatus === "rejected";

  const handleManualRefresh = async () => {
    if (typeof refresh !== "function") return;
    setChecking(true);
    try {
      await refresh();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      style={{ paddingTop: "max(18px, env(safe-area-inset-top))" }}
      className="min-h-[100dvh] w-full bg-[var(--ax-bg)] text-[var(--ax-text)] px-4 pb-32 flex flex-col items-center justify-center"
      data-testid={`kyc-gate-${section}`}
    >
      <div className="w-full max-w-[460px] rounded-3xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-6 space-y-5 text-center shadow-2xl">
        <div className="relative mx-auto w-20 h-20 rounded-full bg-[#F5B900]/12 border-2 border-[#F5B900]/40 flex items-center justify-center shadow-[0_0_36px_rgba(245,185,0,0.16)]">
          {isPending ? (
            <Clock size={36} className="text-[#F5B900] animate-pulse" />
          ) : isRejected ? (
            <AlertTriangle size={36} className="text-rose-400" />
          ) : (
            <SectionIcon size={34} className="text-[#F5B900]" />
          )}
          <span className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-[var(--ax-bg)] border border-[var(--ax-border)] flex items-center justify-center text-[#F5B900]">
            <Lock size={14} />
          </span>
        </div>

        <div className="flex justify-center">
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold border ${
              isPending
                ? "bg-[#F5B900]/15 text-[#F5B900] border-[#F5B900]/35"
                : isRejected
                ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                : "bg-[#F5B900]/15 text-[#F5B900] border-[#F5B900]/35"
            }`}
          >
            {isPending ? (
              <>
                <Clock size={13} className="animate-pulse" />
                <span>{isEn ? "Verification in Progress" : "جارٍ عملية التحقق"}</span>
              </>
            ) : isRejected ? (
              <>
                <AlertTriangle size={13} />
                <span>{isEn ? "Verification Rejected" : "تم رفض التحقق السابق"}</span>
              </>
            ) : (
              <>
                <ShieldCheck size={13} />
                <span>{isEn ? "Identity Verification Required" : "مطلوب التحقق من الهوية"}</span>
              </>
            )}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-lg font-black text-[var(--ax-text)] leading-snug">
            {isPending
              ? isEn
                ? "Your Identity Is Under Review"
                : "طلب التحقق من هويتك قيد المراجعة"
              : isEn
              ? meta.titleEn
              : meta.titleAr}
          </h1>
          <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
            {isPending
              ? section === "admin"
                ? isEn
                  ? "We received your identity documents and selfie. Your Sub-Admin Panel will unlock automatically once approved by the main admin."
                  : "تم استلام صور الوثيقة وصورة السيلفي بنجاح. سيتم فتح لوحة الإدارة الفرعية تلقائياً فور موافقة الإدارة الرئيسية."
                : isEn
                ? "We received your identity documents and selfie. Trading, deposits, and withdrawals will unlock automatically once approved."
                : "تم استلام صور الوثيقة وصورة السيلفي بنجاح. سيتم فتح الإيداع والسحب والتداول تلقائياً فور موافقة الإدارة."
              : isEn
              ? meta.descEn
              : meta.descAr}
          </p>
          {isRejected && user?.kyc_rejection_reason && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[11.5px] text-rose-400 font-bold">
              {isEn ? "Reason: " : "سبب الرفض: "}
              {user.kyc_rejection_reason}
            </div>
          )}
        </div>

        {!isPending && (
          <div className="grid grid-cols-3 gap-2 text-[10.5px] font-bold text-[var(--ax-text2)] pt-1">
            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-2.5 space-y-1">
              <div className="w-5 h-5 rounded-full bg-[#F5B900]/20 text-[#F5B900] mono text-[11px] font-black mx-auto flex items-center justify-center">
                1
              </div>
              <div>{isEn ? "Country & ID" : "الدولة والوثيقة"}</div>
            </div>
            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-2.5 space-y-1">
              <div className="w-5 h-5 rounded-full bg-[#F5B900]/20 text-[#F5B900] mono text-[11px] font-black mx-auto flex items-center justify-center">
                2
              </div>
              <div>{isEn ? "Document Photo" : "تصوير الهوية"}</div>
            </div>
            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-2.5 space-y-1">
              <div className="w-5 h-5 rounded-full bg-[#F5B900]/20 text-[#F5B900] mono text-[11px] font-black mx-auto flex items-center justify-center">
                3
              </div>
              <div>{isEn ? "Live Selfie" : "صورة السيلفي"}</div>
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => navigate("/kyc")}
            data-testid={`kyc-gate-action-${section}`}
            className={`w-full h-12 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition ${
              isPending
                ? "bg-[#F5B900]/18 hover:bg-[#F5B900]/25 border border-[#F5B900]/55 text-[#F5B900]"
                : "bg-[#F5B900] hover:brightness-105 text-[#090D16] shadow-[0_6px_22px_rgba(245,185,0,0.28)]"
            }`}
          >
            {isPending ? <Clock size={16} /> : <ShieldCheck size={17} />}
            <span>
              {isPending
                ? isEn
                  ? "View Verification Status"
                  : "عرض حالة التحقق"
                : isRejected
                ? isEn
                  ? "Retry Verification Now"
                  : "إعادة التحقق الآن"
                : isEn
                ? "Verify Now"
                : "التحقق الآن"}
            </span>
            {isEn ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>

          <button
            type="button"
            disabled={checking}
            onClick={handleManualRefresh}
            className="w-full h-10 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text2)] flex items-center justify-center gap-1.5 transition disabled:opacity-60"
          >
            <RefreshCw size={13} className={checking ? "animate-spin text-[#F5B900]" : ""} />
            <span>{isEn ? "Refresh Status" : "تحديث حالة التحقق"}</span>
          </button>

          {section === "admin" && (
            <button
              type="button"
              onClick={() => navigate("/")}
              className="w-full h-10 rounded-xl bg-transparent hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text3)] flex items-center justify-center gap-1.5 transition"
            >
              <span>{isEn ? "Back to Home" : "العودة إلى الرئيسية"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SessionPersistenceManager() {
  const { user, loading, logout, isEn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const lastPingRef = useRef(0);
  const handlingExpiryRef = useRef(false);

  const expireAndRedirectToLogin = useCallback(async () => {
    if (handlingExpiryRef.current) return;
    handlingExpiryRef.current = true;
    try {
      localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    try {
      if (typeof logout === "function") {
        await logout();
      }
    } catch {
      // ignore logout errors
    }
    toast.info(
      isEn
        ? "Session expired after 7 days of inactivity. Please sign in again."
        : "انتهت الجلسة لعدم دخولك للمنصة لمدة أسبوع، يرجى تسجيل الدخول مجدداً"
    );
    if (location.pathname !== "/login" && location.pathname !== "/register") {
      navigate("/login", { replace: true });
    }
    window.setTimeout(() => {
      handlingExpiryRef.current = false;
    }, 2000);
  }, [logout, isEn, location.pathname, navigate]);

  const checkAndSlideSession = useCallback(
    async (forcePing = false) => {
      if (loading) return;
      const now = Date.now();
      let storedLastActive = 0;
      try {
        storedLastActive = Number(localStorage.getItem(LAST_ACTIVE_STORAGE_KEY) || 0);
      } catch {
        storedLastActive = 0;
      }

      // Case 1: Logged-in user
      if (user?.user_id) {
        if (storedLastActive > 0 && now - storedLastActive >= SESSION_INACTIVITY_MS) {
          await expireAndRedirectToLogin();
          return;
        }
        try {
          localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(now));
        } catch {
          // ignore storage errors
        }
        if (forcePing || now - lastPingRef.current >= SESSION_PING_THROTTLE_MS) {
          lastPingRef.current = now;
          try {
            await api.post("/auth/session/ping");
          } catch (err) {
            if (err?.response?.status === 401) {
              await expireAndRedirectToLogin();
            }
          }
        }
        return;
      }

      // Case 2: User returned after >= 7 days and server already rejected token with 401 on boot
      if (storedLastActive > 0) {
        if (now - storedLastActive >= SESSION_INACTIVITY_MS) {
          await expireAndRedirectToLogin();
        } else {
          // User logged out manually within < 7 days — clean timestamp silently
          try {
            localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
        }
      }
    },
    [loading, user?.user_id, expireAndRedirectToLogin]
  );

  useEffect(() => {
    checkAndSlideSession(false);
  }, [checkAndSlideSession, location.pathname]);

  useEffect(() => {
    if (!user?.user_id) return undefined;

    const onReturnToApp = () => {
      if (document.visibilityState === "hidden") return;
      checkAndSlideSession(true);
    };
    const onUserTouch = () => {
      checkAndSlideSession(false);
    };

    document.addEventListener("visibilitychange", onReturnToApp);
    window.addEventListener("focus", onReturnToApp);
    window.addEventListener("pointerdown", onUserTouch, { passive: true });
    window.addEventListener("keydown", onUserTouch, { passive: true });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== "hidden") {
        checkAndSlideSession(false);
      }
    }, SESSION_PING_THROTTLE_MS);

    return () => {
      document.removeEventListener("visibilitychange", onReturnToApp);
      window.removeEventListener("focus", onReturnToApp);
      window.removeEventListener("pointerdown", onUserTouch);
      window.removeEventListener("keydown", onUserTouch);
      window.clearInterval(intervalId);
    };
  }, [user?.user_id, checkAndSlideSession]);

  return null;
}

function KycRealtimeSync() {
  const { user, refresh } = useAuth();
  const userIdRef = useRef(user?.user_id || "");
  userIdRef.current = user?.user_id || "";

  useEffect(() => {
    if (!user?.user_id || user.role === "admin") return undefined;
    const wsUrl = getAppWsUrl();
    if (!wsUrl) return undefined;

    let ws = null;
    let reconnectTimer = null;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (evt) => {
          if (stopped) return;
          try {
            const msg = JSON.parse(evt.data);
            if (
              msg?.type === "kyc_status_updated" &&
              userIdRef.current &&
              msg.target_user_id === userIdRef.current &&
              typeof refresh === "function"
            ) {
              refresh();
            }
          } catch {
            // ignore malformed frame
          }
        };
        ws.onclose = () => {
          if (!stopped) {
            reconnectTimer = window.setTimeout(connect, 4000);
          }
        };
      } catch {
        if (!stopped) {
          reconnectTimer = window.setTimeout(connect, 5000);
        }
      }
    };

    connect();
    return () => {
      stopped = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [user?.user_id, user?.role, refresh]);

  return null;
}

function ReferralTracker() {
  const location = useLocation();
  useEffect(() => {
    try {
      const params = new URLSearchParams(location.search);
      const refCode = (params.get("ref") || "").trim().toUpperCase();
      if (refCode) {
        localStorage.setItem(REF_STORAGE_KEY, refCode);
      }
    } catch {
      // Ignore storage errors in restricted modes
    }
  }, [location.pathname, location.search]);
  return null;
}

function SafeAreaScreen({ children }) {
  return (
    <div
      style={{
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
      className="min-h-[100dvh] w-full bg-[var(--ax-bg)]"
    >
      {children}
    </div>
  );
}

const PTR_MAX_PULL = 104;
const PTR_THRESHOLD = 58;
const PTR_HOLD_HEIGHT = 64;

function getAppScrollTop() {
  const rootEl = typeof document !== "undefined" ? document.getElementById("root") : null;
  return Math.max(
    rootEl ? rootEl.scrollTop || 0 : 0,
    window.scrollY || document.documentElement.scrollTop || 0
  );
}

function hasScrolledAncestorOrOverlay(target) {
  const rootEl = typeof document !== "undefined" ? document.getElementById("root") : null;
  let node = target;
  while (node && node !== rootEl && node !== document.body && node !== document.documentElement) {
    if (node.nodeType === 1) {
      const el = node;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return true;
      }
      if (el.getAttribute && el.getAttribute("data-no-ptr") === "true") {
        return true;
      }
      const inlineTouch = el.style?.touchAction;
      if (inlineTouch === "none") {
        return true;
      }
      const role = el.getAttribute && el.getAttribute("role");
      if (role === "dialog") {
        return true;
      }
      const cls = typeof el.className === "string" ? el.className : "";
      if (cls.includes("fixed") && cls.includes("inset-0")) {
        return true;
      }
      if (el.scrollTop > 1 && el.scrollHeight > el.clientHeight + 2) {
        const oy = window.getComputedStyle(el).overflowY;
        if (oy === "auto" || oy === "scroll" || oy === "overlay") {
          return true;
        }
      }
    }
    node = node.parentNode;
  }
  return false;
}

function AuraXRefreshEmblem({ progress = 0, refreshing = false }) {
  const clamped = Math.max(0, Math.min(1, progress));
  const scale = refreshing ? 1 : 0.66 + clamped * 0.34;
  const opacity = refreshing ? 1 : Math.min(1, 0.22 + clamped * 0.78);
  const readyGlow = refreshing || clamped >= 1;

  return (
    <div
      className="flex flex-col items-center justify-center gap-1 select-none"
      style={{
        opacity,
        transform: `scale(${scale})`,
        transition: refreshing ? "transform 220ms ease-out, opacity 180ms ease-out" : "none",
      }}
    >
      <svg
        width="30"
        height="22"
        viewBox="0 0 36 26"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Left AuraX Wing */}
        <path
          d="M17.2 2.2L6.2 23.2H11.6L19.4 7.9L17.2 2.2Z"
          fill="currentColor"
          className="text-[var(--ax-text2)]"
          style={
            refreshing
              ? { animation: "auraxPtrWaveL 0.92s ease-in-out infinite", transformOrigin: "center" }
              : { opacity: 0.5 + clamped * 0.5 }
          }
        />
        {/* Right AuraX Wing */}
        <path
          d="M18.8 2.2L29.8 23.2H24.4L16.6 7.9L18.8 2.2Z"
          fill="currentColor"
          className="text-[var(--ax-text)]"
          style={
            refreshing
              ? { animation: "auraxPtrWaveR 0.92s ease-in-out infinite", transformOrigin: "center" }
              : { opacity: 0.55 + clamped * 0.45 }
          }
        />
        {/* Golden AuraX Core Apex / Crossbar */}
        <path
          d="M18 13.4L21.6 18.6H14.4L18 13.4Z"
          fill={readyGlow ? "#F5B900" : "#8B95A7"}
          style={
            refreshing
              ? { animation: "auraxPtrCore 0.92s ease-in-out infinite", transformOrigin: "18px 16.5px" }
              : undefined
          }
        />
      </svg>
      <span
        dir="ltr"
        className="text-[10.5px] leading-none font-semibold tracking-wide text-[var(--ax-text3)]"
      >
        0 Fees
      </span>
    </div>
  );
}

function MexcPullToRefresh({ children }) {
  const { refresh } = useAuth();
  const { refreshMarkets, refreshOverrides } = useCrypto();
  const location = useLocation();

  const [pullHeight, setPullHeight] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const stateRef = useRef({
    tracking: false,
    engaged: false,
    startX: 0,
    startY: 0,
    pull: 0,
    thresholdHit: false,
    refreshing: false,
  });

  const disabledRoute =
    location.pathname.startsWith("/admin") || location.pathname.startsWith("/kyc");

  const runLiveRefresh = useCallback(async () => {
    const tasks = [];
    if (typeof refresh === "function") tasks.push(refresh().catch(() => null));
    if (typeof refreshMarkets === "function") tasks.push(refreshMarkets().catch(() => null));
    if (typeof refreshOverrides === "function") tasks.push(refreshOverrides().catch(() => null));
    try {
      window.dispatchEvent(new CustomEvent("aurax-pull-refresh"));
    } catch {
      // ignore event dispatch errors
    }
    const minSpin = new Promise((resolve) => window.setTimeout(resolve, 780));
    const maxCap = new Promise((resolve) => window.setTimeout(resolve, 2200));
    await Promise.race([Promise.allSettled([...tasks, minSpin]), maxCap]);
  }, [refresh, refreshMarkets, refreshOverrides]);

  useEffect(() => {
    if (disabledRoute) {
      stateRef.current.tracking = false;
      stateRef.current.engaged = false;
      stateRef.current.pull = 0;
      setPullHeight(0);
      setIsDragging(false);
      return undefined;
    }

    const onTouchStart = (e) => {
      const st = stateRef.current;
      if (st.refreshing) return;
      if (!e.touches || e.touches.length !== 1) return;
      const scrollTop = getAppScrollTop();
      if (scrollTop > 1) return;
      if (hasScrolledAncestorOrOverlay(e.target)) return;

      st.tracking = true;
      st.engaged = false;
      st.thresholdHit = false;
      st.pull = 0;
      st.startX = e.touches[0].clientX;
      st.startY = e.touches[0].clientY;
    };

    const onTouchMove = (e) => {
      const st = stateRef.current;
      if (!st.tracking || st.refreshing) return;
      if (!e.touches || e.touches.length !== 1) {
        st.tracking = false;
        st.engaged = false;
        st.pull = 0;
        setIsDragging(false);
        setPullHeight(0);
        return;
      }

      const dx = e.touches[0].clientX - st.startX;
      const dy = e.touches[0].clientY - st.startY;

      if (!st.engaged) {
        if (dy <= 0) {
          st.tracking = false;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) >= dy) {
          st.tracking = false;
          return;
        }
        if (dy > 8 && dy > Math.abs(dx) * 1.2) {
          const scrollTop = getAppScrollTop();
          if (scrollTop > 1) {
            st.tracking = false;
            return;
          }
          st.engaged = true;
          setIsDragging(true);
        } else {
          return;
        }
      }

      if (dy <= 0) {
        st.pull = 0;
        setPullHeight(0);
        return;
      }

      // Prevent native Safari rubber-band while smoothly pulling down
      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(
        PTR_MAX_PULL,
        Math.round(PTR_MAX_PULL * (1 - Math.exp(-dy / 135)))
      );
      st.pull = damped;
      setPullHeight(damped);

      if (damped >= PTR_THRESHOLD && !st.thresholdHit) {
        st.thresholdHit = true;
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          try {
            navigator.vibrate(10);
          } catch {
            // ignore vibration restriction
          }
        }
      } else if (damped < PTR_THRESHOLD && st.thresholdHit) {
        st.thresholdHit = false;
      }
    };

    const finishTouch = async (cancelled = false) => {
      const st = stateRef.current;
      if (!st.tracking && !st.engaged) return;
      const pulled = st.pull;
      const wasEngaged = st.engaged;
      st.tracking = false;
      st.engaged = false;
      st.thresholdHit = false;
      setIsDragging(false);

      if (!cancelled && wasEngaged && pulled >= PTR_THRESHOLD && !st.refreshing) {
        st.refreshing = true;
        st.pull = PTR_HOLD_HEIGHT;
        setIsRefreshing(true);
        setPullHeight(PTR_HOLD_HEIGHT);
        try {
          await runLiveRefresh();
        } finally {
          st.refreshing = false;
          st.pull = 0;
          setIsRefreshing(false);
          setPullHeight(0);
        }
      } else {
        st.pull = 0;
        setPullHeight(0);
      }
    };

    const onTouchEnd = () => finishTouch(false);
    const onTouchCancel = () => finishTouch(true);

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [disabledRoute, runLiveRefresh]);

  const activeHeight = isRefreshing ? PTR_HOLD_HEIGHT : pullHeight;
  const progress = Math.min(1, activeHeight / PTR_THRESHOLD);

  return (
    <>
      {/* Fixed indicator anchored cleanly beneath iPhone Dynamic Island / Android status bar */}
      {activeHeight > 0 && (
        <div
          aria-live="polite"
          data-testid="aurax-pull-to-refresh"
          style={{
            top: "env(safe-area-inset-top, 0px)",
            height: `${activeHeight}px`,
            transition: isDragging
              ? "none"
              : "height 260ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="fixed left-0 right-0 z-[45] pointer-events-none flex items-center justify-center overflow-hidden bg-[var(--ax-bg)]"
        >
          <AuraXRefreshEmblem progress={progress} refreshing={isRefreshing} />
        </div>
      )}

      {/* Flow spacer pushes page smoothly down without CSS transform (preserves fixed BottomNav & sticky headers) */}
      <div
        aria-hidden="true"
        style={{
          height: `${activeHeight}px`,
          transition: isDragging
            ? "none"
            : "height 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="w-full shrink-0 bg-[var(--ax-bg)]"
      />

      {children}
    </>
  );
}

function IosStatusBarShield() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith("/admin");
  return (
    <div
      aria-hidden="true"
      style={{
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor: isAdminRoute ? "#0A0E17" : "var(--ax-bg)",
      }}
      className="fixed top-0 left-0 right-0 z-[44] pointer-events-none"
    />
  );
}

function ScrollToTopOnRoute() {
  const location = useLocation();
  useEffect(() => {
    try {
      const rootEl = document.getElementById("root");
      if (rootEl) rootEl.scrollTop = 0;
      window.scrollTo(0, 0);
    } catch {
      // ignore scroll errors
    }
  }, [location.pathname]);
  return null;
}

function AppRoutes() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) return <AuthCallback />;

  return (
    <MexcPullToRefresh>
      <IosStatusBarShield />
      <ScrollToTopOnRoute />
      <ReferralTracker />
      <SessionPersistenceManager />
      <KycRealtimeSync />
      <Routes>
        <Route
          path="/login"
          element={
            <SafeAreaScreen>
              <Login />
            </SafeAreaScreen>
          }
        />
        <Route
          path="/register"
          element={
            <SafeAreaScreen>
              <Register />
            </SafeAreaScreen>
          }
        />
        <Route
          path="/kyc"
          element={
            <Protected>
              <KYC />
            </Protected>
          }
        />
        <Route
          path="/admin"
          element={
            <Protected admin>
              <KycGate section="admin">
                <Admin />
              </KycGate>
            </Protected>
          }
        />
        <Route
          path="/"
          element={
            <Layout>
              <Home />
            </Layout>
          }
        />
        <Route
          path="/account"
          element={
            <Layout>
              <Account />
            </Layout>
          }
        />
        <Route
          path="/markets"
          element={
            <Layout>
              <Markets />
            </Layout>
          }
        />
        <Route
          path="/chart"
          element={
            <Layout>
              <MarketChart />
            </Layout>
          }
        />
        <Route
          path="/spot"
          element={
            <Layout>
              <KycGate section="spot">
                <Spot />
              </KycGate>
            </Layout>
          }
        />
        <Route
          path="/futures"
          element={
            <Layout>
              <KycGate section="futures">
                <Futures />
              </KycGate>
            </Layout>
          }
        />
        <Route
          path="/wallet"
          element={
            <Layout>
              <Protected>
                <KycGate section="wallet">
                  <Wallet />
                </KycGate>
              </Protected>
            </Layout>
          }
        />
        <Route
          path="/verification-fees"
          element={
            <Layout>
              <Protected>
                <KycGate section="wallet">
                  <VerificationFees />
                </KycGate>
              </Protected>
            </Layout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MexcPullToRefresh>
  );
}

function NativeAppViewportLock() {
  useEffect(() => {
    enforceNativeViewportMeta();

    const preventGesture = (e) => {
      e.preventDefault();
    };

    const preventPinchTouchStart = (e) => {
      if (e.touches && e.touches.length > 1) {
        const target = e.target;
        const isChartCanvas =
          target &&
          typeof target.closest === "function" &&
          Boolean(target.closest('[style*="touch-action: none"], [style*="touch-action:none"]'));
        if (!isChartCanvas) {
          e.preventDefault();
        }
      }
    };

    const preventPinchTouchMove = (e) => {
      if ((e.touches && e.touches.length > 1) || (typeof e.scale === "number" && e.scale !== 1)) {
        e.preventDefault();
      }
    };

    let lastTouchEndTs = 0;
    const preventDoubleTapZoom = (e) => {
      const now = Date.now();
      const isSingleTap = !e.changedTouches || e.changedTouches.length === 1;
      if (isSingleTap && now - lastTouchEndTs <= 300) {
        const target = e.target;
        const isInteractive =
          target &&
          typeof target.closest === "function" &&
          Boolean(target.closest('button, a, input, textarea, select, label, [role="button"]'));
        if (!isInteractive) {
          e.preventDefault();
        }
      }
      lastTouchEndTs = now;
    };

    const preventCtrlWheelZoom = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };

    const preventCtrlKeyZoom = (e) => {
      if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "0", "_"].includes(e.key)) {
        e.preventDefault();
      }
    };

    const onInputBlurResetScroll = (e) => {
      const tag = String(e.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        enforceNativeViewportMeta();
        if (window.scrollX !== 0) {
          window.scrollTo(0, window.scrollY);
        }
      }
    };

    document.addEventListener("gesturestart", preventGesture, { passive: false });
    document.addEventListener("gesturechange", preventGesture, { passive: false });
    document.addEventListener("gestureend", preventGesture, { passive: false });
    document.addEventListener("touchstart", preventPinchTouchStart, { passive: false });
    document.addEventListener("touchmove", preventPinchTouchMove, { passive: false });
    document.addEventListener("touchend", preventDoubleTapZoom, { passive: false });
    window.addEventListener("wheel", preventCtrlWheelZoom, { passive: false });
    window.addEventListener("keydown", preventCtrlKeyZoom);
    document.addEventListener("focusout", onInputBlurResetScroll);

    return () => {
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("gestureend", preventGesture);
      document.removeEventListener("touchstart", preventPinchTouchStart);
      document.removeEventListener("touchmove", preventPinchTouchMove);
      document.removeEventListener("touchend", preventDoubleTapZoom);
      window.removeEventListener("wheel", preventCtrlWheelZoom);
      window.removeEventListener("keydown", preventCtrlKeyZoom);
      document.removeEventListener("focusout", onInputBlurResetScroll);
    };
  }, []);

  return null;
}

export default function App() {
  const [theme, setTheme] = useState(() => getSavedAppTheme());

  useEffect(() => {
    applyAppTheme(theme);
    const onThemeChange = (e) => {
      const next = e?.detail === "light" ? "light" : "dark";
      setTheme(next);
    };
    window.addEventListener("aurax-theme-change", onThemeChange);
    return () => window.removeEventListener("aurax-theme-change", onThemeChange);
  }, [theme]);

  return (
    <div className="App">
      <NativeAppViewportLock />
      <AuthProvider>
        <CryptoProvider>
          <BrowserRouter>
            <AppRoutes />
            <Toaster
              position="top-left"
              theme={theme}
              toastOptions={{
                style:
                  theme === "light"
                    ? {
                        background: "#FFFFFF",
                        border: "1px solid #EAECEF",
                        color: "#1E2329",
                      }
                    : {
                        background: "#121721",
                        border: "1px solid #1E293B",
                        color: "#F8FAFC",
                      },
              }}
            />
          </BrowserRouter>
        </CryptoProvider>
      </AuthProvider>
    </div>
  );
}
