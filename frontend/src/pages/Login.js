import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";

function googleLogin() {
  const supabaseUrl = "https://txfbymcnrccquwshxgxe.supabase.co";
  const redirectUrl = window.location.origin + "/wallet";
  window.location.href = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(
    redirectUrl
  )}`;
}

export default function Login() {
  const { applyAuth } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      applyAuth(data);
      toast.success("مرحباً بعودتك");
      nav(data.user.role === "admin" ? "/admin" : "/wallet");
    } catch (e) {
      const msg = apiErr(e.response?.data?.detail);
      toast.error(msg);
      if (e.response?.status === 403 && msg.includes("مفعّل"))
        nav(`/register?verify=${encodeURIComponent(email)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center px-4 bg-[#0B0E11] text-[#EAECEF]"
      style={{
        background:
          "radial-gradient(circle at 30% 20%,rgba(240,185,11,0.08),transparent 40%), #0B0E11",
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-[#181A20] border border-[#2B3139] p-8 fade-up">
        <Link to="/" className="flex items-center gap-2 justify-center mb-6">
          <div
            className="w-8 h-8 rounded-md flex items-center justify-center font-heading font-black text-[#181A20]"
            style={{ background: "linear-gradient(135deg,#F0B90B,#FCD535)" }}
          >
            B
          </div>
          <span className="font-heading text-xl font-extrabold text-[#F0B90B]">
            BINANCE<span className="text-[#EAECEF]">X</span>
          </span>
        </Link>
        <h1 className="font-heading text-2xl font-bold text-center mb-1">تسجيل الدخول</h1>
        <p className="text-sm text-[#848E9C] text-center mb-6">أهلاً بك مجدداً في BinanceX</p>
        <form onSubmit={submit} className="space-y-3">
          <input
            data-testid="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="البريد الإلكتروني"
            className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md px-4 py-3 text-sm outline-none focus:border-[#F0B90B]"
          />
          <input
            data-testid="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="كلمة المرور"
            className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md px-4 py-3 text-sm outline-none focus:border-[#F0B90B]"
          />
          <button
            type="submit"
            disabled={busy}
            data-testid="login-submit"
            className="w-full py-3 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold disabled:opacity-60"
          >
            {busy ? "جارٍ الدخول…" : "دخول"}
          </button>
        </form>
        <div className="flex items-center gap-3 my-4 text-xs text-[#848E9C]">
          <div className="flex-1 h-px bg-[#2B3139]" />
          أو
          <div className="flex-1 h-px bg-[#2B3139]" />
        </div>
        <button
          onClick={googleLogin}
          data-testid="google-login-btn"
          className="w-full py-3 rounded-md bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-[#EAECEF] font-semibold text-sm flex items-center justify-center gap-2"
        >
          <span className="w-5 h-5 rounded-full bg-[#F0B90B] text-[#181A20] font-extrabold text-xs flex items-center justify-center">
            G
          </span>
          المتابعة عبر Google
        </button>
        <p className="text-center text-sm text-[#848E9C] mt-6">
          ليس لديك حساب؟{" "}
          <Link to="/register" className="text-[#F0B90B] font-semibold hover:underline">
            أنشئ حساباً
          </Link>
        </p>
      </div>
    </div>
  );
}
