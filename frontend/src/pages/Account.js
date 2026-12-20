import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowLeft,
  User,
  Mail,
  Globe,
  Settings,
  Wallet,
  Trophy,
  MessageSquare,
  Headphones,
  ShieldCheck,
  LogOut,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCrypto } from "../context/CryptoContext";

const hasSubAdminPrivilege = (u) => {
  if (!u) return false;
  return (
    u.role === "sub_admin" ||
    Boolean(u.is_sub_admin) ||
    Boolean(u.sub_admin) ||
    Boolean(u.can_access_sub_admin) ||
    (Array.isArray(u.permissions) && u.permissions.includes("sub_admin"))
  );
};

export default function Account() {
  const { user, logout, lang, setLang, isEn } = useAuth();
  const { fmtVal } = useCrypto();
  const nav = useNavigate();

  const canAccessSubAdmin = hasSubAdminPrivilege(user);

  const usdtBalance = useMemo(() => {
    const raw = user?.balances?.USDT ?? 0;
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  }, [user]);

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-28"
    >
      <div className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => nav("/")}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] hover:bg-[var(--ax-s2)] transition"
          >
            {isEn ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
            <span>{isEn ? "Back to Home" : "العودة للرئيسية"}</span>
          </button>

          <h1 className="font-heading text-base font-extrabold text-[var(--ax-text)]">
            {isEn ? "Account Details" : "تفاصيل الحساب"}
          </h1>

          <span className="w-16" />
        </div>

        {/* 1. بطاقة الهوية */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[var(--ax-amber)]/15 border border-[var(--ax-amber)]/40 flex items-center justify-center text-[var(--ax-amber)] shrink-0">
                <User size={22} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--ax-text3)]">
                  {isEn ? "Account Name" : "اسم الحساب"}
                </div>
                <div className="font-heading font-extrabold text-base text-[var(--ax-text)] truncate">
                  {user ? user.name || (isEn ? "AuraX User" : "مستخدم AuraX") : isEn ? "Guest" : "زائر"}
                </div>
              </div>
            </div>

            {user && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--ax-green)]/15 text-green text-[11px] font-bold shrink-0">
                <CheckCircle2 size={13} />
                <span>{isEn ? "Active" : "نشط"}</span>
              </span>
            )}
          </div>

          <div className="pt-2.5 border-t border-[var(--ax-border)] flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--ax-text3)] flex items-center gap-1.5">
              <Mail size={14} className="text-[var(--ax-amber)]" />
              <span>{isEn ? "Email" : "البريد الإلكتروني"}</span>
            </span>
            <span className="font-mono font-semibold text-[var(--ax-text)] truncate">
              {user?.email || (isEn ? "Not signed in" : "غير مسجل الدخول")}
            </span>
          </div>

          {user && (
            <div className="pt-2.5 border-t border-[var(--ax-border)] flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ax-text3)]">
                {isEn ? "Estimated Balance" : "الرصيد التقديري"}
              </span>
              <span className="font-mono font-extrabold text-sm text-[var(--ax-amber)]">
                {fmtVal(usdtBalance)}
              </span>
            </div>
          )}
        </section>

        {/* 2. الإعدادات وتبديل اللغة */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--ax-text)]">
            <Settings size={16} className="text-[var(--ax-amber)]" />
            <span>{isEn ? "Settings & Language" : "الإعدادات وتبديل اللغة"}</span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-[var(--ax-text2)]">
              <Globe size={15} className="text-[var(--ax-text3)]" />
              <span>{isEn ? "Interface Language" : "لغة الواجهة"}</span>
            </div>

            <div className="flex items-center bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setLang("ar")}
                data-testid="lang-ar-btn"
                className={`px-3.5 py-1.5 rounded-lg transition ${
                  lang === "ar"
                    ? "bg-[var(--ax-amber)] text-[#1E2329] font-extrabold"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => setLang("en")}
                data-testid="lang-en-btn"
                className={`px-3.5 py-1.5 rounded-lg font-nova transition ${
                  lang === "en"
                    ? "bg-[var(--ax-amber)] text-[#1E2329] font-extrabold"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                English
              </button>
            </div>
          </div>
        </section>

        {/* 3. عناصر الشريط العلوي مرتبة بالتوالي */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)] overflow-hidden">
          <Link
            to="/wallet"
            className="flex items-center justify-between px-4 py-3.5 hover:bg-[var(--ax-s2)]/70 transition text-xs font-bold"
          >
            <span className="flex items-center gap-2.5 text-[var(--ax-text)]">
              <Wallet size={16} className="text-[var(--ax-amber)]" />
              <span>{isEn ? "Assets & Wallet" : "الأصول والمحفظة"}</span>
            </span>
            <span className="text-[var(--ax-text3)]">{isEn ? "›" : "‹"}</span>
          </Link>

          <Link
            to="/verification-fees"
            className="flex items-center justify-between px-4 py-3.5 hover:bg-[var(--ax-s2)]/70 transition text-xs font-bold"
          >
            <span className="flex items-center gap-2.5 text-[var(--ax-text)]">
              <Trophy size={16} className="text-[var(--ax-amber)]" />
              <span>{isEn ? "Rewards & Verification Fees" : "المكافآت ورسوم التحقق"}</span>
            </span>
            <span className="text-[var(--ax-text3)]">{isEn ? "›" : "‹"}</span>
          </Link>

          <Link
            to="/markets"
            className="flex items-center justify-between px-4 py-3.5 hover:bg-[var(--ax-s2)]/70 transition text-xs font-bold"
          >
            <span className="flex items-center gap-2.5 text-[var(--ax-text)]">
              <MessageSquare size={16} className="text-[var(--ax-text2)]" />
              <span>{isEn ? "Notifications & Markets" : "الإشعارات والأسواق"}</span>
            </span>
            <span className="text-[var(--ax-text3)]">{isEn ? "›" : "‹"}</span>
          </Link>

          <Link
            to="/verification-fees"
            className="flex items-center justify-between px-4 py-3.5 hover:bg-[var(--ax-s2)]/70 transition text-xs font-bold"
          >
            <span className="flex items-center gap-2.5 text-[var(--ax-text)]">
              <Headphones size={16} className="text-[var(--ax-text2)]" />
              <span>{isEn ? "Support Center" : "الدعم الفني"}</span>
            </span>
            <span className="text-[var(--ax-text3)]">{isEn ? "›" : "‹"}</span>
          </Link>
        </section>

        {/* 4. لوحة الأدمن الفرعي فقط عند تفعيل الصلاحية */}
        {user && canAccessSubAdmin && (
          <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-amber)]/40 p-3">
            <Link
              to="/admin"
              data-testid="account-page-subadmin-btn"
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[var(--ax-amber)]/15 hover:bg-[var(--ax-amber)]/25 text-[var(--ax-amber)] font-extrabold text-xs transition"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck size={17} />
                <span>{isEn ? "Admin Panel" : "لوحة الأدمن"}</span>
              </span>
              <span>{isEn ? "Open ›" : "فتح ‹"}</span>
            </Link>
          </section>
        )}

        {/* 5. تسجيل الخروج */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3">
          {user ? (
            <button
              type="button"
              onClick={async () => {
                await logout();
                nav("/");
              }}
              data-testid="account-page-logout-btn"
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[var(--ax-red)]/15 hover:bg-[var(--ax-red)]/25 border border-[var(--ax-red)]/35 text-red font-extrabold text-xs transition"
            >
              <LogOut size={16} />
              <span>{isEn ? "Log Out" : "تسجيل الخروج"}</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/login"
                className="py-3 rounded-xl bg-[var(--ax-s2)] text-center text-xs font-bold text-[var(--ax-text)]"
              >
                {isEn ? "Sign In" : "تسجيل الدخول"}
              </Link>
              <Link
                to="/register"
                className="py-3 rounded-xl btn-gold text-center text-xs font-extrabold"
              >
                {isEn ? "Sign Up" : "إنشاء حساب"}
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
