import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";

const REF_STORAGE_KEY = "aurax_pending_ref_code";

export default function AuthCallback() {
  const nav = useNavigate();
  const { applyAuth } = useAuth();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;

    const hash = window.location.hash || "";
    const token = new URLSearchParams(hash.replace("#", "")).get("access_token");
    const searchRef = (new URLSearchParams(window.location.search).get("ref") || "")
      .trim()
      .toUpperCase();
    const pendingRef = searchRef || (localStorage.getItem(REF_STORAGE_KEY) || "").trim().toUpperCase() || null;

    (async () => {
      if (!token) {
        nav("/login");
        return;
      }
      try {
        const { data } = await api.post("/auth/google/session", {
          session_token: token,
          ref_code: pendingRef,
        });
        localStorage.removeItem(REF_STORAGE_KEY);
        applyAuth(data);
        window.history.replaceState(null, "", "/wallet");
        nav("/wallet");
      } catch {
        nav("/login");
      }
    })();
  }, [nav, applyAuth]);

  return (
    <div className="min-h-screen flex items-center justify-center text-[var(--ax-text2)]">
      جاري تسجيل الدخول…
    </div>
  );
}
