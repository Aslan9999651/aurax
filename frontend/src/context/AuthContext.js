import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined=loading, null=guest
  const [loading, setLoading] = useState(true);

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
