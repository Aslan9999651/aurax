import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { MailCheck, Share2, Copy } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";

const REF_STORAGE_KEY = "aurax_pending_ref_code";

function googleLogin() {
  const supabaseUrl = "https://txfbymcnrccquwshxgxe.supabase.co";
  const refCode = (localStorage.getItem(REF_STORAGE_KEY) || "").trim();
  const redirectUrl = new URL(window.location.origin + "/wallet");
  if (refCode) redirectUrl.searchParams.set("ref", refCode);
  window.location.href = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectUrl.toString())}`;
}

export default function Register() {
  const { applyAuth } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [stage, setStage] = useState(params.get("verify") ? "verify" : "form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(params.get("verify") || "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [refCode, setRefCode] = useState(() => {
    const qRef = (params.get("ref") || "").trim().toUpperCase();
    if (qRef) {
      localStorage.setItem(REF_STORAGE_KEY, qRef);
      return qRef;
    }
    return (localStorage.getItem(REF_STORAGE_KEY) || "").trim().toUpperCase();
  });
  const [createdUser, setCreatedUser] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const qRef = (params.get("ref") || "").trim().toUpperCase();
    if (qRef) {
      localStorage.setItem(REF_STORAGE_KEY, qRef);
      setRefCode(qRef);
    }
  }, [params]);

  const doRegister = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const cleanRef = (refCode || localStorage.getItem(REF_STORAGE_KEY) || "").trim().toUpperCase() || null;
      const { data } = await api.post("/auth/register", {
        name,
        email,
        password,
        ref_code: cleanRef,
      });
      if (data?.status === "authenticated" && data?.user) {
        localStorage.removeItem(REF_STORAGE_KEY);
        applyAuth(data);
        setCreatedUser(data.user);
        toast.success("تم إنشاء حسابك وتفعيله بنجاح");
        nav("/wallet");
        return;
      }
      toast.success("أرسلنا رمز التأكيد إلى بريدك");
      setStage("verify");
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const doVerify = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/auth/verify", { email, code });
      localStorage.removeItem(REF_STORAGE_KEY);
      applyAuth(data);
      setCreatedUser(data?.user || null);
      toast.success("تم تفعيل حسابك بنجاح");
      nav("/wallet");
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await api.post("/auth/resend-code", { email });
      toast.success("تم إرسال رمز جديد");
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    }
  };

  const myRefLink = createdUser?.referral_code
    ? `${window.location.origin}/register?ref=${encodeURIComponent(createdUser.referral_code)}`
    : "";

  const copyRefLink = async () => {
    if (!myRefLink) return;
    try {
      await navigator.clipboard.writeText(myRefLink);
      toast.success("تم نسخ رابط الإحالة الخاص بك");
    } catch {
      toast.info(myRefLink);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center px-4 bg-[var(--ax-bg)] text-[var(--ax-text)]"
      style={{ background: "radial-gradient(circle at 70% 20%,rgba(240,185,11,0.08),transparent 40%)" }}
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

        {stage === "form" ? (
          <>
            <h1 className="font-heading text-2xl font-bold text-center mb-1">إنشاء حساب</h1>
            <p className="text-sm text-[var(--ax-text3)] text-center mb-6">ابدأ التداول على AuraX خلال دقيقة</p>
            <form onSubmit={doRegister} className="space-y-3">
              <input
                data-testid="register-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="الاسم"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
              <input
                data-testid="register-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="البريد الإلكتروني"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
              <input
                data-testid="register-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
              <input
                data-testid="register-ref"
                value={refCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setRefCode(val);
                  if (val) localStorage.setItem(REF_STORAGE_KEY, val);
                  else localStorage.removeItem(REF_STORAGE_KEY);
                }}
                placeholder="كود الإحالة (اختياري)"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-sm mono outline-none focus:border-[var(--ax-amber)]"
              />
              <button
                type="submit"
                disabled={busy}
                data-testid="register-submit"
                className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
              >
                {busy ? "جارٍ الإنشاء…" : "إنشاء الحساب"}
              </button>
            </form>

            {myRefLink && (
              <div className="mt-4 p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs space-y-1.5">
                <div className="flex items-center justify-between text-[var(--ax-text2)] font-semibold">
                  <span className="flex items-center gap-1">
                    <Share2 size={13} className="text-[var(--ax-amber)]" /> رابط إحالتك الخاص
                  </span>
                  <button type="button" onClick={copyRefLink} className="text-[var(--ax-amber)] flex items-center gap-1">
                    <Copy size={12} /> نسخ
                  </button>
                </div>
                <div className="mono text-[11px] text-[var(--ax-text3)] break-all">{myRefLink}</div>
              </div>
            )}

            <div className="flex items-center gap-3 my-4 text-xs text-[var(--ax-text3)]">
              <div className="flex-1 h-px bg-[var(--ax-border)]" />أو<div className="flex-1 h-px bg-[var(--ax-border)]" />
            </div>
            <button
              type="button"
              onClick={googleLogin}
              data-testid="google-register-btn"
              className="w-full py-3 rounded-lg bg-white text-[#1E2329] border border-[#E4E7EC] font-semibold text-sm flex items-center justify-center gap-2"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-4 h-4" />{" "}
              التسجيل عبر Google
            </button>

            <p className="text-center text-sm text-[var(--ax-text3)] mt-6">
              لديك حساب؟{" "}
              <Link to="/login" className="text-[var(--ax-amber)] font-semibold">
                سجّل الدخول
              </Link>
            </p>
          </>
        ) : (
          <>
            <div className="flex justify-center mb-3">
              <div className="w-12 h-12 rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-amber)]">
                <MailCheck />
              </div>
            </div>
            <h1 className="font-heading text-2xl font-bold text-center mb-1">تأكيد البريد</h1>
            <p className="text-sm text-[var(--ax-text3)] text-center mb-6">
              أدخل الرمز المكوّن من 6 أرقام المُرسل إلى<br />
              <span className="text-[var(--ax-text2)]">{email}</span>
            </p>
            <form onSubmit={doVerify} className="space-y-3">
              <input
                data-testid="verify-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="______"
                maxLength={6}
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-4 py-3 text-center mono text-2xl tracking-[0.5em] outline-none focus:border-[var(--ax-amber)]"
              />
              <button
                type="submit"
                disabled={busy}
                data-testid="verify-submit"
                className="w-full py-3 rounded-lg btn-gold font-bold disabled:opacity-60"
              >
                {busy ? "جارٍ التأكيد…" : "تأكيد وتفعيل"}
              </button>
            </form>
            <button onClick={resend} data-testid="resend-code" className="w-full text-center text-sm text-[var(--ax-amber)] mt-4">
              إعادة إرسال الرمز
            </button>
          </>
        )}
      </div>
    </div>
  );
}
