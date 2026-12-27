import React, { useEffect, useState, useCallback, useMemo } from "react";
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
  { id: "withdrawals", label: "طلبات السحب", icon: Send, superOnly: false, subAdminOnly: false },
  { id: "my_wallets", label: "عناوين إحالتي", icon: Wallet, superOnly: false, subAdminOnly: true, modeOnly: "crypto" },
  { id: "my_sar_bank", label: "بنك إحالتي (SAR)", icon: Landmark, superOnly: false, subAdminOnly: true, modeOnly: "sar" },
  { id: "settings", label: "الإعدادات العامة", icon: Settings, superOnly: true, subAdminOnly: false },
  { id: "fees", label: "طلبات الرسوم", icon: Receipt, superOnly: false, subAdminOnly: false },
  { id: "broadcast", label: "الإشعارات", icon: Megaphone, superOnly: true, subAdminOnly: false },
  { id: "logs", label: "سجل العمليات", icon: ScrollText, superOnly: true, subAdminOnly: false },
];

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs text-[var(--ax-text3)] font-medium">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-cyan)] transition-colors";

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
  const [logs, setLogs] = useState([]);
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState("");

  const loadAll = useCallback(
    async (selectedUserId = null, mergedUserPatch = null) => {
      try {
        const reqs = [
          api.get("/admin/stats"),
          api.get("/admin/users"),
          api.get("/admin/fee-submissions"),
          api.get("/admin/withdrawals").catch(() => ({ data: [] })),
        ];
        if (isSuperAdmin) {
          reqs.push(api.get("/admin/settings"));
          reqs.push(api.get("/admin/logs"));
        }

        const res = await Promise.all(reqs);
        const statsData = res[0]?.data || null;
        const nextUsers = Array.isArray(res[1]?.data) ? res[1].data : [];

        setStats(statsData);
        setUsers(nextUsers);
        setFees(Array.isArray(res[2]?.data) ? res[2].data : []);
        setWithdrawals(Array.isArray(res[3]?.data) ? res[3].data : []);
        setSettings(isSuperAdmin ? (res[4]?.data || null) : (statsData?.settings || null));
        setLogs(isSuperAdmin && Array.isArray(res[5]?.data) ? res[5].data : []);

        if (selectedUserId) {
          const found = nextUsers.find((item) => item.user_id === selectedUserId) || null;
          if (found) {
            setSel(mergedUserPatch ? { ...found, ...mergedUserPatch } : found);
          }
        }
      } catch (e) {
        toast.error(apiErr(e?.response?.data?.detail || e?.message));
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

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return users;
    return users.filter(
      (u) =>
        (u.email || "").toLowerCase().includes(query) ||
        (u.name || "").toLowerCase().includes(query) ||
        (u.referral_code || "").toLowerCase().includes(query)
    );
  }, [users, q]);

  const activeRefCode = user?.referral_code || stats?.referral_code;
  const banksList = stats?.saudi_banks?.length ? stats.saudi_banks : DEFAULT_SAUDI_BANKS;
  const sarRate = Number(stats?.usd_to_sar_rate || 3.75);
  const isSarMode = adminMode === "sar";
  const pendingWithdrawalsCount = useMemo(
    () => withdrawals.filter((w) => w.status === "pending").length,
    [withdrawals]
  );

  const totalSarBalanceAllUsers = useMemo(
    () => users.reduce((acc, u) => acc + Number(u.balances?.SAR || 0), 0),
    [users]
  );

  const renderSidebarContent = () => (
    <>
      <div className="px-5 py-5 border-b border-[var(--ax-border)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-heading font-extrabold text-[#041016] shadow-md"
            style={{
              background: isSarMode
                ? "linear-gradient(135deg,#10B981,#059669)"
                : "linear-gradient(135deg,#00E5FF,#00B8CC)",
            }}
          >
            A
          </div>
          <div>
            <div className="font-heading font-extrabold text-base">
              Aura<span className={isSarMode ? "text-green" : "text-cyan"}>X</span>
            </div>
            <div className="text-[10px] text-[var(--ax-amber)] flex items-center gap-1 mt-0.5">
              <ShieldCheck size={11} />{" "}
              {isSuperAdmin ? "لوحة التحكم الرئيسية" : "لوحة الأدمن الفرعي"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text3)]"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 p-2.5 space-y-1 overflow-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setDrawerOpen(false);
            }}
            data-testid={`admin-tab-${t.id}`}
            className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              tab === t.id
                ? isSarMode
                  ? "bg-[var(--ax-s3)] text-green border border-[var(--ax-green)]/30"
                  : "bg-[var(--ax-s3)] text-cyan border border-[var(--ax-cyan)]/30"
                : "text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <t.icon size={16} /> {t.label}
            </span>
            {t.id === "withdrawals" && pendingWithdrawalsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--ax-amber)] text-[#041016] mono">
                {pendingWithdrawalsCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {activeRefCode && (
        <div className="mx-2.5 mb-2.5 p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs space-y-1.5">
          <div className="text-[10px] text-[var(--ax-text3)]">رابط الإحالة الخاص بك</div>
          <div className="mono text-[11px] text-cyan truncate font-semibold">{activeRefCode}</div>
          <button
            type="button"
            onClick={() => copyReferralLink(activeRefCode)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--ax-s3)] hover:opacity-90 text-[11px] font-semibold flex items-center justify-center gap-1.5"
          >
            <Copy size={12} /> نسخ رابط الإحالة
          </button>
        </div>
      )}

      <div className="p-2.5 border-t border-[var(--ax-border)] space-y-1">
        <button
          type="button"
          onClick={() => nav("/")}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
        >
          → المنصة
        </button>
        <button
          type="button"
          onClick={() => {
            logout();
            nav("/login");
          }}
          data-testid="admin-logout"
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm text-red hover:bg-[var(--ax-s2)]"
        >
          <LogOut size={16} /> خروج
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[var(--ax-bg)]" dir="rtl">
      <aside className="hidden lg:flex w-64 shrink-0 border-l border-[var(--ax-border)] bg-[var(--ax-s1)] flex-col">
        {renderSidebarContent()}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="absolute inset-0 bg-black/65 backdrop-blur-xs" />
          <aside
            className="relative w-64 max-w-[82vw] h-full bg-[var(--ax-s1)] border-l border-[var(--ax-border)] flex flex-col z-10"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <main className="flex-1 p-4 lg:p-8 overflow-auto">
        <div
          className="panel p-3.5 sm:p-4 mb-6 flex flex-wrap items-center justify-between gap-3 border border-[var(--ax-border)]"
          style={{
            background: isSarMode
              ? "linear-gradient(120deg, rgba(16,185,129,0.11), rgba(15,23,42,0.85))"
              : "linear-gradient(120deg, rgba(0,229,255,0.11), rgba(15,23,42,0.85))",
          }}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)]"
              aria-label="القائمة"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-heading font-extrabold text-sm sm:text-base">
                  نظام إدارة المنصة
                </span>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold mono ${
                    isSarMode
                      ? "bg-[var(--ax-green)]/20 text-green border border-[var(--ax-green)]/40"
                      : "bg-[var(--ax-cyan)]/20 text-cyan border border-[var(--ax-cyan)]/40"
                  }`}
                >
                  {isSarMode ? "SAR BANKING" : "CRYPTO SUITE"}
                </span>
              </div>
              <div className="text-[11px] text-[var(--ax-text3)] mt-0.5 mono">
                سعر الصرف المعتمد: 1 USD = {sarRate} SAR
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)]"
            data-testid="admin-mode-switcher"
          >
            <button
              type="button"
              onClick={() => setAdminMode("crypto")}
              data-testid="mode-btn-crypto"
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
                !isSarMode
                  ? "btn-cyan shadow-md"
                  : "text-[var(--ax-text2)] hover:text-white"
              }`}
            >
              <Coins size={15} /> Crypto
            </button>
            <button
              type="button"
              onClick={() => setAdminMode("sar")}
              data-testid="mode-btn-sar"
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
                isSarMode
                  ? "bg-[var(--ax-green)] text-[#041016] shadow-md"
                  : "text-[var(--ax-text2)] hover:text-white"
              }`}
            >
              <Landmark size={15} /> SAR
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-2 mb-6">
          <div>
            <h1 className="font-heading text-2xl font-extrabold">
              {tabs.find((t) => t.id === tab)?.label} —{" "}
              <span className={isSarMode ? "text-green" : "text-cyan"}>
                {isSarMode ? "SAR" : "Crypto"}
              </span>
            </h1>
            <p className="text-xs text-[var(--ax-text3)] mt-1">
              مرحباً {user?.name} —{" "}
              {isSuperAdmin
                ? isSarMode
                  ? "إدارة التحويلات البنكية السعودية ورسوم وأرصدة SAR وتفعيل التبديل للمستخدمين"
                  : "تحكّم كامل بجميع المستخدمين وأرصدة التداول وطلبات سحب الأرباح في منصة AuraX"
                : isSarMode
                ? "إدارة حسابات البنوك السعودية ورسوم وأرصدة SAR وطلبات السحب للمستخدمين المسجلين عبر إحالتك فقط"
                : "إدارة المستخدمين وطلبات السحب والإيداع للمسجلين عبر رابط إحالتك فقط"}
            </p>
          </div>
        </div>

        {tab === "overview" && stats && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              ["إجمالي المستخدمين", stats.total_users],
              ["حسابات مفعّلة", stats.verified_users],
              ["طلبات سحب معلّقة", stats.pending_withdrawals ?? pendingWithdrawalsCount],
              ["طلبات رسوم معلّقة", stats.pending_fees],
              [
                isSarMode ? "إجمالي أرصدة SAR" : "إجمالي الأوامر",
                isSarMode ? `${fmtPrice(totalSarBalanceAllUsers)} SAR` : stats.total_orders,
              ],
            ].map(([l, v]) => (
              <div
                key={l}
                className="panel p-5 border border-[var(--ax-border)] hover:border-[var(--ax-cyan)]/40 transition-colors"
              >
                <div className="text-sm text-[var(--ax-text3)]">{l}</div>
                <div
                  className={`font-heading text-3xl font-extrabold mono mt-1.5 ${
                    isSarMode ? "text-green" : "text-cyan"
                  }`}
                >
                  {v}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "users" && (
          <>
            <div className="relative w-full sm:w-80 mb-4">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ابحث بالبريد أو الاسم أو الكود…"
                data-testid="admin-user-search"
                className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[var(--ax-cyan)]"
              />
            </div>
            <div className="panel overflow-hidden border border-[var(--ax-border)]">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[var(--ax-text3)] text-xs border-b border-[var(--ax-border)] bg-[var(--ax-s2)]/50">
                      <th className="text-right font-medium px-4 py-3">المستخدم</th>
                      <th className="text-right font-medium px-4 py-3">الحالة والصلاحية</th>
                      {isSuperAdmin ? (
                        <>
                          <th className="text-left font-medium px-4 py-3">
                            {isSarMode ? "رصيد التداول (SAR)" : "رصيد التداول (USDT)"}
                          </th>
                          <th className="text-left font-medium px-4 py-3">
                            {isSarMode ? "أرباح قابلة للسحب (SAR)" : "أرباح قابلة للسحب (USDT)"}
                          </th>
                        </>
                      ) : (
                        <>
                          <th className="text-right font-medium px-4 py-3">كود الإحالة</th>
                          <th className="text-left font-medium px-4 py-3">
                            {isSarMode ? "رصيد SAR" : "رصيد USDT"}
                          </th>
                        </>
                      )}
                      <th className="text-center font-medium px-4 py-3">إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((u) => {
                      const hasReleaseFee = Boolean(u.release_fee_enabled ?? u.withdrawal_fee_enabled);
                      const hasBankFee = getBankReleaseFeeEnabled(u);
                      const curKey = isSarMode ? "SAR" : "USDT";
                      const tradingBal = Number(u.trading_balances?.[curKey] ?? u.balances?.[curKey] ?? 0);
                      const profitBal = Number(u.withdrawable_balances?.[curKey] ?? 0);
                      return (
                        <tr
                          key={u.user_id}
                          className="border-b border-[var(--ax-border)] hover:bg-[var(--ax-s2)]/70 transition-colors"
                          data-testid={`admin-user-${u.user_id}`}
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold">{u.name || "—"}</div>
                            <div className="text-xs text-[var(--ax-text3)]">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            {u.role === "admin" && (
                              <span className="text-[10px] bg-[var(--ax-s3)] text-cyan px-2 py-0.5 rounded ml-1">
                                آدمن رئيسي
                              </span>
                            )}
                            {u.role === "sub_admin" && (
                              <span className="text-[10px] bg-[var(--ax-s3)] text-[var(--ax-amber)] px-2 py-0.5 rounded ml-1">
                                آدمن فرعي
                              </span>
                            )}
                            {u.currency_switch_enabled && (
                              <span className="text-[10px] bg-[var(--ax-s3)] text-green px-2 py-0.5 rounded ml-1">
                                تبديل مفعّل
                              </span>
                            )}
                            {isSuperAdmin && u.withdrawable_display_enabled && (
                              <span className="text-[10px] bg-[var(--ax-s3)] text-cyan px-2 py-0.5 rounded ml-1">
                                نافذة السحب مفعّلة
                              </span>
                            )}
                            {hasReleaseFee && (
                              <span className="text-[10px] bg-[var(--ax-s3)] text-[var(--ax-amber)] px-2 py-0.5 rounded ml-1">
                                رسوم التحرير مفعّلة
                              </span>
                            )}
                            {hasBankFee && (
                              <span className="text-[10px] bg-[var(--ax-s3)] text-green px-2 py-0.5 rounded ml-1">
                                رسوم السحب البنكي مفعّلة
                              </span>
                            )}
                            {u.is_verified ? (
                              <span className="text-[10px] text-green">مفعّل</span>
                            ) : (
                              <span className="text-[10px] text-[var(--ax-amber)]">غير مفعّل</span>
                            )}
                            {u.frozen && <span className="text-[10px] text-red mr-1">مجمّد</span>}
                          </td>
                          {isSuperAdmin ? (
                            <>
                              <td className="px-4 py-3 text-left mono text-[var(--ax-text2)]">
                                {fmtPrice(tradingBal)} {curKey}
                              </td>
                              <td className="px-4 py-3 text-left mono font-bold text-green">
                                {fmtPrice(profitBal)} {curKey}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-4 py-3 mono text-xs text-[var(--ax-text2)]">
                                {u.referral_code || "—"}
                              </td>
                              <td className="px-4 py-3 text-left mono">
                                {isSarMode
                                  ? `${fmtPrice(u.balances?.SAR || 0)} SAR`
                                  : fmtPrice(u.balances?.USDT || 0)}
                              </td>
                            </>
                          )}
                          <td className="px-4 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => setSel(u)}
                              data-testid={`admin-edit-${u.user_id}`}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                                isSarMode
                                  ? "bg-[var(--ax-green)] text-[#041016]"
                                  : "btn-cyan"
                              }`}
                            >
                              إدارة
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {!filtered.length && (
                      <tr>
                        <td colSpan="5" className="text-center py-8 text-[var(--ax-text3)]">
                          لا يوجد مستخدمون مسجلون تحت إحالتك حتى الآن
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === "withdrawals" && (
          <WithdrawalsPanel
            withdrawals={withdrawals}
            isSuperAdmin={isSuperAdmin}
            mexcConfigured={Boolean(stats?.mexc_payout_configured)}
            onReload={loadAll}
          />
        )}

        {tab === "my_wallets" && isSubAdminUser && !isSarMode && (
          <SubAdminWalletsPanel networks={settings?.networks} refCode={activeRefCode} />
        )}

        {tab === "my_sar_bank" && isSubAdminUser && isSarMode && (
          <SubAdminSarBankPanel banksList={banksList} refCode={activeRefCode} />
        )}

        {tab === "settings" && isSuperAdmin && settings && (
          <SettingsPanel
            settings={settings}
            adminMode={adminMode}
            banksList={banksList}
            onSaved={(s) => {
              setSettings(s);
              toast.success("تم حفظ الإعدادات");
            }}
          />
        )}

        {tab === "fees" && (
          <div className="panel overflow-hidden border border-[var(--ax-border)]">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[var(--ax-text3)] text-xs border-b border-[var(--ax-border)]">
                  <th className="text-right font-medium px-4 py-3">المستخدم</th>
                  <th className="text-right font-medium px-4 py-3">الشبكة / البنك</th>
                  <th className="text-right font-medium px-4 py-3">TXID / المرجع</th>
                  <th className="text-right font-medium px-4 py-3">الحالة</th>
                  <th className="text-center font-medium px-4 py-3">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {fees.map((f) => (
                  <tr key={f.id} className="border-b border-[var(--ax-border)]">
                    <td className="px-4 py-3 text-xs">{f.email}</td>
                    <td className="px-4 py-3">{f.network}</td>
                    <td className="px-4 py-3 mono text-xs break-all max-w-[200px]">{f.txid}</td>
                    <td
                      className={`px-4 py-3 text-xs ${
                        f.status === "verified"
                          ? "text-green"
                          : f.status === "rejected"
                          ? "text-red"
                          : "text-[var(--ax-amber)]"
                      }`}
                    >
                      {{ pending: "معلّق", verified: "تم التحقق", rejected: "مرفوض" }[f.status]}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex gap-1 justify-center">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/admin/fee-submissions/${f.id}?status=verified`);
                            toast.success("تم التحقق");
                            loadAll();
                          }}
                          className="px-2 py-1 rounded text-[10px] bg-[var(--ax-green)] text-[#041016]"
                        >
                          قبول
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/admin/fee-submissions/${f.id}?status=rejected`);
                            toast("تم الرفض");
                            loadAll();
                          }}
                          className="px-2 py-1 rounded text-[10px] bg-[var(--ax-red)] text-white"
                        >
                          رفض
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!fees.length && (
                  <tr>
                    <td colSpan="5" className="text-center py-8 text-[var(--ax-text3)]">
                      لا توجد طلبات
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "broadcast" && isSuperAdmin && <BroadcastPanel />}

        {tab === "logs" && isSuperAdmin && (
          <div className="panel overflow-hidden border border-[var(--ax-border)]">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[var(--ax-text3)] text-xs border-b border-[var(--ax-border)]">
                  <th className="text-right font-medium px-4 py-3">الوقت</th>
                  <th className="text-right font-medium px-4 py-3">الإجراء</th>
                  <th className="text-right font-medium px-4 py-3">المستخدم المستهدف</th>
                  <th className="text-right font-medium px-4 py-3">التفاصيل</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-[var(--ax-border)]" data-testid={`log-${l.id}`}>
                    <td className="px-4 py-3 mono text-xs text-[var(--ax-text3)] whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString("en-GB")}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs bg-[var(--ax-s3)] text-cyan px-2 py-0.5 rounded">{l.action}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ax-text2)]">{l.target_email || "—"}</td>
                    <td className="px-4 py-3 mono text-[11px] text-[var(--ax-text3)] break-all max-w-[380px]">
                      {JSON.stringify(l.details)}
                    </td>
                  </tr>
                ))}
                {!logs.length && (
                  <tr>
                    <td colSpan="4" className="text-center py-8 text-[var(--ax-text3)]">
                      لا توجد عمليات مسجّلة
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {sel && (
        <UserDrawer
          u={sel}
          settings={settings}
          adminMode={adminMode}
          banksList={banksList}
          isSuperAdmin={isSuperAdmin}
          onCopyRef={copyReferralLink}
          onClose={() => setSel(null)}
          onSaved={(mergedPatch) => loadAll(sel.user_id, mergedPatch)}
        />
      )}
    </div>
  );
}

function WithdrawalsPanel({ withdrawals, isSuperAdmin, mexcConfigured, onReload }) {
  const [filterStatus, setFilterStatus] = useState("all");
  const [txInputs, setTxInputs] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const filteredList = useMemo(() => {
    if (filterStatus === "all") return withdrawals;
    return withdrawals.filter((w) => w.status === filterStatus);
  }, [withdrawals, filterStatus]);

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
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
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                filterStatus === id
                  ? "btn-cyan border-transparent"
                  : "bg-[var(--ax-s1)] border-[var(--ax-border)] text-[var(--ax-text2)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onReload()}
          className="px-3 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-semibold flex items-center gap-1.5"
        >
          <RefreshCw size={13} /> تحديث
        </button>
      </div>

      <div className="space-y-3">
        {filteredList.map((w) => {
          const isPending = w.status === "pending";
          const isBank = w.method === "bank_transfer";
          return (
            <div
              key={w.id}
              className="panel p-4 border border-[var(--ax-border)] space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-sm text-[var(--ax-text)]">{w.email}</span>
                  <div className="text-[11px] text-[var(--ax-text3)] mono mt-0.5">
                    {w.id} • {new Date(w.created_at).toLocaleString("en-GB")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-heading font-extrabold text-base mono text-cyan">
                    {fmtPrice(w.amount)} {w.currency}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg font-bold ${
                      w.status === "completed"
                        ? "bg-[var(--ax-green)]/15 text-green"
                        : w.status === "rejected" || w.status === "cancelled"
                        ? "bg-[var(--ax-red)]/15 text-red"
                        : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)]"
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

              <div className="grid sm:grid-cols-2 gap-2.5 bg-[var(--ax-s2)] rounded-xl p-3 border border-[var(--ax-border)]">
                <div>
                  <div className="text-[11px] text-[var(--ax-text3)]">المنصة / الوجهة والشبكة</div>
                  <div className="font-bold mt-0.5">
                    {w.destination_platform || (isBank ? "تحويل بنكي" : "محفظة خارجية")} —{" "}
                    <span className="mono text-[var(--ax-amber)]">{w.network}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ax-text3)]">
                    {isBank ? "الحساب / الآيبان المستلم" : "عنوان المحفظة المستلمة"}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="mono font-semibold break-all">{w.address || "—"}</span>
                    {w.address && (
                      <button
                        type="button"
                        onClick={() => handleCopy(w.address, w.id)}
                        className="shrink-0 px-2 py-1 rounded-lg bg-[var(--ax-s3)] text-cyan flex items-center gap-1"
                      >
                        {copiedId === w.id ? <Check size={12} /> : <Copy size={12} />} نسخ
                      </button>
                    )}
                  </div>
                </div>
                {isBank && w.bank_details && (
                  <div className="sm:col-span-2 text-[11px] text-[var(--ax-text2)] border-t border-[var(--ax-border)] pt-2">
                    البنك: <strong>{w.bank_details.bank_name || "—"}</strong> • المستفيد:{" "}
                    <strong>{w.bank_details.account_name || "—"}</strong> • الغرض:{" "}
                    <strong>{w.bank_details.purpose || "—"}</strong>
                  </div>
                )}
              </div>

              {w.tx_hash && (
                <div className="bg-[var(--ax-s2)] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[var(--ax-text3)]">TXID:</span>
                  <span className="mono text-green break-all">{w.tx_hash}</span>
                </div>
              )}

              {w.admin_note && (
                <div className="text-[11px] text-[var(--ax-text3)]">ملاحظة: {w.admin_note}</div>
              )}

              {isPending && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    value={txInputs[w.id] || ""}
                    onChange={(e) => setTxInputs({ ...txInputs, [w.id]: e.target.value })}
                    placeholder="اتركه فارغاً لتوليد TxID عشوائي تلقائياً أو أدخله يدوياً..."
                    className="flex-1 min-w-[200px] bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-xs mono outline-none focus:border-[var(--ax-cyan)]"
                  />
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
                    className="px-3.5 py-2 rounded-xl bg-[var(--ax-green)] text-[#041016] font-extrabold disabled:opacity-60"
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
                      className="px-3.5 py-2 rounded-xl btn-cyan font-extrabold flex items-center gap-1 disabled:opacity-60"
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
                    className="px-3.5 py-2 rounded-xl bg-[var(--ax-red)] text-white font-extrabold disabled:opacity-60"
                  >
                    رفض واسترجاع
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {!filteredList.length && (
          <div className="panel p-8 text-center text-sm text-[var(--ax-text3)] border border-[var(--ax-border)]">
            لا توجد طلبات سحب في هذه القائمة
          </div>
        )}
      </div>
    </div>
  );
}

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
    <div className="space-y-2.5 rounded-xl bg-[var(--ax-s2)]/70 p-3.5 border border-[var(--ax-border)]">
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

function SubAdminWalletsPanel({ networks, refCode }) {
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
    <div className="panel p-5 max-w-2xl space-y-4 border border-[var(--ax-border)]">
      <div>
        <div className="font-semibold text-sm">
          عناوين الإيداع الخاصة بإحالتك ({refCode || "—"})
        </div>
        <p className="text-xs text-[var(--ax-text3)] mt-1">
          تظهر هذه العناوين فقط للمستخدمين المسجلين تحت رابط إحالتك ولا تظهر لغيرهم.
        </p>
      </div>
      <div className="space-y-2.5">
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
        className="px-6 py-2.5 rounded-xl btn-cyan font-semibold disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ عناوين إحالتي"}
      </button>
    </div>
  );
}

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
    <div className="panel p-5 max-w-2xl space-y-4 border border-[var(--ax-border)]">
      <div>
        <div className="font-semibold text-sm text-green">
          بيانات التحويل البنكي السعودي والرسوم لإحالتك ({refCode || "—"})
        </div>
        <p className="text-xs text-[var(--ax-text3)] mt-1">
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
        className="px-6 py-2.5 rounded-xl bg-[var(--ax-green)] text-[#041016] font-bold disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ إعدادات SAR لإحالتي"}
      </button>
    </div>
  );
}

function SettingsPanel({ settings, adminMode, banksList, onSaved }) {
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
  const [busy, setBusy] = useState(false);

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
          <div className="panel p-5 space-y-3 border border-[var(--ax-border)]">
            <div className="font-semibold text-sm">رسوم التحرير الافتراضية (Crypto)</div>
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
            <div className="mt-2 rounded-lg bg-[var(--ax-s2)] p-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm font-medium">التحقق التلقائي من الإيداع</span>
                <button
                  type="button"
                  onClick={() => setAutoEnabled((v) => !v)}
                  data-testid="settings-auto-verify-toggle"
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    autoEnabled ? "bg-[var(--ax-cyan)]" : "bg-[var(--ax-s3)]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                      autoEnabled ? "left-0.5" : "left-[22px]"
                    }`}
                  />
                </button>
              </label>
              <p className="text-[11px] text-[var(--ax-text3)] mt-2">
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
          <div className="panel p-5 space-y-3 border border-[var(--ax-border)]">
            <div className="font-semibold text-sm">عناوين المحافظ حسب الشبكة</div>
            <div className="space-y-2 max-h-[360px] overflow-auto pl-1">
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
          <div className="panel p-5 space-y-3 border border-[var(--ax-border)]">
            <div className="font-semibold text-sm text-green">رسوم والرسالة التوضيحية (SAR)</div>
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
          <div className="panel p-5 space-y-3 border border-[var(--ax-border)]">
            <div className="font-semibold text-sm text-green">بيانات البنك السعودي الافتراضي</div>
            <SaudiBankForm
              value={sarBank}
              onChange={setSarBank}
              banksList={banksList}
              testIdPrefix="settings-sar-bank"
            />
          </div>
        </>
      )}

      <div className="lg:col-span-2">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          data-testid="settings-save"
          className={`px-6 py-2.5 rounded-xl font-bold disabled:opacity-60 ${
            isSarMode ? "bg-[var(--ax-green)] text-[#041016]" : "btn-cyan"
          }`}
        >
          {busy ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
        </button>
      </div>
    </div>
  );
}

function BroadcastPanel() {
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
      toast.success("تم بث الإشعار");
      setMessage("");
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel p-5 max-w-xl space-y-3 border border-[var(--ax-border)]">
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
      <Field label="النص">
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
        className="px-6 py-2.5 rounded-xl btn-cyan font-semibold disabled:opacity-60"
      >
        {busy ? "جارٍ البث…" : "بث الإشعار"}
      </button>
    </div>
  );
}

function UserDrawer({
  u,
  settings,
  adminMode,
  banksList,
  isSuperAdmin,
  onCopyRef,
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
    const typeLabel =
      addBalanceType === "withdrawable" ? "أرباح قابلة للسحب" : "رصيد تداول";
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

  return (
    <div className="fixed inset-0 z-40 flex" onClick={onClose}>
      <div className="absolute inset-0 bg-black/65" />
      <div
        className="relative mr-auto w-full max-w-md h-full bg-[var(--ax-s1)] border-l border-[var(--ax-border)] overflow-auto p-5"
        onClick={(e) => e.stopPropagation()}
        data-testid="user-drawer"
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="font-heading font-bold">{u.name || u.email}</div>
            <div className="text-xs text-[var(--ax-text3)]">{u.email}</div>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-[var(--ax-s2)] rounded-lg">
            <X size={18} />
          </button>
        </div>

        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] mb-5"
          data-testid="user-drawer-tabs"
        >
          <button
            type="button"
            onClick={() => setUserTab("crypto")}
            data-testid="user-tab-crypto"
            className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
              userTab === "crypto"
                ? "btn-cyan text-[#041016]"
                : "text-[var(--ax-text2)] hover:text-white"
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
                ? "bg-[var(--ax-green)] text-[#041016]"
                : "text-[var(--ax-text2)] hover:text-white"
            }`}
          >
            <Landmark size={14} /> بنكي
          </button>
        </div>

        {userTab === "crypto" ? (
          <>
            {isSuperAdmin && (
              <Section title="نافذة الرصيد القابل للسحب للمستخدم">
                <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 border border-[var(--ax-border)] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5 text-cyan">
                      <Wallet size={14} /> إظهار نافذة «رصيد قابل للسحب» للمستخدم
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                      عند الإيقاف لا يظهر للمستخدم وجود رصيد قابل للسحب في المنصة؛ وعند التفعيل تظهر له نافذة الأرباح القابلة للسحب وزر سحب الأرباح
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
                      withdrawableDisplay ? "bg-[var(--ax-cyan)]" : "bg-[var(--ax-s3)]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                        withdrawableDisplay ? "left-0.5" : "left-[26px]"
                      }`}
                    />
                  </button>
                </div>
              </Section>
            )}

            <Section title="زر التبديل في صفحة الأصول (USDT ↔ SAR)">
              <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 border border-[var(--ax-border)] flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold flex items-center gap-1.5 text-green">
                    <ArrowLeftRight size={14} /> تفعيل زر «تبديل» للمستخدم
                  </div>
                  <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                    عند التفعيل يظهر زر «تبديل» في صفحة الأصول لتحويل المنصة والأسعار والعقود بين USDT و SAR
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
                    currencySwitch ? "bg-[var(--ax-green)]" : "bg-[var(--ax-s3)]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                      currencySwitch ? "left-0.5" : "left-[26px]"
                    }`}
                  />
                </button>
              </div>
            </Section>

            <Section title="رسوم التحرير الخاصة بهذا المستخدم">
              <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 border border-[var(--ax-border)] flex items-center justify-between gap-3 mb-3">
                <div>
                  <div className="text-xs font-bold text-[var(--ax-amber)]">
                    تفعيل صفحة رسوم التحرير لهذا المستخدم
                  </div>
                  <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                    تظهر للمستخدم عند الضغط على سحب بشكل مستقل لكل مستخدم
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
                    releaseFee ? "bg-[var(--ax-amber)]" : "bg-[var(--ax-s3)]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                      releaseFee ? "left-0.5" : "left-[26px]"
                    }`}
                  />
                </button>
              </div>

              <Field label="المبلغ (اتركه فارغاً لاستخدام الافتراضي)">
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
                className="mt-2 py-2 px-4 rounded-lg btn-cyan text-sm font-semibold"
              >
                حفظ رسوم التحرير والرسالة
              </button>
            </Section>

            <Section title="رابط وإحالات المستخدم">
              <div className="rounded-lg bg-[var(--ax-s2)] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">كود الإحالة:</span>
                  <span className="mono text-cyan font-semibold">{u.referral_code || "—"}</span>
                </div>
                {referralUrl && (
                  <div className="mono text-[11px] text-[var(--ax-text2)] break-all bg-[var(--ax-s1)] rounded p-2">
                    {referralUrl}
                  </div>
                )}
                {u.referred_by && (
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ax-text3)]">مسجل عبر إحالة:</span>
                    <span className="mono text-[var(--ax-text2)]">{u.referred_by}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGenerateRef}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--ax-s3)] text-cyan text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw size={13} /> {u.referral_code ? "توليد كود جديد" : "توليد رابط إحالة"}
                  </button>
                  {u.referral_code && (
                    <button
                      type="button"
                      onClick={() => onCopyRef(u.referral_code)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--ax-s3)] text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Copy size={13} /> نسخ الرابط
                    </button>
                  )}
                </div>
              </div>

              {isSuperAdmin && u.role !== "admin" && (
                <div className="mt-3 rounded-lg bg-[var(--ax-s2)] p-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <UserCog size={14} className="text-cyan" /> صلاحية الأدمن الفرعي
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)]">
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
                    className={`relative w-11 h-6 rounded-full transition-colors ${
                      isSubAdmin ? "bg-[var(--ax-cyan)]" : "bg-[var(--ax-s3)]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                        isSubAdmin ? "left-0.5" : "left-[22px]"
                      }`}
                    />
                  </button>
                </div>
              )}
            </Section>

            <Section
              title={
                isSuperAdmin ? "إدارة رصيد التداول والأرباح القابلة للسحب" : "إدارة وتصفير الرصيد"
              }
            >
              {isSuperAdmin && (
                <div className="grid grid-cols-2 gap-2 mb-3">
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

              <div className="mb-2.5">
                <Field label="شبكة إيصال الإيداع (تظهر في سجل وتفاصيل الإيداع)">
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

              <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <Field label="العملة">
                  <input
                    value={addCur}
                    onChange={(e) => setAddCur(e.target.value.toUpperCase())}
                    data-testid="drawer-add-currency"
                    className={inputCls}
                  />
                </Field>
                <Field label="المبلغ">
                  <input
                    value={addAmt}
                    onChange={(e) => setAddAmt(e.target.value)}
                    data-testid="drawer-add-amount"
                    className={inputCls}
                    placeholder="0.00"
                  />
                </Field>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAddBalance}
                  data-testid="drawer-add-balance-btn"
                  className="btn-cyan py-2 px-3 rounded-lg text-sm font-semibold mb-[1px] flex items-center gap-1"
                >
                  <PlusCircle size={14} /> إضافة
                </button>
              </div>

              <div className="flex gap-1.5 mt-2">
                {[100, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAddAmt(String(preset))}
                    className="px-2.5 py-1 rounded bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs mono text-cyan"
                  >
                    +{preset}
                  </button>
                ))}
              </div>

              {isSuperAdmin && (
                <div className="grid grid-cols-[1fr_auto] gap-2 items-end mt-3">
                  <Field label={`تعيين رصيد الأرباح القابل للسحب (${addCur || "USDT"})`}>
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
                    className="py-2 px-3 rounded-lg bg-[var(--ax-green)] text-[#041016] text-xs font-extrabold mb-[1px]"
                  >
                    حفظ الربح
                  </button>
                </div>
              )}

              <div className="flex gap-2 mt-3 flex-wrap">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetCurrency}
                  data-testid="drawer-reset-currency-btn"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-amber)] border border-[var(--ax-border)] flex items-center gap-1.5"
                >
                  <RotateCcw size={13} /> تصفير {addCur || "USDT"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetAllBalances}
                  data-testid="drawer-reset-all-btn"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--ax-red)]/15 hover:bg-[var(--ax-red)]/25 text-red border border-[var(--ax-red)]/40 flex items-center gap-1.5"
                >
                  <RotateCcw size={13} /> تصفير جميع الأرصدة
                </button>
              </div>

              {isSuperAdmin ? (
                <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3 mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--ax-text3)]">إجمالي الرصيد:</span>
                    <span className="mono">{JSON.stringify(u.balances || {})}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--ax-amber)]">رصيد التداول (غير قابل للسحب):</span>
                    <span className="mono">{JSON.stringify(u.trading_balances || {})}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-green font-semibold">أرباح قابلة للسحب:</span>
                    <span className="mono text-green font-bold">
                      {JSON.stringify(u.withdrawable_balances || {})}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[var(--ax-text3)] mt-2">
                  الرصيد الحالي: <span className="mono">{JSON.stringify(u.balances || {})}</span>
                </div>
              )}
            </Section>

            <Section title="عناوين الإيداع الخاصة بالمستخدم (Crypto)">
              <div className="space-y-2">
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
                className="mt-2 py-2 px-4 rounded-lg btn-cyan text-sm font-semibold"
              >
                حفظ العناوين
              </button>
            </Section>

            <Section title="حالة الحساب">
              <div className="flex gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const nextVal = !frozen;
                    setFrozen(nextVal);
                    const updated = await patch(
                      { frozen: nextVal },
                      "تم تحديث التجميد",
                      { frozen: nextVal }
                    );
                    if (updated && typeof updated.frozen === "boolean") setFrozen(updated.frozen);
                  }}
                  data-testid="drawer-freeze"
                  className={`px-4 py-2 rounded-lg text-sm font-semibold ${
                    frozen ? "bg-[var(--ax-green)] text-[#041016]" : "bg-[var(--ax-red)] text-white"
                  }`}
                >
                  {frozen ? "إلغاء التجميد" : "تجميد الحساب"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const nextVal = !verified;
                    setVerified(nextVal);
                    const updated = await patch(
                      { is_verified: nextVal },
                      "تم تحديث التفعيل",
                      { is_verified: nextVal }
                    );
                    if (updated && typeof updated.is_verified === "boolean") setVerified(updated.is_verified);
                  }}
                  data-testid="drawer-verify"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--ax-s2)]"
                >
                  {verified ? "إلغاء التفعيل" : "تفعيل الحساب"}
                </button>
              </div>
            </Section>
          </>
        ) : (
          <div className="space-y-5" data-testid="user-drawer-bank-tab">
            <Section title="تفعيل صفحة رسوم السحب البنكي لهذا المستخدم">
              <div className="rounded-xl bg-[var(--ax-s2)] p-3.5 border border-[var(--ax-border)] flex items-center justify-between gap-3 mb-3">
                <div>
                  <div className="text-xs font-bold text-green">
                    تفعيل صفحة رسوم السحب البنكي
                  </div>
                  <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                    يتم التحكم بها لكل مستخدم على حدة وتظهر عند السحب البنكي للمستخدم
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  data-testid="drawer-bank-fee-toggle"
                  onClick={handleToggleBankFee}
                  className={`relative w-12 h-6 rounded-full shrink-0 transition-colors ${
                    bankFeeEnabled ? "bg-[var(--ax-green)]" : "bg-[var(--ax-s3)]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                      bankFeeEnabled ? "left-0.5" : "left-[26px]"
                    }`}
                  />
                </button>
              </div>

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
            </Section>

            <Section title="بيانات الحساب البنكي الخاصة بالمستخدم (تظهر عند الإيداع)">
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
                className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[var(--ax-green)] text-[#041016] text-sm font-extrabold disabled:opacity-60"
              >
                {busy ? "جارٍ الحفظ…" : "حفظ بيانات الحساب البنكي ورسوم السحب"}
              </button>
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-5 pb-5 border-b border-[var(--ax-border)]">
      <div className="text-sm font-semibold mb-3">{title}</div>
      {children}
    </div>
  );
}
