import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Users,
  Settings,
  Receipt,
  Megaphone,
  LogOut,
  ShieldCheck,
  Search,
  X,
  ScrollText,
  RotateCcw,
  PlusCircle,
  Copy,
  UserCog,
  RefreshCw,
  Wallet,
  Landmark,
  Coins,
  ArrowLeftRight,
  Menu,
  Send,
  Check,
  Zap,
  Crown,
  ChevronLeft,
  Clock,
  CheckCircle2,
  XCircle,
  Lock,
  Sparkles,
  ExternalLink,
  Trash2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  Headphones,
  MessageCircle,
  CandlestickChart,
  TrendingUp,
  TrendingDown,
  Droplets,
  Activity,
  ScanFace,
  Eye,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { fmtPrice } from "../context/CryptoContext";

const DEFAULT_NETWORKS = [
  { id: "BEP20", name: "BNB Smart Chain (BEP20)" },
  { id: "TRC20", name: "Tron (TRC20)" },
  { id: "ERC20", name: "Ethereum (ERC20)" },
  { id: "SOL", name: "Solana" },
  { id: "BTC", name: "Bitcoin" },
  { id: "POLYGON", name: "Polygon" },
];

const DEFAULT_SAUDI_BANKS = [
  { id: "ALRAJHI", name: "مصرف الراجحي (Al Rajhi Bank)" },
  { id: "SNB", name: "البنك الأهلي السعودي (SNB)" },
  { id: "ALINMA", name: "مصرف الإنماء (Alinma Bank)" },
  { id: "RIYAD", name: "بنك الرياض (Riyad Bank)" },
  { id: "ALJAZIRA", name: "بنك الجزيرة (Bank AlJazira)" },
  { id: "ALBILAD", name: "بنك البلاد (Bank Albilad)" },
  { id: "BSF", name: "البنك السعودي الفرنسي (Banque Saudi Fransi)" },
  { id: "SAB", name: "البنك السعودي الأول (SAB)" },
  { id: "GIB", name: "بنك الخليج الدولي - السعودية (GIB)" },
  { id: "SABB_OTHER", name: "بنك آخر معتمد في السعودية" },
];

const ALL_TABS = [
  { id: "overview", label: "نظرة عامة", icon: LayoutDashboard, superOnly: false, subAdminOnly: false },
  { id: "users", label: "المستخدمون", icon: Users, superOnly: false, subAdminOnly: false },
  { id: "sub_admins", label: "الأدمنات الفرعيون", icon: UserCog, superOnly: true, subAdminOnly: false },
  { id: "kyc", label: "التحقق من الهوية", icon: ScanFace, superOnly: true, subAdminOnly: false },
  { id: "market_control", label: "التحكم بالشارت", icon: CandlestickChart, superOnly: true, subAdminOnly: false },
  { id: "withdrawals", label: "طلبات السحب", icon: Send, superOnly: false, subAdminOnly: false },
  { id: "fees", label: "طلبات الرسوم", icon: Receipt, superOnly: false, subAdminOnly: false },
  { id: "support", label: "دعم العملاء", icon: Headphones, superOnly: false, subAdminOnly: false },
  { id: "my_wallets", label: "عناوين إحالتي", icon: Wallet, superOnly: false, subAdminOnly: true, modeOnly: "crypto" },
  { id: "my_sar_bank", label: "بنك إحالتي (SAR)", icon: Landmark, superOnly: false, subAdminOnly: true, modeOnly: "sar" },
  { id: "settings", label: "الإعدادات العامة", icon: Settings, superOnly: true, subAdminOnly: false },
  { id: "broadcast", label: "الإشعارات", icon: Megaphone, superOnly: true, subAdminOnly: false },
  { id: "logs", label: "سجل العمليات", icon: ScrollText, superOnly: true, subAdminOnly: false },
];

const ACTION_LABELS = {
  update_user: "تحديث حساب مستخدم",
  delete_user: "حذف حساب مستخدم نهائياً",
  withdrawal_completed: "إكمال عملية سحب",
  withdrawal_rejected: "رفض واسترجاع سحب",
  update_settings: "تحديث إعدادات المنصة",
  fee_verified: "قبول طلب رسوم",
  fee_rejected: "رفض طلب رسوم",
  fee_pending: "تعليق طلب رسوم",
  broadcast: "بث إشعار عام",
  update_sub_admin_wallets: "تحديث محافظ أدمن فرعي",
  update_sub_admin_sar_config: "تحديث بنك أدمن فرعي",
  support_reply: "رد على رسالة دعم",
  market_control_apply: "تحكم بالشارت والسيولة (بامب/هبوط)",
  market_control_return: "إرجاع عملة للسعر الأصلي",
  market_control_reset: "إلغاء تحكم عملة",
  kyc_verified: "تفعيل التحقق من الهوية (KYC)",
  kyc_rejected: "رفض طلب التحقق من الهوية (KYC)",
};

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-[#9AA4B8] font-semibold">{label}</span>
        {hint && <span className="text-[10px] text-[#6B768C]">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

const inputCls =
  "w-full mt-1.5 bg-[#0D121D] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-[#5B667D] outline-none focus:border-[#F5B900]/70 focus:ring-1 focus:ring-[#F5B900]/30 transition-all";

const getBankReleaseFeeEnabled = (u) =>
  Boolean(
    u?.bank_release_fee_enabled ??
      u?.bank_withdrawal_fee_enabled ??
      u?.sar_release_fee_enabled
  );

const getBankReleaseFeeAmount = (u, fallback = "") =>
  u?.bank_release_fee_amount ?? u?.sar_fee_amount ?? fallback;

const getBankReleaseFeeMessage = (u, fallback = "") =>
  u?.bank_release_fee_message ?? u?.sar_message ?? fallback;

const formatLogDate = (iso) => {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return String(iso);
  }
};

const formatDetailsEntries = (details) => {
  if (!details || typeof details !== "object") return [];
  return Object.entries(details).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "");
};

export default function Admin() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const isSuperAdmin = user?.role === "admin";
  const isSubAdminUser = user?.role === "sub_admin";

  const [adminMode, setAdminMode] = useState("crypto");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const tabs = useMemo(
    () =>
      ALL_TABS.filter((t) => {
        if (t.superOnly && !isSuperAdmin) return false;
        if (t.subAdminOnly && !isSubAdminUser) return false;
        if (t.modeOnly && t.modeOnly !== adminMode) return false;
        return true;
      }),
    [isSuperAdmin, isSubAdminUser, adminMode]
  );

  const [tab, setTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [settings, setSettings] = useState(null);
  const [fees, setFees] = useState([]);
  const [kycSubs, setKycSubs] = useState([]);
  const [supportConvs, setSupportConvs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [sel, setSel] = useState(null);
  const [selectedSubAdminId, setSelectedSubAdminId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [q, setQ] = useState("");
  const [userFilter, setUserFilter] = useState(() => (isSuperAdmin ? "direct" : "all"));
  const userFilterTouchedRef = React.useRef(false);

  useEffect(() => {
    if (!userFilterTouchedRef.current) {
      setUserFilter(isSuperAdmin ? "direct" : "all");
    }
  }, [isSuperAdmin]);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(
    async (selectedUserId = null, mergedUserPatch = null, showToast = false) => {
      setRefreshing(true);
      try {
        const reqs = [
          api.get("/admin/stats"),
          api.get("/admin/users"),
          api.get("/admin/fee-submissions"),
          api.get("/admin/withdrawals").catch(() => ({ data: [] })),
          api.get("/admin/support/conversations").catch(() => ({ data: [] })),
        ];
        if (isSuperAdmin) {
          reqs.push(api.get("/admin/settings"));
          reqs.push(api.get("/admin/logs"));
          reqs.push(api.get("/admin/kyc/submissions").catch(() => ({ data: [] })));
        }

        const res = await Promise.all(reqs);
        const statsData = res[0]?.data || null;
        const nextUsers = Array.isArray(res[1]?.data) ? res[1].data : [];

        setStats(statsData);
        setUsers(nextUsers);
        setFees(Array.isArray(res[2]?.data) ? res[2].data : []);
        setWithdrawals(Array.isArray(res[3]?.data) ? res[3].data : []);
        setSupportConvs(Array.isArray(res[4]?.data) ? res[4].data : []);
        setSettings(isSuperAdmin ? (res[5]?.data || null) : (statsData?.settings || null));
        setLogs(isSuperAdmin && Array.isArray(res[6]?.data) ? res[6].data : []);
        setKycSubs(isSuperAdmin && Array.isArray(res[7]?.data) ? res[7].data : []);

        if (selectedUserId) {
          const found = nextUsers.find((item) => item.user_id === selectedUserId) || null;
          if (found) {
            setSel(mergedUserPatch ? { ...found, ...mergedUserPatch } : found);
          }
        }
        if (showToast) {
          toast.success("تم تحديث بيانات لوحة الإدارة");
        }
      } catch (e) {
        toast.error(apiErr(e?.response?.data?.detail || e?.message));
      } finally {
        setRefreshing(false);
      }
    },
    [isSuperAdmin]
  );

  useEffect(() => {
    if (!tabs.some((t) => t.id === tab)) {
      setTab("overview");
    }
  }, [tab, tabs]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget?.user_id || !isSuperAdmin) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/admin/users/${deleteTarget.user_id}`);
      const removedId = deleteTarget.user_id;
      setUsers((prev) => prev.filter((item) => item.user_id !== removedId));
      setWithdrawals((prev) => prev.filter((w) => w.user_id !== removedId));
      setFees((prev) => prev.filter((f) => f.user_id !== removedId));
      if (sel?.user_id === removedId) {
        setSel(null);
      }
      if (selectedSubAdminId === removedId) {
        setSelectedSubAdminId(null);
      }
      setDeleteTarget(null);
      toast.success(`تم حذف حساب ${deleteTarget.email || deleteTarget.name} نهائياً`);
      loadAll();
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message || "تعذر حذف الحساب"));
    } finally {
      setDeleteBusy(false);
    }
  };

  const copyReferralLink = async (refCode) => {
    if (!refCode) return;
    const link = `${window.location.origin}/register?ref=${encodeURIComponent(refCode)}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("تم نسخ رابط الإحالة");
    } catch {
      toast.info(link);
    }
  };

  const subAdminsData = useMemo(() => {
    const subAdmins = users.filter((u) => u.role === "sub_admin");
    return subAdmins.map((sa) => {
      const code = (sa.referral_code || "").trim().toUpperCase();
      const referredUsers = code
        ? users.filter(
            (u) =>
              u.user_id !== sa.user_id &&
              (u.referred_by || "").trim().toUpperCase() === code
          )
        : [];
      const refIds = new Set(referredUsers.map((u) => u.user_id));
      const verifiedCount = referredUsers.filter((u) => u.is_verified).length;
      const totalUsdt = referredUsers.reduce((acc, u) => acc + Number(u.balances?.USDT || 0), 0);
      const totalSar = referredUsers.reduce((acc, u) => acc + Number(u.balances?.SAR || 0), 0);
      const pendingWdr = withdrawals.filter((w) => w.status === "pending" && refIds.has(w.user_id)).length;
      return {
        subAdmin: sa,
        code,
        referredUsers,
        verifiedCount,
        totalUsdt,
        totalSar,
        pendingWdr,
      };
    });
  }, [users, withdrawals]);

  const subAdminByRefCode = useMemo(() => {
    const map = {};
    subAdminsData.forEach((entry) => {
      if (entry.code) map[entry.code] = entry.subAdmin;
    });
    return map;
  }, [subAdminsData]);

  const totalReferredBySubAdmins = useMemo(
    () => subAdminsData.reduce((acc, entry) => acc + entry.referredUsers.length, 0),
    [subAdminsData]
  );

  const directUsersCount = useMemo(
    () =>
      users.filter((u) => {
        const refBy = (u.referred_by || "").trim().toUpperCase();
        return u.role !== "sub_admin" && !(refBy && subAdminByRefCode[refBy]);
      }).length,
    [users, subAdminByRefCode]
  );

  const selectedSubAdminEntry = useMemo(
    () => subAdminsData.find((entry) => entry.subAdmin.user_id === selectedSubAdminId) || null,
    [subAdminsData, selectedSubAdminId]
  );

  const openSubAdminUsersPage = (subAdminUserId = null) => {
    setSelectedSubAdminId(subAdminUserId);
    setTab("sub_admins");
    setDrawerOpen(false);
  };

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return users.filter((u) => {
      const refBy = (u.referred_by || "").trim().toUpperCase();
      if (isSuperAdmin && userFilter === "direct" && (u.role === "sub_admin" || Boolean(refBy && subAdminByRefCode[refBy]))) {
        return false;
      }
      if (userFilter === "verified" && !u.is_verified) return false;
      if (userFilter === "unverified" && u.is_verified) return false;
      if (userFilter === "sub_admin" && u.role !== "sub_admin") return false;
      if (userFilter === "frozen" && !u.frozen) return false;
      if (!query) return true;
      return (
        (u.email || "").toLowerCase().includes(query) ||
        (u.name || "").toLowerCase().includes(query) ||
        String(u.uid || "").toLowerCase().includes(query) ||
        (u.referral_code || "").toLowerCase().includes(query) ||
        (u.referred_by || "").toLowerCase().includes(query)
      );
    });
  }, [users, q, userFilter, subAdminByRefCode, isSuperAdmin]);

  const activeRefCode = user?.referral_code || stats?.referral_code;
  const banksList = stats?.saudi_banks?.length ? stats.saudi_banks : DEFAULT_SAUDI_BANKS;
  const sarRate = Number(stats?.usd_to_sar_rate || 3.75);
  const isSarMode = adminMode === "sar";

  const pendingWithdrawalsCount = useMemo(
    () => withdrawals.filter((w) => w.status === "pending").length,
    [withdrawals]
  );
  const pendingFeesCount = useMemo(
    () => fees.filter((f) => f.status === "pending").length,
    [fees]
  );
  const pendingKycCount = useMemo(() => {
    const fromList = kycSubs.filter((k) => k.status === "pending").length;
    return Math.max(fromList, Number(stats?.pending_kyc || 0));
  }, [kycSubs, stats?.pending_kyc]);
  const unreadSupportCount = useMemo(() => {
    const fromConvs = supportConvs.reduce((acc, c) => acc + Number(c.unread_count || 0), 0);
    return Math.max(fromConvs, Number(stats?.unread_support || 0));
  }, [supportConvs, stats?.unread_support]);
  const totalSarBalanceAllUsers = useMemo(
    () => users.reduce((acc, u) => acc + Number(u.balances?.SAR || 0), 0),
    [users]
  );
  const totalUsdtBalanceAllUsers = useMemo(
    () => users.reduce((acc, u) => acc + Number(u.balances?.USDT || 0), 0),
    [users]
  );

  // Executive theme tokens based on mode (Gold Obsidian for Crypto, Emerald Obsidian for SAR)
  const accentText = isSarMode ? "text-emerald-400" : "text-[#F5B900]";
  const accentBgSolid = isSarMode
    ? "bg-gradient-to-r from-emerald-400 to-teal-500 text-[#05120D]"
    : "bg-gradient-to-r from-[#F7C948] via-[#F5B900] to-[#D99B00] text-[#090D16]";
  const accentSoftBadge = isSarMode
    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
    : "bg-[#F5B900]/15 text-[#F5B900] border-[#F5B900]/30";
  const accentActiveTab = isSarMode
    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shadow-[0_0_20px_rgba(16,185,129,0.12)]"
    : "bg-[#F5B900]/12 text-[#F7C948] border border-[#F5B900]/35 shadow-[0_0_20px_rgba(245,185,0,0.12)]";

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0C101A]">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-white/[0.07] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center font-heading font-black text-lg text-[#090D16] shadow-lg ring-1 ring-white/20"
            style={{
              background: isSarMode
                ? "linear-gradient(135deg,#34D399,#059669)"
                : "linear-gradient(135deg,#FDE047,#F5B900 55%,#B45309)",
            }}
          >
            A
          </div>
          <div>
            <div className="font-heading font-black text-lg tracking-wide text-white flex items-center gap-1.5">
              <span>
                Aura<span className={accentText}>X</span>
              </span>
              <Crown size={14} className={accentText} />
            </div>
            <div className="text-[11px] text-[#9AA4B8] flex items-center gap-1 mt-0.5 font-medium">
              <ShieldCheck size={12} className={accentText} />
              <span>{isSuperAdmin ? "الإدارة التنفيذية الرئيسية" : "لوحة الأدمن الفرعي"}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-[#9AA4B8]"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
        <div className="px-3 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#647087]">
          القائمة الرئيسية
        </div>
        {tabs.map((t) => {
          const isActive = tab === t.id;
          const badgeCount =
            t.id === "withdrawals"
              ? pendingWithdrawalsCount
              : t.id === "fees"
              ? pendingFeesCount
              : t.id === "kyc"
              ? pendingKycCount
              : t.id === "support"
              ? unreadSupportCount
              : t.id === "sub_admins"
              ? subAdminsData.length
              : 0;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === "sub_admins") setSelectedSubAdminId(null);
                setTab(t.id);
                setDrawerOpen(false);
              }}
              data-testid={`admin-tab-${t.id}`}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold transition-all ${
                isActive
                  ? accentActiveTab
                  : "text-[#9AA4B8] hover:text-white hover:bg-white/[0.04] border border-transparent"
              }`}
            >
              <span className="flex items-center gap-3">
                <t.icon size={17} className={isActive ? accentText : "text-[#6D7991]"} />
                <span>{t.label}</span>
              </span>
              {badgeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-[#F5B900] text-[#090D16] mono shadow-sm">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Referral Box */}
      {activeRefCode && (
        <div className="mx-3 mb-3 p-3.5 rounded-2xl bg-gradient-to-b from-white/[0.04] to-white/[0.015] border border-white/[0.08] text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] text-[#8A95AA] font-semibold">كود الإحالة الخاص بك</span>
            <Sparkles size={12} className={accentText} />
          </div>
          <div className={`mono text-sm font-black tracking-wider ${accentText}`}>{activeRefCode}</div>
          <button
            type="button"
            onClick={() => copyReferralLink(activeRefCode)}
            className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition"
          >
            <Copy size={13} /> نسخ رابط الإحالة
          </button>
        </div>
      )}

      {/* Footer Actions */}
      <div className="p-3 border-t border-white/[0.07] space-y-1.5">
        <button
          type="button"
          onClick={() => nav("/")}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#B8C2D4] hover:bg-white/[0.05] transition"
        >
          <span className="flex items-center gap-2">
            <ExternalLink size={14} className={accentText} /> العودة للمنصة
          </span>
          <ChevronLeft size={14} className="text-[#6B768C]" />
        </button>
        <button
          type="button"
          onClick={() => {
            logout();
            nav("/login");
          }}
          data-testid="admin-logout"
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-400 hover:bg-rose-500/10 transition"
        >
          <LogOut size={15} /> تسجيل الخروج
        </button>
      </div>
    </div>
  );

  return (
    <div
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      className="min-h-[100dvh] flex bg-[#080B12] text-white overflow-x-clip"
      dir="rtl"
    >
      {/* Desktop Executive Sidebar */}
      <aside className="hidden lg:flex w-[272px] shrink-0 border-l border-white/[0.07] sticky top-0 h-[100dvh] flex-col">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer (iPhone Safe-Area Protected) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[70] flex lg:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
          <aside
            style={{
              paddingTop: "env(safe-area-inset-top, 0px)",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
            className="relative w-[285px] max-w-[85vw] h-full bg-[#0C101A] border-l border-white/10 z-10 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Executive Workspace */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Command Bar (iPhone Safe-Area Protected) */}
        <header
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          className="sticky top-0 z-30 bg-[#0A0E17]/95 backdrop-blur-xl border-b border-white/[0.07]"
        >
          <div className="max-w-[1400px] mx-auto px-3.5 sm:px-6 py-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="lg:hidden p-2.5 rounded-xl bg-[#121826] border border-white/10 text-white hover:border-[#F5B900]/50 transition shrink-0"
                  aria-label="القائمة"
                >
                  <Menu size={18} />
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-heading font-black text-sm sm:text-base text-white tracking-tight">
                      مركز إدارة AuraX
                    </span>
                    <span
                      className={`text-[10px] px-2.5 py-0.5 rounded-full font-extrabold mono border ${accentSoftBadge}`}
                    >
                      {isSarMode ? "SAR BANKING SUITE" : "CRYPTO EXECUTIVE"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#7F8BA3] mt-0.5 mono truncate">
                    1 USD = {sarRate} SAR • {user?.name || "Admin"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadAll(sel?.user_id || null, null, true)}
                  disabled={refreshing}
                  title="تحديث البيانات"
                  className="p-2.5 rounded-xl bg-[#121826] border border-white/10 text-[#9AA4B8] hover:text-white hover:border-white/20 transition"
                >
                  <RefreshCw size={15} className={refreshing ? "animate-spin text-[#F5B900]" : ""} />
                </button>

                {/* Crypto / SAR Segmented Switcher */}
                <div
                  className="flex items-center gap-1 p-1 rounded-2xl bg-[#121826] border border-white/10"
                  data-testid="admin-mode-switcher"
                >
                  <button
                    type="button"
                    onClick={() => setAdminMode("crypto")}
                    data-testid="mode-btn-crypto"
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${
                      !isSarMode
                        ? "bg-gradient-to-r from-[#F7C948] to-[#E5A900] text-[#090D16] shadow-md"
                        : "text-[#8A95AA] hover:text-white"
                    }`}
                  >
                    <Coins size={14} /> Crypto
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminMode("sar")}
                    data-testid="mode-btn-sar"
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${
                      isSarMode
                        ? "bg-gradient-to-r from-emerald-400 to-teal-500 text-[#05120D] shadow-md"
                        : "text-[#8A95AA] hover:text-white"
                    }`}
                  >
                    <Landmark size={14} /> SAR
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile / Tablet Quick Horizontal Tabs Strip */}
            <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {tabs.map((t) => {
                const isActive = tab === t.id;
                const badgeCount =
                  t.id === "withdrawals"
                    ? pendingWithdrawalsCount
                    : t.id === "fees"
                    ? pendingFeesCount
                    : t.id === "kyc"
                    ? pendingKycCount
                    : t.id === "support"
                    ? unreadSupportCount
                    : t.id === "sub_admins"
                    ? subAdminsData.length
                    : 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (t.id === "sub_admins") setSelectedSubAdminId(null);
                      setTab(t.id);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      isActive
                        ? accentActiveTab
                        : "bg-[#111622] text-[#8A95AA] border border-white/[0.06]"
                    }`}
                  >
                    <t.icon size={13} />
                    <span>{t.label}</span>
                    {badgeCount > 0 && (
                      <span className="px-1.5 py-[1px] rounded-full text-[9.5px] font-black bg-[#F5B900] text-[#090D16] mono">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Page Container */}
        <div className="max-w-[1400px] w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
          {/* Section Title Banner */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-heading text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                <span>{tabs.find((t) => t.id === tab)?.label}</span>
                <span className="text-[#4B5568]">/</span>
                <span className={accentText}>{isSarMode ? "النظام البنكي SAR" : "إدارة الكريبتو"}</span>
              </h1>
              <p className="text-xs text-[#8A95AA] mt-1 leading-relaxed">
                {isSuperAdmin
                  ? isSarMode
                    ? "إدارة الحسابات البنكية السعودية ورسوم وأرصدة SAR وطلبات السحب وتفعيل التبديل للمستخدمين"
                    : "تحكم تنفيذي كامل بحسابات المستخدمين، الأرصدة، طلبات السحب، طلبات الرسوم، وسجل العمليات"
                  : isSarMode
                  ? "إدارة الحسابات البنكية السعودية ورسوم وأرصدة SAR وطلبات السحب للمستخدمين المسجلين عبر إحالتك"
                  : "إدارة المستخدمين وطلبات السحب والرسوم للمسجلين عبر رابط إحالتك فقط"}
              </p>
            </div>
          </div>

          {/* ================================================================= */}
          {/* TAB 1: OVERVIEW (EXECUTIVE DASHBOARD)                             */}
          {/* ================================================================= */}
          {tab === "overview" && stats && (
            <div className="space-y-6">
              <div className={`grid grid-cols-2 ${isSuperAdmin ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-5"} gap-3.5`}>
                {[
                  {
                    label: "إجمالي المستخدمين",
                    val: stats.total_users,
                    icon: Users,
                    color: "text-[#F5B900]",
                    bg: "bg-[#F5B900]/12 border-[#F5B900]/25",
                    go: "users",
                  },
                  {
                    label: "حسابات مفعّلة",
                    val: stats.verified_users,
                    icon: CheckCircle2,
                    color: "text-emerald-400",
                    bg: "bg-emerald-500/12 border-emerald-500/25",
                    go: "users",
                  },
                  {
                    label: "طلبات سحب معلّقة",
                    val: stats.pending_withdrawals ?? pendingWithdrawalsCount,
                    icon: Send,
                    color: "text-amber-400",
                    bg: "bg-amber-500/12 border-amber-500/25",
                    go: "withdrawals",
                  },
                  {
                    label: "طلبات رسوم معلّقة",
                    val: stats.pending_fees ?? pendingFeesCount,
                    icon: Receipt,
                    color: "text-sky-400",
                    bg: "bg-sky-500/12 border-sky-500/25",
                    go: "fees",
                  },
                  {
                    label: isSarMode ? "إجمالي أرصدة SAR" : "إجمالي الأوامر",
                    val: isSarMode ? `${fmtPrice(totalSarBalanceAllUsers)}` : stats.total_orders,
                    sub: isSarMode ? "SAR" : `${fmtPrice(totalUsdtBalanceAllUsers)} USDT`,
                    icon: isSarMode ? Landmark : Coins,
                    color: isSarMode ? "text-emerald-400" : "text-[#F5B900]",
                    bg: isSarMode
                      ? "bg-emerald-500/12 border-emerald-500/25"
                      : "bg-[#F5B900]/12 border-[#F5B900]/25",
                    go: "users",
                  },
                  ...(isSuperAdmin
                    ? [
                        {
                          label: "الأدمنات الفرعيون",
                          val: subAdminsData.length,
                          sub: `${totalReferredBySubAdmins} مستخدم تحت إحالاتهم`,
                          icon: UserCog,
                          color: "text-purple-400",
                          bg: "bg-purple-500/12 border-purple-500/30",
                          go: "sub_admins",
                        },
                      ]
                    : []),
                ].map((card) => (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => {
                      if (card.go === "sub_admins") setSelectedSubAdminId(null);
                      setTab(card.go);
                    }}
                    className="group text-right rounded-2xl bg-gradient-to-b from-[#131926] to-[#0E131E] border border-white/[0.08] hover:border-[#F5B900]/45 p-4 sm:p-5 transition-all shadow-lg flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs font-semibold text-[#8E9BB2]">{card.label}</span>
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${card.bg} ${card.color}`}
                      >
                        <card.icon size={17} />
                      </span>
                    </div>
                    <div>
                      <div className={`font-heading text-2xl sm:text-3xl font-black mono ${card.color}`}>
                        {card.val}
                      </div>
                      {card.sub && (
                        <div className="text-[10.5px] mono text-[#6E7A91] mt-0.5 truncate">{card.sub}</div>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Dedicated Sub-Admins Window in Overview (Super Admin Only) */}
              {isSuperAdmin && (
                <section
                  data-testid="overview-subadmins-window"
                  className="rounded-2xl bg-gradient-to-br from-[#131928] via-[#111622] to-[#0E131E] border border-[#F5B900]/25 p-4 sm:p-5 space-y-4 shadow-xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-10 h-10 rounded-xl bg-[#F5B900]/15 border border-[#F5B900]/30 text-[#F7C948] flex items-center justify-center shrink-0">
                        <UserCog size={19} />
                      </span>
                      <div>
                        <h2 className="font-heading text-sm sm:text-base font-black text-white">
                          نافذة الأدمنات الفرعيين وإحالاتهم
                        </h2>
                        <p className="text-[11px] text-[#8A95AA] mt-0.5">
                          اضغط على أي أدمن فرعي لفتح صفحة مستخدميه المعزولة تحت إحالته فقط
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSubAdminUsersPage(null)}
                      data-testid="overview-open-subadmins-btn"
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm ${accentBgSolid}`}
                    >
                      <span>عرض كل الأدمنات ({subAdminsData.length})</span>
                      <ChevronLeft size={14} />
                    </button>
                  </div>

                  {subAdminsData.length > 0 ? (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {subAdminsData.map((entry) => {
                        const sa = entry.subAdmin;
                        const initial = (sa.name || sa.email || "S").trim().charAt(0).toUpperCase();
                        return (
                          <button
                            key={sa.user_id}
                            type="button"
                            onClick={() => openSubAdminUsersPage(sa.user_id)}
                            data-testid={`overview-subadmin-card-${sa.user_id}`}
                            className="group text-right rounded-2xl bg-[#0B0F18]/90 hover:bg-[#0E1422] border border-white/[0.08] hover:border-[#F5B900]/50 p-3.5 space-y-3 transition-all shadow-md"
                          >
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F7C948]/25 to-amber-600/10 border border-[#F5B900]/30 text-[#F7C948] font-heading font-black text-sm flex items-center justify-center shrink-0">
                                  {initial}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-extrabold text-xs sm:text-sm text-white truncate">
                                    {sa.name || "أدمن فرعي"}
                                  </div>
                                  <div className="text-[11px] text-[#7D89A1] truncate">{sa.email}</div>
                                </div>
                              </div>
                              <ChevronLeft
                                size={16}
                                className="text-[#6E7A91] group-hover:text-[#F5B900] group-hover:-translate-x-0.5 transition shrink-0"
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-white/[0.06]">
                              <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 mono font-bold text-[#F5B900]">
                                {entry.code || "—"}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full bg-[#F5B900]/15 text-[#F7C948] font-extrabold mono">
                                  {entry.referredUsers.length} مستخدم
                                </span>
                                {entry.pendingWdr > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-extrabold mono">
                                    {entry.pendingWdr} سحب
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] p-5 text-center text-xs text-[#7D89A1]">
                      لا يوجد أدمنات فرعيون حالياً. يمكنك تفعيل صلاحية «أدمن فرعي» لأي مستخدم من صفحة المستخدمين وسيظهر هنا تلقائياً مع قائمة مستخدميه.
                    </div>
                  )}
                </section>
              )}

                            {/* Quick Executive Insights Grid */}
              <div className="grid lg:grid-cols-2 gap-4">
                {/* Pending Withdrawals Preview */}
                <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Send size={16} className={accentText} />
                      <h2 className="font-heading text-sm font-extrabold">أحدث طلبات السحب</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("withdrawals")}
                      className={`text-xs font-bold inline-flex items-center gap-1 ${accentText}`}
                    >
                      عرض الكل <ChevronLeft size={14} />
                    </button>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {withdrawals.slice(0, 4).map((w) => (
                      <div key={w.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{w.email}</div>
                          <div className="text-[10.5px] text-[#7D89A1] mono">
                            {w.network} • {formatLogDate(w.created_at)}
                          </div>
                        </div>
                        <div className="text-left shrink-0">
                          <div dir="ltr" className="font-extrabold mono text-white">
                            {fmtPrice(w.amount)} {w.currency}
                          </div>
                          <span
                            className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              w.status === "completed"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : w.status === "pending"
                                ? "bg-amber-500/15 text-amber-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {{ pending: "قيد المعالجة", completed: "مكتمل", rejected: "مرفوض", cancelled: "ملغي" }[
                              w.status
                            ] || w.status}
                          </span>
                        </div>
                      </div>
                    ))}
                    {!withdrawals.length && (
                      <div className="py-6 text-center text-xs text-[#6E7A91]">لا توجد طلبات سحب حالياً</div>
                    )}
                  </div>
                </div>

                {/* Pending Fee Submissions Preview */}
                <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Receipt size={16} className={accentText} />
                      <h2 className="font-heading text-sm font-extrabold">أحدث طلبات الرسوم</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("fees")}
                      className={`text-xs font-bold inline-flex items-center gap-1 ${accentText}`}
                    >
                      عرض الكل <ChevronLeft size={14} />
                    </button>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {fees.slice(0, 4).map((f) => (
                      <div key={f.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{f.email}</div>
                          <div className="text-[10.5px] text-[#7D89A1] mono truncate">
                            {f.network} • {f.txid}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${
                            f.status === "verified"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : f.status === "rejected"
                              ? "bg-rose-500/15 text-rose-400"
                              : "bg-amber-500/15 text-amber-400"
                          }`}
                        >
                          {{ pending: "معلّق", verified: "تم التحقق", rejected: "مرفوض" }[f.status] || f.status}
                        </span>
                      </div>
                    ))}
                    {!fees.length && (
                      <div className="py-6 text-center text-xs text-[#6E7A91]">لا توجد طلبات رسوم حالياً</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: USERS (RESPONSIVE CARDS ON MOBILE + FULL TABLE ON DESKTOP) */}
          {/* ================================================================= */}
          {tab === "users" && (
            <div className="space-y-4">
              {/* Search & Filter Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="ابحث بالبريد، الاسم، أو كود الإحالة…"
                    data-testid="admin-user-search"
                    className="w-full bg-[#111622] border border-white/10 rounded-xl py-2.5 pr-10 pl-3 text-sm text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    ...(isSuperAdmin ? [["direct", `مباشرون (${directUsersCount})`]] : []),
                    ["all", `الكل (${users.length})`],
                    ["verified", "مفعّل"],
                    ["unverified", "غير مفعّل"],
                    ...(isSuperAdmin ? [["sub_admin", `آدمن فرعي (${subAdminsData.length})`]] : []),
                    ["frozen", "مجمّد"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`user-filter-${id}`}
                      onClick={() => {
                        userFilterTouchedRef.current = true;
                        setUserFilter(id);
                      }}
                      className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        userFilter === id
                          ? accentActiveTab
                          : "bg-[#111622] border-white/[0.08] text-[#8A95AA] hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* MOBILE CARDS VIEW (ZERO CLIPPING) */}
              <div className="grid gap-3 lg:hidden">
                {filtered.map((u) => {
                  const hasReleaseFee = Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled);
                  const hasBankFee = getBankReleaseFeeEnabled(u);
                  const curKey = isSarMode ? "SAR" : "USDT";
                  const tradingBal = Number(u.trading_balances?.[curKey] ?? u.balances?.[curKey] ?? 0);
                  const profitBal = Number(u.withdrawable_balances?.[curKey] ?? 0);
                  const initial = (u.name || u.email || "U").trim().charAt(0).toUpperCase();

                  return (
                    <div
                      key={u.user_id}
                      data-testid={`admin-user-${u.user_id}`}
                      className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 space-y-3 shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F5B900]/25 to-[#F5B900]/5 border border-[#F5B900]/30 text-[#F7C948] font-heading font-black text-sm flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-white truncate">{u.name || "—"}</div>
                            <div className="text-xs text-[#8A95AA] truncate">{u.email}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSel(u)}
                            data-testid={`admin-edit-${u.user_id}`}
                            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-sm ${accentBgSolid}`}
                          >
                            إدارة
                          </button>
                          {isSuperAdmin && u.role !== "admin" && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              data-testid={`admin-delete-${u.user_id}`}
                              title="حذف الحساب نهائياً"
                              className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 transition"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Badges */}
                      <div className="flex flex-wrap gap-1.5">
                        {u.role === "admin" && (
                          <span className="text-[10px] font-bold bg-[#F5B900]/15 text-[#F7C948] border border-[#F5B900]/30 px-2 py-0.5 rounded-md">
                            آدمن رئيسي
                          </span>
                        )}
                        {u.role === "sub_admin" && (
                          <span className="text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-md">
                            آدمن فرعي
                          </span>
                        )}
                        {u.is_verified ? (
                          <span className="text-[10px] font-bold bg-emerald-500/15 text-emerald-400 px-2 py-0.5 rounded-md">
                            مفعّل
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold bg-amber-500/15 text-amber-400 px-2 py-0.5 rounded-md">
                            غير مفعّل
                          </span>
                        )}
                        {u.frozen && (
                          <span className="text-[10px] font-bold bg-rose-500/15 text-rose-400 px-2 py-0.5 rounded-md">
                            مجمّد
                          </span>
                        )}
                        {u.currency_switch_enabled && (
                          <span className="text-[10px] font-bold bg-teal-500/15 text-teal-300 px-2 py-0.5 rounded-md">
                            تبديل مفعّل
                          </span>
                        )}
                        {isSuperAdmin && u.withdrawable_display_enabled && (
                          <span className="text-[10px] font-bold bg-sky-500/15 text-sky-300 px-2 py-0.5 rounded-md">
                            نافذة السحب مفعّلة
                          </span>
                        )}
                        {hasReleaseFee && (
                          <span className="text-[10px] font-bold bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-md">
                            رسوم التحرير
                          </span>
                        )}
                        {hasBankFee && (
                          <span className="text-[10px] font-bold bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-md">
                            رسوم بنكية
                          </span>
                        )}
                        {isSuperAdmin && u.referred_by && subAdminByRefCode[(u.referred_by || "").trim().toUpperCase()] && (
                          <button
                            type="button"
                            onClick={() =>
                              openSubAdminUsersPage(
                                subAdminByRefCode[(u.referred_by || "").trim().toUpperCase()].user_id
                              )
                            }
                            className="text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-md hover:bg-purple-500/25 transition"
                          >
                            إحالة: {subAdminByRefCode[(u.referred_by || "").trim().toUpperCase()].name || u.referred_by}
                          </button>
                        )}
                      </div>

                      {/* Balances Strip */}
                      <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                        {isSuperAdmin ? (
                          <>
                            <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] px-3 py-2">
                              <div className="text-[10px] text-[#7D89A1]">رصيد التداول ({curKey})</div>
                              <div dir="ltr" className="font-extrabold mono text-white mt-0.5 text-right">
                                {fmtPrice(tradingBal)} {curKey}
                              </div>
                            </div>
                            <div className="rounded-xl bg-[#0B0F18] border border-emerald-500/20 px-3 py-2">
                              <div className="text-[10px] text-emerald-400/90">أرباح قابلة للسحب</div>
                              <div dir="ltr" className="font-extrabold mono text-emerald-400 mt-0.5 text-right">
                                {fmtPrice(profitBal)} {curKey}
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] px-3 py-2">
                              <div className="text-[10px] text-[#7D89A1]">كود الإحالة</div>
                              <div className="font-bold mono text-[#F5B900] mt-0.5">{u.referral_code || "—"}</div>
                            </div>
                            <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] px-3 py-2">
                              <div className="text-[10px] text-[#7D89A1]">الرصيد ({curKey})</div>
                              <div dir="ltr" className="font-extrabold mono text-white mt-0.5 text-right">
                                {fmtPrice(u.balances?.[curKey] || 0)} {curKey}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                {!filtered.length && (
                  <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-8 text-center text-sm text-[#7D89A1]">
                    لا يوجد مستخدمون مطابقون للبحث
                  </div>
                )}
              </div>

              {/* DESKTOP LUXURY TABLE VIEW */}
              <div className="hidden lg:block rounded-2xl bg-[#111622] border border-white/[0.08] overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[820px]">
                    <thead>
                      <tr className="text-[#8A95AA] text-xs border-b border-white/[0.07] bg-[#0D121D]">
                        <th className="text-right font-bold px-5 py-3.5">المستخدم</th>
                        <th className="text-right font-bold px-5 py-3.5">الحالة والصلاحيات</th>
                        {isSuperAdmin ? (
                          <>
                            <th className="text-left font-bold px-5 py-3.5">
                              {isSarMode ? "رصيد التداول (SAR)" : "رصيد التداول (USDT)"}
                            </th>
                            <th className="text-left font-bold px-5 py-3.5">
                              {isSarMode ? "أرباح قابلة للسحب (SAR)" : "أرباح قابلة للسحب (USDT)"}
                            </th>
                          </>
                        ) : (
                          <>
                            <th className="text-right font-bold px-5 py-3.5">كود الإحالة</th>
                            <th className="text-left font-bold px-5 py-3.5">
                              {isSarMode ? "رصيد SAR" : "رصيد USDT"}
                            </th>
                          </>
                        )}
                        <th className="text-center font-bold px-5 py-3.5">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filtered.map((u) => {
                        const hasReleaseFee = Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled);
                        const hasBankFee = getBankReleaseFeeEnabled(u);
                        const curKey = isSarMode ? "SAR" : "USDT";
                        const tradingBal = Number(u.trading_balances?.[curKey] ?? u.balances?.[curKey] ?? 0);
                        const profitBal = Number(u.withdrawable_balances?.[curKey] ?? 0);
                        const initial = (u.name || u.email || "U").trim().charAt(0).toUpperCase();

                        return (
                          <tr
                            key={u.user_id}
                            className="hover:bg-white/[0.025] transition-colors"
                            data-testid={`admin-user-row-${u.user_id}`}
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-[#F5B900]/12 border border-[#F5B900]/25 text-[#F7C948] font-heading font-black text-xs flex items-center justify-center shrink-0">
                                  {initial}
                                </div>
                                <div>
                                  <div className="font-bold text-white">{u.name || "—"}</div>
                                  <div className="text-xs text-[#8A95AA]">{u.email}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex flex-wrap gap-1.5">
                                {u.role === "admin" && (
                                  <span className="text-[10.5px] font-bold bg-[#F5B900]/15 text-[#F7C948] px-2 py-0.5 rounded-md">
                                    آدمن رئيسي
                                  </span>
                                )}
                                {u.role === "sub_admin" && (
                                  <span className="text-[10.5px] font-bold bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-md">
                                    آدمن فرعي
                                  </span>
                                )}
                                {u.currency_switch_enabled && (
                                  <span className="text-[10.5px] font-bold bg-teal-500/15 text-teal-300 px-2 py-0.5 rounded-md">
                                    تبديل مفعّل
                                  </span>
                                )}
                                {isSuperAdmin && u.withdrawable_display_enabled && (
                                  <span className="text-[10.5px] font-bold bg-sky-500/15 text-sky-300 px-2 py-0.5 rounded-md">
                                    نافذة السحب
                                  </span>
                                )}
                                {hasReleaseFee && (
                                  <span className="text-[10.5px] font-bold bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-md">
                                    رسوم التحرير
                                  </span>
                                )}
                                {hasBankFee && (
                                  <span className="text-[10.5px] font-bold bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-md">
                                    رسوم بنكية
                                  </span>
                                )}
                                <span
                                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md ${
                                    u.is_verified
                                      ? "bg-emerald-500/12 text-emerald-400"
                                      : "bg-amber-500/12 text-amber-400"
                                  }`}
                                >
                                  {u.is_verified ? "مفعّل" : "غير مفعّل"}
                                </span>
                                {u.frozen && (
                                  <span className="text-[10.5px] font-bold bg-rose-500/15 text-rose-400 px-2 py-0.5 rounded-md">
                                    مجمّد
                                  </span>
                                )}
                                {isSuperAdmin && u.referred_by && subAdminByRefCode[(u.referred_by || "").trim().toUpperCase()] && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSubAdminUsersPage(
                                        subAdminByRefCode[(u.referred_by || "").trim().toUpperCase()].user_id
                                      )
                                    }
                                    className="text-[10.5px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-md hover:bg-purple-500/25 transition"
                                  >
                                    إحالة: {subAdminByRefCode[(u.referred_by || "").trim().toUpperCase()].name || u.referred_by}
                                  </button>
                                )}
                              </div>
                            </td>
                            {isSuperAdmin ? (
                              <>
                                <td className="px-5 py-3.5 text-left mono font-semibold text-[#CBD5E1]">
                                  {fmtPrice(tradingBal)} {curKey}
                                </td>
                                <td className="px-5 py-3.5 text-left mono font-extrabold text-emerald-400">
                                  {fmtPrice(profitBal)} {curKey}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-5 py-3.5 mono text-xs font-bold text-[#F5B900]">
                                  {u.referral_code || "—"}
                                </td>
                                <td className="px-5 py-3.5 text-left mono font-bold text-white">
                                  {fmtPrice(u.balances?.[curKey] || 0)} {curKey}
                                </td>
                              </>
                            )}
                            <td className="px-5 py-3.5 text-center">
                              <div className="inline-flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSel(u)}
                                  data-testid={`admin-edit-desktop-${u.user_id}`}
                                  className={`px-4 py-1.5 rounded-xl text-xs font-extrabold shadow-sm hover:opacity-95 transition ${accentBgSolid}`}
                                >
                                  إدارة
                                </button>
                                {isSuperAdmin && u.role !== "admin" && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(u)}
                                    data-testid={`admin-delete-desktop-${u.user_id}`}
                                    title="حذف الحساب نهائياً"
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 text-xs font-bold inline-flex items-center gap-1 transition"
                                  >
                                    <Trash2 size={13} /> حذف
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {!filtered.length && (
                        <tr>
                          <td colSpan="5" className="text-center py-10 text-[#7D89A1]">
                            لا يوجد مستخدمون مطابقون للبحث
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2B: DEDICATED SUB-ADMINS & ISOLATED REFERRED USERS PAGE       */}
          {/* ================================================================= */}
          {tab === "sub_admins" && isSuperAdmin && (
            <SubAdminsPanel
              subAdminsData={subAdminsData}
              selectedEntry={selectedSubAdminEntry}
              isSarMode={isSarMode}
              accentText={accentText}
              accentBgSolid={accentBgSolid}
              accentActiveTab={accentActiveTab}
              onSelectSubAdmin={(saId) => setSelectedSubAdminId(saId)}
              onManageUser={(targetU) => setSel(targetU)}
              onDeleteUser={(targetU) => setDeleteTarget(targetU)}
              onCopyRef={copyReferralLink}
            />
          )}

          {/* ================================================================= */}
          {/* TAB 3: WITHDRAWALS PANEL                                          */}
          {/* ================================================================= */}
          {tab === "withdrawals" && (
            <WithdrawalsPanel
              withdrawals={withdrawals}
              isSuperAdmin={isSuperAdmin}
              mexcConfigured={Boolean(stats?.mexc_payout_configured)}
              accentBgSolid={accentBgSolid}
              accentActiveTab={accentActiveTab}
              onReload={loadAll}
            />
          )}

          {/* ================================================================= */}
          {/* TAB 4: FEE SUBMISSIONS PANEL (FULLY FIXED MOBILE + DESKTOP)       */}
          {/* ================================================================= */}
          {tab === "fees" && (
            <FeesPanel
              fees={fees}
              accentActiveTab={accentActiveTab}
              onReload={loadAll}
            />
          )}

          {/* ================================================================= */}
          {/* TAB 5 & 6: SUB-ADMIN WALLETS / SAR BANK                           */}
          {/* ================================================================= */}
          {tab === "my_wallets" && isSubAdminUser && !isSarMode && (
            <SubAdminWalletsPanel
              networks={settings?.networks}
              refCode={activeRefCode}
              accentBgSolid={accentBgSolid}
            />
          )}

          {tab === "my_sar_bank" && isSubAdminUser && isSarMode && (
            <SubAdminSarBankPanel banksList={banksList} refCode={activeRefCode} />
          )}

          {/* ================================================================= */}
          {/* TAB 7: GLOBAL SETTINGS                                            */}
          {/* ================================================================= */}
          {/* ================================================================= */}
          {/* TAB: CUSTOMER SUPPORT LIVE CHAT INBOX                             */}
          {/* ================================================================= */}
          {tab === "kyc" && isSuperAdmin && (
            <KycReviewPanel
              submissions={kycSubs}
              accentActiveTab={accentActiveTab}
              accentBgSolid={accentBgSolid}
              onReload={() => loadAll()}
            />
          )}

          {tab === "market_control" && isSuperAdmin && (
            <MarketControlPanel accentBgSolid={accentBgSolid} />
          )}

          {tab === "support" && (
            <SupportChatPanel
              conversations={supportConvs}
              onRefreshConversations={async () => {
                try {
                  const r = await api.get("/admin/support/conversations");
                  if (Array.isArray(r?.data)) setSupportConvs(r.data);
                } catch {
                  /* ignore */
                }
              }}
              accentBgSolid={accentBgSolid}
            />
          )}

          {tab === "settings" && isSuperAdmin && settings && (
            <SettingsPanel
              settings={settings}
              adminMode={adminMode}
              banksList={banksList}
              accentBgSolid={accentBgSolid}
              onSaved={(s) => {
                setSettings(s);
                toast.success("تم حفظ الإعدادات بنجاح");
              }}
            />
          )}

          {/* ================================================================= */}
          {/* TAB 8: BROADCAST NOTIFICATIONS                                    */}
          {/* ================================================================= */}
          {tab === "broadcast" && isSuperAdmin && <BroadcastPanel accentBgSolid={accentBgSolid} />}

          {/* ================================================================= */}
          {/* TAB 9: ADMIN LOGS PANEL (FULLY FIXED MOBILE + DESKTOP)            */}
          {/* ================================================================= */}
          {tab === "logs" && isSuperAdmin && <LogsPanel logs={logs} onReload={loadAll} />}
        </div>
      </main>

      {/* Executive Slide-Over User Drawer */}
      {sel && (
        <UserDrawer
          u={sel}
          settings={settings}
          adminMode={adminMode}
          banksList={banksList}
          isSuperAdmin={isSuperAdmin}
          onCopyRef={copyReferralLink}
          onRequestDelete={(targetUser) => setDeleteTarget(targetUser)}
          onClose={() => setSel(null)}
          onSaved={(mergedPatch) => loadAll(sel.user_id, mergedPatch)}
        />
      )}

      {/* Super Admin Permanent Delete Account Confirmation Modal */}
      {deleteTarget && isSuperAdmin && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            if (!deleteBusy) setDeleteTarget(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            data-testid="confirm-delete-user-modal"
            className="w-full max-w-md rounded-2xl bg-[#111622] border border-rose-500/35 p-5 space-y-4 shadow-2xl"
            dir="rtl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h3 className="font-heading text-base font-black text-white">حذف الحساب نهائياً</h3>
                  <p className="text-xs text-[#8A95AA] mt-0.5">هذا الإجراء نهائي ولا يمكن التراجع عنه</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-lg bg-white/[0.05] text-[#9AA4B8] hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-[#090D16] border border-white/[0.08] p-3.5 space-y-1 text-xs">
              <div className="font-extrabold text-white">{deleteTarget.name || "—"}</div>
              <div className="text-[#9AA4B8] mono break-all">{deleteTarget.email}</div>
            </div>

            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              سيتم حذف الحساب نهائياً من صفحة المستخدمين ومن جهاز المستخدم فوراً مع إزالة جميع أرصدته وأوامره وسحوباته وإيداعاته، ولن يتمكن من الدخول إليه مجدداً.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDeleteUser}
                data-testid="confirm-delete-user-btn"
                className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
              >
                {deleteBusy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>{deleteBusy ? "جارٍ الحذف..." : "تأكيد الحذف النهائي"}</span>
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
                className="py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-white text-xs font-bold transition"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * SUB-ADMINS PANEL — DEDICATED LIST + ISOLATED REFERRED USERS PAGE
 * ============================================================================ */
function SubAdminsPanel({
  subAdminsData,
  selectedEntry,
  isSarMode,
  accentText,
  accentBgSolid,
  accentActiveTab,
  onSelectSubAdmin,
  onManageUser,
  onDeleteUser,
  onCopyRef,
}) {
  const [saQuery, setSaQuery] = useState("");
  const [refQuery, setRefQuery] = useState("");
  const [refFilter, setRefFilter] = useState("all");

  useEffect(() => {
    setRefQuery("");
    setRefFilter("all");
  }, [selectedEntry?.subAdmin?.user_id]);

  const filteredSubAdmins = useMemo(() => {
    const q = saQuery.trim().toLowerCase();
    if (!q) return subAdminsData;
    return subAdminsData.filter((entry) => {
      const sa = entry.subAdmin;
      return (
        (sa.name || "").toLowerCase().includes(q) ||
        (sa.email || "").toLowerCase().includes(q) ||
        (entry.code || "").toLowerCase().includes(q)
      );
    });
  }, [subAdminsData, saQuery]);

  const filteredReferred = useMemo(() => {
    if (!selectedEntry) return [];
    const q = refQuery.trim().toLowerCase();
    return selectedEntry.referredUsers.filter((u) => {
      if (refFilter === "verified" && !u.is_verified) return false;
      if (refFilter === "unverified" && u.is_verified) return false;
      if (refFilter === "frozen" && !u.frozen) return false;
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.referral_code || "").toLowerCase().includes(q)
      );
    });
  }, [selectedEntry, refQuery, refFilter]);

  const curKey = isSarMode ? "SAR" : "USDT";

  // LEVEL 2: ISOLATED PAGE FOR ONE SPECIFIC SUB-ADMIN'S REFERRED USERS ONLY
  if (selectedEntry) {
    const sa = selectedEntry.subAdmin;
    const saInitial = (sa.name || sa.email || "S").trim().charAt(0).toUpperCase();

    return (
      <div className="space-y-5" data-testid="subadmin-isolated-users-page">
        {/* Back Button Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onSelectSubAdmin(null)}
            data-testid="back-to-subadmins-btn"
            className="px-4 py-2 rounded-xl bg-[#111622] hover:bg-[#171E2E] border border-white/10 text-xs font-extrabold text-white inline-flex items-center gap-2 transition"
          >
            <ArrowRight size={15} className={accentText} />
            <span>العودة لقائمة الأدمنات الفرعيين</span>
          </button>

          <button
            type="button"
            onClick={() => onManageUser(sa)}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-[#F7C948] inline-flex items-center gap-1.5 transition"
          >
            <UserCog size={14} /> إدارة حساب هذا الأدمن
          </button>
        </div>

        {/* Selected Sub-Admin Profile & Scoped KPIs */}
        <div className="rounded-2xl bg-gradient-to-br from-[#141B2B] via-[#111622] to-[#0D121D] border border-[#F5B900]/30 p-4 sm:p-5 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F7C948] to-[#B45309] text-[#090D16] font-heading font-black text-lg flex items-center justify-center shrink-0 shadow-md">
                {saInitial}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-heading text-base sm:text-lg font-black text-white truncate">
                    {sa.name || "أدمن فرعي"}
                  </h2>
                  <span className="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    آدمن فرعي
                  </span>
                </div>
                <div className="text-xs text-[#8A95AA] truncate mt-0.5">{sa.email}</div>
              </div>
            </div>

            {selectedEntry.code && (
              <div className="flex items-center gap-2 bg-[#090D16] border border-white/10 rounded-xl px-3 py-2">
                <div className="text-right">
                  <div className="text-[10px] text-[#7D89A1]">كود الإحالة</div>
                  <div className={`mono text-xs font-black ${accentText}`}>{selectedEntry.code}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onCopyRef(selectedEntry.code)}
                  className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#F5B900]"
                  title="نسخ رابط الإحالة"
                >
                  <Copy size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-3">
              <div className="text-[10.5px] text-[#7D89A1]">المستخدمون تحت إحالته</div>
              <div className="font-heading text-xl font-black mono text-[#F7C948] mt-1">
                {selectedEntry.referredUsers.length}
              </div>
            </div>
            <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-3">
              <div className="text-[10.5px] text-[#7D89A1]">الحسابات المفعّلة</div>
              <div className="font-heading text-xl font-black mono text-emerald-400 mt-1">
                {selectedEntry.verifiedCount}
              </div>
            </div>
            <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-3">
              <div className="text-[10.5px] text-[#7D89A1]">إجمالي أرصدة مستخدميه</div>
              <div dir="ltr" className="font-heading text-lg font-black mono text-white mt-1 text-right">
                {isSarMode
                  ? `${fmtPrice(selectedEntry.totalSar)} SAR`
                  : `${fmtPrice(selectedEntry.totalUsdt)} USDT`}
              </div>
            </div>
            <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-3">
              <div className="text-[10.5px] text-[#7D89A1]">سحوبات معلّقة لمستخدميه</div>
              <div className="font-heading text-xl font-black mono text-amber-400 mt-1">
                {selectedEntry.pendingWdr}
              </div>
            </div>
          </div>
        </div>

        {/* Search & Filters Scoped Strictly to This Sub-Admin's Users */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
            <input
              value={refQuery}
              onChange={(e) => setRefQuery(e.target.value)}
              placeholder={`ابحث في مستخدمي ${sa.name || "هذا الأدمن"}…`}
              className="w-full bg-[#111622] border border-white/10 rounded-xl py-2.5 pr-10 pl-3 text-sm text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              ["all", `الكل (${selectedEntry.referredUsers.length})`],
              ["verified", "مفعّل"],
              ["unverified", "غير مفعّل"],
              ["frozen", "مجمّد"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRefFilter(id)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  refFilter === id
                    ? accentActiveTab
                    : "bg-[#111622] border-white/[0.08] text-[#8A95AA] hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Cards for Sub-Admin's Referred Users */}
        <div className="grid gap-3 lg:hidden">
          {filteredReferred.map((u) => {
            const hasReleaseFee = Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled);
            const hasBankFee = getBankReleaseFeeEnabled(u);
            const tradingBal = Number(u.trading_balances?.[curKey] ?? u.balances?.[curKey] ?? 0);
            const profitBal = Number(u.withdrawable_balances?.[curKey] ?? 0);
            const uInitial = (u.name || u.email || "U").trim().charAt(0).toUpperCase();

            return (
              <div
                key={u.user_id}
                className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 space-y-3 shadow-md"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F5B900]/15 border border-[#F5B900]/30 text-[#F7C948] font-heading font-black text-sm flex items-center justify-center shrink-0">
                      {uInitial}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">{u.name || "—"}</div>
                      <div className="text-xs text-[#8A95AA] truncate">{u.email}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onManageUser(u)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-sm ${accentBgSolid}`}
                    >
                      إدارة
                    </button>
                    {u.role !== "admin" && (
                      <button
                        type="button"
                        onClick={() => onDeleteUser(u)}
                        title="حذف الحساب نهائياً"
                        className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 transition"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {u.is_verified ? (
                    <span className="text-[10px] font-bold bg-emerald-500/15 text-emerald-400 px-2 py-0.5 rounded-md">
                      مفعّل
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold bg-amber-500/15 text-amber-400 px-2 py-0.5 rounded-md">
                      غير مفعّل
                    </span>
                  )}
                  {u.frozen && (
                    <span className="text-[10px] font-bold bg-rose-500/15 text-rose-400 px-2 py-0.5 rounded-md">
                      مجمّد
                    </span>
                  )}
                  {u.currency_switch_enabled && (
                    <span className="text-[10px] font-bold bg-teal-500/15 text-teal-300 px-2 py-0.5 rounded-md">
                      تبديل مفعّل
                    </span>
                  )}
                  {u.withdrawable_display_enabled && (
                    <span className="text-[10px] font-bold bg-sky-500/15 text-sky-300 px-2 py-0.5 rounded-md">
                      نافذة السحب مفعّلة
                    </span>
                  )}
                  {hasReleaseFee && (
                    <span className="text-[10px] font-bold bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-md">
                      رسوم التحرير
                    </span>
                  )}
                  {hasBankFee && (
                    <span className="text-[10px] font-bold bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-md">
                      رسوم بنكية
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] px-3 py-2">
                    <div className="text-[10px] text-[#7D89A1]">رصيد التداول ({curKey})</div>
                    <div dir="ltr" className="font-extrabold mono text-white mt-0.5 text-right">
                      {fmtPrice(tradingBal)} {curKey}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0B0F18] border border-emerald-500/20 px-3 py-2">
                    <div className="text-[10px] text-emerald-400/90">أرباح قابلة للسحب</div>
                    <div dir="ltr" className="font-extrabold mono text-emerald-400 mt-0.5 text-right">
                      {fmtPrice(profitBal)} {curKey}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {!filteredReferred.length && (
            <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-8 text-center text-sm text-[#7D89A1]">
              لا يوجد مستخدمون مسجلون تحت إحالة هذا الأدمن الفرعي حالياً
            </div>
          )}
        </div>

        {/* Desktop Table for Sub-Admin's Referred Users */}
        <div className="hidden lg:block rounded-2xl bg-[#111622] border border-white/[0.08] overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="text-[#8A95AA] text-xs border-b border-white/[0.07] bg-[#0D121D]">
                  <th className="text-right font-bold px-5 py-3.5">المستخدم</th>
                  <th className="text-right font-bold px-5 py-3.5">الحالة والصلاحيات</th>
                  <th className="text-left font-bold px-5 py-3.5">رصيد التداول ({curKey})</th>
                  <th className="text-left font-bold px-5 py-3.5">أرباح قابلة للسحب ({curKey})</th>
                  <th className="text-center font-bold px-5 py-3.5">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredReferred.map((u) => {
                  const hasReleaseFee = Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled);
                  const hasBankFee = getBankReleaseFeeEnabled(u);
                  const tradingBal = Number(u.trading_balances?.[curKey] ?? u.balances?.[curKey] ?? 0);
                  const profitBal = Number(u.withdrawable_balances?.[curKey] ?? 0);
                  const uInitial = (u.name || u.email || "U").trim().charAt(0).toUpperCase();

                  return (
                    <tr key={u.user_id} className="hover:bg-white/[0.025] transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#F5B900]/12 border border-[#F5B900]/25 text-[#F7C948] font-heading font-black text-xs flex items-center justify-center shrink-0">
                            {uInitial}
                          </div>
                          <div>
                            <div className="font-bold text-white">{u.name || "—"}</div>
                            <div className="text-xs text-[#8A95AA]">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md ${
                              u.is_verified
                                ? "bg-emerald-500/12 text-emerald-400"
                                : "bg-amber-500/12 text-amber-400"
                            }`}
                          >
                            {u.is_verified ? "مفعّل" : "غير مفعّل"}
                          </span>
                          {u.frozen && (
                            <span className="text-[10.5px] font-bold bg-rose-500/15 text-rose-400 px-2 py-0.5 rounded-md">
                              مجمّد
                            </span>
                          )}
                          {u.currency_switch_enabled && (
                            <span className="text-[10.5px] font-bold bg-teal-500/15 text-teal-300 px-2 py-0.5 rounded-md">
                              تبديل مفعّل
                            </span>
                          )}
                          {u.withdrawable_display_enabled && (
                            <span className="text-[10.5px] font-bold bg-sky-500/15 text-sky-300 px-2 py-0.5 rounded-md">
                              نافذة السحب
                            </span>
                          )}
                          {hasReleaseFee && (
                            <span className="text-[10.5px] font-bold bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-md">
                              رسوم التحرير
                            </span>
                          )}
                          {hasBankFee && (
                            <span className="text-[10.5px] font-bold bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-md">
                              رسوم بنكية
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-left mono font-semibold text-[#CBD5E1]">
                        {fmtPrice(tradingBal)} {curKey}
                      </td>
                      <td className="px-5 py-3.5 text-left mono font-extrabold text-emerald-400">
                        {fmtPrice(profitBal)} {curKey}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <div className="inline-flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => onManageUser(u)}
                            className={`px-4 py-1.5 rounded-xl text-xs font-extrabold shadow-sm hover:opacity-95 transition ${accentBgSolid}`}
                          >
                            إدارة
                          </button>
                          {u.role !== "admin" && (
                            <button
                              type="button"
                              onClick={() => onDeleteUser(u)}
                              title="حذف الحساب نهائياً"
                              className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 text-xs font-bold inline-flex items-center gap-1 transition"
                            >
                              <Trash2 size={13} /> حذف
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!filteredReferred.length && (
                  <tr>
                    <td colSpan="5" className="text-center py-10 text-[#7D89A1]">
                      لا يوجد مستخدمون مسجلون تحت إحالة هذا الأدمن الفرعي حالياً
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // LEVEL 1: SUB-ADMINS DIRECTORY PAGE
  return (
    <div className="space-y-4" data-testid="subadmins-directory-page">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
          <input
            value={saQuery}
            onChange={(e) => setSaQuery(e.target.value)}
            placeholder="ابحث عن أدمن فرعي بالاسم، البريد، أو الكود…"
            className="w-full bg-[#111622] border border-white/10 rounded-xl py-2.5 pr-10 pl-3 text-sm text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
          />
        </div>
        <div className="text-xs font-bold text-[#8A95AA]">
          إجمالي الأدمنات الفرعيين:{" "}
          <span className={`mono font-black ${accentText}`}>{filteredSubAdmins.length}</span>
        </div>
      </div>

      {filteredSubAdmins.length > 0 ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSubAdmins.map((entry) => {
            const sa = entry.subAdmin;
            const initial = (sa.name || sa.email || "S").trim().charAt(0).toUpperCase();
            return (
              <div
                key={sa.user_id}
                data-testid={`subadmin-directory-card-${sa.user_id}`}
                className="rounded-2xl bg-gradient-to-b from-[#131926] to-[#0E131E] border border-white/[0.08] hover:border-[#F5B900]/45 p-5 space-y-4 shadow-lg transition-all flex flex-col justify-between"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F7C948]/25 to-amber-600/10 border border-[#F5B900]/30 text-[#F7C948] font-heading font-black text-base flex items-center justify-center shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <div className="font-heading font-extrabold text-sm text-white truncate">
                          {sa.name || "أدمن فرعي"}
                        </div>
                        <div className="text-xs text-[#8A95AA] truncate">{sa.email}</div>
                      </div>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-extrabold">
                      آدمن فرعي
                    </span>
                  </div>

                  {/* Referral Code Row */}
                  <div className="rounded-xl bg-[#090D16] border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#7D89A1] font-semibold">كود الإحالة</span>
                    <div className="flex items-center gap-1.5">
                      <span className={`mono font-black ${accentText}`}>{entry.code || "—"}</span>
                      {entry.code && (
                        <button
                          type="button"
                          onClick={() => onCopyRef(entry.code)}
                          className="p-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[#F5B900]"
                          title="نسخ رابط الإحالة"
                        >
                          <Copy size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Sub-Admin Stats Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-2.5">
                      <div className="text-[10px] text-[#7D89A1]">المستخدمون تحت إحالته</div>
                      <div className="font-heading text-lg font-black mono text-[#F7C948] mt-0.5">
                        {entry.referredUsers.length}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-2.5">
                      <div className="text-[10px] text-[#7D89A1]">مفعّلون / سحوبات معلّقة</div>
                      <div className="font-heading text-sm font-black mono mt-1">
                        <span className="text-emerald-400">{entry.verifiedCount}</span>
                        <span className="text-[#4B5568] mx-1">/</span>
                        <span className="text-amber-400">{entry.pendingWdr}</span>
                      </div>
                    </div>
                    <div className="col-span-2 rounded-xl bg-[#090D16] border border-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="text-[10.5px] text-[#7D89A1]">إجمالي أرصدة مستخدميه</span>
                      <span dir="ltr" className="mono font-extrabold text-white">
                        {isSarMode
                          ? `${fmtPrice(entry.totalSar)} SAR`
                          : `${fmtPrice(entry.totalUsdt)} USDT`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => onSelectSubAdmin(sa.user_id)}
                    data-testid={`open-subadmin-users-${sa.user_id}`}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition ${accentBgSolid}`}
                  >
                    <Users size={14} />
                    <span>عرض مستخدميه ({entry.referredUsers.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onManageUser(sa)}
                    className="py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-white transition"
                    title="إدارة حساب الأدمن الفرعي"
                  >
                    إدارة
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-10 text-center space-y-2">
          <UserCog size={28} className="mx-auto text-[#6E7A91]" />
          <div className="text-sm font-extrabold text-white">لا يوجد أدمنات فرعيون حالياً</div>
          <p className="text-xs text-[#7D89A1] max-w-md mx-auto leading-relaxed">
            لتعيين أدمن فرعي، افتح صفحة «المستخدمون» واضغط «إدارة» على أي مستخدم ثم فعّل خيار «صلاحية الأدمن الفرعي»، وسيظهر هنا تلقائياً مع صفحة خاصة بمستخدميه.
          </p>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * FEES PANEL — FIXED COMPLETE DISPLAY (MOBILE CARDS + DESKTOP FULL TABLE)
 * ============================================================================ */
function FeesPanel({ fees, accentActiveTab, onReload }) {
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQ, setSearchQ] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const filteredFees = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return fees.filter((f) => {
      if (filterStatus !== "all" && f.status !== filterStatus) return false;
      if (!q) return true;
      return (
        (f.email || "").toLowerCase().includes(q) ||
        (f.network || "").toLowerCase().includes(q) ||
        (f.txid || "").toLowerCase().includes(q)
      );
    });
  }, [fees, filterStatus, searchQ]);

  const handleCopy = async (text, id) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("تم نسخ رقم المرجع / TXID");
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.info(text);
    }
  };

  const handleAction = async (f, nextStatus) => {
    setBusyId(f.id);
    try {
      await api.patch(`/admin/fee-submissions/${f.id}?status=${nextStatus}`);
      toast.success(nextStatus === "verified" ? "تم قبول طلب الرسوم وتفعيل المستخدم" : "تم رفض طلب الرسوم");
      await onReload();
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            ["all", `الكل (${fees.length})`],
            ["pending", `معلّق (${fees.filter((f) => f.status === "pending").length})`],
            ["verified", "تم التحقق"],
            ["rejected", "مرفوض"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterStatus(id)}
              className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                filterStatus === id
                  ? accentActiveTab
                  : "bg-[#111622] border-white/[0.08] text-[#8A95AA] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
          <input
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="بحث بالبريد أو TXID أو الشبكة…"
            className="w-full bg-[#111622] border border-white/10 rounded-xl py-2 pr-9 pl-3 text-xs text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
          />
        </div>
      </div>

      {/* MOBILE CARDS VIEW (EVERY FIELD 100% VISIBLE & READABLE) */}
      <div className="grid gap-3 lg:hidden">
        {filteredFees.map((f) => (
          <div
            key={f.id}
            className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 space-y-3 shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm text-white break-all">{f.email || "—"}</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10.5px] font-bold mono text-[#F5B900]">
                    {f.network || "—"}
                  </span>
                  {f.created_at && (
                    <span dir="ltr" className="text-[10.5px] mono text-[#7D89A1]">
                      {formatLogDate(f.created_at)}
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                  f.status === "verified"
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : f.status === "rejected"
                    ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                    : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                }`}
              >
                {{ pending: "معلّق", verified: "تم التحقق", rejected: "مرفوض" }[f.status] || f.status}
              </span>
            </div>

            {/* Clean Full TXID Box with Copy */}
            <div className="rounded-xl bg-[#0B0F18] border border-white/[0.07] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-[#7D89A1]">
                <span className="font-semibold">رقم العملية (TXID / المرجع)</span>
                <button
                  type="button"
                  onClick={() => handleCopy(f.txid, f.id)}
                  className="text-[#F5B900] font-bold inline-flex items-center gap-1"
                >
                  {copiedId === f.id ? <Check size={12} /> : <Copy size={12} />}
                  {copiedId === f.id ? "تم النسخ" : "نسخ"}
                </button>
              </div>
              <div dir="ltr" className="mono text-xs text-[#E2E8F0] break-all leading-relaxed text-left">
                {f.txid || "—"}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === f.id}
                onClick={() => handleAction(f, "verified")}
                className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05120D] text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
              >
                <CheckCircle2 size={15} /> قبول وتفعيل
              </button>
              <button
                type="button"
                disabled={busyId === f.id}
                onClick={() => handleAction(f, "rejected")}
                className="py-2.5 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-400 text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
              >
                <XCircle size={15} /> رفض
              </button>
            </div>
          </div>
        ))}
        {!filteredFees.length && (
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-8 text-center text-sm text-[#7D89A1]">
            لا توجد طلبات رسوم في هذه القائمة
          </div>
        )}
      </div>

      {/* DESKTOP FULL HORIZONTAL-SCROLLABLE TABLE */}
      <div className="hidden lg:block rounded-2xl bg-[#111622] border border-white/[0.08] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[840px]">
            <thead>
              <tr className="text-[#8A95AA] text-xs border-b border-white/[0.07] bg-[#0D121D]">
                <th className="text-right font-bold px-5 py-3.5">المستخدم</th>
                <th className="text-right font-bold px-5 py-3.5">الشبكة / البنك</th>
                <th className="text-right font-bold px-5 py-3.5">TXID / المرجع</th>
                <th className="text-right font-bold px-5 py-3.5">الحالة</th>
                <th className="text-center font-bold px-5 py-3.5">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filteredFees.map((f) => (
                <tr key={f.id} className="hover:bg-white/[0.025] transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="font-bold text-white text-xs">{f.email}</div>
                    {f.created_at && (
                      <div dir="ltr" className="text-[10.5px] mono text-[#7D89A1] text-right mt-0.5">
                        {formatLogDate(f.created_at)}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-xs font-bold mono text-[#F5B900]">
                      {f.network}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 max-w-[320px]">
                    <div className="flex items-center gap-2">
                      <span dir="ltr" className="mono text-xs text-[#CBD5E1] break-all">
                        {f.txid}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(f.txid, f.id)}
                        className="shrink-0 p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#F5B900]"
                        title="نسخ TXID"
                      >
                        {copiedId === f.id ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                        f.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : f.status === "rejected"
                          ? "bg-rose-500/15 text-rose-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {{ pending: "معلّق", verified: "تم التحقق", rejected: "مرفوض" }[f.status] || f.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-center">
                    <div className="flex gap-2 justify-center">
                      <button
                        type="button"
                        disabled={busyId === f.id}
                        onClick={() => handleAction(f, "verified")}
                        className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-[#05120D] disabled:opacity-60"
                      >
                        قبول
                      </button>
                      <button
                        type="button"
                        disabled={busyId === f.id}
                        onClick={() => handleAction(f, "rejected")}
                        className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-400 disabled:opacity-60"
                      >
                        رفض
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!filteredFees.length && (
                <tr>
                  <td colSpan="5" className="text-center py-10 text-[#7D89A1]">
                    لا توجد طلبات رسوم
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * LOGS PANEL — FIXED COMPLETE DISPLAY (MOBILE CARDS + DESKTOP FULL TABLE)
 * ============================================================================ */
function LogsPanel({ logs, onReload }) {
  const [logQ, setLogQ] = useState("");

  const filteredLogs = useMemo(() => {
    const q = logQ.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.action || "").toLowerCase().includes(q) ||
        (ACTION_LABELS[l.action] || "").toLowerCase().includes(q) ||
        (l.target_email || "").toLowerCase().includes(q) ||
        (l.admin_email || "").toLowerCase().includes(q) ||
        JSON.stringify(l.details || {}).toLowerCase().includes(q)
    );
  }, [logs, logQ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
          <input
            value={logQ}
            onChange={(e) => setLogQ(e.target.value)}
            placeholder="ابحث في سجل العمليات بالبريد أو الإجراء…"
            className="w-full bg-[#111622] border border-white/10 rounded-xl py-2 pr-9 pl-3 text-xs text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
          />
        </div>

        <button
          type="button"
          onClick={() => onReload()}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[#111622] border border-white/10 text-xs font-bold text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5"
        >
          <RefreshCw size={13} /> تحديث السجل ({filteredLogs.length})
        </button>
      </div>

      {/* MOBILE FULL CARDS VIEW (ZERO CLIPPING) */}
      <div className="grid gap-3 lg:hidden">
        {filteredLogs.map((l) => {
          const entries = formatDetailsEntries(l.details);
          return (
            <div
              key={l.id}
              data-testid={`log-${l.id}`}
              className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 space-y-3 shadow-md"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg bg-[#F5B900]/12 border border-[#F5B900]/25 text-[#F7C948] text-xs font-extrabold">
                  {ACTION_LABELS[l.action] || l.action}
                </span>
                <span dir="ltr" className="text-[11px] mono text-[#8A95AA] inline-flex items-center gap-1">
                  <Clock size={11} /> {formatLogDate(l.created_at)}
                </span>
              </div>

              <div className="grid gap-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7D89A1]">المستخدم المستهدف</span>
                  <span className="font-bold text-white break-all text-left">{l.target_email || "—"}</span>
                </div>
                {l.admin_email && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#7D89A1]">المنفّذ</span>
                    <span className="font-semibold text-[#9AA4B8] break-all text-left">{l.admin_email}</span>
                  </div>
                )}
              </div>

              {entries.length > 0 && (
                <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] p-3 space-y-1.5">
                  <div className="text-[10.5px] font-bold text-[#7D89A1]">تفاصيل العملية</div>
                  <div className="space-y-1">
                    {entries.map(([k, v]) => (
                      <div key={k} className="flex items-start justify-between gap-2 text-[11px] mono">
                        <span className="text-[#8A95AA] shrink-0">{k}:</span>
                        <span dir="ltr" className="text-[#E2E8F0] break-all text-left">
                          {typeof v === "object" ? JSON.stringify(v) : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {!filteredLogs.length && (
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-8 text-center text-sm text-[#7D89A1]">
            لا توجد عمليات مسجّلة
          </div>
        )}
      </div>

      {/* DESKTOP FULL HORIZONTAL-SCROLLABLE TABLE */}
      <div className="hidden lg:block rounded-2xl bg-[#111622] border border-white/[0.08] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead>
              <tr className="text-[#8A95AA] text-xs border-b border-white/[0.07] bg-[#0D121D]">
                <th className="text-right font-bold px-5 py-3.5">الوقت</th>
                <th className="text-right font-bold px-5 py-3.5">الإجراء</th>
                <th className="text-right font-bold px-5 py-3.5">المستخدم المستهدف</th>
                <th className="text-right font-bold px-5 py-3.5">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filteredLogs.map((l) => {
                const entries = formatDetailsEntries(l.details);
                return (
                  <tr key={l.id} className="hover:bg-white/[0.025] transition-colors" data-testid={`log-row-${l.id}`}>
                    <td dir="ltr" className="px-5 py-3.5 mono text-xs text-[#9AA4B8] whitespace-nowrap text-right">
                      {formatLogDate(l.created_at)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-xs font-extrabold bg-[#F5B900]/12 border border-[#F5B900]/25 text-[#F7C948] px-2.5 py-1 rounded-lg">
                        {ACTION_LABELS[l.action] || l.action}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-white">
                      <div>{l.target_email || "—"}</div>
                      {l.admin_email && (
                        <div className="text-[10.5px] text-[#7D89A1] mt-0.5">بواسطة: {l.admin_email}</div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 max-w-[420px]">
                      {entries.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {entries.map(([k, v]) => (
                            <span
                              key={k}
                              dir="ltr"
                              className="inline-block px-2 py-0.5 rounded-md bg-[#0B0F18] border border-white/[0.07] mono text-[11px] text-[#CBD5E1] break-all"
                            >
                              <strong className="text-[#F5B900]">{k}:</strong>{" "}
                              {typeof v === "object" ? JSON.stringify(v) : String(v)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[#6E7A91]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!filteredLogs.length && (
                <tr>
                  <td colSpan="4" className="text-center py-10 text-[#7D89A1]">
                    لا توجد عمليات مسجّلة
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * WITHDRAWALS PANEL — EXECUTIVE CARDS
 * ============================================================================ */
function WithdrawalsPanel({ withdrawals, isSuperAdmin, mexcConfigured, accentBgSolid, accentActiveTab, onReload }) {
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQ, setSearchQ] = useState("");
  const [txInputs, setTxInputs] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const filteredList = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (filterStatus !== "all" && w.status !== filterStatus) return false;
      if (!q) return true;
      return (
        (w.email || "").toLowerCase().includes(q) ||
        (w.address || "").toLowerCase().includes(q) ||
        (w.currency || "").toLowerCase().includes(q) ||
        (w.id || "").toLowerCase().includes(q)
      );
    });
  }, [withdrawals, filterStatus, searchQ]);

  const handleCopy = async (text, id) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("تم نسخ عنوان المحفظة المستلمة");
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.info(text);
    }
  };

  const handleProcess = async (w, payload, successMsg) => {
    setBusyId(w.id);
    try {
      await api.patch(`/admin/withdrawals/${w.id}`, payload);
      toast.success(successMsg);
      await onReload();
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            ["all", `الكل (${withdrawals.length})`],
            ["pending", `قيد المعالجة (${withdrawals.filter((w) => w.status === "pending").length})`],
            ["completed", "مكتمل"],
            ["rejected", "مرفوض"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterStatus(id)}
              className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                filterStatus === id
                  ? accentActiveTab
                  : "bg-[#111622] border-white/[0.08] text-[#8A95AA] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="بحث بالبريد أو العنوان…"
              className="w-full bg-[#111622] border border-white/10 rounded-xl py-2 pr-9 pl-3 text-xs text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
            />
          </div>
          <button
            type="button"
            onClick={() => onReload()}
            className="px-3 py-2 rounded-xl bg-[#111622] border border-white/10 text-xs font-bold text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw size={13} /> تحديث
          </button>
        </div>
      </div>

      <div className="space-y-3.5">
        {filteredList.map((w) => {
          const isPending = w.status === "pending";
          const isBank = w.method === "bank_transfer";
          return (
            <div
              key={w.id}
              className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 sm:p-5 space-y-3.5 text-xs shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-white break-all">{w.email}</div>
                  <div dir="ltr" className="text-[11px] text-[#7D89A1] mono mt-0.5 text-right">
                    {w.id} • {formatLogDate(w.created_at)}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span dir="ltr" className="font-heading font-black text-lg mono text-[#F7C948]">
                    {fmtPrice(w.amount)} {w.currency}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] ${
                      w.status === "completed"
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : w.status === "rejected" || w.status === "cancelled"
                        ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                        : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                    }`}
                  >
                    {{
                      pending: "قيد المعالجة",
                      completed: "مكتمل",
                      rejected: "مرفوض ومسترجع",
                      cancelled: "ملغي بواسطة المستخدم",
                    }[w.status] || w.status}
                  </span>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 bg-[#0B0F18] rounded-xl p-3.5 border border-white/[0.06]">
                <div>
                  <div className="text-[10.5px] text-[#7D89A1]">المنصة / الوجهة والشبكة</div>
                  <div className="font-bold text-white mt-1">
                    {w.destination_platform || (isBank ? "تحويل بنكي" : "محفظة خارجية")} —{" "}
                    <span className="mono text-[#F5B900]">{w.network}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-[#7D89A1]">
                    {isBank ? "الحساب / الآيبان المستلم" : "عنوان المحفظة المستلمة"}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span dir="ltr" className="mono font-semibold text-[#E2E8F0] break-all">
                      {w.address || "—"}
                    </span>
                    {w.address && (
                      <button
                        type="button"
                        onClick={() => handleCopy(w.address, w.id)}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#F5B900] font-bold flex items-center gap-1"
                      >
                        {copiedId === w.id ? <Check size={12} /> : <Copy size={12} />} نسخ
                      </button>
                    )}
                  </div>
                </div>
                {isBank && w.bank_details && (
                  <div className="sm:col-span-2 text-[11px] text-[#B8C2D4] border-t border-white/[0.06] pt-2.5 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      البنك: <strong className="text-white">{w.bank_details.bank_name || "—"}</strong>
                    </span>
                    <span>
                      المستفيد: <strong className="text-white">{w.bank_details.account_name || "—"}</strong>
                    </span>
                    <span>
                      الغرض: <strong className="text-white">{w.bank_details.purpose || "—"}</strong>
                    </span>
                  </div>
                )}
              </div>

              {w.tx_hash && (
                <div className="bg-[#0B0F18] border border-emerald-500/20 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#7D89A1] font-semibold shrink-0">TXID:</span>
                  <span dir="ltr" className="mono text-emerald-400 break-all">
                    {w.tx_hash}
                  </span>
                </div>
              )}

              {w.admin_note && <div className="text-[11px] text-[#8A95AA]">ملاحظة: {w.admin_note}</div>}

              {isPending && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                  <input
                    value={txInputs[w.id] || ""}
                    onChange={(e) => setTxInputs({ ...txInputs, [w.id]: e.target.value })}
                    placeholder="اتركه فارغاً لتوليد TxID عشوائي تلقائياً أو أدخله يدوياً..."
                    className="flex-1 bg-[#0B0F18] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs mono text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() =>
                        handleProcess(
                          w,
                          { status: "completed", tx_hash: txInputs[w.id] || "" },
                          "تم تفعيل السحب كـ مكتمل وإرسال الإيصال للمستخدم"
                        )
                      }
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05120D] font-extrabold disabled:opacity-60 transition"
                    >
                      {busyId === w.id ? "جارٍ التنفيذ…" : "تفعيل كمكتمل ✓"}
                    </button>
                    {isSuperAdmin && mexcConfigured && !isBank && (
                      <button
                        type="button"
                        disabled={busyId === w.id}
                        onClick={() =>
                          handleProcess(
                            w,
                            { execute_mexc: true },
                            "تم تنفيذ التحويل تلقائياً عبر MEXC API"
                          )
                        }
                        className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl font-extrabold flex items-center justify-center gap-1 disabled:opacity-60 ${accentBgSolid}`}
                      >
                        <Zap size={13} /> إرسال تلقائي (MEXC)
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() =>
                        handleProcess(
                          w,
                          { status: "rejected", admin_note: "تم الرفض وإعادة الرصيد" },
                          "تم رفض الطلب وإرجاع الرصيد لحساب المستخدم"
                        )
                      }
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-400 font-extrabold disabled:opacity-60 transition"
                    >
                      رفض واسترجاع
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {!filteredList.length && (
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-10 text-center text-sm text-[#7D89A1]">
            لا توجد طلبات سحب في هذه القائمة
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * SAUDI BANK FORM
 * ============================================================================ */
function SaudiBankForm({ value, onChange, banksList, testIdPrefix = "bank" }) {
  const bank = value || {};
  const selectedId = bank.bank_id || "ALRAJHI";

  const handleBankSelect = (e) => {
    const newId = e.target.value;
    const found = banksList.find((b) => b.id === newId);
    onChange({
      ...bank,
      bank_id: newId,
      bank_name: found ? found.name : bank.bank_name || "",
    });
  };

  return (
    <div className="space-y-3 rounded-2xl bg-[#0B0F18] p-4 border border-white/[0.08]">
      <Field label="اختر البنك السعودي">
        <select
          value={selectedId}
          onChange={handleBankSelect}
          data-testid={`${testIdPrefix}-select`}
          className={inputCls}
        >
          {banksList.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="اسم البنك (يمكن تخصيصه أو تعديله)">
        <input
          value={bank.bank_name || ""}
          onChange={(e) => onChange({ ...bank, bank_name: e.target.value })}
          data-testid={`${testIdPrefix}-name`}
          placeholder="مثال: مصرف الراجحي"
          className={inputCls}
        />
      </Field>

      <Field label="اسم صاحب الحساب البنكي">
        <input
          value={bank.account_name || ""}
          onChange={(e) => onChange({ ...bank, account_name: e.target.value })}
          data-testid={`${testIdPrefix}-account-name`}
          placeholder="الاسم الثلاثي أو اسم الحساب"
          className={inputCls}
        />
      </Field>

      <Field label="رقم الحساب">
        <input
          value={bank.account_number || ""}
          onChange={(e) => onChange({ ...bank, account_number: e.target.value })}
          data-testid={`${testIdPrefix}-account-number`}
          placeholder="رقم الحساب البنكي"
          className={`${inputCls} mono text-xs`}
        />
      </Field>

      <Field label="رقم الآيبان (IBAN)">
        <input
          value={bank.iban || ""}
          onChange={(e) => onChange({ ...bank, iban: e.target.value })}
          data-testid={`${testIdPrefix}-iban`}
          placeholder="SA0000000000000000000000"
          className={`${inputCls} mono text-xs`}
        />
      </Field>

      <Field label="غرض الحوالة">
        <input
          value={bank.transfer_purpose || ""}
          onChange={(e) => onChange({ ...bank, transfer_purpose: e.target.value })}
          data-testid={`${testIdPrefix}-purpose`}
          placeholder="مثال: رسوم التحرير / إيداع محفظة"
          className={inputCls}
        />
      </Field>
    </div>
  );
}

/* ============================================================================
 * SUB-ADMIN WALLETS PANEL
 * ============================================================================ */
function SubAdminWalletsPanel({ networks, refCode, accentBgSolid }) {
  const [wallets, setWallets] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get("/admin/my-wallets");
        if (active) setWallets({ ...(data?.wallet_addresses || {}) });
      } catch (e) {
        if (active) toast.error(apiErr(e?.response?.data?.detail || e?.message));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const cleaned = Object.fromEntries(
        Object.entries(wallets)
          .filter(([, v]) => v && String(v).trim())
          .map(([k, v]) => [String(k).trim().toUpperCase(), String(v).trim()])
      );
      const { data } = await api.put("/admin/my-wallets", { wallet_addresses: cleaned });
      setWallets({ ...(data?.wallet_addresses || {}) });
      toast.success("تم حفظ عناوين الإيداع الخاصة بإحالتك");
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  const list = networks?.length ? networks : DEFAULT_NETWORKS;

  return (
    <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 max-w-2xl space-y-4 shadow-xl">
      <div>
        <div className="font-heading font-extrabold text-sm text-white">
          عناوين الإيداع الخاصة بإحالتك (<span className="mono text-[#F5B900]">{refCode || "—"}</span>)
        </div>
        <p className="text-xs text-[#8A95AA] mt-1">
          تظهر هذه العناوين فقط للمستخدمين المسجلين تحت رابط إحالتك ولا تظهر لغيرهم.
        </p>
      </div>
      <div className="space-y-3">
        {list.map((n) => (
          <Field key={n.id} label={n.name}>
            <input
              value={wallets[n.id] || ""}
              onChange={(e) => setWallets({ ...wallets, [n.id]: e.target.value })}
              data-testid={`my-wallet-${n.id}`}
              placeholder={`عنوان ${n.id} الخاص بإحالتك`}
              className={`${inputCls} mono text-xs`}
            />
          </Field>
        ))}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={save}
        data-testid="my-wallets-save"
        className={`px-6 py-2.5 rounded-xl font-extrabold text-sm disabled:opacity-60 ${accentBgSolid}`}
      >
        {busy ? "جارٍ الحفظ…" : "حفظ عناوين إحالتي"}
      </button>
    </div>
  );
}

/* ============================================================================
 * SUB-ADMIN SAR BANK PANEL
 * ============================================================================ */
function SubAdminSarBankPanel({ banksList, refCode }) {
  const [sarFee, setSarFee] = useState("");
  const [sarMsg, setSarMsg] = useState("");
  const [bankDetails, setBankDetails] = useState({ bank_id: "ALRAJHI" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get("/admin/my-sar-config");
        if (!active) return;
        setSarFee(data?.sar_fee_amount ?? data?.bank_release_fee_amount ?? "");
        setSarMsg(data?.sar_message ?? data?.bank_release_fee_message ?? "");
        setBankDetails({ bank_id: "ALRAJHI", ...(data?.sar_bank_details || {}) });
      } catch (e) {
        if (active) toast.error(apiErr(e?.response?.data?.detail || e?.message));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    const parsedFee = sarFee === "" ? null : parseFloat(sarFee);
    if (parsedFee !== null && (Number.isNaN(parsedFee) || parsedFee < 0)) {
      toast.error("أدخل مبلغ رسوم SAR صحيحاً");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.put("/admin/my-sar-config", {
        sar_fee_amount: parsedFee,
        bank_release_fee_amount: parsedFee,
        sar_message: sarMsg,
        bank_release_fee_message: sarMsg,
        sar_bank_details: bankDetails,
      });
      setSarFee(data?.sar_fee_amount ?? data?.bank_release_fee_amount ?? "");
      setSarMsg(data?.sar_message ?? data?.bank_release_fee_message ?? "");
      setBankDetails({ bank_id: "ALRAJHI", ...(data?.sar_bank_details || {}) });
      toast.success("تم حفظ بيانات البنك السعودي والرسوم لإحالتك");
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 max-w-2xl space-y-4 shadow-xl">
      <div>
        <div className="font-heading font-extrabold text-sm text-emerald-400">
          بيانات التحويل البنكي السعودي والرسوم لإحالتك ({refCode || "—"})
        </div>
        <p className="text-xs text-[#8A95AA] mt-1">
          تظهر هذه البيانات فقط للمستخدمين المسجلين تحت رابط إحالتك عند اختيار SAR.
        </p>
      </div>

      <Field label="مبلغ الرسوم (SAR)">
        <input
          value={sarFee}
          onChange={(e) => setSarFee(e.target.value)}
          data-testid="my-sar-fee"
          placeholder="مثال: 187.5"
          className={`${inputCls} mono`}
        />
      </Field>

      <Field label="الرسالة التي تظهر للمشترك">
        <textarea
          value={sarMsg}
          onChange={(e) => setSarMsg(e.target.value)}
          rows={4}
          data-testid="my-sar-message"
          placeholder="اكتب الرسالة التوضيحية للمشترك…"
          className={inputCls}
        />
      </Field>

      <SaudiBankForm
        value={bankDetails}
        onChange={setBankDetails}
        banksList={banksList}
        testIdPrefix="my-sar-bank"
      />

      <button
        type="button"
        disabled={busy}
        onClick={save}
        data-testid="my-sar-save"
        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-[#05120D] font-extrabold text-sm disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ إعدادات SAR لإحالتي"}
      </button>
    </div>
  );
}

/* ============================================================================
 * SETTINGS PANEL
 * ============================================================================ */
function SettingsPanel({ settings, adminMode, banksList, accentBgSolid, onSaved }) {
  const [fee, setFee] = useState(settings.verification_fee_amount ?? "");
  const [cur, setCur] = useState(settings.verification_currency || "USDT");
  const [msg, setMsg] = useState(settings.verification_message || "");
  const [wallets, setWallets] = useState({ ...(settings.wallet_addresses || {}) });
  const [sarFee, setSarFee] = useState(
    settings.sar_fee_amount ?? settings.bank_release_fee_amount ?? ""
  );
  const [sarMsg, setSarMsg] = useState(
    settings.sar_message ?? settings.bank_release_fee_message ?? ""
  );
  const [sarBank, setSarBank] = useState({
    bank_id: "ALRAJHI",
    ...(settings.sar_bank_details || {}),
  });
  const [autoEnabled, setAutoEnabled] = useState(!!settings.auto_verify_enabled);
  const [autoDelay, setAutoDelay] = useState(settings.auto_verify_delay ?? 20);
  const [communityEnabled, setCommunityEnabled] = useState(Boolean(settings.community_enabled));
  const [communityChannels, setCommunityChannels] = useState(() =>
    Array.isArray(settings.community_channels) && settings.community_channels.length
      ? settings.community_channels.map((c, idx) => ({
          id: c.id || `ch_${idx + 1}`,
          name: c.name || "",
          handle: c.handle || "",
        }))
      : [
          { id: "telegram", name: "قناة Telegram الرسمية", handle: "@AuraX_Official" },
          { id: "twitter", name: "منصة X (تويتر)", handle: "@AuraX_Trade" },
          { id: "arab_community", name: "مجتمع المتداولين العرب", handle: "AuraX MENA" },
        ]
  );
  const [busyCommunity, setBusyCommunity] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCommunityEnabled(Boolean(settings.community_enabled));
    if (Array.isArray(settings.community_channels)) {
      setCommunityChannels(
        settings.community_channels.map((c, idx) => ({
          id: c.id || `ch_${idx + 1}`,
          name: c.name || "",
          handle: c.handle || "",
        }))
      );
    }
  }, [settings.community_enabled, settings.community_channels]);

  const save = async () => {
    const parsedFee = parseFloat(fee);
    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      toast.error("أدخل مبلغ رسوم صحيحاً");
      return;
    }
    const parsedSarFee = sarFee === "" ? null : parseFloat(sarFee);
    if (parsedSarFee !== null && (Number.isNaN(parsedSarFee) || parsedSarFee < 0)) {
      toast.error("أدخل مبلغ رسوم SAR صحيحاً");
      return;
    }
    const parsedDelay = parseInt(autoDelay, 10);
    setBusy(true);
    try {
      const { data } = await api.put("/admin/settings", {
        verification_fee_amount: parsedFee,
        verification_currency: (cur || "USDT").trim().toUpperCase(),
        verification_message: msg,
        wallet_addresses: wallets,
        sar_fee_amount: parsedSarFee,
        bank_release_fee_amount: parsedSarFee,
        sar_message: sarMsg,
        bank_release_fee_message: sarMsg,
        sar_bank_details: sarBank,
        auto_verify_enabled: autoEnabled,
        auto_verify_delay: Number.isNaN(parsedDelay) || parsedDelay < 1 ? 20 : parsedDelay,
        community_enabled: communityEnabled,
        community_channels: communityChannels,
      });
      onSaved(data);
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  const list = settings.networks?.length ? settings.networks : DEFAULT_NETWORKS;
  const isSarMode = adminMode === "sar";

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {!isSarMode ? (
        <>
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 space-y-4 shadow-xl">
            <div className="font-heading font-extrabold text-sm text-[#F7C948]">
              رسوم التحرير الافتراضية (Crypto)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="المبلغ">
                <input
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  data-testid="settings-fee-amount"
                  className={inputCls}
                />
              </Field>
              <Field label="العملة">
                <input
                  value={cur}
                  onChange={(e) => setCur(e.target.value)}
                  data-testid="settings-fee-currency"
                  className={inputCls}
                />
              </Field>
            </div>
            <Field label="الرسالة التوضيحية">
              <textarea
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                rows={5}
                data-testid="settings-fee-message"
                className={inputCls}
              />
            </Field>
            <div className="rounded-xl bg-[#0B0F18] border border-white/[0.07] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">التحقق التلقائي من الإيداع</span>
                <button
                  type="button"
                  onClick={() => setAutoEnabled((v) => !v)}
                  data-testid="settings-auto-verify-toggle"
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    autoEnabled ? "bg-[#F5B900]" : "bg-[#222B3E]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                      autoEnabled ? "left-0.5" : "left-[22px]"
                    }`}
                  />
                </button>
              </div>
              <p className="text-[11px] text-[#7D89A1]">
                عند التفعيل يتم قبول طلبات الرسوم وتفعيل الحساب تلقائياً بعد المهلة المحددة.
              </p>
              {autoEnabled && (
                <Field label="مهلة التحقق (ثواني)">
                  <input
                    value={autoDelay}
                    onChange={(e) => setAutoDelay(e.target.value)}
                    data-testid="settings-auto-verify-delay"
                    className={inputCls}
                  />
                </Field>
              )}
            </div>
          </div>
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 space-y-3 shadow-xl">
            <div className="font-heading font-extrabold text-sm text-[#F7C948]">
              عناوين المحافظ حسب الشبكة
            </div>
            <div className="space-y-3 max-h-[400px] overflow-auto pl-1">
              {list.map((n) => (
                <Field key={n.id} label={n.name}>
                  <input
                    value={wallets[n.id] || ""}
                    onChange={(e) => setWallets({ ...wallets, [n.id]: e.target.value })}
                    data-testid={`settings-wallet-${n.id}`}
                    placeholder={`عنوان ${n.id}`}
                    className={`${inputCls} mono text-xs`}
                  />
                </Field>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 space-y-4 shadow-xl">
            <div className="font-heading font-extrabold text-sm text-emerald-400">
              رسوم والرسالة التوضيحية (SAR)
            </div>
            <Field label="مبلغ الرسوم (SAR)">
              <input
                value={sarFee}
                onChange={(e) => setSarFee(e.target.value)}
                data-testid="settings-sar-fee"
                className={`${inputCls} mono`}
              />
            </Field>
            <Field label="الرسالة التي تظهر للمشترك">
              <textarea
                value={sarMsg}
                onChange={(e) => setSarMsg(e.target.value)}
                rows={6}
                data-testid="settings-sar-message"
                className={inputCls}
              />
            </Field>
          </div>
          <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 space-y-3 shadow-xl">
            <div className="font-heading font-extrabold text-sm text-emerald-400">
              بيانات البنك السعودي الافتراضي
            </div>
            <SaudiBankForm
              value={sarBank}
              onChange={setSarBank}
              banksList={banksList}
              testIdPrefix="settings-sar-bank"
            />
          </div>
        </>
      )}

      {/* SUPER-ADMIN ONLY: AURAX COMMUNITY USERNAMES & VISIBILITY CONTROL */}
      <div
        className="lg:col-span-2 rounded-2xl bg-[#111622] border border-[#F5B900]/30 p-5 space-y-4 shadow-xl"
        data-testid="settings-community-card"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-heading font-extrabold text-sm text-[#F7C948]">
              <MessageCircle size={17} />
              <span>إدارة يوزرات مجتمع AuraX الرسمي (الأدمن الرئيسي فقط)</span>
            </div>
            <p className="text-[11.5px] text-[#8A95AA] leading-relaxed">
              لا تظهر هذه اليوزرات لأي مستخدم إلا عند تفعيل هذا الخيار. وعند التفعيل تظهر لجميع المستخدمين تلقائياً بما فيهم المستخدمون المسجلون تحت رابط إحالة الأدمن الفرعي.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                communityEnabled
                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                  : "bg-white/[0.05] text-[#9AA4B8] border-white/10"
              }`}
            >
              {communityEnabled ? "مفعّل ويظهر للجميع" : "مخفي عن المستخدمين"}
            </span>
            <button
              type="button"
              disabled={busyCommunity}
              data-testid="settings-community-toggle"
              onClick={async () => {
                const nextVal = !communityEnabled;
                setCommunityEnabled(nextVal);
                setBusyCommunity(true);
                try {
                  const { data } = await api.put("/admin/settings", {
                    community_enabled: nextVal,
                    community_channels: communityChannels,
                  });
                  onSaved(data);
                  toast.success(
                    nextVal
                      ? "تم تفعيل ظهور يوزرات مجتمع AuraX لجميع المستخدمين"
                      : "تم إخفاء يوزرات مجتمع AuraX عن جميع المستخدمين"
                  );
                } catch (e) {
                  setCommunityEnabled(!nextVal);
                  toast.error(apiErr(e?.response?.data?.detail || e?.message));
                } finally {
                  setBusyCommunity(false);
                }
              }}
              className={`relative w-12 h-6 rounded-full shrink-0 transition-colors disabled:opacity-50 ${
                communityEnabled ? "bg-emerald-500" : "bg-[#222B3E]"
              }`}
            >
              <span
                className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                  communityEnabled ? "left-0.5" : "left-[26px]"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Editable Channels & Usernames List */}
        <div className="space-y-2.5">
          {communityChannels.map((ch, idx) => (
            <div
              key={ch.id || idx}
              className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-end rounded-xl bg-[#0B0F18] border border-white/[0.07] p-3"
            >
              <Field label={`اسم القناة / المنصة #${idx + 1}`}>
                <input
                  value={ch.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCommunityChannels((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                    );
                  }}
                  placeholder="مثال: قناة Telegram الرسمية"
                  className={inputCls}
                />
              </Field>

              <Field label="اليوزر أو المعرّف">
                <input
                  dir="ltr"
                  value={ch.handle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCommunityChannels((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, handle: val } : item))
                    );
                  }}
                  placeholder="@YourUsername"
                  className={`${inputCls} mono text-xs text-left`}
                />
              </Field>

              <button
                type="button"
                onClick={() =>
                  setCommunityChannels((prev) => prev.filter((_, i) => i !== idx))
                }
                title="حذف القناة"
                className="h-10 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 inline-flex items-center justify-center transition"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}

          {!communityChannels.length && (
            <div className="rounded-xl bg-[#0B0F18] border border-white/[0.06] p-4 text-center text-xs text-[#7D89A1]">
              لا توجد قنوات مضافة حالياً. اضغط «إضافة قناة جديدة» لإضافة يوزر جديد.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <button
            type="button"
            onClick={() =>
              setCommunityChannels((prev) => [
                ...prev,
                { id: `ch_${Date.now()}`, name: "", handle: "" },
              ])
            }
            data-testid="settings-community-add-btn"
            className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-[#F7C948] inline-flex items-center gap-1.5 transition"
          >
            <PlusCircle size={14} /> إضافة قناة / يوزر جديد
          </button>

          <button
            type="button"
            disabled={busyCommunity}
            data-testid="settings-community-save-btn"
            onClick={async () => {
              setBusyCommunity(true);
              try {
                const { data } = await api.put("/admin/settings", {
                  community_enabled: communityEnabled,
                  community_channels: communityChannels,
                });
                onSaved(data);
              } catch (e) {
                toast.error(apiErr(e?.response?.data?.detail || e?.message));
              } finally {
                setBusyCommunity(false);
              }
            }}
            className={`px-5 py-2.5 rounded-xl font-extrabold text-xs shadow-md disabled:opacity-60 ${accentBgSolid}`}
          >
            {busyCommunity ? "جارٍ الحفظ…" : "حفظ يوزرات المجتمع"}
          </button>
        </div>
      </div>

      <div className="lg:col-span-2">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          data-testid="settings-save"
          className={`px-7 py-3 rounded-xl font-extrabold text-sm shadow-lg disabled:opacity-60 ${accentBgSolid}`}
        >
          {busy ? "جارٍ الحفظ…" : "حفظ الإعدادات العامة"}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * BROADCAST PANEL
 * ============================================================================ */
function BroadcastPanel({ accentBgSolid }) {
  const [ntype, setNtype] = useState("market");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!message.trim()) {
      toast.error("أدخل نص الإشعار");
      return;
    }
    setBusy(true);
    try {
      await api.post("/admin/notifications", { ntype, message: message.trim() });
      toast.success("تم بث الإشعار لجميع المستخدمين");
      setMessage("");
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-5 max-w-xl space-y-4 shadow-xl">
      <div className="font-heading font-extrabold text-sm text-white">بث إشعار فوري للمنصة</div>
      <Field label="نوع الإشعار">
        <select
          value={ntype}
          onChange={(e) => setNtype(e.target.value)}
          data-testid="broadcast-type"
          className={inputCls}
        >
          <option value="market">إشعار سوق</option>
          <option value="deposit">إشعار إيداع</option>
          <option value="withdraw">إشعار سحب</option>
          <option value="system">إشعار نظام</option>
        </select>
      </Field>
      <Field label="نص الإشعار">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          data-testid="broadcast-message"
          className={inputCls}
          placeholder="اكتب نص الإشعار للبث…"
        />
      </Field>
      <button
        type="button"
        onClick={send}
        disabled={busy}
        data-testid="broadcast-send"
        className={`px-6 py-2.5 rounded-xl font-extrabold text-sm disabled:opacity-60 ${accentBgSolid}`}
      >
        {busy ? "جارٍ البث…" : "بث الإشعار الآن"}
      </button>
    </div>
  );
}

/* ============================================================================
 * EXECUTIVE USER MANAGEMENT DRAWER
 * ============================================================================ */
function UserDrawer({
  u,
  settings,
  adminMode,
  banksList,
  isSuperAdmin,
  onCopyRef,
  onRequestDelete,
  onClose,
  onSaved,
}) {
  const [userTab, setUserTab] = useState(adminMode === "sar" ? "bank" : "crypto");

  const [addCur, setAddCur] = useState(adminMode === "sar" ? "SAR" : "USDT");
  const [addAmt, setAddAmt] = useState("");
  const [addNet, setAddNet] = useState("BEP20");
  const [addBalanceType, setAddBalanceType] = useState("trading");
  const [addBalanceWallet, setAddBalanceWallet] = useState("spot");
  const [setProfitAmt, setSetProfitAmt] = useState("");
  const [fee, setFee] = useState(u.verification_fee_amount ?? "");
  const [msg, setMsg] = useState(u.verification_message ?? "");
  const [wallets, setWallets] = useState({ ...(u.wallet_addresses || {}) });
  const [frozen, setFrozen] = useState(!!u.frozen);
  const [verified, setVerified] = useState(!!u.is_verified);
  const [releaseFee, setReleaseFee] = useState(
    Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled)
  );
  const [currencySwitch, setCurrencySwitch] = useState(!!u.currency_switch_enabled);
  const [withdrawableDisplay, setWithdrawableDisplay] = useState(!!u.withdrawable_display_enabled);
  const [kycStatus, setKycStatus] = useState(
    u.role === "admin" ? "verified" : String(u.kyc_status || "unverified").toLowerCase()
  );
  const [isSubAdmin, setIsSubAdmin] = useState(u.role === "sub_admin");

  const [bankFeeEnabled, setBankFeeEnabled] = useState(getBankReleaseFeeEnabled(u));
  const [bankFeeAmount, setBankFeeAmount] = useState(getBankReleaseFeeAmount(u, ""));
  const [bankFeeMessage, setBankFeeMessage] = useState(getBankReleaseFeeMessage(u, ""));
  const [userBank, setUserBank] = useState({
    bank_id: "ALRAJHI",
    ...(u.bank_account || u.sar_bank_details || {}),
  });

  const [busy, setBusy] = useState(false);

  const networksList = settings?.networks?.length ? settings.networks : DEFAULT_NETWORKS;

  useEffect(() => {
    setUserTab(adminMode === "sar" ? "bank" : "crypto");
    setAddCur(adminMode === "sar" ? "SAR" : "USDT");
    setFee(u.verification_fee_amount ?? "");
    setMsg(u.verification_message ?? "");
    setWallets({ ...(u.wallet_addresses || {}) });
    setFrozen(!!u.frozen);
    setVerified(!!u.is_verified);
    setReleaseFee(Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled));
    setCurrencySwitch(!!u.currency_switch_enabled);
    setWithdrawableDisplay(!!u.withdrawable_display_enabled);
    setKycStatus(u.role === "admin" ? "verified" : String(u.kyc_status || "unverified").toLowerCase());
    setIsSubAdmin(u.role === "sub_admin");

    setBankFeeEnabled(getBankReleaseFeeEnabled(u));
    setBankFeeAmount(getBankReleaseFeeAmount(u, ""));
    setBankFeeMessage(getBankReleaseFeeMessage(u, ""));
    setUserBank({
      bank_id: "ALRAJHI",
      ...(u.bank_account || u.sar_bank_details || {}),
    });
  }, [u, adminMode]);

  const patch = async (body, note, optimisticPatch = null) => {
    setBusy(true);
    try {
      const { data } = await api.patch(`/admin/users/${u.user_id}`, body);
      toast.success(note || "تم الحفظ");
      const merged = optimisticPatch
        ? {
            ...optimisticPatch,
            ...(data && typeof data === "object" ? data : {}),
          }
        : data;
      await onSaved(merged);
      return merged;
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleAddBalance = async () => {
    const amt = parseFloat(addAmt);
    const curCode = (addCur || "").trim().toUpperCase();
    if (!curCode || Number.isNaN(amt) || amt <= 0) {
      toast.error("أدخل عملة ومبلغاً صحيحاً أكبر من صفر");
      return;
    }
    const nextBalances = {
      ...(u.balances || {}),
      [curCode]: Number(u.balances?.[curCode] || 0) + amt,
    };
    setAddAmt("");
    const payload = isSuperAdmin
      ? {
          add_balance_currency: curCode,
          add_balance_amount: amt,
          add_balance_type: addBalanceType,
          add_balance_wallet: addBalanceWallet,
          add_balance_network: addNet,
        }
      : {
          add_balance_currency: curCode,
          add_balance_amount: amt,
          add_balance_network: addNet,
        };
    const typeLabel = addBalanceType === "withdrawable" ? "أرباح قابلة للسحب" : "رصيد تداول";
    const noteMsg = isSuperAdmin
      ? `تم إيداع ${amt} ${curCode} (${typeLabel}) وإصدار إيصال الإيداع للمستخدم`
      : `تم إيداع ${amt} ${curCode} وإصدار إيصال الإيداع للمستخدم`;
    const updated = await patch(payload, noteMsg, { balances: nextBalances });
    if (updated && onClose) {
      onClose();
    }
  };

  const handleSetWithdrawable = async () => {
    const amt = parseFloat(setProfitAmt);
    const curCode = (addCur || "USDT").trim().toUpperCase();
    if (!curCode || Number.isNaN(amt) || amt < 0) {
      toast.error("أدخل مبلغ أرباح صحيحاً (0 أو أكثر)");
      return;
    }
    setSetProfitAmt("");
    await patch(
      { set_withdrawable_currency: curCode, set_withdrawable_amount: amt },
      `تم تحديث الأرباح القابلة للسحب لعملة ${curCode}`
    );
  };

  const handleResetCurrency = async () => {
    const curCode = (addCur || "USDT").trim().toUpperCase();
    await patch({ reset_balance_currency: curCode }, `تم تصفير رصيد ${curCode}`);
  };

  const handleResetAllBalances = async () => {
    await patch({ reset_all_balances: true }, "تم تصفير جميع أرصدة المستخدم");
  };

  const handleGenerateRef = async () => {
    await patch({ generate_referral: true }, "تم توليد كود ورابط الإحالة للمستخدم");
  };

  const handleToggleBankFee = async () => {
    const nextVal = !bankFeeEnabled;
    setBankFeeEnabled(nextVal);
    const parsedBankFee =
      bankFeeAmount === "" || Number.isNaN(parseFloat(bankFeeAmount))
        ? null
        : parseFloat(bankFeeAmount);

    const payload = {
      bank_release_fee_enabled: nextVal,
      bank_withdrawal_fee_enabled: nextVal,
      sar_release_fee_enabled: nextVal,
      bank_release_fee_amount: parsedBankFee,
      sar_fee_amount: parsedBankFee,
      bank_release_fee_message: bankFeeMessage || null,
      sar_message: bankFeeMessage || null,
    };

    const updated = await patch(
      payload,
      nextVal
        ? "تم تفعيل صفحة رسوم السحب البنكي للمستخدم"
        : "تم إيقاف صفحة رسوم السحب البنكي للمستخدم",
      payload
    );

    if (updated) {
      setBankFeeEnabled(getBankReleaseFeeEnabled({ ...payload, ...updated }));
    }
  };

  const handleSaveBankTab = async () => {
    const parsedBankFee = bankFeeAmount === "" ? null : parseFloat(bankFeeAmount);
    if (parsedBankFee !== null && (Number.isNaN(parsedBankFee) || parsedBankFee < 0)) {
      toast.error("أدخل مبلغ رسوم السحب البنكي بشكل صحيح");
      return;
    }

    const payload = {
      bank_account: userBank,
      sar_bank_details: userBank,
      bank_release_fee_enabled: bankFeeEnabled,
      bank_withdrawal_fee_enabled: bankFeeEnabled,
      sar_release_fee_enabled: bankFeeEnabled,
      bank_release_fee_amount: parsedBankFee,
      sar_fee_amount: parsedBankFee,
      bank_release_fee_message: bankFeeMessage || null,
      sar_message: bankFeeMessage || null,
    };

    const updated = await patch(
      payload,
      "تم حفظ بيانات الحساب البنكي وإعدادات رسوم السحب البنكي للمستخدم",
      payload
    );

    if (updated) {
      const combined = { ...payload, ...updated };
      setBankFeeEnabled(getBankReleaseFeeEnabled(combined));
      setBankFeeAmount(getBankReleaseFeeAmount(combined, ""));
      setBankFeeMessage(getBankReleaseFeeMessage(combined, ""));
      setUserBank({
        bank_id: "ALRAJHI",
        ...(combined.bank_account || combined.sar_bank_details || userBank),
      });
    }
  };

  const referralUrl = u.referral_code
    ? `${window.location.origin}/register?ref=${encodeURIComponent(u.referral_code)}`
    : "";
  const initial = (u.name || u.email || "U").trim().charAt(0).toUpperCase();

  return (
    <div className="fixed inset-0 z-[70] flex" onClick={onClose}>
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
      <div
        style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
        className="relative mr-auto w-full max-w-[460px] h-full bg-[#0D121D] border-r border-white/10 overflow-y-auto shadow-2xl flex flex-col overscroll-contain"
        onClick={(e) => e.stopPropagation()}
        data-testid="user-drawer"
      >
        {/* Sticky Drawer Header (iPhone Safe-Area Protected) */}
        <div
          style={{ paddingTop: "max(16px, env(safe-area-inset-top))" }}
          className="sticky top-0 z-20 bg-[#0D121D]/95 backdrop-blur-md border-b border-white/[0.08] px-4 pb-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F7C948] to-[#B45309] text-[#090D16] font-heading font-black flex items-center justify-center shrink-0">
                {initial}
              </div>
              <div className="min-w-0">
                <div className="font-heading font-extrabold text-sm text-white truncate">
                  {u.name || u.email}
                </div>
                <div className="text-xs text-[#8A95AA] truncate">{u.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[#9AA4B8] shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          <div
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#080B12] border border-white/[0.08]"
            data-testid="user-drawer-tabs"
          >
            <button
              type="button"
              onClick={() => setUserTab("crypto")}
              data-testid="user-tab-crypto"
              className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                userTab === "crypto"
                  ? "bg-gradient-to-r from-[#F7C948] to-[#E5A900] text-[#090D16] shadow-sm"
                  : "text-[#8A95AA] hover:text-white"
              }`}
            >
              <Coins size={14} /> كريبتو
            </button>
            <button
              type="button"
              onClick={() => setUserTab("bank")}
              data-testid="user-tab-bank"
              className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                userTab === "bank"
                  ? "bg-gradient-to-r from-emerald-400 to-teal-500 text-[#05120D] shadow-sm"
                  : "text-[#8A95AA] hover:text-white"
              }`}
            >
              <Landmark size={14} /> بنكي (SAR)
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="p-4 space-y-4">
          {userTab === "crypto" ? (
            <>
              {/* Quick Controls Card */}
              <Section title="الصلاحيات والتحكم السريع">
                <div className="space-y-2.5">
                  {isSuperAdmin && u.role !== "admin" && (
                    <div className="rounded-xl bg-[#090D16] p-3.5 border border-[#F5B900]/30 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold flex items-center gap-1.5 text-[#F7C948]">
                            <ScanFace size={15} /> التحقق من الهوية (KYC — تحكم فوري)
                          </div>
                          <div className="text-[11px] text-[#7D89A1] mt-0.5 leading-relaxed">
                            يمكنك تفعيل «تم التحقق» مباشرة ليفتح حساب المستخدم فوراً بدون خطوات التصوير
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                            kycStatus === "verified"
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : kycStatus === "pending"
                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              : kycStatus === "rejected"
                              ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                              : "bg-white/[0.06] text-[#9AA4B8] border border-white/10"
                          }`}
                        >
                          {kycStatus === "verified"
                            ? "تم التحقق ✓"
                            : kycStatus === "pending"
                            ? "جارٍ التحقق"
                            : kycStatus === "rejected"
                            ? "مرفوض"
                            : "غير موثّق"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy || kycStatus === "verified"}
                          data-testid="drawer-kyc-direct-verify-btn"
                          onClick={async () => {
                            setKycStatus("verified");
                            const updated = await patch(
                              { kyc_status: "verified", is_verified: true },
                              "تم تفعيل التحقق من الهوية مباشرة وفتح حساب المستخدم",
                              { kyc_status: "verified", is_verified: true }
                            );
                            if (updated?.kyc_status) setKycStatus(updated.kyc_status);
                          }}
                          className="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#05120D] text-[11.5px] font-extrabold flex items-center justify-center gap-1 transition"
                        >
                          <CheckCircle2 size={14} /> تفعيل التحقق مباشرة
                        </button>
                        <button
                          type="button"
                          disabled={busy || kycStatus === "unverified"}
                          data-testid="drawer-kyc-direct-unverify-btn"
                          onClick={async () => {
                            setKycStatus("unverified");
                            const updated = await patch(
                              { kyc_status: "unverified" },
                              "تم إلغاء حالة التوثيق وإلزام المستخدم بإكمال التحقق",
                              { kyc_status: "unverified" }
                            );
                            if (updated?.kyc_status) setKycStatus(updated.kyc_status);
                          }}
                          className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 border border-rose-500/35 text-rose-400 text-[11.5px] font-extrabold flex items-center justify-center gap-1 transition"
                        >
                          <XCircle size={14} /> إلغاء التحقق
                        </button>
                      </div>
                    </div>
                  )}

                  {isSuperAdmin && (
                    <div className="rounded-xl bg-[#090D16] p-3.5 border border-white/[0.07] flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold flex items-center gap-1.5 text-[#F7C948]">
                          <Wallet size={14} /> إظهار نافذة «رصيد قابل للسحب»
                        </div>
                        <div className="text-[11px] text-[#7D89A1] mt-0.5 leading-relaxed">
                          عند التفعيل تظهر للمستخدم نافذة الأرباح القابلة للسحب وزر سحب الأرباح
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        data-testid="drawer-withdrawable-display-toggle"
                        onClick={async () => {
                          const nextVal = !withdrawableDisplay;
                          setWithdrawableDisplay(nextVal);
                          const updated = await patch(
                            { withdrawable_display_enabled: nextVal },
                            nextVal
                              ? "تم تفعيل ظهور نافذة الرصيد القابل للسحب للمستخدم"
                              : "تم إخفاء نافذة الرصيد القابل للسحب عن المستخدم",
                            { withdrawable_display_enabled: nextVal }
                          );
                          if (updated && typeof updated.withdrawable_display_enabled === "boolean") {
                            setWithdrawableDisplay(updated.withdrawable_display_enabled);
                          }
                        }}
                        className={`relative w-12 h-6 rounded-full shrink-0 transition-colors ${
                          withdrawableDisplay ? "bg-[#F5B900]" : "bg-[#222B3E]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                            withdrawableDisplay ? "left-0.5" : "left-[26px]"
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  <div className="rounded-xl bg-[#090D16] p-3.5 border border-white/[0.07] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold flex items-center gap-1.5 text-emerald-400">
                        <ArrowLeftRight size={14} /> تفعيل زر التبديل (USDT ↔ SAR)
                      </div>
                      <div className="text-[11px] text-[#7D89A1] mt-0.5 leading-relaxed">
                        يسمح للمستخدم بتحويل عرض المنصة والأسعار والعقود بين USDT و SAR
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="drawer-currency-switch-toggle"
                      onClick={async () => {
                        const nextVal = !currencySwitch;
                        setCurrencySwitch(nextVal);
                        const updated = await patch(
                          { currency_switch_enabled: nextVal },
                          nextVal ? "تم تفعيل زر التبديل للمستخدم" : "تم إيقاف زر التبديل للمستخدم",
                          { currency_switch_enabled: nextVal }
                        );
                        if (updated && typeof updated.currency_switch_enabled === "boolean") {
                          setCurrencySwitch(updated.currency_switch_enabled);
                        }
                      }}
                      className={`relative w-12 h-6 rounded-full shrink-0 transition-colors ${
                        currencySwitch ? "bg-emerald-500" : "bg-[#222B3E]"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                          currencySwitch ? "left-0.5" : "left-[26px]"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </Section>

              {/* Balance & Deposit Issuance Card */}
              <Section
                title={
                  isSuperAdmin ? "إضافة وإدارة الرصيد (يصدر إيصال إيداع تلقائياً)" : "إدارة وتصفير الرصيد"
                }
              >
                {isSuperAdmin && (
                  <div className="grid grid-cols-2 gap-2.5 mb-3">
                    <Field label="نوع الرصيد المضاف">
                      <select
                        value={addBalanceType}
                        onChange={(e) => setAddBalanceType(e.target.value)}
                        className={inputCls}
                      >
                        <option value="trading">رصيد تداول (غير قابل للسحب)</option>
                        <option value="withdrawable">أرباح قابلة للسحب</option>
                      </select>
                    </Field>
                    <Field label="المحفظة المستهدفة">
                      <select
                        value={addBalanceWallet}
                        onChange={(e) => setAddBalanceWallet(e.target.value)}
                        className={inputCls}
                      >
                        <option value="spot">الفوري (Spot)</option>
                        <option value="futures">العقود الآجلة (Futures)</option>
                      </select>
                    </Field>
                  </div>
                )}

                <div className="mb-3">
                  <Field label="شبكة إيصال الإيداع">
                    <select
                      value={addNet}
                      onChange={(e) => setAddNet(e.target.value)}
                      className={inputCls}
                    >
                      {networksList.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <div className="grid grid-cols-[90px_1fr_auto] gap-2 items-end">
                  <Field label="العملة">
                    <input
                      value={addCur}
                      onChange={(e) => setAddCur(e.target.value.toUpperCase())}
                      data-testid="drawer-add-currency"
                      className={`${inputCls} mono text-center font-bold`}
                    />
                  </Field>
                  <Field label="المبلغ">
                    <input
                      value={addAmt}
                      onChange={(e) => setAddAmt(e.target.value)}
                      data-testid="drawer-add-amount"
                      className={`${inputCls} mono`}
                      placeholder="0.00"
                    />
                  </Field>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAddBalance}
                    data-testid="drawer-add-balance-btn"
                    className="bg-gradient-to-r from-[#F7C948] to-[#E5A900] text-[#090D16] py-2.5 px-3.5 rounded-xl text-xs font-extrabold flex items-center gap-1 shadow-sm disabled:opacity-60"
                  >
                    <PlusCircle size={14} /> إضافة
                  </button>
                </div>

                <div className="flex gap-1.5 mt-2.5">
                  {[100, 500, 1000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAddAmt(String(preset))}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-[#F5B900]/20 border border-white/10 text-xs mono font-bold text-[#F7C948] transition"
                    >
                      +{preset}
                    </button>
                  ))}
                </div>

                {isSuperAdmin && (
                  <div className="grid grid-cols-[1fr_auto] gap-2 items-end mt-3.5 pt-3.5 border-t border-white/[0.06]">
                    <Field label={`تعيين الأرباح القابلة للسحب (${addCur || "USDT"})`}>
                      <input
                        value={setProfitAmt}
                        onChange={(e) => setSetProfitAmt(e.target.value)}
                        placeholder="مثال: 0 أو 150"
                        className={`${inputCls} mono`}
                      />
                    </Field>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSetWithdrawable}
                      className="py-2.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05120D] text-xs font-extrabold"
                    >
                      حفظ الربح
                    </button>
                  </div>
                )}

                <div className="flex gap-2 mt-3.5 flex-wrap">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetCurrency}
                    data-testid="drawer-reset-currency-btn"
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/12 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1.5"
                  >
                    <RotateCcw size={13} /> تصفير {addCur || "USDT"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetAllBalances}
                    data-testid="drawer-reset-all-btn"
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/12 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1.5"
                  >
                    <RotateCcw size={13} /> تصفير جميع الأرصدة
                  </button>
                </div>

                {isSuperAdmin ? (
                  <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-3 mt-3 space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7D89A1]">إجمالي الرصيد:</span>
                      <span dir="ltr" className="mono text-white break-all">{JSON.stringify(u.balances || {})}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-amber-400">رصيد التداول:</span>
                      <span dir="ltr" className="mono text-[#CBD5E1] break-all">{JSON.stringify(u.trading_balances || {})}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-emerald-400 font-bold">أرباح قابلة للسحب:</span>
                      <span dir="ltr" className="mono text-emerald-400 font-bold break-all">
                        {JSON.stringify(u.withdrawable_balances || {})}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-[#8A95AA] mt-2.5">
                    الرصيد الحالي: <span dir="ltr" className="mono text-white">{JSON.stringify(u.balances || {})}</span>
                  </div>
                )}
              </Section>

              {/* Release Fee Settings */}
              <Section title="رسوم التحرير الخاصة بهذا المستخدم">
                <div className="rounded-xl bg-[#090D16] p-3.5 border border-white/[0.07] flex items-center justify-between gap-3 mb-3">
                  <div>
                    <div className="text-xs font-bold text-[#F7C948]">
                      تفعيل صفحة رسوم التحرير
                    </div>
                    <div className="text-[11px] text-[#7D89A1] mt-0.5">
                      تظهر للمستخدم عند الضغط على سحب بشكل مستقل
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="drawer-release-fee-toggle"
                    onClick={async () => {
                      const nextVal = !releaseFee;
                      setReleaseFee(nextVal);
                      const updated = await patch(
                        {
                          release_fee_enabled: nextVal,
                          withdrawal_fee_enabled: nextVal,
                        },
                        nextVal ? "تم تفعيل رسوم التحرير لهذا المستخدم" : "تم إيقاف رسوم التحرير لهذا المستخدم",
                        {
                          release_fee_enabled: nextVal,
                          withdrawal_fee_enabled: nextVal,
                        }
                      );
                      if (updated) {
                        const val = updated.release_fee_enabled ?? updated.withdrawal_fee_enabled;
                        if (typeof val === "boolean") setReleaseFee(val);
                      }
                    }}
                    className={`relative w-12 h-6 rounded-full shrink-0 transition-colors ${
                      releaseFee ? "bg-[#F5B900]" : "bg-[#222B3E]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                        releaseFee ? "left-0.5" : "left-[26px]"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-3">
                  <Field label="المبلغ (اتركه فارغاً للافتراضي)">
                    <input
                      value={fee}
                      onChange={(e) => setFee(e.target.value)}
                      data-testid="drawer-fee"
                      placeholder={`${settings?.verification_fee_amount ?? 0} (افتراضي)`}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="الرسالة التوضيحية لرسوم التحرير">
                    <textarea
                      value={msg}
                      onChange={(e) => setMsg(e.target.value)}
                      rows={3}
                      data-testid="drawer-message"
                      placeholder="اتركها فارغة للرسالة الافتراضية"
                      className={inputCls}
                    />
                  </Field>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const parsed = fee === "" ? null : parseFloat(fee);
                      if (parsed !== null && Number.isNaN(parsed)) {
                        toast.error("أدخل مبلغاً صحيحاً");
                        return;
                      }
                      patch(
                        {
                          verification_fee_amount: parsed,
                          verification_message: msg || null,
                        },
                        "تم حفظ إعدادات رسوم التحرير للمستخدم",
                        {
                          verification_fee_amount: parsed,
                          verification_message: msg || null,
                        }
                      );
                    }}
                    data-testid="drawer-save-fee"
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#F7C948] to-[#E5A900] text-[#090D16] text-xs font-extrabold"
                  >
                    حفظ رسوم التحرير والرسالة
                  </button>
                </div>
              </Section>

              {/* Referral & Sub-Admin Role */}
              <Section title="الإحالة وصلاحية الأدمن الفرعي">
                <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7D89A1]">كود الإحالة:</span>
                    <span className="mono text-[#F7C948] font-black">{u.referral_code || "—"}</span>
                  </div>
                  {referralUrl && (
                    <div dir="ltr" className="mono text-[10.5px] text-[#9AA4B8] break-all bg-[#111622] rounded-lg p-2">
                      {referralUrl}
                    </div>
                  )}
                  {u.referred_by && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#7D89A1]">مسجل عبر إحالة:</span>
                      <span className="mono text-white font-bold">{u.referred_by}</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGenerateRef}
                      className="flex-1 py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-[#F7C948] text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw size={13} /> {u.referral_code ? "توليد جديد" : "توليد رابط"}
                    </button>
                    {u.referral_code && (
                      <button
                        type="button"
                        onClick={() => onCopyRef(u.referral_code)}
                        className="flex-1 py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Copy size={13} /> نسخ الرابط
                      </button>
                    )}
                  </div>
                </div>

                {isSuperAdmin && u.role !== "admin" && (
                  <div className="mt-3 rounded-xl bg-[#090D16] border border-white/[0.07] p-3.5 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold flex items-center gap-1.5 text-white">
                        <UserCog size={14} className="text-[#F5B900]" /> صلاحية الأدمن الفرعي
                      </div>
                      <div className="text-[11px] text-[#7D89A1] mt-0.5">
                        يتحكم بالمستخدمين تحت رابط إحالته فقط
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const nextVal = !isSubAdmin;
                        setIsSubAdmin(nextVal);
                        const updated = await patch(
                          { sub_admin_enabled: nextVal },
                          nextVal ? "تم تفعيل صلاحية الأدمن الفرعي للمستخدم" : "تم إلغاء صلاحية الأدمن الفرعي",
                          { role: nextVal ? "sub_admin" : "user" }
                        );
                        if (updated && updated.role) {
                          setIsSubAdmin(updated.role === "sub_admin");
                        }
                      }}
                      className={`relative w-12 h-6 rounded-full shrink-0 transition-colors ${
                        isSubAdmin ? "bg-[#F5B900]" : "bg-[#222B3E]"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                          isSubAdmin ? "left-0.5" : "left-[26px]"
                        }`}
                      />
                    </button>
                  </div>
                )}
              </Section>

              {/* Custom Deposit Wallets */}
              <Section title="عناوين الإيداع الخاصة بالمستخدم (Crypto)">
                <div className="space-y-2.5">
                  {networksList.map((n) => (
                    <Field key={n.id} label={n.name}>
                      <input
                        value={wallets[n.id] || ""}
                        onChange={(e) => setWallets({ ...wallets, [n.id]: e.target.value })}
                        data-testid={`drawer-wallet-${n.id}`}
                        placeholder="اتركه فارغاً للعنوان الافتراضي أو عنوان الإحالة"
                        className={`${inputCls} mono text-xs`}
                      />
                    </Field>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const cleaned = Object.fromEntries(
                      Object.entries(wallets)
                        .filter(([, v]) => v && String(v).trim())
                        .map(([k, v]) => [String(k).trim().toUpperCase(), String(v).trim()])
                    );
                    const updated = await patch(
                      { wallet_addresses: cleaned },
                      "تم حفظ العناوين",
                      { wallet_addresses: cleaned }
                    );
                    if (updated) {
                      setWallets({ ...(updated.wallet_addresses || cleaned) });
                    }
                  }}
                  data-testid="drawer-save-wallets"
                  className="mt-3 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#F7C948] to-[#E5A900] text-[#090D16] text-xs font-extrabold"
                >
                  حفظ عناوين الإيداع
                </button>
              </Section>

              {/* Account Status */}
              <Section title="حالة الحساب والأمان">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const nextVal = !frozen;
                      setFrozen(nextVal);
                      const updated = await patch(
                        { frozen: nextVal },
                        "تم تحديث حالة التجميد",
                        { frozen: nextVal }
                      );
                      if (updated && typeof updated.frozen === "boolean") setFrozen(updated.frozen);
                    }}
                    data-testid="drawer-freeze"
                    className={`py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                      frozen
                        ? "bg-emerald-500 text-[#05120D]"
                        : "bg-rose-500/15 border border-rose-500/40 text-rose-400"
                    }`}
                  >
                    <Lock size={14} /> {frozen ? "إلغاء التجميد" : "تجميد الحساب"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const nextVal = !verified;
                      setVerified(nextVal);
                      const updated = await patch(
                        { is_verified: nextVal },
                        "تم تحديث حالة التفعيل",
                        { is_verified: nextVal }
                      );
                      if (updated && typeof updated.is_verified === "boolean") setVerified(updated.is_verified);
                    }}
                    data-testid="drawer-verify"
                    className="py-2.5 px-4 rounded-xl text-xs font-extrabold bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-white"
                  >
                    {verified ? "إلغاء التفعيل" : "تفعيل الحساب"}
                  </button>
                </div>

                {isSuperAdmin && u.role !== "admin" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequestDelete && onRequestDelete(u)}
                    data-testid="drawer-delete-user-btn"
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/45 text-rose-400 text-xs font-extrabold flex items-center justify-center gap-2 transition"
                  >
                    <Trash2 size={14} /> حذف حساب المستخدم نهائياً
                  </button>
                )}
              </Section>
            </>
          ) : (
            <div className="space-y-4" data-testid="user-drawer-bank-tab">
              <Section title="تفعيل صفحة رسوم السحب البنكي لهذا المستخدم">
                <div className="rounded-xl bg-[#090D16] p-3.5 border border-white/[0.07] flex items-center justify-between gap-3 mb-3">
                  <div>
                    <div className="text-xs font-bold text-emerald-400">
                      تفعيل صفحة رسوم السحب البنكي
                    </div>
                    <div className="text-[11px] text-[#7D89A1] mt-0.5">
                      يتم التحكم بها لكل مستخدم على حدة وتظهر عند السحب البنكي
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="drawer-bank-fee-toggle"
                    onClick={handleToggleBankFee}
                    className={`relative w-12 h-6 rounded-full shrink-0 transition-colors ${
                      bankFeeEnabled ? "bg-emerald-500" : "bg-[#222B3E]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                        bankFeeEnabled ? "left-0.5" : "left-[26px]"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-3">
                  <Field label="مبلغ رسوم السحب البنكي (SAR)">
                    <input
                      value={bankFeeAmount}
                      onChange={(e) => setBankFeeAmount(e.target.value)}
                      data-testid="drawer-bank-fee-amount"
                      placeholder={`${settings?.sar_fee_amount ?? settings?.bank_release_fee_amount ?? 0} (افتراضي)`}
                      className={`${inputCls} mono`}
                    />
                  </Field>

                  <Field label="رسالة رسوم السحب البنكي">
                    <textarea
                      value={bankFeeMessage}
                      onChange={(e) => setBankFeeMessage(e.target.value)}
                      rows={3}
                      data-testid="drawer-bank-fee-message"
                      placeholder="اكتب الرسالة التي تظهر للمستخدم عند رسوم السحب البنكي…"
                      className={inputCls}
                    />
                  </Field>
                </div>
              </Section>

              <Section title="بيانات الحساب البنكي الخاصة بالمستخدم">
                <SaudiBankForm
                  value={userBank}
                  onChange={setUserBank}
                  banksList={banksList}
                  testIdPrefix="drawer-user-bank"
                />

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveBankTab}
                  data-testid="drawer-save-bank-tab"
                  className="mt-4 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-[#05120D] text-xs font-extrabold disabled:opacity-60"
                >
                  {busy ? "جارٍ الحفظ…" : "حفظ بيانات الحساب البنكي ورسوم السحب"}
                </button>
              </Section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-4 space-y-3">
      <div className="text-xs font-extrabold text-white tracking-wide flex items-center gap-2">
        <span className="w-1.5 h-4 rounded-full bg-[#F5B900]" />
        <span>{title}</span>
      </div>
      {children}
    </div>
  );
}


const QUICK_ADMIN_REPLIES = [
  "أهلاً بك في دعم AuraX! كيف يمكننا مساعدتك اليوم؟",
  "تم استلام طلبك وجارٍ مراجعته الآن، سنوافيك بالتحديث خلال دقائق.",
  "يرجى تزويدنا برقم العملية (TXID) أو البريد الإلكتروني للتحقق فوراً.",
  "تمت معالجة طلبك بنجاح، يرجى تحديث الصفحة للتأكد.",
];

function fmtSupportTime(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}/${mo} ${hh}:${mm}`;
}

function SupportChatPanel({ conversations = [], onRefreshConversations, accentBgSolid }) {
  const [searchQ, setSearchQ] = useState("");
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  const filteredConvs = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.user_name || "").toLowerCase().includes(q) ||
        (c.user_email || "").toLowerCase().includes(q) ||
        String(c.user_uid || "").toLowerCase().includes(q) ||
        (c.last_message || "").toLowerCase().includes(q)
    );
  }, [conversations, searchQ]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.user_id === selectedUserId) || null,
    [conversations, selectedUserId]
  );

  const loadThread = useCallback(
    async (uid, silent = false) => {
      if (!uid) return;
      if (!silent) setLoadingMsgs(true);
      try {
        const res = await api.get(`/admin/support/messages/${uid}`);
        if (Array.isArray(res?.data)) {
          setMessages(res.data);
        }
        if (typeof onRefreshConversations === "function") {
          onRefreshConversations();
        }
      } catch (e) {
        if (!silent) toast.error(apiErr(e?.response?.data?.detail || e?.message));
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [onRefreshConversations]
  );

  useEffect(() => {
    if (selectedUserId) {
      loadThread(selectedUserId, false);
    }
  }, [selectedUserId, loadThread]);

  // Live WebSocket + periodic polling so admin sees new user messages immediately
  useEffect(() => {
    const pollId = window.setInterval(() => {
      if (typeof onRefreshConversations === "function") onRefreshConversations();
      if (selectedUserId) loadThread(selectedUserId, true);
    }, 6000);

    const baseUrl = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const wsUrl = baseUrl.replace(/^http/i, "ws").replace(/\/$/, "") + "/api/ws";
    let ws = null;
    let closed = false;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg?.type === "support_message" && msg.record) {
            if (typeof onRefreshConversations === "function") onRefreshConversations();
            if (selectedUserId && msg.record.user_id === selectedUserId) {
              setMessages((prev) =>
                prev.some((m) => m.id === msg.record.id) ? prev : [...prev, msg.record]
              );
            }
          }
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore */
    }

    return () => {
      closed = true;
      window.clearInterval(pollId);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [selectedUserId, loadThread, onRefreshConversations]);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length]);

  const handleSendReply = async (e) => {
    if (e) e.preventDefault();
    const clean = replyText.trim();
    if (!clean || !selectedUserId || sending) return;
    setSending(true);
    try {
      const { data: rec } = await api.post(`/admin/support/messages/${selectedUserId}`, {
        message: clean,
      });
      setMessages((prev) => (prev.some((m) => m.id === rec.id) ? prev : [...prev, rec]));
      setReplyText("");
      if (typeof onRefreshConversations === "function") onRefreshConversations();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر إرسال الرد"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[68vh]" dir="rtl">
      {/* Right Column: Conversations List */}
      <div
        className={`lg:col-span-4 rounded-2xl bg-[#111622] border border-white/[0.08] flex flex-col overflow-hidden ${
          selectedUserId ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="p-3.5 border-b border-white/[0.07] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-heading font-extrabold text-sm text-white">
              <Headphones size={17} className="text-[#F5B900]" />
              <span>محادثات دعم AuraX ({conversations.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onRefreshConversations && onRefreshConversations()}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[#9AA4B8] hover:text-white transition"
              title="تحديث المحادثات"
            >
              <RefreshCw size={14} />
            </button>
          </div>
          <div className="relative">
            <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647087]" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="ابحث بالاسم، البريد، أو UID..."
              className="w-full h-9 rounded-xl bg-[#0B0F19] border border-white/[0.08] focus:border-[#F5B900]/60 pr-9 pl-3 text-xs text-white outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05] max-h-[62vh]">
          {filteredConvs.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-2 text-xs text-[#6E7A91]">
              <MessageCircle size={30} className="mx-auto opacity-50" />
              <div>لا توجد رسائل دعم من المستخدمين حتى الآن</div>
            </div>
          ) : (
            filteredConvs.map((conv) => {
              const isSelected = conv.user_id === selectedUserId;
              const unread = Number(conv.unread_count || 0);
              return (
                <button
                  key={conv.user_id}
                  type="button"
                  onClick={() => setSelectedUserId(conv.user_id)}
                  className={`w-full p-3.5 text-right transition flex items-start justify-between gap-2.5 ${
                    isSelected ? "bg-[#F5B900]/12 border-r-2 border-[#F5B900]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-white truncate">
                        {conv.user_name || conv.user_email || "مستخدم"}
                      </span>
                      {conv.user_uid && (
                        <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] mono text-[#9AA4B8] shrink-0">
                          UID:{conv.user_uid}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#7F889B] truncate">{conv.user_email}</div>
                    <div className="text-xs text-[#CBD5E1] truncate">
                      {conv.last_sender_role === "admin" ? "أنت: " : ""}
                      {conv.last_message}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span dir="ltr" className="text-[10px] mono text-[#6E7A91]">
                      {fmtSupportTime(conv.last_at)}
                    </span>
                    {unread > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F5B900] text-[#090D16] text-[10px] font-black mono">
                        {unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Left Column: Active Chat Thread */}
      <div
        className={`lg:col-span-8 rounded-2xl bg-[#111622] border border-white/[0.08] flex flex-col overflow-hidden min-h-[64vh] max-h-[76vh] ${
          !selectedUserId ? "hidden lg:flex" : "flex"
        }`}
      >
        {!activeConv ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2.5 text-[#7F889B]">
            <div className="w-14 h-14 rounded-2xl bg-[#F5B900]/10 border border-[#F5B900]/25 text-[#F5B900] flex items-center justify-center">
              <MessageCircle size={26} />
            </div>
            <div className="text-sm font-extrabold text-white">اختر محادثة للرد على المستخدم</div>
            <p className="text-xs max-w-xs leading-relaxed">
              تصل جميع رسائل المستخدمين من صفحة «دعم AuraX» هنا بشكل فوري ويمكنك الرد عليهم في أي وقت.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D121D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedUserId(null)}
                  className="lg:hidden p-1.5 rounded-lg bg-white/[0.06] text-white"
                  aria-label="العودة للقائمة"
                >
                  <ArrowRight size={16} />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-heading font-extrabold text-sm text-white truncate">
                      {activeConv.user_name || activeConv.user_email}
                    </span>
                    {activeConv.user_uid && (
                      <span dir="ltr" className="px-2 py-0.5 rounded bg-[#F5B900]/15 text-[#F5B900] text-[10.5px] font-bold mono">
                        UID: {activeConv.user_uid}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#7F889B] truncate">{activeConv.user_email}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => loadThread(activeConv.user_id, false)}
                className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[#9AA4B8] hover:text-white transition"
                title="تحديث الرسائل"
              >
                <RefreshCw size={14} className={loadingMsgs ? "animate-spin" : ""} />
              </button>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0A0E17]">
              {loadingMsgs && messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#7F889B]">جارٍ تحميل المحادثة...</div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#7F889B]">لا توجد رسائل بعد</div>
              ) : (
                messages.map((m) => {
                  const isAdminMsg = m.sender_role === "admin";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isAdminMsg ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-1 ${
                          isAdminMsg
                            ? "bg-[#F5B900]/15 border border-[#F5B900]/35 text-white rounded-tr-sm"
                            : "bg-[#171E2E] border border-white/[0.08] text-[#E2E8F0] rounded-tl-sm"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px]">
                          <span className={`font-extrabold ${isAdminMsg ? "text-[#F5B900]" : "text-[#60A5FA]"}`}>
                            {isAdminMsg ? "أنت (دعم AuraX)" : m.sender_name || activeConv.user_name || "المستخدم"}
                          </span>
                          <span dir="ltr" className="mono text-[#7F889B]">
                            {fmtSupportTime(m.created_at)}
                          </span>
                        </div>
                        <div className="whitespace-pre-wrap break-words text-[13px]">{m.message}</div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Quick Reply Chips */}
            <div className="px-3.5 pt-2.5 pb-1 bg-[#0D121D] border-t border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_ADMIN_REPLIES.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() => setReplyText(qr)}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] text-[10.5px] text-[#CBD5E1] font-semibold transition"
                >
                  {qr.slice(0, 34)}…
                </button>
              ))}
            </div>

            {/* Reply Composer */}
            <form
              onSubmit={handleSendReply}
              className="p-3 bg-[#0D121D] flex items-center gap-2"
            >
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="اكتب ردك للمستخدم هنا..."
                className="flex-1 h-10 rounded-xl bg-[#141A28] border border-white/[0.08] focus:border-[#F5B900]/60 px-3.5 text-xs text-white outline-none"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className={`h-10 px-4 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50 ${accentBgSolid}`}
              >
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>إرسال الرد</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}


/* ============================================================================
 * SUPER-ADMIN ONLY: MARKET CANDLE / PUMP / DUMP / LIQUIDITY CONTROL PANEL
 * ============================================================================ */
const QUICK_CONTROL_COINS = ["BTC", "ETH", "SOL", "ZEC", "XAUT", "PEPE", "DOGE", "KAS", "INJ", "BNB", "XRP", "ADA"];

function fmtUsdCompact(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return "$0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(2)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

function AdminCandlePreview({ candles = [], realPrice = 0, effectivePrice = 0 }) {
  if (!candles || !candles.length) {
    return (
      <div className="h-[190px] rounded-xl bg-[#080B12] border border-white/[0.06] flex items-center justify-center text-xs text-[#6B768C]">
        جارٍ تحميل معاينة الشموع الحية...
      </div>
    );
  }
  const W = 520;
  const H = 190;
  const padT = 14;
  const padB = 18;
  const axisW = 68;
  const plotW = W - axisW;
  const plotH = H - padT - padB;

  const highs = candles.map((c) => Number(c.high || 0));
  const lows = candles.map((c) => Number(c.low || 0));
  if (realPrice > 0) {
    highs.push(realPrice);
    lows.push(realPrice);
  }
  if (effectivePrice > 0) {
    highs.push(effectivePrice);
    lows.push(effectivePrice);
  }
  const maxP = Math.max(...highs);
  const minP = Math.min(...lows);
  const span = Math.max(1e-9, maxP - minP);
  const topP = maxP + span * 0.08;
  const botP = Math.max(0, minP - span * 0.08);
  const fullSpan = Math.max(1e-9, topP - botP);
  const toY = (p) => padT + ((topP - p) / fullSpan) * plotH;
  const stepX = plotW / Math.max(1, candles.length);
  const bodyW = Math.max(2.2, Math.min(10, stepX * 0.65));

  return (
    <div className="rounded-xl bg-[#080B12] border border-white/[0.06] p-2 overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[190px] block">
        {[0, 0.33, 0.66, 1].map((t) => {
          const y = padT + t * plotH;
          const pv = topP - t * fullSpan;
          return (
            <g key={t}>
              <line x1="0" y1={y} x2={plotW} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
              <text x={plotW + 5} y={y + 3.5} fontSize="9.5" fill="#7D8798" className="mono">
                {fmtPrice(pv)}
              </text>
            </g>
          );
        })}

        {/* Real global baseline dashed line */}
        {realPrice > 0 && (
          <g>
            <line
              x1="0"
              y1={toY(realPrice)}
              x2={plotW}
              y2={toY(realPrice)}
              stroke="#60A5FA"
              strokeWidth="1"
              strokeDasharray="4 3"
              opacity="0.7"
            />
          </g>
        )}

        {/* Candlesticks */}
        {candles.map((c, idx) => {
          const x = idx * stepX + stepX / 2;
          const yH = toY(c.high);
          const yL = toY(c.low);
          const yO = toY(c.open);
          const yC = toY(c.close);
          const bull = Number(c.close) >= Number(c.open);
          const col = bull ? "#12B76A" : "#F6465D";
          return (
            <g key={c.time || idx}>
              <line x1={x} y1={yH} x2={x} y2={yL} stroke={col} strokeWidth="1.15" />
              <rect
                x={x - bodyW / 2}
                y={Math.min(yO, yC)}
                width={bodyW}
                height={Math.max(1.5, Math.abs(yC - yO))}
                fill={col}
                rx="0.5"
              />
            </g>
          );
        })}

        {/* Current effective price line */}
        {effectivePrice > 0 && (
          <g>
            <line
              x1="0"
              y1={toY(effectivePrice)}
              x2={plotW}
              y2={toY(effectivePrice)}
              stroke="#F5B900"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <rect
              x={plotW + 2}
              y={Math.max(2, Math.min(H - 20, toY(effectivePrice) - 9))}
              width={axisW - 4}
              height="18"
              rx="4"
              fill="#F5B900"
            />
            <text
              x={plotW + axisW / 2}
              y={Math.max(14, Math.min(H - 7, toY(effectivePrice) + 3.5))}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill="#090D16"
              className="mono"
            >
              {fmtPrice(effectivePrice)}
            </text>
          </g>
        )}
      </svg>
      <div className="flex items-center justify-between text-[10px] text-[#7D8798] px-1 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-[2px] bg-[#F5B900] inline-block" />
          <span>السعر المعروض على منصتك</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-[2px] bg-[#60A5FA] inline-block" />
          <span>السعر العالمي الأصلي</span>
        </span>
      </div>
    </div>
  );
}

function MarketControlPanel({ accentBgSolid }) {
  const [selectedSymbol, setSelectedSymbol] = useState("SOL");
  const [coinSearch, setCoinSearch] = useState("");
  const [coinsList, setCoinsList] = useState([]);
  const [activeOverrides, setActiveOverrides] = useState([]);
  const [coinDetail, setCoinDetail] = useState(null);
  const [previewInterval, setPreviewInterval] = useState("5m");
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Pump / Dump / Target inputs
  const [actionMode, setActionMode] = useState("pump"); // "pump" | "dump" | "target"
  const [pctInput, setPctInput] = useState("30");
  const [targetPriceInput, setTargetPriceInput] = useState("");
  const [durationSec, setDurationSec] = useState(30);
  const [returnDurationSec, setReturnDurationSec] = useState(15);

  // Liquidity input
  const [liquidityInput, setLiquidityInput] = useState("");

  const loadList = useCallback(async (qStr = "") => {
    try {
      const r = await api.get(`/admin/market-control/list?q=${encodeURIComponent(qStr)}`);
      if (r?.data) {
        setActiveOverrides(Array.isArray(r.data.active_overrides) ? r.data.active_overrides : []);
        setCoinsList(Array.isArray(r.data.coins) ? r.data.coins : []);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const loadCoinDetail = useCallback(async (sym, iv, silent = false) => {
    if (!sym) return;
    if (!silent) setLoadingDetail(true);
    try {
      const r = await api.get(
        `/admin/market-control/coin/${encodeURIComponent(sym)}?interval=${encodeURIComponent(iv)}`
      );
      if (r?.data) {
        setCoinDetail(r.data);
      }
    } catch {
      /* ignore */
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadList(coinSearch);
  }, [coinSearch, loadList]);

  useEffect(() => {
    loadCoinDetail(selectedSymbol, previewInterval, false);
    const id = window.setInterval(() => {
      loadCoinDetail(selectedSymbol, previewInterval, true);
      loadList(coinSearch);
    }, 1000);
    return () => window.clearInterval(id);
  }, [selectedSymbol, previewInterval, coinSearch, loadCoinDetail, loadList]);

  const handleApplyPumpOrDump = async () => {
    if (actionMode === "target") {
      const tp = parseFloat(targetPriceInput);
      if (!Number.isFinite(tp) || tp <= 0) {
        toast.error("أدخل سعراً مستهدفاً صحيحاً");
        return;
      }
    } else {
      const pv = parseFloat(pctInput);
      if (!Number.isFinite(pv) || pv <= 0) {
        toast.error("أدخل نسبة مئوية أكبر من صفر");
        return;
      }
    }
    setBusyAction(true);
    try {
      const payload = {
        symbol: selectedSymbol,
        mode: actionMode,
        duration_sec: Number(durationSec) || 0,
      };
      if (actionMode === "target") {
        payload.target_price = parseFloat(targetPriceInput);
      } else {
        payload.pct = parseFloat(pctInput);
      }
      await api.post("/admin/market-control/apply", payload);
      toast.success(
        actionMode === "pump"
          ? `تم تشغيل البامب لعملة ${selectedSymbol} (+${pctInput}%)`
          : actionMode === "dump"
          ? `تم تشغيل الهبوط لعملة ${selectedSymbol} (-${pctInput}%)`
          : `تم توجيه ${selectedSymbol} نحو السعر ${targetPriceInput}`
      );
      await Promise.all([loadCoinDetail(selectedSymbol, previewInterval, true), loadList(coinSearch)]);
    } catch (err) {
      toast.error(apiErr(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleApplyLiquidity = async (opts = {}) => {
    setBusyAction(true);
    try {
      const payload = { symbol: selectedSymbol };
      if (opts.reset) {
        payload.reset_liquidity = true;
      } else if (opts.mult) {
        payload.liquidity_mult = Number(opts.mult);
      } else {
        const val = parseFloat(opts.usd ?? liquidityInput);
        if (!Number.isFinite(val) || val <= 0) {
          toast.error("أدخل حجم سيولة صحيح بالدولار");
          setBusyAction(false);
          return;
        }
        payload.custom_liquidity_usd = val;
      }
      await api.post("/admin/market-control/apply", payload);
      toast.success(opts.reset ? `تمت استعادة السيولة الحقيقية لـ ${selectedSymbol}` : `تم تحديث حجم سيولة ${selectedSymbol} بنجاح`);
      setLiquidityInput("");
      await Promise.all([loadCoinDetail(selectedSymbol, previewInterval, true), loadList(coinSearch)]);
    } catch (err) {
      toast.error(apiErr(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleReturnToOriginal = async (sym = selectedSymbol, dur = returnDurationSec) => {
    setBusyAction(true);
    try {
      await api.post("/admin/market-control/return", {
        symbol: sym,
        duration_sec: Number(dur) || 0,
      });
      toast.success(
        dur > 0
          ? `جارٍ تنزيل ${sym} تدريجياً للسعر الأصلي خلال ${dur} ثانية ثم استكمال الحركة الطبيعية`
          : `تم إرجاع ${sym} فوراً للسعر الأصلي واستكمال الحركة الطبيعية`
      );
      await Promise.all([loadCoinDetail(selectedSymbol, previewInterval, true), loadList(coinSearch)]);
    } catch (err) {
      toast.error(apiErr(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleFullReset = async (sym = selectedSymbol) => {
    setBusyAction(true);
    try {
      await api.delete(`/admin/market-control/${encodeURIComponent(sym)}`);
      toast.success(`تم إلغاء جميع التعديلات على ${sym} والعودة للسوق العالمي`);
      await Promise.all([loadCoinDetail(selectedSymbol, previewInterval, true), loadList(coinSearch)]);
    } catch (err) {
      toast.error(apiErr(err));
    } finally {
      setBusyAction(false);
    }
  };

  const ov = coinDetail?.override;
  const exp = coinDetail?.exposure;
  const deltaPct = Number(ov?.delta_pct || 0);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#111622] border border-[#F5B900]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-base font-extrabold text-white">
            <CandlestickChart size={20} className="text-[#F5B900]" />
            <span>غرفة التحكم بالشموع والشارت والسيولة (الأدمن الرئيسي فقط)</span>
          </div>
          <p className="text-xs text-[#9AA4B8]">
            جميع عملات المنصة تعمل بأسعارها العالمية الحية تلقائياً، وفقط العملة التي تختارها هنا تتأثر بالبامب أو الهبوط أو تغيير السيولة على منصتك، وتنعكس أرباح وخسائر المستخدمين في السبوت والفيوتشر لحظياً.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadCoinDetail(selectedSymbol, previewInterval, false);
            loadList(coinSearch);
          }}
          className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw size={14} className={loadingDetail ? "animate-spin text-[#F5B900]" : ""} />
          <span>تحديث مباشر</span>
        </button>
      </div>

      {/* Active Controlled Coins Bar */}
      {activeOverrides.length > 0 && (
        <div className="rounded-2xl bg-[#111622] border border-white/[0.07] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#F5B900]">
            <span>العملات الخاضعة للتحكم حالياً ({activeOverrides.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeOverrides.map((item) => (
              <div
                key={item.symbol}
                className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 text-xs ${
                  selectedSymbol === item.symbol
                    ? "bg-[#F5B900]/15 border-[#F5B900]/50"
                    : "bg-[#171E2E] border-white/[0.08]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedSymbol(item.symbol)}
                  className="font-extrabold mono text-white hover:text-[#F5B900]"
                >
                  {item.symbol}/USDT
                </button>
                <span
                  dir="ltr"
                  className={`mono font-bold ${
                    Number(item.delta_pct || 0) >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                  }`}
                >
                  {Number(item.delta_pct || 0) >= 0 ? "+" : ""}
                  {Number(item.delta_pct || 0).toFixed(2)}%
                </span>
                <span className="text-[10.5px] text-[#9AA4B8] px-1.5 py-0.5 rounded bg-white/[0.05]">
                  {item.mode === "pump"
                    ? "بامب"
                    : item.mode === "dump"
                    ? "هبوط"
                    : item.mode === "returning"
                    ? "جارٍ الإرجاع"
                    : "سيولة مخصصة"}
                </span>
                <button
                  type="button"
                  onClick={() => handleReturnToOriginal(item.symbol, 15)}
                  className="text-[10.5px] font-bold text-[#60A5FA] hover:underline"
                >
                  إرجاع
                </button>
                <button
                  type="button"
                  onClick={() => handleFullReset(item.symbol)}
                  className="text-[#F6465D] hover:opacity-80"
                  title="إلغاء فوري"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Grid: Left (Coin Selector) + Right (Controls & Live Preview) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Coin Picker Column */}
        <div className="lg:col-span-4 rounded-2xl bg-[#111622] border border-white/[0.07] p-3.5 space-y-3 flex flex-col max-h-[680px]">
          <div className="relative">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B768C]" />
            <input
              value={coinSearch}
              onChange={(e) => setCoinSearch(e.target.value)}
              placeholder="ابحث عن أي عملة (BTC, SOL, PEPE, ZEC...)"
              className="w-full h-10 rounded-xl bg-[#0B0F19] border border-white/[0.08] focus:border-[#F5B900]/60 pr-9 pl-3 text-xs text-white outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_CONTROL_COINS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setSelectedSymbol(sym)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold mono transition ${
                  selectedSymbol === sym
                    ? "bg-[#F5B900] text-[#090D16]"
                    : "bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.1]"
                }`}
              >
                {sym}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05] pr-0.5">
            {coinsList.map((c) => {
              const active = selectedSymbol === c.symbol;
              const hasOv = Boolean(c.override?.active);
              return (
                <button
                  key={c.symbol}
                  type="button"
                  onClick={() => setSelectedSymbol(c.symbol)}
                  className={`w-full py-2.5 px-2 flex items-center justify-between text-right rounded-xl transition ${
                    active ? "bg-[#F5B900]/15" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span dir="ltr" className="font-extrabold mono text-xs text-white">
                        {c.symbol}/USDT
                      </span>
                      {hasOv && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F5B900]/20 text-[#F5B900] text-[9.5px] font-extrabold">
                          متحكّم به
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] text-[#7D8798] mono mt-0.5">
                      السيولة: {fmtUsdCompact(c.effective_liquidity_usd)}
                    </div>
                  </div>
                  <div dir="ltr" className="text-left mono text-xs shrink-0">
                    <div className="font-extrabold text-white">${fmtPrice(c.effective_price)}</div>
                    <div className={Number(c.change24h) >= 0 ? "text-[#12B76A] text-[10.5px] font-bold" : "text-[#F6465D] text-[10.5px] font-bold"}>
                      {Number(c.change24h) >= 0 ? "+" : ""}
                      {Number(c.change24h || 0).toFixed(2)}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Coin Details & Controls Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Coin Full Telemetry Card */}
          <div className="rounded-2xl bg-[#111622] border border-white/[0.07] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#F5B900]/15 border border-[#F5B900]/30 flex items-center justify-center font-extrabold mono text-sm text-[#F5B900]">
                  {selectedSymbol.slice(0, 3)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="text-lg font-extrabold mono text-white">
                      {selectedSymbol}/USDT
                    </span>
                    {coinDetail?.name && coinDetail.name !== selectedSymbol && (
                      <span className="text-xs text-[#9AA4B8]">{coinDetail.name}</span>
                    )}
                    {ov?.active && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F5B900] text-[#090D16] text-[10px] font-extrabold">
                        {ov.mode === "pump"
                          ? "وضع بامب نشط"
                          : ov.mode === "dump"
                          ? "وضع هبوط نشط"
                          : ov.mode === "returning"
                          ? "جارٍ العودة للأصل"
                          : "تعديل سيولة نشط"}
                      </span>
                    )}
                  </div>
                  {ov?.active && ov?.wave_phase && ov.wave_phase !== "normal" && (() => {
                    const buyPct = Math.round(Math.min(88, Math.max(12, Number(ov.buy_pressure ?? 0.5) * 100)));
                    const sellPct = 100 - buyPct;
                    const phaseMeta = {
                      buying_wave: { label: "موجة شراء نشطة (دفع صاعد)", cls: "text-[#12B76A]" },
                      selling_pullback: { label: "تصحيح بائعين وجني أرباح", cls: "text-[#F6465D]" },
                      selling_wave: { label: "موجة بيع نشطة (ضغط هابط)", cls: "text-[#F6465D]" },
                      buying_bounce: { label: "ارتداد مشترين عند القاع", cls: "text-[#12B76A]" },
                      consolidation: { label: "تذبذب حي بين المشترين والبائعين", cls: "text-[#F5B900]" },
                    }[ov.wave_phase] || { label: "تذبذب سوقي حي", cls: "text-[#F5B900]" };
                    return (
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-center gap-2 text-[10.5px] font-bold">
                          <span className={phaseMeta.cls}>● {phaseMeta.label}</span>
                          <span dir="ltr" className="mono text-[#12B76A]">شراء {buyPct}%</span>
                          <span className="text-[#475569]">/</span>
                          <span dir="ltr" className="mono text-[#F6465D]">بيع {sellPct}%</span>
                        </div>
                        <div className="h-1.5 w-48 max-w-full rounded-full overflow-hidden flex bg-white/10">
                          <div style={{ width: `${buyPct}%` }} className="bg-[#12B76A] transition-all duration-300" />
                          <div style={{ width: `${sellPct}%` }} className="bg-[#F6465D] transition-all duration-300" />
                        </div>
                      </div>
                    );
                  })()}
                  <div className="text-[11px] text-[#7D8798]">
                    التصنيف: {coinDetail?.rank ? `#${coinDetail.rank}` : "—"} • القيمة السوقية:{" "}
                    {coinDetail?.market_cap ? fmtUsdCompact(coinDetail.market_cap) : "—"}
                  </div>
                </div>
              </div>

              {/* Preview Interval Toggle */}
              <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-xl border border-white/[0.07] text-[11px] mono">
                {["1m", "5m", "15m", "1h"].map((iv) => (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setPreviewInterval(iv)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${
                      previewInterval === iv ? "bg-[#F5B900] text-[#090D16]" : "text-[#9AA4B8] hover:text-white"
                    }`}
                  >
                    {iv}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Key Price & Liquidity KPI Boxes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#0B0F19] border border-white/[0.06] p-3">
                <div className="text-[10.5px] text-[#7D8798]">السعر العالمي الحقيقي</div>
                <div dir="ltr" className="text-sm font-extrabold mono text-[#60A5FA] text-right mt-1">
                  ${fmtPrice(coinDetail?.real_price || 0)}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B0F19] border border-[#F5B900]/25 p-3">
                <div className="text-[10.5px] text-[#7D8798]">السعر المعروض بمنصتك</div>
                <div dir="ltr" className="text-sm font-extrabold mono text-[#F5B900] text-right mt-1">
                  ${fmtPrice(coinDetail?.effective_price || 0)}
                </div>
                <div
                  dir="ltr"
                  className={`text-[10px] font-bold mono text-right mt-0.5 ${
                    deltaPct >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                  }`}
                >
                  {deltaPct >= 0 ? "+" : ""}
                  {deltaPct.toFixed(2)}% عن الأصل
                </div>
              </div>

              <div className="rounded-xl bg-[#0B0F19] border border-white/[0.06] p-3">
                <div className="text-[10.5px] text-[#7D8798]">السيولة الحقيقية (24س)</div>
                <div dir="ltr" className="text-sm font-extrabold mono text-white text-right mt-1">
                  {fmtUsdCompact(coinDetail?.real_liquidity_usd || 0)}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B0F19] border border-white/[0.06] p-3">
                <div className="text-[10.5px] text-[#7D8798]">السيولة المعروضة (24س)</div>
                <div dir="ltr" className="text-sm font-extrabold mono text-[#12B76A] text-right mt-1">
                  {fmtUsdCompact(coinDetail?.effective_liquidity_usd || 0)}
                </div>
              </div>
            </div>

            {/* Live Candles Preview */}
            <AdminCandlePreview
              candles={coinDetail?.candles || []}
              realPrice={Number(coinDetail?.real_price || 0)}
              effectivePrice={Number(coinDetail?.effective_price || 0)}
            />

            {/* Users Live Exposure on this Coin (Spot + Futures PnL) */}
            {exp && (
              <div className="rounded-xl bg-[#0B0F19] border border-white/[0.06] p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[10.5px] text-[#7D8798]">حاملو السبوت</div>
                  <div className="font-extrabold text-white mt-0.5">
                    {exp.spot_holders} مستخدم ({exp.spot_total_qty} {selectedSymbol})
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-[#7D8798]">قيمة السبوت الحالية</div>
                  <div dir="ltr" className="font-extrabold mono text-white text-right mt-0.5">
                    {fmtUsdCompact(exp.spot_total_usd)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-[#7D8798]">صفقات الفيوتشر المفتوحة</div>
                  <div className="font-extrabold text-white mt-0.5">
                    {exp.futures_open_count} (
                    <span className="text-[#12B76A]">{exp.futures_long_count} شراء</span> /{" "}
                    <span className="text-[#F6465D]">{exp.futures_short_count} بيع</span>)
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-[#7D8798]">صافي ربح/خسارة المستخدمين</div>
                  <div
                    dir="ltr"
                    className={`font-extrabold mono text-right mt-0.5 ${
                      Number(exp.futures_live_pnl_usd || 0) >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                    }`}
                  >
                    {Number(exp.futures_live_pnl_usd || 0) >= 0 ? "+" : ""}
                    {fmtUsdCompact(exp.futures_live_pnl_usd || 0)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Pump / Dump / Target + Return Controls Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Card 1: Pump / Dump / Target Price */}
            <div className="rounded-2xl bg-[#111622] border border-white/[0.07] p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Activity size={17} className="text-[#F5B900]" />
                <span>تحريك الشموع (بامب / هبوط)</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 bg-[#0B0F19] p-1 rounded-xl border border-white/[0.07] text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setActionMode("pump")}
                  className={`py-2 rounded-lg inline-flex items-center justify-center gap-1 transition ${
                    actionMode === "pump" ? "bg-[#12B76A] text-white" : "text-[#9AA4B8]"
                  }`}
                >
                  <TrendingUp size={13} />
                  <span>بامب (رفع)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActionMode("dump")}
                  className={`py-2 rounded-lg inline-flex items-center justify-center gap-1 transition ${
                    actionMode === "dump" ? "bg-[#F6465D] text-white" : "text-[#9AA4B8]"
                  }`}
                >
                  <TrendingDown size={13} />
                  <span>هبوط</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionMode("target");
                    if (!targetPriceInput && coinDetail?.effective_price) {
                      setTargetPriceInput(String(coinDetail.effective_price));
                    }
                  }}
                  className={`py-2 rounded-lg transition ${
                    actionMode === "target" ? "bg-[#F5B900] text-[#090D16]" : "text-[#9AA4B8]"
                  }`}
                >
                  سعر محدد
                </button>
              </div>

              {actionMode === "target" ? (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#9AA4B8] font-bold">السعر المستهدف (USDT)</span>
                  <input
                    type="number"
                    step="any"
                    value={targetPriceInput}
                    onChange={(e) => setTargetPriceInput(e.target.value)}
                    placeholder="أدخل السعر المطلوب..."
                    className="w-full h-10 rounded-xl bg-[#0B0F19] border border-white/[0.08] px-3 text-sm mono text-white outline-none focus:border-[#F5B900]"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#9AA4B8] font-bold">
                    <span>{actionMode === "pump" ? "نسبة البامب (%)" : "نسبة الهبوط (%)"}</span>
                    <span dir="ltr" className="mono text-white">
                      {actionMode === "pump" ? "+" : "-"}
                      {pctInput || 0}%
                    </span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    value={pctInput}
                    onChange={(e) => setPctInput(e.target.value)}
                    placeholder="مثال: 30 أو 100"
                    className="w-full h-10 rounded-xl bg-[#0B0F19] border border-white/[0.08] px-3 text-sm mono text-white outline-none focus:border-[#F5B900]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {(actionMode === "pump"
                      ? ["5", "15", "30", "50", "100", "250"]
                      : ["5", "15", "30", "50", "75"]
                    ).map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPctInput(val)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold mono border transition ${
                          pctInput === val
                            ? actionMode === "pump"
                              ? "bg-[#12B76A]/20 border-[#12B76A] text-[#12B76A]"
                              : "bg-[#F6465D]/20 border-[#F6465D] text-[#F6465D]"
                            : "bg-white/[0.04] border-white/[0.07] text-[#9AA4B8]"
                        }`}
                      >
                        {actionMode === "pump" ? "+" : "-"}
                        {val}%
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Ramp Duration */}
              <div className="space-y-1.5">
                <span className="text-[11px] text-[#9AA4B8] font-bold">مدة تشكل الشموع (سرعة الحركة)</span>
                <div className="grid grid-cols-5 gap-1.5 text-[10.5px] font-bold">
                  {[
                    { sec: 0, lbl: "فوري" },
                    { sec: 10, lbl: "10ث" },
                    { sec: 30, lbl: "30ث" },
                    { sec: 60, lbl: "1د" },
                    { sec: 180, lbl: "3د" },
                  ].map((d) => (
                    <button
                      key={d.sec}
                      type="button"
                      onClick={() => setDurationSec(d.sec)}
                      className={`py-1.5 rounded-lg border transition ${
                        durationSec === d.sec
                          ? "bg-[#F5B900] text-[#090D16] border-[#F5B900]"
                          : "bg-[#0B0F19] text-[#9AA4B8] border-white/[0.08]"
                      }`}
                    >
                      {d.lbl}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={handleApplyPumpOrDump}
                className={`w-full h-11 rounded-xl font-extrabold text-sm text-white transition disabled:opacity-50 ${
                  actionMode === "pump"
                    ? "bg-[#12B76A] hover:brightness-110"
                    : actionMode === "dump"
                    ? "bg-[#F6465D] hover:brightness-110"
                    : accentBgSolid
                }`}
              >
                {busyAction
                  ? "جارٍ التطبيق..."
                  : actionMode === "pump"
                  ? `تشغيل البامب على ${selectedSymbol} (+${pctInput || 0}%)`
                  : actionMode === "dump"
                  ? `تشغيل الهبوط على ${selectedSymbol} (-${pctInput || 0}%)`
                  : `تطبيق السعر المستهدف على ${selectedSymbol}`}
              </button>
            </div>

            {/* Card 2: Liquidity Control + Return to Original Price */}
            <div className="space-y-4">
              {/* Liquidity Control */}
              <div className="rounded-2xl bg-[#111622] border border-white/[0.07] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <Droplets size={17} className="text-[#38BDF8]" />
                    <span>تعديل حجم السيولة (24 ساعة)</span>
                  </div>
                  {ov?.is_liq_active && (
                    <button
                      type="button"
                      onClick={() => handleApplyLiquidity({ reset: true })}
                      className="text-[11px] font-bold text-[#F6465D] hover:underline"
                    >
                      استعادة الحقيقية
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    value={liquidityInput}
                    onChange={(e) => setLiquidityInput(e.target.value)}
                    placeholder="أدخل السيولة بالدولار (مثال: 50000000)"
                    className="flex-1 h-10 rounded-xl bg-[#0B0F19] border border-white/[0.08] px-3 text-xs mono text-white outline-none focus:border-[#38BDF8]"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleApplyLiquidity()}
                    className="h-10 px-4 rounded-xl bg-[#38BDF8] text-[#090D16] font-extrabold text-xs shrink-0 hover:brightness-110"
                  >
                    تحديث
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold mono">
                  {[
                    { lbl: "$10M", usd: 10_000_000 },
                    { lbl: "$50M", usd: 50_000_000 },
                    { lbl: "$250M", usd: 250_000_000 },
                    { lbl: "$1B", usd: 1_000_000_000 },
                  ].map((p) => (
                    <button
                      key={p.lbl}
                      type="button"
                      onClick={() => handleApplyLiquidity({ usd: p.usd })}
                      className="px-2.5 py-1 rounded-lg bg-[#0B0F19] border border-white/[0.08] text-[#CBD5E1] hover:border-[#38BDF8]"
                    >
                      {p.lbl}
                    </button>
                  ))}
                  {[2, 5, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleApplyLiquidity({ mult: m })}
                      className="px-2.5 py-1 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] hover:bg-[#38BDF8]/25"
                    >
                      {m}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Return to Original Price & Resume Normal Movement */}
              <div className="rounded-2xl bg-[#111622] border border-white/[0.07] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <RotateCcw size={16} className="text-[#60A5FA]" />
                  <span>العودة للسعر الأصلي واستكمال الحركة</span>
                </div>
                <p className="text-[11px] text-[#9AA4B8] leading-relaxed">
                  عند الإرجاع يعود سعر {selectedSymbol} إلى سعره العالمي الأصلي (${fmtPrice(coinDetail?.real_price || 0)}) وتكمل العملة حركتها الطبيعية تلقائياً مع بقاء أثر شمعة البامب على الشارت.
                </p>

                <div className="grid grid-cols-4 gap-1.5 text-[10.5px] font-bold">
                  {[
                    { sec: 0, lbl: "فوري" },
                    { sec: 15, lbl: "تدريجي 15ث" },
                    { sec: 30, lbl: "تدريجي 30ث" },
                    { sec: 60, lbl: "تدريجي 60ث" },
                  ].map((d) => (
                    <button
                      key={d.sec}
                      type="button"
                      onClick={() => setReturnDurationSec(d.sec)}
                      className={`py-1.5 rounded-lg border transition ${
                        returnDurationSec === d.sec
                          ? "bg-[#60A5FA] text-[#090D16] border-[#60A5FA]"
                          : "bg-[#0B0F19] text-[#9AA4B8] border-white/[0.08]"
                      }`}
                    >
                      {d.lbl}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleReturnToOriginal(selectedSymbol, returnDurationSec)}
                    className="h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-extrabold text-xs transition disabled:opacity-50"
                  >
                    تنزيل للسعر الأصلي
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleFullReset(selectedSymbol)}
                    className="h-10 rounded-xl bg-white/[0.06] hover:bg-[#F6465D]/20 border border-white/[0.08] hover:border-[#F6465D]/40 text-[#CBD5E1] hover:text-[#F6465D] font-extrabold text-xs transition disabled:opacity-50"
                  >
                    إلغاء شامل فوري
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


/* ============================================================================
 * SUPER-ADMIN ONLY: IDENTITY VERIFICATION (KYC) REVIEW CENTER
 * ============================================================================ */
const KYC_DOC_LABELS = {
  id_card: "بطاقة الهوية الوطنية الحكومية",
  driver_license: "رخصة القيادة",
  passport: "جواز السفر",
};

function KycReviewPanel({ submissions = [], accentActiveTab, accentBgSolid, onReload }) {
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQ, setSearchQ] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [busyDecision, setBusyDecision] = useState(false);
  const [zoomedImg, setZoomedImg] = useState(null);

  const filteredSubs = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return (submissions || []).filter((s) => {
      if (filterStatus !== "all" && s.status !== filterStatus) return false;
      if (!q) return true;
      return (
        (s.user_email || "").toLowerCase().includes(q) ||
        (s.user_name || "").toLowerCase().includes(q) ||
        String(s.user_uid || "").toLowerCase().includes(q) ||
        (s.country || "").toLowerCase().includes(q)
      );
    });
  }, [submissions, filterStatus, searchQ]);

  const loadDetail = useCallback(async (subId) => {
    if (!subId) return;
    setSelectedId(subId);
    setLoadingDetail(true);
    setRejectReason("");
    try {
      const { data } = await api.get(`/admin/kyc/submissions/${subId}`);
      setDetail(data || null);
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message || "تعذر تحميل صور التحقق"));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleDecision = async (decision) => {
    if (!detail?.id) return;
    setBusyDecision(true);
    try {
      await api.patch(`/admin/kyc/submissions/${detail.id}`, {
        status: decision,
        rejection_reason: decision === "rejected" ? rejectReason.trim() : "",
      });
      toast.success(
        decision === "verified"
          ? `تم تفعيل التحقق بنجاح لحساب ${detail.user_email}`
          : `تم رفض طلب التحقق لحساب ${detail.user_email}`
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              status: decision,
              rejection_reason: decision === "rejected" ? rejectReason.trim() : "",
            }
          : null
      );
      if (typeof onReload === "function") await onReload();
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusyDecision(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="admin-kyc-panel">
      {/* Header */}
      <div className="rounded-2xl bg-[#111622] border border-[#F5B900]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-base font-extrabold text-white">
            <ScanFace size={20} className="text-[#F5B900]" />
            <span>مركز مراجعة والتحكم بالتحقق من الهوية KYC (الأدمن الرئيسي فقط)</span>
          </div>
          <p className="text-xs text-[#9AA4B8]">
            استعرض صور البطاقة الوطنية ورخصة القيادة وجواز السفر وصور السيلفي للمستخدمين، وقم بتفعيل أو رفض أي طلب، كما يمكنك تفعيل التحقق لأي مستخدم مباشرة من قائمة «المستخدمون» بدون أن يقوم بالخطوات.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onReload && onReload()}
          className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw size={14} /> تحديث الطلبات
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            ["all", `الكل (${submissions.length})`],
            ["pending", `قيد المراجعة (${submissions.filter((s) => s.status === "pending").length})`],
            ["verified", "تم التحقق"],
            ["rejected", "مرفوض"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterStatus(id)}
              className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                filterStatus === id
                  ? accentActiveTab
                  : "bg-[#111622] border-white/[0.08] text-[#8A95AA] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
          <input
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="بحث بالبريد، الاسم، UID، أو الدولة…"
            className="w-full bg-[#111622] border border-white/10 rounded-xl py-2 pr-9 pl-3 text-xs text-white placeholder:text-[#5F6B82] outline-none focus:border-[#F5B900]/70"
          />
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Submissions List */}
        <div className="lg:col-span-5 rounded-2xl bg-[#111622] border border-white/[0.08] overflow-hidden flex flex-col max-h-[72vh]">
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
            {filteredSubs.map((s) => {
              const isSelected = selectedId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => loadDetail(s.id)}
                  data-testid={`kyc-sub-${s.id}`}
                  className={`w-full p-4 text-right transition flex items-start justify-between gap-2.5 ${
                    isSelected ? "bg-[#F5B900]/12 border-r-2 border-[#F5B900]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-extrabold text-xs text-white truncate">
                      {s.user_name || s.user_email}
                    </div>
                    <div className="text-[11px] text-[#8A95AA] truncate">{s.user_email}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      {s.user_uid && (
                        <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/[0.05] mono text-[#9AA4B8]">
                          UID:{s.user_uid}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.05] text-[#CBD5E1] font-bold">
                        {s.country}
                      </span>
                      <span className="text-[#F5B900] font-bold">
                        {KYC_DOC_LABELS[s.doc_type] || s.doc_type}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold ${
                        s.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : s.status === "rejected"
                          ? "bg-rose-500/15 text-rose-400"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {{ pending: "قيد المراجعة", verified: "تم التحقق", rejected: "مرفوض" }[s.status] || s.status}
                    </span>
                    <span dir="ltr" className="text-[10px] mono text-[#6E7A91]">
                      {formatLogDate(s.created_at)}
                    </span>
                  </div>
                </button>
              );
            })}
            {!filteredSubs.length && (
              <div className="py-14 px-4 text-center text-xs text-[#7D89A1]">
                لا توجد طلبات تحقق في هذه القائمة حالياً
              </div>
            )}
          </div>
        </div>

        {/* Full Photos & Decision Viewer */}
        <div className="lg:col-span-7 rounded-2xl bg-[#111622] border border-white/[0.08] p-4 sm:p-5 space-y-4">
          {loadingDetail ? (
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-xs text-[#9AA4B8]">
              <Loader2 size={26} className="animate-spin text-[#F5B900]" />
              <span>جارٍ تحميل صور الوثيقة والسيلفي...</span>
            </div>
          ) : !detail ? (
            <div className="py-20 flex flex-col items-center justify-center text-center space-y-2 text-[#7D89A1]">
              <div className="w-14 h-14 rounded-2xl bg-[#F5B900]/10 border border-[#F5B900]/25 text-[#F5B900] flex items-center justify-center">
                <Eye size={24} />
              </div>
              <div className="text-sm font-extrabold text-white">اختر طلب تحقق لمعاينة الصور</div>
              <p className="text-xs max-w-xs">
                اضغط على أي مستخدم من القائمة لاستعراض صور الهوية/الرخصة/الجواز وصورة السيلفي وتفعيل الحساب أو رفضه.
              </p>
            </div>
          ) : (
            <>
              {/* Applicant Metadata */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
                <div className="space-y-1">
                  <div className="text-base font-extrabold text-white">{detail.user_name || detail.user_email}</div>
                  <div className="text-xs text-[#9AA4B8]">{detail.user_email}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
                    {detail.user_uid && (
                      <span dir="ltr" className="px-2 py-0.5 rounded bg-white/[0.06] mono text-[#F5B900] font-bold">
                        UID: {detail.user_uid}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-white/[0.06] text-white font-bold">
                      الدولة: {detail.country}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F5B900]/15 text-[#F5B900] font-bold">
                      {KYC_DOC_LABELS[detail.doc_type] || detail.doc_type}
                    </span>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                    detail.status === "verified"
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : detail.status === "rejected"
                      ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                      : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  }`}
                >
                  {{ pending: "قيد المراجعة", verified: "تم التحقق ✓", rejected: "مرفوض" }[detail.status] ||
                    detail.status}
                </span>
              </div>

              {/* Submitted Photos Grid (Click Any Photo to Zoom Full Screen) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    key: "front",
                    label:
                      detail.doc_type === "id_card"
                        ? "الواجهة الأمامية للهوية"
                        : KYC_DOC_LABELS[detail.doc_type] || "صورة الوثيقة",
                    src: detail.front_image,
                  },
                  ...(detail.back_image
                    ? [{ key: "back", label: "الواجهة الخلفية للهوية", src: detail.back_image }]
                    : []),
                  { key: "selfie", label: "صورة السيلفي للوجه", src: detail.selfie_image },
                ].map((ph) => (
                  <div
                    key={ph.key}
                    className="rounded-xl bg-[#090D16] border border-white/[0.08] overflow-hidden flex flex-col"
                  >
                    <div className="px-3 py-2 text-[11px] font-bold text-[#CBD5E1] flex items-center justify-between border-b border-white/[0.06]">
                      <span>{ph.label}</span>
                      <span className="text-[10px] text-[#F5B900]">اضغط للتكبير</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => ph.src && setZoomedImg({ label: ph.label, src: ph.src })}
                      className="relative aspect-[1.5/1] bg-black overflow-hidden group"
                    >
                      {ph.src ? (
                        <img
                          src={ph.src}
                          alt={ph.label}
                          className="w-full h-full object-contain group-hover:scale-105 transition duration-200"
                        />
                      ) : (
                        <span className="text-xs text-[#6E7A91]">غير متوفرة</span>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              {/* Review Decision Controls */}
              <div className="pt-2 border-t border-white/[0.07] space-y-3">
                <input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="سبب الرفض (اختياري عند الرفض — مثال: الصورة غير واضحة أو بها انعكاس)..."
                  className="w-full h-10 rounded-xl bg-[#090D16] border border-white/10 px-3.5 text-xs text-white placeholder:text-[#5F6B82] outline-none focus:border-rose-500/60"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busyDecision}
                    onClick={() => handleDecision("verified")}
                    data-testid="admin-kyc-approve-btn"
                    className={`h-11 rounded-xl font-extrabold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50 shadow-md transition ${accentBgSolid}`}
                  >
                    <CheckCircle2 size={16} />
                    <span>{busyDecision ? "جارٍ التنفيذ..." : "تفعيل التحقق ✓"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyDecision}
                    onClick={() => handleDecision("rejected")}
                    data-testid="admin-kyc-reject-btn"
                    className="h-11 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-400 font-extrabold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
                  >
                    <XCircle size={16} />
                    <span>رفض الطلب</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Fullscreen Photo Lightbox */}
      {zoomedImg && (
        <div
          onClick={() => setZoomedImg(null)}
          className="fixed inset-0 z-[1200] bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-4"
        >
          <div className="w-full max-w-3xl flex items-center justify-between mb-3 text-white">
            <span className="text-sm font-extrabold">{zoomedImg.label}</span>
            <button
              type="button"
              onClick={() => setZoomedImg(null)}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <X size={18} />
            </button>
          </div>
          <img
            src={zoomedImg.src}
            alt={zoomedImg.label}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] rounded-2xl border border-white/15 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
