import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const LANG_STORAGE_KEY = "aurax_lang";

function getInitialLang() {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "ar") return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof document !== "undefined" && document.documentElement?.lang === "en") {
    return "en";
  }
  return "ar";
}

function syncLangToDom(nextLang) {
  const normalized = nextLang === "en" ? "en" : "ar";
  try {
    localStorage.setItem(LANG_STORAGE_KEY, normalized);
  } catch {
    // ignore storage errors
  }
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = normalized;
    document.documentElement.dir = normalized === "en" ? "ltr" : "rtl";
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("aurax-lang-change", { detail: normalized }));
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined=loading, null=guest
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState(() => getInitialLang());

  useEffect(() => {
    syncLangToDom(lang);
  }, [lang]);

  useEffect(() => {
    const onLangChange = (e) => {
      if (e?.detail === "en" || e?.detail === "ar") {
        setLangState((prev) => (prev === e.detail ? prev : e.detail));
      }
    };
    window.addEventListener("aurax-lang-change", onLangChange);
    return () => window.removeEventListener("aurax-lang-change", onLangChange);
  }, []);

  const setLang = useCallback((nextLang) => {
    const normalized = nextLang === "en" ? "en" : "ar";
    setLangState(normalized);
    syncLangToDom(normalized);
  }, []);

  const isEn = lang === "en";

  const loadMe = useCallback(async ({ silent = false } = {}) => {
    const token = localStorage.getItem("aurax_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
      return data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem("aurax_token");
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (window.location.hash?.includes("session_id=")) {
      setLoading(false);
      return;
    }
    loadMe({ silent: false });
  }, [loadMe]);

  // Instant force-logout if Super Admin deletes this account while user is online
  useEffect(() => {
    if (!user?.user_id) return undefined;
    const baseUrl = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const wsUrl = baseUrl.replace(/^http/i, "ws").replace(/\/$/, "") + "/api/ws";
    let ws = null;
    let closed = false;
    let retryId = null;

    const connect = () => {
      if (closed) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg?.type === "account_deleted" && msg.target_user_id === user.user_id) {
              localStorage.removeItem("aurax_token");
              setUser(null);
              if (typeof window !== "undefined" && window.location.pathname !== "/login") {
                window.location.href = "/login";
              }
            }
          } catch {
            // ignore malformed WS frames
          }
        };
        ws.onclose = () => {
          if (!closed) retryId = window.setTimeout(connect, 4000);
        };
      } catch {
        if (!closed) retryId = window.setTimeout(connect, 5000);
      }
    };
    connect();
    return () => {
      closed = true;
      if (retryId) window.clearTimeout(retryId);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [user?.user_id]);

  const enableMobileNotifications = useCallback(async () => {
    if (typeof window === "undefined") return false;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return false;

    try {
      let permission = Notification.permission;
      if (permission === "default") {
        permission = await Notification.requestPermission();
      }
      if (permission !== "granted") return false;

      const reg = await navigator.serviceWorker.ready;
      const token = localStorage.getItem("aurax_token");
      if (!token) return false;

      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        try {
          const { data } = await api.get("/notifications/vapid-public-key");
          const vapidKey = (data?.public_key || "").trim();
          if (vapidKey) {
            const padding = "=".repeat((4 - (vapidKey.length % 4)) % 4);
            const base64 = (vapidKey + padding).replace(/-/g, "+").replace(/_/g, "/");
            const rawData = window.atob(base64);
            const outputArray = new Uint8Array(rawData.length);
            for (let i = 0; i < rawData.length; ++i) {
              outputArray[i] = rawData.charCodeAt(i);
            }
            subscription = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: outputArray,
            });
          }
        } catch {
          // ignore push subscribe fallback errors
        }
      }

      if (subscription) {
        const subJson = subscription.toJSON();
        await api.post("/notifications/subscribe", {
          endpoint: subJson.endpoint,
          keys: subJson.keys || {},
          user_agent: navigator.userAgent || "",
        });
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (user?.user_id) {
      enableMobileNotifications();
    }
  }, [user?.user_id, enableMobileNotifications]);

  const applyAuth = (data) => {
    if (data?.token) {
      localStorage.setItem("aurax_token", data.token);
    }
    setUser(data?.user ?? null);
    setLoading(false);
  };

  const updateBalances = useCallback((nextBalances) => {
    if (!nextBalances || typeof nextBalances !== "object") return;
    setUser((prev) => (prev ? { ...prev, balances: { ...(prev.balances || {}), ...nextBalances } } : prev));
  }, []);

  const applyCurrencySwitch = useCallback((payload) => {
    if (!payload) return;
    setUser((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...(payload.user || {}),
        preferred_currency: (
          payload.preferred_currency ||
          payload.user?.preferred_currency ||
          prev.preferred_currency ||
          "USDT"
        ).toUpperCase(),
        currency_switch_enabled:
          typeof payload.currency_switch_enabled === "boolean"
            ? payload.currency_switch_enabled
            : prev.currency_switch_enabled,
        sar_rate: Number(payload.sar_rate ?? payload.user?.sar_rate ?? prev.sar_rate) || prev.sar_rate,
      };
    });
  }, []);

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    localStorage.removeItem("aurax_token");
    setUser(null);
  };

  const refresh = useCallback(() => loadMe({ silent: true }), [loadMe]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        lang,
        setLang,
        isEn,
        applyAuth,
        logout,
        refresh,
        setUser,
        updateBalances,
        applyCurrencySwitch,
        enableMobileNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
