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

const ALL_TABS = [
  { id: "overview", label: "نظرة عامة", icon: LayoutDashboard, superOnly: false, subAdminOnly: false },
  { id: "users", label: "المستخدمون", icon: Users, superOnly: false, subAdminOnly: false },
  { id: "my_wallets", label: "عناوين إحالتي", icon: Wallet, superOnly: false, subAdminOnly: true },
  { id: "settings", label: "الإعدادات العامة", icon: Settings, superOnly: true, subAdminOnly: false },
  { id: "fees", label: "طلبات الرسوم", icon: Receipt, superOnly: false, subAdminOnly: false },
  { id: "broadcast", label: "الإشعارات", icon: Megaphone, superOnly: true, subAdminOnly: false },
  { id: "logs", label: "سجل العمليات", icon: ScrollText, superOnly: true, subAdminOnly: false },
];

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs text-[var(--ax-text3)]">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-3 py-2 text-sm outline-none focus:border-[var(--ax-cyan)]";

export default function Admin() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const isSuperAdmin = user?.role === "admin";
  const isSubAdminUser = user?.role === "sub_admin";

  const tabs = useMemo(
    () =>
      ALL_TABS.filter((t) => {
        if (t.superOnly && !isSuperAdmin) return false;
        if (t.subAdminOnly && !isSubAdminUser) return false;
        return true;
      }),
    [isSuperAdmin, isSubAdminUser]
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
        setSettings(isSuperAdmin ? (res[3]?.data || null) : (statsData?.settings || null));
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

  return (
    <div className="min-h-screen flex" dir="rtl">
      <aside className="w-60 shrink-0 border-l border-[var(--ax-border)] bg-[var(--ax-s1)] flex flex-col fixed lg:static h-full z-20">
        <div className="px-5 py-5 border-b border-[var(--ax-border)] flex items-center gap-2">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center font-heading font-extrabold text-[#041016]"
            style={{ background: "linear-gradient(135deg,#00E5FF,#00B8CC)" }}
          >
            A
          </div>
          <div>
            <div className="font-heading font-extrabold">
              Aura<span className="text-cyan">X</span>
            </div>
            <div className="text-[10px] text-[var(--ax-amber)] flex items-center gap-1">
              <ShieldCheck size={10} /> {isSuperAdmin ? "لوحة التحكم الرئيسية" : "لوحة الأدمن الفرعي"}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2 space-y-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              data-testid={`admin-tab-${t.id}`}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm ${
                tab === t.id
                  ? "bg-[var(--ax-s3)] text-cyan"
                  : "text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
              }`}
            >
              <t.icon size={16} /> {t.label}
            </button>
          ))}
        </nav>

        {activeRefCode && (
          <div className="mx-2 mb-2 p-2.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs space-y-1">
            <div className="text-[10px] text-[var(--ax-text3)]">رابط الإحالة الخاص بك</div>
            <div className="mono text-[11px] text-cyan truncate">{activeRefCode}</div>
            <button
              type="button"
              onClick={() => copyReferralLink(activeRefCode)}
              className="w-full py-1.5 px-2 rounded-lg bg-[var(--ax-s3)] hover:opacity-90 text-[11px] font-semibold flex items-center justify-center gap-1"
            >
              <Copy size={12} /> نسخ رابط الإحالة
            </button>
          </div>
        )}

        <div className="p-2 border-t border-[var(--ax-border)]">
          <button
            type="button"
            onClick={() => nav("/")}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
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
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-red hover:bg-[var(--ax-s2)]"
          >
            <LogOut size={16} /> خروج
          </button>
        </div>
      </aside>

      <main className="flex-1 lg:mr-0 mr-60 p-4 lg:p-8 overflow-auto">
        <h1 className="font-heading text-2xl font-extrabold mb-1">
          {tabs.find((t) => t.id === tab)?.label}
        </h1>
        <p className="text-xs text-[var(--ax-text3)] mb-6">
          مرحباً {user?.name} —{" "}
          {isSuperAdmin
            ? "تحكّم كامل بجميع المستخدمين والأدمنات الفرعيين في منصة AuraX"
            : "إدارة المستخدمين المسجلين عبر رابط إحالتك فقط"}
        </p>

        {tab === "overview" && stats && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ["إجمالي المستخدمين", stats.total_users],
              ["حسابات مفعّلة", stats.verified_users],
              ["طلبات رسوم معلّقة", stats.pending_fees],
              ["إجمالي الأوامر", stats.total_orders],
            ].map(([l, v]) => (
              <div key={l} className="panel p-5">
                <div className="text-sm text-[var(--ax-text3)]">{l}</div>
                <div className="font-heading text-3xl font-extrabold mono text-cyan mt-1">{v}</div>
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
            <div className="panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[var(--ax-text3)] text-xs border-b border-[var(--ax-border)]">
                      <th className="text-right font-medium px-4 py-3">المستخدم</th>
                      <th className="text-right font-medium px-4 py-3">الحالة والصلاحية</th>
                      <th className="text-right font-medium px-4 py-3">كود الإحالة</th>
                      <th className="text-left font-medium px-4 py-3">رصيد USDT</th>
                      <th className="text-center font-medium px-4 py-3">إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((u) => (
                      <tr
                        key={u.user_id}
                        className="border-b border-[var(--ax-border)] hover:bg-[var(--ax-s2)]"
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
                          {u.is_verified ? (
                            <span className="text-[10px] text-green">مفعّل</span>
                          ) : (
                            <span className="text-[10px] text-[var(--ax-amber)]">غير مفعّل</span>
                          )}
                          {u.frozen && <span className="text-[10px] text-red mr-1">مجمّد</span>}
                        </td>
                        <td className="px-4 py-3 mono text-xs text-[var(--ax-text2)]">
                          {u.referral_code || "—"}
                        </td>
                        <td className="px-4 py-3 text-left mono">
                          {fmtPrice(u.balances?.USDT || 0)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setSel(u)}
                            data-testid={`admin-edit-${u.user_id}`}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold btn-cyan"
                          >
                            إدارة
                          </button>
                        </td>
                      </tr>
                    ))}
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

        {tab === "my_wallets" && isSubAdminUser && (
          <SubAdminWalletsPanel networks={settings?.networks} refCode={activeRefCode} />
        )}

        {tab === "settings" && isSuperAdmin && settings && (
          <SettingsPanel
            settings={settings}
            onSaved={(s) => {
              setSettings(s);
              toast.success("تم حفظ الإعدادات");
            }}
          />
        )}

        {tab === "fees" && (
          <div className="panel overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[var(--ax-text3)] text-xs border-b border-[var(--ax-border)]">
                  <th className="text-right font-medium px-4 py-3">المستخدم</th>
                  <th className="text-right font-medium px-4 py-3">الشبكة</th>
                  <th className="text-right font-medium px-4 py-3">TXID</th>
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
          <div className="panel overflow-hidden">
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
          isSuperAdmin={isSuperAdmin}
          onCopyRef={copyReferralLink}
          onClose={() => setSel(null)}
          onSaved={() => loadAll(sel.user_id)}
        />
      )}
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
    <div className="panel p-5 max-w-2xl space-y-4">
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

function SettingsPanel({ settings, onSaved }) {
  const [fee, setFee] = useState(settings.verification_fee_amount ?? "");
  const [cur, setCur] = useState(settings.verification_currency || "USDT");
  const [msg, setMsg] = useState(settings.verification_message || "");
  const [wallets, setWallets] = useState({ ...(settings.wallet_addresses || {}) });
  const [autoEnabled, setAutoEnabled] = useState(!!settings.auto_verify_enabled);
  const [autoDelay, setAutoDelay] = useState(settings.auto_verify_delay ?? 20);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const parsedFee = parseFloat(fee);
    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      toast.error("أدخل مبلغ رسوم صحيحاً");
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

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="panel p-5 space-y-3">
        <div className="font-semibold text-sm">رسوم التحقق الافتراضية</div>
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
      <div className="panel p-5 space-y-3">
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
      <div className="lg:col-span-2">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          data-testid="settings-save"
          className="px-6 py-2.5 rounded-xl btn-cyan font-semibold disabled:opacity-60"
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
    <div className="panel p-5 max-w-xl space-y-3">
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

function UserDrawer({ u, settings, isSuperAdmin, onCopyRef, onClose, onSaved }) {
  const [addCur, setAddCur] = useState("USDT");
  const [addAmt, setAddAmt] = useState("");
  const [fee, setFee] = useState(u.verification_fee_amount ?? "");
  const [msg, setMsg] = useState(u.verification_message ?? "");
  const [wallets, setWallets] = useState({ ...(u.wallet_addresses || {}) });
  const [frozen, setFrozen] = useState(!!u.frozen);
  const [verified, setVerified] = useState(!!u.is_verified);
  const [withdrawalFee, setWithdrawalFee] = useState(!!u.withdrawal_fee_enabled);
  const [isSubAdmin, setIsSubAdmin] = useState(u.role === "sub_admin");
  const [busy, setBusy] = useState(false);

  const networksList = settings?.networks?.length ? settings.networks : DEFAULT_NETWORKS;

  useEffect(() => {
    setFee(u.verification_fee_amount ?? "");
    setMsg(u.verification_message ?? "");
    setWallets({ ...(u.wallet_addresses || {}) });
    setFrozen(!!u.frozen);
    setVerified(!!u.is_verified);
    setWithdrawalFee(!!u.withdrawal_fee_enabled);
    setIsSubAdmin(u.role === "sub_admin");
  }, [u]);

  const patch = async (body, note) => {
    setBusy(true);
    try {
      const { data } = await api.patch(`/admin/users/${u.user_id}`, body);
      toast.success(note || "تم الحفظ");
      await onSaved();
      return data;
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleAddBalance = async () => {
    const amt = parseFloat(addAmt);
    if (!addCur.trim() || Number.isNaN(amt) || amt <= 0) {
      toast.error("أدخل عملة ومبلغاً صحيحاً أكبر من صفر");
      return;
    }
    await patch(
      { add_balance_currency: addCur.trim().toUpperCase(), add_balance_amount: amt },
      "تم إضافة الرصيد"
    );
    setAddAmt("");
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

  const referralUrl = u.referral_code
    ? `${window.location.origin}/register?ref=${encodeURIComponent(u.referral_code)}`
    : "";

  return (
    <div className="fixed inset-0 z-40 flex" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60" />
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
                  يعمل حتى لو لم يكن الحساب مفعّلاً ويقتصر على إحالاته فقط
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const nextVal = !isSubAdmin;
                  const updated = await patch(
                    { sub_admin_enabled: nextVal },
                    nextVal ? "تم تفعيل صلاحية الأدمن الفرعي للمستخدم" : "تم إلغاء صلاحية الأدمن الفرعي"
                  );
                  if (updated) {
                    setIsSubAdmin(updated.role === "sub_admin");
                  } else {
                    setIsSubAdmin(!nextVal);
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

        <Section title="إدارة وتصفير الرصيد">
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
              className="py-2 px-3 rounded-lg btn-cyan text-sm font-semibold mb-[1px] flex items-center gap-1"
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

          <div className="text-xs text-[var(--ax-text3)] mt-2">
            الرصيد الحالي: <span className="mono">{JSON.stringify(u.balances || {})}</span>
          </div>
        </Section>

        <Section title="رسوم التحقق الخاصة بهذا المستخدم">
          <div className="mb-3 rounded-lg bg-[var(--ax-s2)] p-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold">إظهار نافذة رسوم التحقق عند السحب</div>
              <div className="text-[11px] text-[var(--ax-text3)]">
                يظهر للمستخدم عند ضغط السحب فقط إذا فعّلتها له هنا
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const nextVal = !withdrawalFee;
                const updated = await patch(
                  { withdrawal_fee_enabled: nextVal },
                  nextVal ? "تم تفعيل رسوم السحب للمستخدم" : "تم إيقاف رسوم السحب للمستخدم"
                );
                setWithdrawalFee(updated ? !!updated.withdrawal_fee_enabled : !nextVal);
              }}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                withdrawalFee ? "bg-[var(--ax-cyan)]" : "bg-[var(--ax-s3)]"
              }`}
            >
              <span
                className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${
                  withdrawalFee ? "left-0.5" : "left-[22px]"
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
          <Field label="الرسالة التوضيحية">
            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              rows={4}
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
                "تم حفظ إعدادات الرسوم"
              );
            }}
            data-testid="drawer-save-fee"
            className="mt-2 py-2 px-4 rounded-lg btn-cyan text-sm font-semibold"
          >
            حفظ الرسوم والرسالة
          </button>
        </Section>

        <Section title="عناوين الإيداع الخاصة بالمستخدم">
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
              const updated = await patch({ wallet_addresses: cleaned }, "تم حفظ العناوين");
              if (updated) {
                setWallets({ ...(updated.wallet_addresses || {}) });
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
                const updated = await patch({ frozen: nextVal }, "تم تحديث التجميد");
                setFrozen(updated ? !!updated.frozen : !nextVal);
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
                const updated = await patch({ is_verified: nextVal }, "تم تحديث التفعيل");
                setVerified(updated ? !!updated.is_verified : !nextVal);
              }}
              data-testid="drawer-verify"
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--ax-s2)]"
            >
              {verified ? "إلغاء التفعيل" : "تفعيل الحساب"}
            </button>
          </div>
        </Section>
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
