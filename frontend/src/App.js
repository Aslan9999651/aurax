import React, { useEffect, useState } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CryptoProvider } from "./context/CryptoContext";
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
  window.dispatchEvent(new CustomEvent("aurax-theme-change", { detail: normalized }));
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

function AppRoutes() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) return <AuthCallback />;

  return (
    <>
      <ReferralTracker />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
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
              <Admin />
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
              <Spot />
            </Layout>
          }
        />
        <Route
          path="/futures"
          element={
            <Layout>
              <Futures />
            </Layout>
          }
        />
        <Route
          path="/wallet"
          element={
            <Layout>
              <Protected>
                <Wallet />
              </Protected>
            </Layout>
          }
        />
        <Route
          path="/verification-fees"
          element={
            <Layout>
              <Protected>
                <VerificationFees />
              </Protected>
            </Layout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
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
