import React, { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Eye, EyeOff, ArrowRight, ShieldCheck, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";

function googleLogin() {
  const supabaseUrl = "https://txfbymcnrccquwshxgxe.supabase.co";
  const redirectUrl = window.location.origin + "/wallet";
  window.location.href = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectUrl)}`;
}

function generateCaptcha() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 5; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function Login() {
  const { applyAuth } = useAuth();
  const nav = useNavigate();

  // stages: email | password | otp | forgot_captcha | forgot_new_pass | forgot_otp
  const [stage, setStage] = useState("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState("");

  const [captchaExpected, setCaptchaExpected] = useState(() => generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetCode, setResetCode] = useState("");

  const [busy, setBusy] = useState(false);

  const refreshCaptcha = () => {
    setCaptchaExpected(generateCaptcha());
    setCaptchaInput("");
  };

  const handleEmailNext = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/auth/login/step-email", { email: email.trim().toLowerCase() });
      setStage("password");
    } catch (err) {
      toast.error(apiErr(err.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });
      if (data?.status === "otp_required") {
        setOtpCode("");
        setStage("otp");
        toast.success("تم إرسال رمز تأكيد الدخول إلى بريدك الإلكتروني");
        return;
      }
      applyAuth(data);
      toast.success("مرحباً بعودتك");
      nav(data.user?.role === "admin" ? "/admin" : "/wallet");
    } catch (err) {
      const msg = apiErr(err.response?.data?.detail);
      toast.error(msg);
      if (err.response?.status === 403 && msg.includes("مفعّل")) {
        nav(`/register?verify=${encodeURIComponent(email)}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLoginOtpSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/auth/login/verify-otp", {
        email: email.trim().toLowerCase(),
        password,
        otp_code: otpCode.trim(),
      });
      applyAuth(data);
      toast.success("تم تأكيد الدخول بنجاح");
      nav(data.user?.role === "admin" ? "/admin" : "/wallet");
    } catch (err) {
      toast.error(apiErr(err.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotCaptchaNext = (e) => {
    e.preventDefault();
    if (captchaInput.trim().toUpperCase() !== captchaExpected) {
      toast.error("رمز الكابتشا غير صحيح");
      refreshCaptcha();
      return;
    }
    setStage("forgot_new_pass");
  };

  const handleForgotNewPassNext = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("كلمتا المرور غير متطابقتين");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/forgot-password/request", {
        email: email.trim().toLowerCase(),
        captcha_answer: captchaInput.trim().toUpperCase(),
        captcha_expected: captchaExpected,
      });
      setResetCode("");
      setStage("forgot_otp");
      toast.success("تم إرسال رمز التحقق إلى بريدك الإلكتروني");
    } catch (err) {
      toast.error(apiErr(err.response?.data?.detail));
      refreshCaptcha();
      setStage("forgot_captcha");
    } finally {
      setBusy(false);
    }
  };

  const handleForgotOtpConfirm = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/auth/forgot-password/confirm", {
        email: email.trim().toLowerCase(),
        code: resetCode.trim(),
        new_password: newPassword,
      });
      toast.success("تم تعيين كلمة المرور الجديدة، أعد إدخال بريدك للدخول");
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setResetCode("");
      setStage("email");
    } catch (err) {
      toast.error(apiErr(err.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const headerTitle = useMemo(() => {
    if (stage === "email" || stage === "password") return "تسجيل الدخول";
    if (stage === "otp") return "رمز تأكيد الدخول";
    if (stage === "forgot_captcha") return "التحقق الأمني";
    if (stage === "forgot_new_pass") return "إعادة تعيين كلمة المرور";
    return "تأكيد كلمة المرور الجديدة";
  }, [stage]);

  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center px-4 bg-[var(--ax-bg)] text-[var(--ax-text)]"
      style={{ background: "radial-gradient(circle at 30% 20%,rgba(240,185,11,0.08),transparent 40%)" }}
    >
      <div className="w-full max-w-md panel p-8 fade-up">
        <Link to="/" className="flex items-center gap-2 justify-center mb-6">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center font-heading font-extrabold text-[#1E2329]"
            style={{ background: "linear-gradient(135deg,#F0B90B,#D4A006)" }}
          >
            A
          </div>
          <span className="font-heading text-xl font-extrabold">
            Aura<span className="text-[var(--ax-amber)]">X</span>
          </span>
        </Link>

        <h1 className="font-heading text-2xl font-bold text-center mb-1">{headerTitle}</h1>
        <p className="text-sm text-[var(--ax-text3)] text-center mb-6">
          {stage === "email" && "أدخل بريدك الإلكتروني للمتابعة"}
          {stage === "password" && email}
          {stage === "otp" && `أدخل الرمز المرسل إلى ${email}`}
          {stage === "forgot_captcha" && "أكمل التحقق البصري لمتابعة استعادة الحساب"}
          {stage === "forgot_new_pass" && `تعيين كلمة مرور جديدة لـ ${email}`}
          {stage === "forgot_otp" && `أدخل رمز التأكيد المرسل إلى ${email}`}
        </p>

        {stage === "email" && (
          <>
            <form onSubmit={handleEmailNext} className="space-y-3">
              <input
                data-testid="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="البريد الإلكتروني"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
              <button
                type="submit"
                disabled={busy}
                data-testid="login-next"
                className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
              >
                {busy ? "جارٍ التحقق…" : "التالي"}
              </button>
            </form>

            <div className="flex items-center gap-3 my-4 text-xs text-[var(--ax-text3)]">
              <div className="flex-1 h-px bg-[var(--ax-border)]" />أو<div className="flex-1 h-px bg-[var(--ax-border)]" />
            </div>

            <button
              type="button"
              onClick={googleLogin}
              data-testid="google-login-btn"
              className="w-full py-3 rounded-lg bg-white text-[#1E2329] border border-[#E4E7EC] font-semibold text-sm flex items-center justify-center gap-2"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-4 h-4" />
              المتابعة عبر Google
            </button>

            <p className="text-center text-sm text-[var(--ax-text3)] mt-6">
              ليس لديك حساب؟{" "}
              <Link to="/register" className="text-[var(--ax-amber)] font-semibold">
                أنشئ حساباً
              </Link>
            </p>
          </>
        )}

        {stage === "password" && (
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div className="relative">
              <input
                data-testid="login-password"
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 pl-11 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="إظهار أو إخفاء كلمة المرور"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)] hover:text-[var(--ax-amber)]"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  refreshCaptcha();
                  setStage("forgot_captcha");
                }}
                className="text-[var(--ax-amber)] font-semibold hover:underline"
              >
                نسيت كلمة المرور؟
              </button>
              <button
                type="button"
                onClick={() => setStage("email")}
                className="text-[var(--ax-text3)] flex items-center gap-1 hover:text-[var(--ax-text)]"
              >
                <ArrowRight size={14} /> تغيير البريد
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              data-testid="login-submit"
              className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
            >
              {busy ? "جارٍ الدخول…" : "دخول"}
            </button>
          </form>
        )}

        {stage === "otp" && (
          <form onSubmit={handleLoginOtpSubmit} className="space-y-3">
            <div className="flex justify-center mb-2">
              <div className="w-12 h-12 rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-amber)]">
                <ShieldCheck />
              </div>
            </div>
            <input
              required
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="______"
              className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-center mono text-2xl tracking-[0.5em] outline-none focus:border-[var(--ax-amber)]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
            >
              {busy ? "جارٍ التأكيد…" : "تأكيد والدخول"}
            </button>
            <button
              type="button"
              onClick={() => setStage("password")}
              className="w-full text-center text-xs text-[var(--ax-text3)] mt-2"
            >
              العودة إلى كلمة المرور
            </button>
          </form>
        )}

        {stage === "forgot_captcha" && (
          <form onSubmit={handleForgotCaptchaNext} className="space-y-3">
            <div className="flex items-center justify-between bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3">
              <span className="mono text-xl font-extrabold tracking-[0.35em] text-[var(--ax-amber)] select-none">
                {captchaExpected}
              </span>
              <button
                type="button"
                onClick={refreshCaptcha}
                className="text-xs text-[var(--ax-text2)] flex items-center gap-1"
              >
                <RefreshCw size={14} /> تحديث
              </button>
            </div>
            <input
              required
              value={captchaInput}
              onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
              placeholder="أدخل رمز الكابتشا الظاهر"
              className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm mono outline-none focus:border-[var(--ax-amber)]"
            />
            <button type="submit" className="w-full py-3 rounded-lg btn-gold font-bold">
              متابعة
            </button>
            <button
              type="button"
              onClick={() => setStage("password")}
              className="w-full text-center text-xs text-[var(--ax-text3)]"
            >
              إلغاء والعودة
            </button>
          </form>
        )}

        {stage === "forgot_new_pass" && (
          <form onSubmit={handleForgotNewPassNext} className="space-y-3">
            <div className="relative">
              <input
                type={showNewPassword ? "text" : "password"}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="كلمة المرور الجديدة"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 pl-11 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((p) => !p)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
              >
                {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <input
              type={showNewPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="تأكيد كلمة المرور الجديدة"
              className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm outline-none focus:border-[var(--ax-amber)]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
            >
              {busy ? "جارٍ إرسال الرمز…" : "إرسال رمز التأكيد"}
            </button>
          </form>
        )}

        {stage === "forgot_otp" && (
          <form onSubmit={handleForgotOtpConfirm} className="space-y-3">
            <input
              required
              maxLength={6}
              value={resetCode}
              onChange={(e) => setResetCode(e.target.value)}
              placeholder="______"
              className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-center mono text-2xl tracking-[0.5em] outline-none focus:border-[var(--ax-amber)]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
            >
              {busy ? "جارٍ التأكيد…" : "تأكيد والعودة لتسجيل الدخول"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
