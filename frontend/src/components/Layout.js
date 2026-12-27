import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import BottomNav from "./BottomNav";

export function useThemeMode() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("aurax_theme_mode") || localStorage.getItem("aurax_theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      /* ignore */
    }
    return "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    if (theme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("aurax_theme_mode", theme);
      localStorage.setItem("aurax_theme", theme);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent("aurax-theme-change", { detail: theme }));
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  return { theme, setTheme, toggleTheme, isDark: theme === "dark" };
}

export default function Layout({ children }) {
  const { isEn } = useAuth();
  const { markets = [] } = useCrypto();
  const location = useLocation();
  const hideBottomNav = location.pathname.startsWith("/chart");

  useEffect(() => {
    const baseUrl = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const wsUrl = baseUrl.replace(/^http/, "ws") + "/api/ws";
    let ws;
    let closed = false;
    let retry;
    const connect = () => {
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          try {
            const d = JSON.parse(ev.data);
            if (d.type === "notification") {
              // تم إلغاء الإشعار المنبثق العلوي بناءً على طلبك
            }
          } catch {
            /* ignore */
          }
        };
        ws.onclose = () => {
          if (!closed) retry = setTimeout(connect, 4000);
        };
        ws.onerror = () => {
          try {
            ws.close();
          } catch {
            /* noop */
          }
        };
      } catch {
        /* noop */
      }
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      try {
        ws && ws.close();
      } catch {
        /* noop */
      }
    };
  }, [isEn, markets.length]);

  return (
    <div
      className={`min-h-[100dvh] flex flex-col bg-[var(--ax-bg)] text-[var(--ax-text)] ${
        hideBottomNav ? "" : "pb-16 md:pb-0"
      }`}
    >
      <main className="flex-1">{children}</main>
      {!hideBottomNav && <BottomNav />}
    </div>
  );
}
