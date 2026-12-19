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
  Sun,
  Moon,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { fmtPrice } from "../context/CryptoContext";
import { useThemeMode } from "../components/Layout";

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
  "w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)] transition-colors";

export default function Admin() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { isDark, toggleTheme } = useThemeMode();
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
      <div className="px-5 py-5 border-b border-[var(--ax-border)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-heading font-extrabold text-[#1E2329] shadow-md"
            style={{
              background: isSarMode
                ? "linear-gradient(135deg,#03A66D,#059669)"
                : "linear-gradient(135deg,#F0B90B,#D4A006)",
            }}
          >
            A
          </div>
          <div>
            <div className="font-heading font-extrabold text-base">
              Aura<span className={isSarMode ? "text-green" : "text-[var(--ax-amber)]"}>X</span>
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
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              tab === t.id
                ? isSarMode
                  ? "bg-[var(--ax-s3)] text-green border border-[var(--ax-green)]/30"
                  : "bg-[var(--ax-s3)] text-[var(--ax-amber)] border border-[var(--ax-amber)]/30"
                : "text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
            }`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </nav>

      <div className="p-2.5 border-t border-[var(--ax-border)] space-y-1">
        <button
          type="button"
          onClick={toggleTheme}
          data-testid="admin-theme-toggle"
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm text-[var(--ax-amber)] hover:bg-[var(--ax-s2)]"
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
          <span>{isDark ? "الوضع النهاري" : "الوضع الليلي"}</span>
        </button>
        <button
          type="button"
          onClick={() => loadAll(sel?.user_id || null)}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm text-[var(--ax-amber)] hover:bg-[var(--ax-s2)]"
        >
          <RefreshCw size={16} /> تحديث البيانات
        </button>
        <button
          type="button"
          onClick={() => {
            logout();
            nav("/login");
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm text-red hover:bg-[var(--ax-s2)]"
        >
          <LogOut size={16} /> تسجيل الخروج
        </button>
      </div>
    </>
  );

  return (
    <div dir="rtl" className="min-h-screen flex flex-col lg:flex-row bg-[var(--ax-bg)] text-[var(--ax-text)]">
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[var(--ax-s1)] border-b border-[var(--ax-border)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            data-testid="admin-drawer-open"
            className="p-2 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)]"
          >
            <Menu size={18} />
          </button>
          <span className="font-heading font-extrabold text-base">
            Aura<span className={isSarMode ? "text-green" : "text-[var(--ax-amber)]"}>X</span>{" "}
            <span className="text-xs text-[var(--ax-text3)] font-normal">
              ({isSarMode ? "SAR" : "USDT"})
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAdminMode((m) => (m === "crypto" ? "sar" : "crypto"))}
          data-testid="admin-mode-toggle-mobile"
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
            isSarMode
              ? "bg-green/15 text-green border-green/40"
              : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] border-[var(--ax-amber)]/40"
          }`}
        >
          <ArrowLeftRight size={13} />
          {isSarMode ? "SAR → USDT" : "USDT → SAR"}
        </button>
      </div>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          onClick={() => setDrawerOpen(false)}
        >
          <div className="fixed inset-0 bg-black/70" />
          <aside
            className="relative w-72 max-w-[82vw] bg-[var(--ax-s1)] border-l border-[var(--ax-border)] flex flex-col z-10"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <aside className="hidden lg:flex w-64 shrink-0 bg-[var(--ax-s1)] border-l border-[var(--ax-border)] flex-col">
        {renderSidebarContent()}
      </aside>

      <main className="flex-1 p-4 lg:p-8 overflow-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-heading text-xl lg:text-2xl font-extrabold">
              {isSuperAdmin ? "لوحة تحكم الإدارة الرئيسية" : "لوحة تحكم الأدمن الفرعي"}
            </h1>
            <p className="text-xs text-[var(--ax-text3)] mt-0.5">
              الوضع الحالي:{" "}
              <strong className={isSarMode ? "text-green" : "text-[var(--ax-amber)]"}>
                {isSarMode ? "إدارة الريال السعودي (SAR)" : "إدارة العملات الرقمية (USDT)"}
              </strong>
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)] hover:bg-[var(--ax-s2)]"
              title={isDark ? "الوضع النهاري" : "الوضع الليلي"}
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              onClick={() => setAdminMode((m) => (m === "crypto" ? "sar" : "crypto"))}
              data-testid="admin-mode-toggle"
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 border transition-all ${
                isSarMode
                  ? "bg-green/15 text-green border-green/40 hover:bg-green/25"
                  : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] border-[var(--ax-amber)]/40 hover:bg-[var(--ax-amber)]/25"
              }`}
            >
              <ArrowLeftRight size={15} />
              {isSarMode ? "التبديل إلى إدارة USDT" : "التبديل إلى إدارة SAR"}
            </button>
          </div>
        </div>

        {!isSuperAdmin && activeRefCode && (
          <div className="panel p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs space-y-1">
              <div className="text-[var(--ax-text3)]">كود الإحالة الخاص بك</div>
              <div className="mono font-bold text-sm text-[var(--ax-amber)]">{activeRefCode}</div>
              <div className="mono text-[11px] text-[var(--ax-text3)] break-all">
                {`${window.location.origin}/register?ref=${encodeURIComponent(activeRefCode)}`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyReferralLink(activeRefCode)}
              className="px-3.5 py-2 rounded-xl btn-gold text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto shrink-0"
            >
              <Copy size={14} /> نسخ رابط الإحالة
            </button>
          </div>
        )}

        {tab === "overview" && stats && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 fade-up">
              {[
                ["إجمالي المستخدمين", stats.users_count, "text-[var(--ax-amber)]"],
                [
                  isSarMode ? "إجمالي أرصدة SAR" : "إجمالي أرصدة USDT",
                  isSarMode
                    ? `${fmtPrice(totalSarBalanceAllUsers)} SAR`
                    : `${fmtPrice(stats.total_usdt_balance)} USDT`,
                  isSarMode ? "text-green" : "text-green",
                ],
                ["الطلبات المعلقة", stats.pending_fee_submissions, "text-[var(--ax-amber)]"],
                ["الطلبات المؤكدة", stats.verified_fee_submissions, "text-green"],
              ].map(([l, v, c]) => (
                <div key={l} className="panel p-5">
                  <div className="text-xs text-[var(--ax-text3)]">{l}</div>
                  <div className={`font-heading text-2xl lg:text-3xl font-extrabold mono mt-1 ${c}`}>
                    {v}
                  </div>
                </div>
              ))}
            </div>

            {isSarMode && (
              <div className="panel p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--ax-text2)] font-semibold flex items-center gap-1.5">
                  <Landmark size={15} className="text-green" />
                  سعر صرف الريال السعودي المعتمد حالياً في المنصة:
                </span>
                <span className="mono font-bold text-green text-sm">1 USDT = {sarRate} SAR</span>
              </div>
            )}
          </div>
        )}

        {tab === "my_wallets" && isSubAdminUser && !isSarMode && (
          <SubAdminWalletsPanel user={user} stats={stats} onSaved={() => loadAll()} />
        )}

        {tab === "my_sar_bank" && isSubAdminUser && isSarMode && (
          <SubAdminSarBankPanel
            user={user}
            stats={stats}
            banksList={banksList}
            onSaved={() => loadAll()}
          />
        )}

        {tab === "users" && (
          <div className="fade-up">
            <div className="relative mb-4 max-w-md">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ابحث بالاسم أو البريد أو كود الإحالة…"
                className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[var(--ax-amber)]"
              />
            </div>

            <div className="panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[var(--ax-text3)] text-xs border-b border-[var(--ax-border)]">
                      <th className="text-right font-medium px-4 py-3">المستخدم</th>
                      <th className="text-right font-medium px-4 py-3">العملة</th>
                      <th className="text-right font-medium px-4 py-3">الإحالة</th>
                      <th className="text-left font-medium px-4 py-3">USDT</th>
                      <th className="text-left font-medium px-4 py-3">SAR</th>
                      <th className="text-right font-medium px-4 py-3">التحقق</th>
                      <th className="text-right font-medium px-4 py-3">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((u) => {
                      const uPref = (u.preferred_currency || "USDT").toUpperCase();
                      return (
                        <tr
                          key={u.user_id}
                          onClick={() => setSel(u)}
                          data-testid={`user-row-${u.email}`}
                          className="border-b border-[var(--ax-border)] hover:bg-[var(--ax-s2)] cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold">{u.name || "—"}</div>
                            <div className="text-xs text-[var(--ax-text3)]">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-[11px] px-2 py-0.5 rounded mono font-bold ${
                                uPref === "SAR"
                                  ? "bg-green/15 text-green"
                                  : "bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                              }`}
                            >
                              {uPref}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs mono text-[var(--ax-text2)]">
                            <div>كوده: {u.referral_code || "—"}</div>
                            <div className="text-[var(--ax-text3)]">
                              أحاله: {u.referred_by_code || "—"}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-left mono">
                            {fmtPrice(u.balances?.USDT || 0)}
                          </td>
                          <td className="px-4 py-3 text-left mono text-green">
                            {fmtPrice(u.balances?.SAR || 0)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-xs px-2 py-0.5 rounded ${
                                u.fee_verified
                                  ? "bg-green/15 text-green"
                                  : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)]"
                              }`}
                            >
                              {u.fee_verified ? "مؤكّد" : "غير مؤكّد"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-xs px-2 py-0.5 rounded ${
                                u.is_banned ? "bg-red/15 text-red" : "bg-green/15 text-green"
                              }`}
                            >
                              {u.is_banned ? "محظور" : "نشط"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && isSuperAdmin && settings && (
          <SettingsPanel
            settings={settings}
            banksList={banksList}
            isSarMode={isSarMode}
            onSaved={() => loadAll()}
          />
        )}

        {tab === "fees" && (
          <FeesPanel
            fees={fees}
            isSuperAdmin={isSuperAdmin}
            isSarMode={isSarMode}
            onDone={() => loadAll()}
          />
        )}

        {tab === "broadcast" && isSuperAdmin && <BroadcastPanel />}

        {tab === "logs" && isSuperAdmin && <LogsPanel logs={logs} />}
      </main>

      {sel && (
        <UserModal
          u={sel}
          isSuperAdmin={isSuperAdmin}
          isSarMode={isSarMode}
          banksList={banksList}
          onClose={() => setSel(null)}
          onSaved={async () => {
            await loadAll(sel.user_id);
          }}
        />
      )}
    </div>
  );
}

function SubAdminWalletsPanel({ user, stats, onSaved }) {
  const networks = stats?.networks || DEFAULT_NETWORKS;
  const [wallets, setWallets] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const initial = {};
    const existing = user?.wallet_addresses || stats?.wallet_addresses || {};
    networks.forEach((n) => {
      initial[n.id] = existing[n.id] || "";
    });
    setWallets(initial);
  }, [user, stats, networks]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/sub-admin/wallet-addresses", { wallet_addresses: wallets });
      toast.success("تم حفظ عناوين محافظ الإيداع والرسوم الخاصة بإحالتك");
      await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="panel p-6 max-w-2xl space-y-4 fade-up">
      <div>
        <h2 className="font-heading font-bold text-lg">عناوين محافظ الإيداع والرسوم لإحالتك (USDT)</h2>
        <p className="text-xs text-[var(--ax-text3)] mt-1">
          أي مستخدم يسجل عبر كود إحالتك سيظهر له هذه العناوين في الإيداع ورسوم التحقق.
        </p>
      </div>

      {networks.map((n) => (
        <Field key={n.id} label={`${n.name} (${n.id})`}>
          <input
            value={wallets[n.id] || ""}
            onChange={(e) => setWallets((prev) => ({ ...prev, [n.id]: e.target.value }))}
            placeholder={`أدخل عنوان ${n.id}`}
            className={`${inputCls} mono`}
          />
        </Field>
      ))}

      <button
        type="submit"
        disabled={busy}
        className="px-6 py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ العناوين"}
      </button>
    </form>
  );
}

function SubAdminSarBankPanel({ user, stats, banksList, onSaved }) {
  const existingBank = user?.sar_bank_account || stats?.sar_bank_account || {};
  const [bankId, setBankId] = useState(existingBank.bank_id || banksList[0]?.id || "ALRAJHI");
  const [bankName, setBankName] = useState(existingBank.bank_name || banksList[0]?.name || "");
  const [accountName, setAccountName] = useState(existingBank.account_name || "");
  const [accountNumber, setAccountNumber] = useState(existingBank.account_number || "");
  const [iban, setIban] = useState(existingBank.iban || "");
  const [purpose, setPurpose] = useState(existingBank.purpose || "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const b = user?.sar_bank_account || stats?.sar_bank_account || {};
    setBankId(b.bank_id || banksList[0]?.id || "ALRAJHI");
    setBankName(b.bank_name || banksList[0]?.name || "");
    setAccountName(b.account_name || "");
    setAccountNumber(b.account_number || "");
    setIban(b.iban || "");
    setPurpose(b.purpose || "");
  }, [user, stats, banksList]);

  const handleBankChange = (nextId) => {
    setBankId(nextId);
    const found = banksList.find((item) => item.id === nextId);
    if (found) setBankName(found.name);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/sub-admin/sar-bank-account", {
        sar_bank_account: {
          bank_id: bankId,
          bank_name: bankName,
          account_name: accountName,
          account_number: accountNumber,
          iban,
          purpose,
        },
      });
      toast.success("تم حفظ بيانات الحساب البنكي السعودي الخاص بإحالتك");
      await onSaved();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="panel p-6 max-w-2xl space-y-4 fade-up">
      <div>
        <h2 className="font-heading font-bold text-lg flex items-center gap-2 text-green">
          <Landmark size={18} /> بيانات الحساب البنكي السعودي لإحالتك (SAR)
        </h2>
        <p className="text-xs text-[var(--ax-text3)] mt-1">
          يظهر هذا الحساب للمستخدمين التابعين لإحالتك عند اختيار الريال السعودي (SAR).
        </p>
      </div>

      <Field label="البنك السعودي المعتمد">
        <select
          value={bankId}
          onChange={(e) => handleBankChange(e.target.value)}
          className={inputCls}
        >
          {banksList.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="اسم البنك الظاهر">
        <input
          value={bankName}
          onChange={(e) => setBankName(e.target.value)}
          className={inputCls}
        />
      </Field>

      <Field label="اسم المستفيد الثلاثي">
        <input
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="مثال: أصيل عثمان"
          className={inputCls}
        />
      </Field>

      <Field label="رقم الحساب البنكي">
        <input
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value)}
          placeholder="أدخل رقم الحساب"
          className={`${inputCls} mono`}
        />
      </Field>

      <Field label="رقم الآيبان (IBAN)">
        <input
          value={iban}
          onChange={(e) => setIban(e.target.value)}
          placeholder="SA..."
          className={`${inputCls} mono`}
        />
      </Field>

      <Field label="غرض الحوالة / ملاحظة التحويل">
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
        className="px-6 py-2.5 rounded-xl bg-green text-white font-bold text-sm disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ بيانات البنك السعودي"}
      </button>
    </form>
  );
}

function SettingsPanel({ settings, banksList, isSarMode, onSaved }) {
  const [f, setF] = useState(settings);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setF(settings);
  }, [settings]);

  const sarBank = f.sar_bank_account || {};
  const updateSarBank = (patch) =>
    setF((prev) => ({
      ...prev,
      sar_bank_account: {
        bank_id: prev.sar_bank_account?.bank_id || banksList[0]?.id || "ALRAJHI",
        bank_name: prev.sar_bank_account?.bank_name || banksList[0]?.name || "",
        account_name: prev.sar_bank_account?.account_name || "",
        account_number: prev.sar_bank_account?.account_number || "",
        iban: prev.sar_bank_account?.iban || "",
        purpose: prev.sar_bank_account?.purpose || "",
        ...(prev.sar_bank_account || {}),
        ...patch,
      },
    }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/admin/settings", f);
      toast.success("تم حفظ الإعدادات");
      onSaved();
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="panel p-6 max-w-2xl space-y-4 fade-up">
      <h2 className="font-heading font-bold text-lg">
        {isSarMode ? "إعدادات الريال السعودي (SAR) والرسوم" : "إعدادات رسوم التحقق والمحافظ (USDT)"}
      </h2>

      <Field label="مبلغ رسوم التحقق (USDT)">
        <input
          type="number"
          step="any"
          value={f.fee_amount}
          onChange={(e) => setF({ ...f, fee_amount: parseFloat(e.target.value) })}
          className={`${inputCls} mono`}
        />
      </Field>

      <Field label="سعر صرف الدولار مقابل الريال السعودي (1 USDT = ? SAR)">
        <input
          type="number"
          step="any"
          value={f.usd_to_sar_rate ?? 3.75}
          onChange={(e) => setF({ ...f, usd_to_sar_rate: parseFloat(e.target.value) || 3.75 })}
          className={`${inputCls} mono`}
        />
      </Field>

      <Field label="رسالة رسوم التحقق">
        <textarea
          rows={3}
          value={f.fee_message}
          onChange={(e) => setF({ ...f, fee_message: e.target.value })}
          className={inputCls}
        />
      </Field>

      {!isSarMode ? (
        <>
          <div className="text-sm font-semibold pt-2">عناوين محافظ الإيداع والرسوم الافتراضية</div>
          {(f.networks || DEFAULT_NETWORKS).map((n) => (
            <Field key={n.id} label={`${n.name} (${n.id})`}>
              <input
                value={f.wallet_addresses?.[n.id] || ""}
                onChange={(e) =>
                  setF({
                    ...f,
                    wallet_addresses: { ...f.wallet_addresses, [n.id]: e.target.value },
                  })
                }
                className={`${inputCls} mono`}
              />
            </Field>
          ))}
        </>
      ) : (
        <div className="space-y-3 pt-2 border-t border-[var(--ax-border)]">
          <div className="text-sm font-bold text-green flex items-center gap-1.5">
            <Landmark size={16} /> إعدادات الحساب البنكي السعودي الافتراضي (SAR)
          </div>

          <Field label="البنك السعودي">
            <select
              value={sarBank.bank_id || banksList[0]?.id || "ALRAJHI"}
              onChange={(e) => {
                const chosen = banksList.find((b) => b.id === e.target.value);
                updateSarBank({
                  bank_id: e.target.value,
                  bank_name: chosen ? chosen.name : sarBank.bank_name,
                });
              }}
              className={inputCls}
            >
              {banksList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="اسم البنك">
            <input
              value={sarBank.bank_name || ""}
              onChange={(e) => updateSarBank({ bank_name: e.target.value })}
              className={inputCls}
            />
          </Field>

          <Field label="اسم المستفيد">
            <input
              value={sarBank.account_name || ""}
              onChange={(e) => updateSarBank({ account_name: e.target.value })}
              className={inputCls}
            />
          </Field>

          <Field label="رقم الحساب">
            <input
              value={sarBank.account_number || ""}
              onChange={(e) => updateSarBank({ account_number: e.target.value })}
              className={`${inputCls} mono`}
            />
          </Field>

          <Field label="رقم الآيبان (IBAN)">
            <input
              value={sarBank.iban || ""}
              onChange={(e) => updateSarBank({ iban: e.target.value })}
              className={`${inputCls} mono`}
            />
          </Field>

          <Field label="غرض التحويل / ملاحظة">
            <input
              value={sarBank.purpose || ""}
              onChange={(e) => updateSarBank({ purpose: e.target.value })}
              className={inputCls}
            />
          </Field>
        </div>
      )}

      <label className="flex items-center gap-2 text-sm pt-2">
        <input
          type="checkbox"
          checked={!!f.withdrawal_fee_enabled}
          onChange={(e) => setF({ ...f, withdrawal_fee_enabled: e.target.checked })}
        />{" "}
        تفعيل اشتراط رسوم التحقق قبل السحب
      </label>

      <button
        type="submit"
        disabled={busy}
        data-testid="save-settings-btn"
        className="px-6 py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
      >
        {busy ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
      </button>
    </form>
  );
}

function FeesPanel({ fees, isSuperAdmin, isSarMode, onDone }) {
  const [note, setNote] = useState("");

  const act = async (id, action) => {
    try {
      await api.post(`/admin/fee-submissions/${id}/${action}`, { admin_note: note });
      toast.success(action === "approve" ? "تم التأكيد" : "تم الرفض");
      setNote("");
      onDone();
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    }
  };

  return (
    <div className="space-y-3 fade-up">
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="ملاحظة الأدمن (اختياري)"
        className="w-full max-w-md bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
      />
      {fees.map((s) => (
        <div key={s.id} className="panel p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-semibold">
              {s.user_name || s.user_email}{" "}
              <span className="text-xs text-[var(--ax-text3)]">({s.user_email})</span>
            </div>
            <div className="text-xs mono text-[var(--ax-text2)] mt-0.5">
              الشبكة/الوسيلة: {s.network} | المبلغ: {s.amount} {s.currency || (isSarMode ? "SAR" : "USDT")} | TXID:{" "}
              <span className="text-[var(--ax-amber)]">{s.txid}</span>
            </div>
            {s.admin_note && (
              <div className="text-xs text-[var(--ax-text3)] mt-0.5">ملاحظة: {s.admin_note}</div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-xs px-2.5 py-1 rounded ${
                s.status === "verified"
                  ? "bg-green/15 text-green"
                  : s.status === "rejected"
                  ? "bg-red/15 text-red"
                  : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)]"
              }`}
            >
              {s.status === "verified" ? "مؤكّد" : s.status === "rejected" ? "مرفوض" : "معلق"}
            </span>
            {isSuperAdmin && s.status === "pending" && (
              <>
                <button
                  type="button"
                  onClick={() => act(s.id, "approve")}
                  data-testid={`approve-fee-${s.id}`}
                  className="px-3 py-1.5 rounded-lg bg-green text-white text-xs font-bold"
                >
                  تأكيد
                </button>
                <button
                  type="button"
                  onClick={() => act(s.id, "reject")}
                  data-testid={`reject-fee-${s.id}`}
                  className="px-3 py-1.5 rounded-lg bg-red text-white text-xs font-bold"
                >
                  رفض
                </button>
              </>
            )}
          </div>
        </div>
      ))}
      {!fees.length && (
        <div className="panel p-10 text-center text-[var(--ax-text3)]">لا توجد طلبات رسوم</div>
      )}
    </div>
  );
}

function BroadcastPanel() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    if (!msg.trim()) return;
    setBusy(true);
    try {
      const { data } = await api.post("/admin/broadcast", { message: msg.trim() });
      toast.success(`تم الإرسال إلى ${data.recipients} مستخدم`);
      setMsg("");
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="panel p-6 max-w-xl space-y-4 fade-up">
      <h2 className="font-heading font-bold text-lg">إرسال إشعار فوري للجميع</h2>
      <textarea
        rows={4}
        required
        value={msg}
        onChange={(e) => setMsg(e.target.value)}
        placeholder="اكتب نص الإشعار…"
        data-testid="broadcast-input"
        className={inputCls}
      />
      <button
        type="submit"
        disabled={busy}
        data-testid="broadcast-send"
        className="px-6 py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
      >
        {busy ? "جارٍ الإرسال…" : "إرسال الآن"}
      </button>
    </form>
  );
}

function LogsPanel({ logs }) {
  return (
    <div className="panel overflow-hidden fade-up">
      <div className="px-4 py-3 border-b border-[var(--ax-border)] font-heading font-bold text-sm">
        سجل عمليات الأدمن
      </div>
      <div className="divide-y divide-[var(--ax-border)]">
        {logs.map((l) => (
          <div
            key={l.id}
            className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div>
              <span className="font-bold text-[var(--ax-amber)]">{l.action}</span>
              <span className="text-[var(--ax-text3)] mx-2">—</span>
              <span className="text-[var(--ax-text2)]">{l.detail}</span>
            </div>
            <div className="mono text-[var(--ax-text3)]">
              {l.admin_email} • {new Date(l.created_at).toLocaleString("en-GB")}
            </div>
          </div>
        ))}
        {!logs.length && (
          <div className="p-10 text-center text-[var(--ax-text3)]">لا توجد سجلات بعد</div>
        )}
      </div>
    </div>
  );
}

function UserModal({ u, isSuperAdmin, isSarMode, banksList, onClose, onSaved }) {
  const [role, setRole] = useState(u.role || "user");
  const [feeVerified, setFeeVerified] = useState(!!u.fee_verified);
  const [currencySwitchEnabled, setCurrencySwitchEnabled] = useState(!!u.currency_switch_enabled);
  const [preferredCurrency, setPreferredCurrency] = useState(
    (u.preferred_currency || (isSarMode ? "SAR" : "USDT")).toUpperCase()
  );
  const [banned, setBanned] = useState(!!u.is_banned);
  const [banReason, setBanReason] = useState(u.ban_reason || "");
  const [customFee, setCustomFee] = useState(u.custom_fee_amount ?? "");
  const [note, setNote] = useState(u.admin_note || "");
  const [balCur, setBalCur] = useState(isSarMode ? "SAR" : "USDT");
  const [balMode, setBalMode] = useState("set");
  const [balAmt, setBalAmt] = useState("");
  const [subAdminWallets, setSubAdminWallets] = useState({});
  const [subAdminSarBank, setSubAdminSarBank] = useState({
    bank_id: banksList[0]?.id || "ALRAJHI",
    bank_name: banksList[0]?.name || "",
    account_name: "",
    account_number: "",
    iban: "",
    purpose: "",
  });
  const [busy, setBusy] = useState(false);
  const [balBusy, setBalBusy] = useState(false);

  useEffect(() => {
    setRole(u.role || "user");
    setFeeVerified(!!u.fee_verified);
    setCurrencySwitchEnabled(!!u.currency_switch_enabled);
    setPreferredCurrency((u.preferred_currency || (isSarMode ? "SAR" : "USDT")).toUpperCase());
    setBanned(!!u.is_banned);
    setBanReason(u.ban_reason || "");
    setCustomFee(u.custom_fee_amount ?? "");
    setNote(u.admin_note || "");
    setBalCur(isSarMode ? "SAR" : "USDT");

    const wMap = {};
    DEFAULT_NETWORKS.forEach((n) => {
      wMap[n.id] = u.wallet_addresses?.[n.id] || "";
    });
    setSubAdminWallets(wMap);

    const b = u.sar_bank_account || {};
    setSubAdminSarBank({
      bank_id: b.bank_id || banksList[0]?.id || "ALRAJHI",
      bank_name: b.bank_name || banksList[0]?.name || "",
      account_name: b.account_name || "",
      account_number: b.account_number || "",
      iban: b.iban || "",
      purpose: b.purpose || "",
    });
  }, [u, isSarMode, banksList]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        fee_verified: feeVerified,
        currency_switch_enabled: currencySwitchEnabled,
        preferred_currency: preferredCurrency,
        is_banned: banned,
        ban_reason: banReason,
        custom_fee_amount: customFee === "" ? null : parseFloat(customFee),
        admin_note: note,
      };
      if (isSuperAdmin) {
        payload.role = role;
        if (role === "sub_admin") {
          payload.wallet_addresses = subAdminWallets;
          payload.sar_bank_account = subAdminSarBank;
        }
      }
      await api.patch(`/admin/users/${u.user_id}`, payload);
      toast.success("تم حفظ التعديلات");
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const applyBalance = async (e) => {
    e.preventDefault();
    const amountNum = parseFloat(balAmt);
    if (Number.isNaN(amountNum)) {
      toast.error("أدخل مبلغاً صحيحاً");
      return;
    }
    setBalBusy(true);
    try {
      await api.post(`/admin/users/${u.user_id}/balance`, {
        currency: balCur,
        mode: balMode,
        amount: amountNum,
      });
      toast.success("تم تحديث الرصيد بنجاح");
      setBalAmt("");
      await onSaved();
    } catch (e) {
      toast.error(apiErr(e.response?.data?.detail));
    } finally {
      setBalBusy(false);
    }
  };

  const balanceEntries = Object.entries(u.balances || {});

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-lg p-6 max-h-[90vh] overflow-auto fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-heading font-bold text-lg">{u.name || u.email}</h3>
            <div className="text-xs text-[var(--ax-text3)]">{u.email}</div>
          </div>
          <button type="button" onClick={onClose}>
            <X />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4 text-xs">
          {balanceEntries.map(([k, v]) => (
            <div
              key={k}
              className="bg-[var(--ax-s2)] rounded-lg p-2.5 flex justify-between"
            >
              <span className="text-[var(--ax-text3)]">{k}</span>
              <span className="mono font-semibold">{fmtPrice(v)}</span>
            </div>
          ))}
        </div>

        <form
          onSubmit={applyBalance}
          className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl p-3.5 mb-4 space-y-3"
        >
          <div className="text-xs font-bold text-[var(--ax-amber)] flex items-center gap-1.5">
            <Coins size={14} /> تعديل رصيد المستخدم (USDT / SAR / عملات)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Field label="العملة">
              <select
                value={balCur}
                onChange={(e) => setBalCur(e.target.value)}
                className={`${inputCls} bg-[var(--ax-s1)]`}
              >
                <option value="USDT">USDT</option>
                <option value="SAR">SAR</option>
                <option value="BTC">BTC</option>
                <option value="ETH">ETH</option>
                <option value="BNB">BNB</option>
                <option value="SOL">SOL</option>
              </select>
            </Field>
            <Field label="الطريقة">
              <select
                value={balMode}
                onChange={(e) => setBalMode(e.target.value)}
                className={`${inputCls} bg-[var(--ax-s1)]`}
              >
                <option value="set">تعيين الرصيد (=)</option>
                <option value="add">إضافة للرصيد (+)</option>
                <option value="subtract">خصم من الرصيد (-)</option>
              </select>
            </Field>
            <Field label="المبلغ">
              <input
                type="number"
                step="any"
                required
                value={balAmt}
                onChange={(e) => setBalAmt(e.target.value)}
                placeholder="0.00"
                className={`${inputCls} bg-[var(--ax-s1)] mono`}
              />
            </Field>
          </div>
          <button
            type="submit"
            disabled={balBusy}
            className="w-full py-2 rounded-lg btn-gold text-xs font-bold disabled:opacity-60"
          >
            {balBusy ? "جارٍ تطبيق الرصيد…" : "تطبيق الرصيد"}
          </button>
        </form>

        <form onSubmit={save} className="space-y-3">
          {isSuperAdmin && (
            <Field label="الصلاحية (الدور)">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className={inputCls}
              >
                <option value="user">مستخدم عادي (user)</option>
                <option value="sub_admin">أدمن فرعي (sub_admin)</option>
                <option value="admin">أدمن رئيسي (admin)</option>
              </select>
            </Field>
          )}

          <Field label="عملة عرض المستخدم">
            <select
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value)}
              className={inputCls}
            >
              <option value="USDT">USDT (دولار)</option>
              <option value="SAR">SAR (ريال سعودي)</option>
            </select>
          </Field>

          {isSuperAdmin && role === "sub_admin" && (
            <div className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-[var(--ax-amber)] flex items-center gap-1.5">
                <UserCog size={14} /> عناوين محافظ الإيداع والرسوم الخاصة بهذا الأدمن الفرعي
              </div>
              {DEFAULT_NETWORKS.map((n) => (
                <Field key={n.id} label={`${n.name} (${n.id})`}>
                  <input
                    value={subAdminWallets[n.id] || ""}
                    onChange={(e) =>
                      setSubAdminWallets((prev) => ({ ...prev, [n.id]: e.target.value }))
                    }
                    placeholder={`عنوان ${n.id}`}
                    className={`${inputCls} bg-[var(--ax-s1)] mono text-xs`}
                  />
                </Field>
              ))}

              <div className="pt-2 border-t border-[var(--ax-border)] space-y-2">
                <div className="text-xs font-bold text-green flex items-center gap-1.5">
                  <Landmark size={14} /> الحساب البنكي السعودي الخاص بهذا الأدمن الفرعي (SAR)
                </div>
                <Field label="البنك السعودي">
                  <select
                    value={subAdminSarBank.bank_id}
                    onChange={(e) => {
                      const chosen = banksList.find((b) => b.id === e.target.value);
                      setSubAdminSarBank((prev) => ({
                        ...prev,
                        bank_id: e.target.value,
                        bank_name: chosen ? chosen.name : prev.bank_name,
                      }));
                    }}
                    className={`${inputCls} bg-[var(--ax-s1)] text-xs`}
                  >
                    {banksList.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="اسم المستفيد">
                  <input
                    value={subAdminSarBank.account_name}
                    onChange={(e) =>
                      setSubAdminSarBank((prev) => ({ ...prev, account_name: e.target.value }))
                    }
                    className={`${inputCls} bg-[var(--ax-s1)] text-xs`}
                  />
                </Field>
                <Field label="رقم الحساب">
                  <input
                    value={subAdminSarBank.account_number}
                    onChange={(e) =>
                      setSubAdminSarBank((prev) => ({ ...prev, account_number: e.target.value }))
                    }
                    className={`${inputCls} bg-[var(--ax-s1)] mono text-xs`}
                  />
                </Field>
                <Field label="الآيبان (IBAN)">
                  <input
                    value={subAdminSarBank.iban}
                    onChange={(e) =>
                      setSubAdminSarBank((prev) => ({ ...prev, iban: e.target.value }))
                    }
                    className={`${inputCls} bg-[var(--ax-s1)] mono text-xs`}
                  />
                </Field>
              </div>
            </div>
          )}

          <Field label="رسوم تحقق مخصصة لهذا المستخدم (اتركه فارغاً لاستخدام الافتراضي)">
            <input
              type="number"
              step="any"
              value={customFee}
              onChange={(e) => setCustomFee(e.target.value)}
              className={`${inputCls} mono`}
            />
          </Field>

          <Field label="ملاحظة داخلية">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputCls}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={feeVerified}
              onChange={(e) => setFeeVerified(e.target.checked)}
            />{" "}
            رسوم التحقق مؤكّدة
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={currencySwitchEnabled}
              onChange={(e) => setCurrencySwitchEnabled(e.target.checked)}
              data-testid="user-currency-switch-toggle"
            />{" "}
            تفعيل زر تبديل العملة (SAR ↔ USDT) في صفحة الأصول
          </label>

          <label className="flex items-center gap-2 text-sm text-red">
            <input
              type="checkbox"
              checked={banned}
              onChange={(e) => setBanned(e.target.checked)}
            />{" "}
            حظر الحساب
          </label>

          {banned && (
            <Field label="سبب الحظر">
              <input
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                className={inputCls}
              />
            </Field>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={busy}
              data-testid="save-user-btn"
              className="flex-1 py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
            >
              {busy ? "جارٍ الحفظ…" : "حفظ"}
            </button>
            {u.fee_submission && (
              <button
                type="button"
                onClick={async () => {
                  await api.post(`/admin/users/${u.user_id}/reset-fee`);
                  toast.success("تمت إعادة تعيين طلب الرسوم");
                  await onSaved();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-semibold flex items-center gap-1"
              >
                <RotateCcw size={14} /> إعادة تعيين الرسوم
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await api.post(`/admin/users/${u.user_id}/grant-bonus`, { amount: 100 });
                toast.success("تم منح 100 USDT");
                await onSaved();
              }}
              className="px-4 py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-semibold flex items-center gap-1"
            >
              <PlusCircle size={14} /> +100 USDT
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
