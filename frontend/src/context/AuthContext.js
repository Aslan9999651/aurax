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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
