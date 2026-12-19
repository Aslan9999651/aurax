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
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { fmtPrice } from "../context/CryptoContext";

const DEFAULT_NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)" },
  { id: "ERC20", name: "Ethereum (ERC20)" },
  { id: "BEP20", name: "BNB Smart Chain (BEP20)" },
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
  {
    id: "my_wallets",
    label: "عناوين إحالتي",
    icon: Wallet,
    superOnly: false,
    subAdminOnly: true,
    modeOnly: "crypto",
  },
  {
    id: "my_sar_bank",
    label: "بنك إحالتي (SAR)",
    icon: Landmark,
    superOnly: false,
    subAdminOnly: true,
    modeOnly: "sar",
  },
  { id: "settings", label: "الإعدادات العامة", icon: Settings, superOnly: true, subAdminOnly: false },
  { id: "fees", label: "طلبات الرسوم", icon: Receipt, superOnly: false, subAdminOnly: false },
  {
    id: "broadcast",
    label: "الإشعارات",
    icon: Megaphone,
    superOnly: true,
    subAdminOnly: false,
  },
  { id: "logs", label: "سجل العمليات", icon: ScrollText, superOnly: true, subAdminOnly: false },
];

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs text-[#848E9C] font-medium">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full mt-1 bg-[#1E2329] border border-[#2B3139] rounded-md px-3 py-2 text-sm text-[#EAECEF] outline-none focus:border-[#F0B90B] transition-colors";

export default function Admin() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const isSuperAdmin = user?.role === "admin";
  const isSubAdminUser = user?.role === "sub_admin";

  const [adminMode, setAdminMode] = useState("crypto"); // "crypto" | "sar"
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
  const [settings, setSettings] = useState(null);
  const [fees, setFees] = useState([]);
  const [logs, setLogs] = useState([]);
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState("");

  const loadAll = useCallback(
    async (selectedUserId = null) => {
      try {
        const reqs = [
          api.get("/admin/stats"),
          api.get("/admin/users"),
          api.get("/admin/fee-submissions"),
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
        setSettings(isSuperAdmin ? res[3]?.data || null : statsData?.settings || null);
        setLogs(isSuperAdmin && Array.isArray(res[4]?.data) ? res[4].data : []);

        if (selectedUserId) {
          const updatedUser = nextUsers.find((item) => item.user_id === selectedUserId) || null;
          setSel(updatedUser);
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

  const totalSarBalanceAllUsers = useMemo(
    () => users.reduce((acc, u) => acc + Number(u.balances?.SAR || 0), 0),
    [users]
  );

  const renderSidebarContent = () => (
    <>
      <div className="px-5 py-5 border-b border-[#2B3139] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-md flex items-center justify-center font-heading font-black text-[#181A20]"
            style={{ background: "linear-gradient(135deg,#F0B90B,#FCD535)" }}
          >
            B
          </div>
          <div>
            <div className="font-heading font-extrabold text-base text-[#F0B90B]">
              BINANCE<span className="text-[#EAECEF]">X</span>
            </div>
            <div className="text-[10px] text-[#F0B90B] flex items-center gap-1 mt-0.5">
              <ShieldCheck size={11} />{" "}
              {isSuperAdmin ? "لوحة التحكم الرئيسية" : "لوحة الأدمن الفرعي"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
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
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-md text-sm font-medium transition-all ${
              tab === t.id
                ? "bg-[#1E2329] text-[#F0B90B] border border-[#F0B90B]/40 font-bold"
                : "text-[#B7BDC6] hover:bg-[#1E2329]"
            }`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </nav>

      {activeRefCode && (
        <div className="mx-2.5 mb-2.5 p-3 rounded-md bg-[#1E2329] border border-[#2B3139] text-xs space-y-1.5">
          <div className="text-[10px] text-[#848E9C]">رابط الإحالة الخاص بك</div>
          <div className="mono text-[11px] text-[#F0B90B] truncate font-semibold">
            {activeRefCode}
          </div>
          <button
            type="button"
            onClick={() => copyReferralLink(activeRefCode)}
            className="w-full py-1.5 px-2.5 rounded bg-[#2B3139] hover:opacity-90 text-[11px] font-semibold flex items-center justify-center gap-1.5"
          >
            <Copy size={12} /> نسخ رابط الإحالة
          </button>
        </div>
      )}

      <div className="p-2.5 border-t border-[#2B3139] space-y-1">
        <button
          type="button"
          onClick={() => nav("/")}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-md text-sm text-[#B7BDC6] hover:bg-[#1E2329]"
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
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-md text-sm text-[#F6465D] hover:bg-[#1E2329]"
        >
          <LogOut size={16} /> خروج
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[#0B0E11] text-[#EAECEF]" dir="rtl">
      <aside className="hidden lg:flex w-64 shrink-0 border-l border-[#2B3139] bg-[#181A20] flex-col">
        {renderSidebarContent()}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="absolute inset-0 bg-black/65" />
          <aside
            className="relative w-64 max-w-[82vw] h-full bg-[#181A20] border-l border-[#2B3139] flex flex-col z-10"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <main className="flex-1 p-4 lg:p-8 overflow-auto">
        <div
          className="rounded-lg p-3.5 sm:p-4 mb-6 flex flex-wrap items-center justify-between gap-3 bg-[#181A20] border border-[#2B3139]"
          style={{
            background: "linear-gradient(120deg, rgba(240,185,11,0.09), #181A20)",
          }}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-md bg-[#1E2329] border border-[#2B3139]"
              aria-label="القائمة"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-heading font-extrabold text-sm sm:text-base">
                  نظام إدارة المنصة
                </span>
                <span className="text-[11px] px-2.5 py-0.5 rounded font-bold mono bg-[#1E2329] text-[#F0B90B] border border-[#F0B90B]/40">
                  {isSarMode ? "SAR BANKING" : "CRYPTO SUITE"}
                </span>
              </div>
              <div className="text-[11px] text-[#848E9C] mt-0.5 mono">
                سعر الصرف المعتمد: 1 USD = {sarRate} SAR
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 p-1 rounded-lg bg-[#1E2329] border border-[#2B3139]"
            data-testid="admin-mode-switcher"
          >
            <button
              type="button"
              onClick={() => setAdminMode("crypto")}
              data-testid="mode-btn-crypto"
              className={`px-4 py-2 rounded-md text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
                !isSarMode ? "bg-[#F0B90B] text-[#181A20]" : "text-[#B7BDC6] hover:text-white"
              }`}
            >
              <Coins size={15} /> Crypto
            </button>
            <button
              type="button"
              onClick={() => setAdminMode("sar")}
              data-testid="mode-btn-sar"
              className={`px-4 py-2 rounded-md text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
                isSarMode ? "bg-[#0ECB81] text-[#181A20]" : "text-[#B7BDC6] hover:text-white"
              }`}
            >
              <Landmark size={15} /> SAR
            </button>
          </div>
        </div>

        {tab === "overview" && stats && (
          <div className="fade-up space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-heading text-2xl font-extrabold">
                {isSarMode ? "نظرة عامة — قسم الريال السعودي (SAR)" : "نظرة عامة — قسم الكريبتو"}
              </h1>
              <span className="text-xs px-3 py-1 rounded bg-[#1E2329] border border-[#2B3139] text-[#F0B90B] font-semibold">
                {isSuperAdmin ? "صلاحية كاملة (أدمن رئيسي)" : "صلاحية محدودة (أدمن فرعي)"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(isSarMode
                ? [
                    ["المستخدمون التابعون لك", stats.users_count],
                    ["إجمالي أرصدة SAR (المستخدمون)", `${fmtPrice(totalSarBalanceAllUsers)} SAR`],
                    ["سعر الصرف (USD → SAR)", `${sarRate} SAR`],
                    ["طلبات الرسوم المعلقة", stats.pending_fees],
                  ]
                : [
                    ["المستخدمون التابعون لك", stats.users_count],
                    ["إجمالي أرصدة USDT", `$${fmtPrice(stats.total_usdt)}`],
                    ["إجمالي الصفقات المنفذة", stats.trades_count],
                    ["طلبات الرسوم المعلقة", stats.pending_fees],
                  ]
              ).map(([l, v]) => (
                <div
                  key={l}
                  className="rounded-lg bg-[#181A20] border border-[#2B3139] p-5"
                  data-testid={`stat-${l}`}
                >
                  <div className="text-xs text-[#848E9C]">{l}</div>
                  <div className="font-heading text-2xl lg:text-3xl font-extrabold mono mt-1 text-[#EAECEF]">
                    {v}
                  </div>
                </div>
              ))}
            </div>

            {isSarMode && (
              <SarExchangeRatePanel stats={stats} onSaved={() => loadAll(sel?.user_id || null)} />
            )}

            <div className="rounded-lg bg-[#181A20] border border-[#2B3139] p-5">
              <div className="font-heading font-bold mb-3 flex items-center gap-2">
                <UserCog size={17} className="text-[#F0B90B]" /> إضافة أدمن فرعي جديد (Sub-Admin)
              </div>
              <CreateSubAdminForm onCreated={() => loadAll(sel?.user_id || null)} />
            </div>
          </div>
        )}

        {tab === "my_wallets" && isSubAdminUser && !isSarMode && (
          <SubAdminWalletsPanel
            stats={stats}
            onSaved={() => loadAll(sel?.user_id || null)}
          />
        )}

        {tab === "my_sar_bank" && isSubAdminUser && isSarMode && (
          <SubAdminSarBankPanel
            stats={stats}
            banksList={banksList}
            onSaved={() => loadAll(sel?.user_id || null)}
          />
        )}

        {tab === "users" && (
          <div className="fade-up">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h1 className="font-heading text-2xl font-extrabold">
                المستخدمون ({filtered.length}) {isSarMode ? "— أرصدة SAR" : "— أرصدة الكريبتو"}
              </h1>
              <div className="relative w-full sm:w-72">
                <Search
                  size={15}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#848E9C]"
                />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="بحث بالاسم أو البريد أو كود الإحالة…"
                  className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md py-2 pr-9 pl-3 text-sm outline-none focus:border-[#F0B90B]"
                />
              </div>
            </div>
            <div className="rounded-lg bg-[#181A20] border border-[#2B3139] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[#848E9C] text-xs border-b border-[#2B3139] bg-[#1E2329]/50">
                      <th className="text-right font-medium px-4 py-3">المستخدم</th>
                      <th className="text-right font-medium px-4 py-3">الدور</th>
                      <th className="text-right font-medium px-4 py-3">المُحيل</th>
                      <th className="text-left font-medium px-4 py-3">
                        {isSarMode ? "رصيد SAR" : "رصيد USDT"}
                      </th>
                      <th className="text-center font-medium px-4 py-3">الحالة</th>
                      <th className="text-center font-medium px-4 py-3">التحقق</th>
                      <th className="text-center font-medium px-4 py-3">إدارة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((u) => (
                      <tr
                        key={u.user_id}
                        className="border-b border-[#2B3139] hover:bg-[#1E2329]/60"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold">{u.name}</div>
                          <div className="text-xs text-[#848E9C]">{u.email}</div>
                          {u.referral_code && (
                            <div className="text-[11px] mono text-[#F0B90B] mt-0.5">
                              كود: {u.referral_code}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="px-2 py-0.5 rounded bg-[#1E2329] border border-[#2B3139] mono font-semibold">
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#B7BDC6]">
                          {u.referred_by_name ? (
                            <div>
                              <div className="font-semibold">{u.referred_by_name}</div>
                              {u.referred_by_code && (
                                <div className="mono text-[10px] text-[#848E9C]">
                                  {u.referred_by_code}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#848E9C]">مباشر</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-left mono font-semibold">
                          {isSarMode
                            ? `${fmtPrice(u.balances?.SAR || 0)} SAR`
                            : `$${fmtPrice(u.balances?.USDT || 0)}`}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`text-xs px-2 py-0.5 rounded ${
                              u.is_blocked
                                ? "bg-[#F6465D]/15 text-[#F6465D]"
                                : "bg-[#0ECB81]/15 text-[#0ECB81]"
                            }`}
                          >
                            {u.is_blocked ? "محظور" : "نشط"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`text-xs px-2 py-0.5 rounded ${
                              u.fee_verified
                                ? "bg-[#0ECB81]/15 text-[#0ECB81]"
                                : "bg-[#1E2329] text-[#F0B90B]"
                            }`}
                          >
                            {u.fee_verified ? "مؤكّد" : "غير مؤكّد"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setSel(u)}
                            data-testid={`manage-user-${u.email}`}
                            className="px-3 py-1 rounded text-xs font-bold bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20]"
                          >
                            إدارة
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && settings && isSuperAdmin && (
          <div className="fade-up space-y-6">
            <SettingsPanel
              settings={settings}
              sarRate={sarRate}
              banksList={banksList}
              isSarMode={isSarMode}
              onSaved={() => loadAll(sel?.user_id || null)}
            />
          </div>
        )}

        {tab === "fees" && (
          <div className="fade-up">
            <h1 className="font-heading text-2xl font-extrabold mb-4">طلبات رسوم التحقق</h1>
            <div className="rounded-lg bg-[#181A20] border border-[#2B3139] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[#848E9C] text-xs border-b border-[#2B3139] bg-[#1E2329]/50">
                      <th className="text-right font-medium px-4 py-3">المستخدم</th>
                      <th className="text-right font-medium px-4 py-3">المُحيل</th>
                      <th className="text-right font-medium px-4 py-3">الشبكة / البنك</th>
                      <th className="text-right font-medium px-4 py-3">TXID / المرجع</th>
                      <th className="text-center font-medium px-4 py-3">الحالة</th>
                      <th className="text-center font-medium px-4 py-3">إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fees.map((f) => (
                      <tr key={f.id} className="border-b border-[#2B3139]">
                        <td className="px-4 py-3">
                          <div className="font-semibold">{f.user_name}</div>
                          <div className="text-xs text-[#848E9C]">{f.user_email}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#B7BDC6]">
                          {f.referred_by_name || f.referred_by_code || "مباشر"}
                        </td>
                        <td className="px-4 py-3 mono text-xs">{f.network}</td>
                        <td className="px-4 py-3 mono text-xs break-all max-w-[200px]">{f.txid}</td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`text-xs px-2 py-0.5 rounded ${
                              f.status === "verified"
                                ? "bg-[#0ECB81]/15 text-[#0ECB81]"
                                : f.status === "rejected"
                                ? "bg-[#F6465D]/15 text-[#F6465D]"
                                : "bg-[#1E2329] text-[#F0B90B]"
                            }`}
                          >
                            {f.status === "verified"
                              ? "مقبول"
                              : f.status === "rejected"
                              ? "مرفوض"
                              : "قيد المراجعة"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center space-x-2 space-x-reverse">
                          {f.status !== "verified" && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.post(`/admin/fee-submissions/${f.id}/approve`);
                                toast.success("تم قبول الدفع وتفعيل الحساب");
                                loadAll(sel?.user_id || null);
                              }}
                              className="px-3 py-1 rounded text-xs font-bold bg-[#0ECB81] text-[#181A20]"
                            >
                              قبول
                            </button>
                          )}
                          {f.status !== "rejected" && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.post(`/admin/fee-submissions/${f.id}/reject`);
                                toast.success("تم رفض الطلب");
                                loadAll(sel?.user_id || null);
                              }}
                              className="px-3 py-1 rounded text-xs font-bold bg-[#F6465D]/20 text-[#F6465D]"
                            >
                              رفض
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!fees.length && (
                      <tr>
                        <td colSpan="6" className="text-center py-8 text-[#848E9C]">
                          لا توجد طلبات رسوم
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "broadcast" && isSuperAdmin && (
          <BroadcastPanel onSent={() => loadAll(sel?.user_id || null)} />
        )}

        {tab === "logs" && isSuperAdmin && (
          <div className="fade-up">
            <h1 className="font-heading text-2xl font-extrabold mb-4">سجل العمليات الإدارية</h1>
            <div className="rounded-lg bg-[#181A20] border border-[#2B3139] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[#848E9C] text-xs border-b border-[#2B3139] bg-[#1E2329]/50">
                      <th className="text-right font-medium px-4 py-3">الإجراء</th>
                      <th className="text-right font-medium px-4 py-3">المستخدم</th>
                      <th className="text-right font-medium px-4 py-3">التفاصيل</th>
                      <th className="text-left font-medium px-4 py-3">الوقت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-[#2B3139]">
                        <td className="px-4 py-3 mono text-xs text-[#F0B90B] font-semibold">
                          {l.action}
                        </td>
                        <td className="px-4 py-3 text-xs">{l.target_email || "—"}</td>
                        <td className="px-4 py-3 text-xs text-[#B7BDC6]">{l.details}</td>
                        <td className="px-4 py-3 text-left mono text-xs text-[#848E9C]">
                          {new Date(l.created_at).toLocaleString("en-GB")}
                        </td>
                      </tr>
                    ))}
                    {!logs.length && (
                      <tr>
                        <td colSpan="4" className="text-center py-8 text-[#848E9C]">
                          لا توجد سجلات بعد
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {sel && (
        <UserModal
          u={sel}
          isSuperAdmin={isSuperAdmin}
          isSarMode={isSarMode}
          onClose={() => setSel(null)}
          onSaved={() => loadAll(sel.user_id)}
        />
      )}
    </div>
  );
}

function SarExchangeRatePanel({ stats, onSaved }) {
  const [rate, setRate] = useState(String(stats?.usd_to_sar_rate ?? 3.75));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRate(String(stats?.usd_to_sar_rate ?? 3.75));
  }, [stats?.usd_to_sar_rate]);

  const saveRate = async (e) => {
    e.preventDefault();
    const num = parseFloat(rate);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error("أدخل سعر صرف صحيحاً أكبر من صفر");
      return;
    }
    setBusy(true);
    try {
      await api.post("/admin/sar-rate", { usd_to_sar_rate: num });
      toast.success("تم تحديث سعر الصرف (USD → SAR)");
      if (onSaved) await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={saveRate}
      className="rounded-lg bg-[#181A20] border border-[#2B3139] p-4 flex flex-wrap items-end gap-3"
    >
      <div className="flex-1 min-w-[200px]">
        <span className="text-xs text-[#848E9C] flex items-center gap-1">
          <ArrowLeftRight size={13} className="text-[#F0B90B]" /> سعر صرف الدولار مقابل الريال السعودي
          (1 USD = SAR)
        </span>
        <input
          type="number"
          step="any"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          className={inputCls}
        />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="px-5 py-2 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-xs disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ سعر الصرف"}
      </button>
    </form>
  );
}

function CreateSubAdminForm({ onCreated }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/admin/sub-admins", { name, email, password });
      toast.success("تم إنشاء حساب الأدمن الفرعي وتوليد كود الإحالة الخاص به");
      setName("");
      setEmail("");
      setPassword("");
      if (onCreated) await onCreated();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
      <Field label="الاسم">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="اسم الأدمن الفرعي"
          className={inputCls}
        />
      </Field>
      <Field label="البريد الإلكتروني">
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="subadmin@example.com"
          className={inputCls}
        />
      </Field>
      <Field label="كلمة المرور">
        <input
          required
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className={inputCls}
        />
      </Field>
      <button
        type="submit"
        disabled={busy}
        className="py-2.5 px-4 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-xs disabled:opacity-60"
      >
        {busy ? "جارٍ الإنشاء…" : "إنشاء أدمن فرعي"}
      </button>
    </form>
  );
}

function SubAdminWalletsPanel({ stats, onSaved }) {
  const [wallets, setWallets] = useState(() => stats?.wallet_addresses || {});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setWallets(stats?.wallet_addresses || {});
  }, [stats?.wallet_addresses]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/admin/my-wallets", { wallet_addresses: wallets });
      toast.success("تم حفظ عناوين محافظ إحالتك بنجاح");
      if (onSaved) await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="fade-up max-w-2xl space-y-4">
      <h1 className="font-heading text-2xl font-extrabold">عناوين محافظ إحالتي (Crypto)</h1>
      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] p-5 space-y-3">
        {DEFAULT_NETWORKS.map((net) => (
          <Field key={net.id} label={net.name}>
            <input
              value={wallets[net.id] || ""}
              onChange={(e) => setWallets((prev) => ({ ...prev, [net.id]: e.target.value }))}
              placeholder={`عنوان ${net.id}`}
              className={`${inputCls} mono text-xs`}
            />
          </Field>
        ))}
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-sm disabled:opacity-60"
        >
          {busy ? "جارٍ الحفظ…" : "حفظ العناوين"}
        </button>
      </div>
    </form>
  );
}

function SubAdminSarBankPanel({ stats, banksList, onSaved }) {
  const initialBank = stats?.sar_bank_account || stats?.bank_account || {};
  const [bankId, setBankId] = useState(initialBank.bank_id || banksList[0]?.id || "ALRAJHI");
  const [accountName, setAccountName] = useState(initialBank.account_name || "");
  const [accountNumber, setAccountNumber] = useState(initialBank.account_number || "");
  const [iban, setIban] = useState(initialBank.iban || "");
  const [purpose, setPurpose] = useState(initialBank.purpose || "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const b = stats?.sar_bank_account || stats?.bank_account || {};
    setBankId(b.bank_id || banksList[0]?.id || "ALRAJHI");
    setAccountName(b.account_name || "");
    setAccountNumber(b.account_number || "");
    setIban(b.iban || "");
    setPurpose(b.purpose || "");
  }, [stats?.sar_bank_account, stats?.bank_account, banksList]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const selectedBankObj = banksList.find((item) => item.id === bankId);
      await api.put("/admin/my-sar-bank", {
        bank_id: bankId,
        bank_name: selectedBankObj?.name || bankId,
        account_name: accountName.trim(),
        account_number: accountNumber.trim(),
        iban: iban.trim(),
        purpose: purpose.trim(),
      });
      toast.success("تم حفظ بيانات الحساب البنكي السعودي لإحالتك");
      if (onSaved) await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="fade-up max-w-2xl space-y-4">
      <h1 className="font-heading text-2xl font-extrabold">الحساب البنكي السعودي لإحالتي (SAR)</h1>
      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] p-5 space-y-3">
        <Field label="البنك السعودي">
          <select value={bankId} onChange={(e) => setBankId(e.target.value)} className={inputCls}>
            {banksList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="اسم المستفيد">
          <input
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="الاسم الثلاثي للمستفيد"
            className={inputCls}
          />
        </Field>
        <Field label="رقم الحساب">
          <input
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="رقم الحساب البنكي"
            className={`${inputCls} mono`}
          />
        </Field>
        <Field label="رقم الآيبان (IBAN)">
          <input
            value={iban}
            onChange={(e) => setIban(e.target.value)}
            placeholder="SA00 0000 0000 0000 0000 0000"
            className={`${inputCls} mono`}
          />
        </Field>
        <Field label="غرض الحوالة (اختياري)">
          <input
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="مثال: رسوم تفعيل الحساب"
            className={inputCls}
          />
        </Field>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-md bg-[#0ECB81] hover:opacity-95 text-[#181A20] font-bold text-sm disabled:opacity-60"
        >
          {busy ? "جارٍ الحفظ…" : "حفظ الحساب البنكي"}
        </button>
      </div>
    </form>
  );
}

function SettingsPanel({ settings, sarRate, banksList, isSarMode, onSaved }) {
  const [fee, setFee] = useState(settings.verification_fee_amount ?? 25);
  const [msg, setMsg] = useState(settings.verification_message || "");
  const [wallets, setWallets] = useState(settings.wallet_addresses || {});
  const [sarRateVal, setSarRateVal] = useState(String(sarRate || 3.75));
  const [sarBank, setSarBank] = useState(() => {
    const first = settings.sar_bank_accounts?.[0] || {};
    return {
      bank_id: first.bank_id || banksList[0]?.id || "ALRAJHI",
      account_name: first.account_name || "",
      account_number: first.account_number || "",
      iban: first.iban || "",
      purpose: first.purpose || "",
    };
  });
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const bankObj = banksList.find((b) => b.id === sarBank.bank_id);
      const payload = {
        verification_fee_amount: parseFloat(fee) || 0,
        verification_message: msg,
        wallet_addresses: wallets,
        usd_to_sar_rate: parseFloat(sarRateVal) || 3.75,
        sar_bank_accounts: [
          {
            id: "main_sar_bank",
            bank_id: sarBank.bank_id,
            bank_name: bankObj?.name || sarBank.bank_id,
            account_name: sarBank.account_name.trim(),
            account_number: sarBank.account_number.trim(),
            iban: sarBank.iban.trim(),
            purpose: sarBank.purpose.trim(),
          },
        ],
      };
      await api.put("/admin/settings", payload);
      toast.success("تم حفظ الإعدادات بنجاح");
      if (onSaved) await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="max-w-2xl space-y-4">
      <h1 className="font-heading text-2xl font-extrabold">
        {isSarMode ? "إعدادات الريال السعودي والبنوك (SAR)" : "الإعدادات العامة وعناوين المحافظ"}
      </h1>
      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] p-5 space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="مبلغ رسوم التحقق (USDT)">
            <input
              type="number"
              step="any"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className={`${inputCls} mono`}
            />
          </Field>
          <Field label="سعر الصرف (1 USD = SAR)">
            <input
              type="number"
              step="any"
              value={sarRateVal}
              onChange={(e) => setSarRateVal(e.target.value)}
              className={`${inputCls} mono`}
            />
          </Field>
        </div>

        <Field label="رسالة رسوم التحقق">
          <textarea
            rows={3}
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            className={inputCls}
          />
        </Field>

        <div className="pt-2 border-t border-[#2B3139] space-y-2.5">
          <div className="text-xs font-bold text-[#0ECB81]">الحساب البنكي السعودي المعتمد (SAR)</div>
          <Field label="البنك السعودي">
            <select
              value={sarBank.bank_id}
              onChange={(e) => setSarBank((prev) => ({ ...prev, bank_id: e.target.value }))}
              className={inputCls}
            >
              {banksList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="اسم المستفيد">
              <input
                value={sarBank.account_name}
                onChange={(e) => setSarBank((prev) => ({ ...prev, account_name: e.target.value }))}
                className={inputCls}
              />
            </Field>
            <Field label="رقم الحساب">
              <input
                value={sarBank.account_number}
                onChange={(e) => setSarBank((prev) => ({ ...prev, account_number: e.target.value }))}
                className={`${inputCls} mono`}
              />
            </Field>
          </div>
          <Field label="رقم الآيبان (IBAN)">
            <input
              value={sarBank.iban}
              onChange={(e) => setSarBank((prev) => ({ ...prev, iban: e.target.value }))}
              className={`${inputCls} mono`}
            />
          </Field>
        </div>

        <div className="pt-2 border-t border-[#2B3139] space-y-2.5">
          <div className="text-xs font-bold text-[#F0B90B]">عناوين الشبكات الرئيسية (Crypto)</div>
          {DEFAULT_NETWORKS.map((net) => (
            <Field key={net.id} label={net.name}>
              <input
                value={wallets[net.id] || ""}
                onChange={(e) => setWallets((prev) => ({ ...prev, [net.id]: e.target.value }))}
                placeholder={`عنوان ${net.id}`}
                className={`${inputCls} mono text-xs`}
              />
            </Field>
          ))}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-sm disabled:opacity-60"
        >
          {busy ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
        </button>
      </div>
    </form>
  );
}

function BroadcastPanel({ onSent }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    try {
      await api.post("/admin/broadcast", { message: message.trim() });
      toast.success("تم بث الإشعار لجميع المستخدمين");
      setMessage("");
      if (onSent) await onSent();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="fade-up max-w-xl space-y-4">
      <h1 className="font-heading text-2xl font-extrabold">بث إشعار فوري</h1>
      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] p-5 space-y-3">
        <Field label="نص الإشعار">
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="اكتب نص الإشعار الذي سيظهر للمستخدمين…"
            className={inputCls}
          />
        </Field>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-sm disabled:opacity-60"
        >
          {busy ? "جارٍ الإرسال…" : "إرسال الإشعار"}
        </button>
      </div>
    </form>
  );
}

function UserModal({ u, isSuperAdmin, isSarMode, onClose, onSaved }) {
  const [role, setRole] = useState(u.role || "user");
  const [feeVerified, setFeeVerified] = useState(Boolean(u.fee_verified));
  const [feeEnabled, setFeeEnabled] = useState(
    u.withdrawal_fee_enabled === undefined ? true : Boolean(u.withdrawal_fee_enabled)
  );
  const [currencySwitchEnabled, setCurrencySwitchEnabled] = useState(
    Boolean(u.currency_switch_enabled)
  );
  const [preferredCurrency, setPreferredCurrency] = useState(
    (u.preferred_currency || (isSarMode ? "SAR" : "USDT")).toUpperCase()
  );
  const [isBlocked, setIsBlocked] = useState(Boolean(u.is_blocked));
  const [balMode, setBalMode] = useState("set"); // set | add
  const [assetCurrency, setAssetCurrency] = useState(isSarMode ? "SAR" : "USDT");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRole(u.role || "user");
    setFeeVerified(Boolean(u.fee_verified));
    setFeeEnabled(u.withdrawal_fee_enabled === undefined ? true : Boolean(u.withdrawal_fee_enabled));
    setCurrencySwitchEnabled(Boolean(u.currency_switch_enabled));
    setPreferredCurrency((u.preferred_currency || (isSarMode ? "SAR" : "USDT")).toUpperCase());
    setIsBlocked(Boolean(u.is_blocked));
    setAssetCurrency(isSarMode ? "SAR" : "USDT");
    setAmount("");
  }, [u, isSarMode]);

  const handleCurrencySwitchToggle = async (nextChecked) => {
    setCurrencySwitchEnabled(nextChecked);
    try {
      await api.post(`/admin/users/${u.user_id}/currency-switch`, {
        enabled: nextChecked,
      });
      toast.success(
        nextChecked
          ? "تم تفعيل زر تبديل العملة (USDT ↔ SAR) في صفحة الأصول للمستخدم"
          : "تم إيقاف زر تبديل العملة في صفحة الأصول للمستخدم"
      );
      if (onSaved) await onSaved();
    } catch (err) {
      setCurrencySwitchEnabled(!nextChecked);
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    }
  };

  const saveUser = async () => {
    setBusy(true);
    try {
      await api.put(`/admin/users/${u.user_id}`, {
        role: isSuperAdmin ? role : u.role,
        fee_verified: feeVerified,
        withdrawal_fee_enabled: feeEnabled,
        currency_switch_enabled: currencySwitchEnabled,
        preferred_currency: preferredCurrency,
        is_blocked: isBlocked,
      });
      toast.success("تم حفظ تحديثات المستخدم");
      if (onSaved) await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  const applyBalance = async (e) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!Number.isFinite(num)) {
      toast.error("أدخل مبلغاً صحيحاً");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/admin/users/${u.user_id}/balance`, {
        currency: assetCurrency.trim().toUpperCase() || "USDT",
        amount: num,
        mode: balMode,
      });
      toast.success("تم تحديث رصيد المستخدم");
      setAmount("");
      if (onSaved) await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/75" />
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-[#181A20] border border-[#2B3139] p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2B3139] pb-3">
          <div>
            <h2 className="font-heading font-bold text-lg">{u.name}</h2>
            <div className="text-xs text-[#848E9C]">{u.email}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs mono bg-[#1E2329] border border-[#2B3139] rounded-lg p-3">
          <div>
            <span className="text-[#848E9C] block font-sans">USDT</span>
            <span className="font-bold">{fmtPrice(u.balances?.USDT || 0)}</span>
          </div>
          <div>
            <span className="text-[#848E9C] block font-sans">SAR</span>
            <span className="font-bold text-[#0ECB81]">{fmtPrice(u.balances?.SAR || 0)}</span>
          </div>
          <div>
            <span className="text-[#848E9C] block font-sans">العملة الحالية</span>
            <span className="font-bold text-[#F0B90B]">{preferredCurrency}</span>
          </div>
        </div>

        <div className="space-y-3">
          {isSuperAdmin && (
            <Field label="الدور الوظيفي">
              <select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
                <option value="user">user</option>
                <option value="sub_admin">sub_admin</option>
                <option value="admin">admin</option>
              </select>
            </Field>
          )}

          <Field label="العملة الافتراضية للمستخدم">
            <select
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value)}
              className={inputCls}
            >
              <option value="USDT">USDT</option>
              <option value="SAR">SAR</option>
            </select>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
            <label className="flex items-center justify-between p-2.5 rounded bg-[#1E2329] border border-[#2B3139] cursor-pointer">
              <span>تفعيل التحقق (fee_verified)</span>
              <input
                type="checkbox"
                checked={feeVerified}
                onChange={(e) => setFeeVerified(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between p-2.5 rounded bg-[#1E2329] border border-[#2B3139] cursor-pointer">
              <span>إلزام رسوم السحب</span>
              <input
                type="checkbox"
                checked={feeEnabled}
                onChange={(e) => setFeeEnabled(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between p-2.5 rounded bg-[#1E2329] border border-[#2B3139] cursor-pointer">
              <span>حظر الحساب</span>
              <input
                type="checkbox"
                checked={isBlocked}
                onChange={(e) => setIsBlocked(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between p-2.5 rounded bg-[#1E2329] border border-[#F0B90B]/40 cursor-pointer">
              <span className="font-bold text-[#F0B90B]">تفعيل زر تبديل العملة في الأصول</span>
              <input
                type="checkbox"
                checked={currencySwitchEnabled}
                onChange={(e) => handleCurrencySwitchToggle(e.target.checked)}
              />
            </label>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={saveUser}
            className="w-full py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-xs disabled:opacity-60"
          >
            {busy ? "جارٍ الحفظ…" : "حفظ إعدادات الحساب"}
          </button>
        </div>

        <form
          onSubmit={applyBalance}
          className="pt-4 border-t border-[#2B3139] space-y-3"
        >
          <div className="text-xs font-bold text-[#F0B90B] flex items-center gap-1.5">
            <PlusCircle size={14} /> تعديل رصيد المحفظة
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="العملة">
              <input
                value={assetCurrency}
                onChange={(e) => setAssetCurrency(e.target.value.toUpperCase())}
                className={`${inputCls} mono`}
              />
            </Field>
            <Field label="الطريقة">
              <select
                value={balMode}
                onChange={(e) => setBalMode(e.target.value)}
                className={inputCls}
              >
                <option value="set">تعيين مباشر</option>
                <option value="add">إضافة / خصم</option>
              </select>
            </Field>
            <Field label="المبلغ">
              <input
                type="number"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className={`${inputCls} mono`}
              />
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 py-2.5 rounded-md bg-[#0ECB81] hover:opacity-95 text-[#181A20] font-bold text-xs disabled:opacity-60"
            >
              تطبيق الرصيد
            </button>
            <button
              type="button"
              onClick={() => {
                setBalMode("set");
                setAmount("0");
              }}
              className="px-3 py-2.5 rounded-md bg-[#1E2329] border border-[#2B3139] text-xs text-[#B7BDC6] flex items-center gap-1"
            >
              <RotateCcw size={13} /> تصفير
            </button>
            <button
              type="button"
              onClick={onSaved}
              className="p-2.5 rounded-md bg-[#1E2329] border border-[#2B3139] text-[#848E9C] hover:text-white"
              title="تحديث بيانات المستخدم"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
