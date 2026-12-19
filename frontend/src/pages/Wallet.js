import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Repeat,
  Eye,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  Search,
  Copy,
  Check,
  X,
  ArrowRight,
  Trash2,
  Share2,
  ArrowLeftRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { useCrypto, fmtPrice } from "../context/CryptoContext";

const POPULAR_SYMBOLS = ["USDT", "BTC", "ETH", "BNB", "SOL", "TRX", "XRP", "USDC"];
const FALLBACK_NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)" },
  { id: "ERC20", name: "Ethereum (ERC20)" },
  { id: "BEP20", name: "BNB Smart Chain (BEP20)" },
  { id: "SOL", name: "Solana" },
  { id: "BTC", name: "Bitcoin" },
  { id: "POLYGON", name: "Polygon" },
];

function AssetsCurrencyToggle({ user, onCurrencyChanged }) {
  const [busy, setBusy] = useState(false);

  if (!user?.currency_switch_enabled) {
    return null;
  }

  const currentCurrency = (user?.preferred_currency || "USDT").toUpperCase();
  const nextCurrency = currentCurrency === "SAR" ? "USDT" : "SAR";

  const handleToggle = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/wallet/switch-currency", { currency: nextCurrency });
      toast.success(`تم تبديل عرض المنصة والأسعار والعقود إلى ${data.preferred_currency}`);
      if (typeof onCurrencyChanged === "function") {
        onCurrencyChanged(data);
      }
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleToggle}
      data-testid="assets-currency-switch-btn"
      className="px-4 py-2 rounded-md text-xs sm:text-sm font-bold bg-[#0ECB81] text-[#181A20] hover:opacity-95 flex items-center gap-2 shadow-sm disabled:opacity-60"
    >
      <ArrowLeftRight size={15} />
      {busy ? "جارٍ التبديل…" : `تبديل (${currentCurrency} → ${nextCurrency})`}
    </button>
  );
}

export default function Wallet() {
  const { user, refresh, applyCurrencySwitch } = useAuth();
  const { markets = [], preferredCurrency, sarRate, isSar, fmtVal } = useCrypto();

  const [data, setData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [hideZero, setHideZero] = useState(false);
  const [loading, setLoading] = useState(false);

  const [depositStep, setDepositStep] = useState(null);
  const [depositCfg, setDepositCfg] = useState(null);
  const [coinSearch, setCoinSearch] = useState("");
  const [recentCoins, setRecentCoins] = useState(["USDT", "BTC", "BNB", "ETH"]);
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [selectedNetwork, setSelectedNetwork] = useState("");
  const [copiedAddr, setCopiedAddr] = useState(false);

  const [withdrawStep, setWithdrawStep] = useState(null);
  const [withdrawSearch, setWithdrawSearch] = useState("");
  const [withdrawRecent, setWithdrawRecent] = useState(["USDT", "BTC", "BNB", "ETH"]);
  const [withdrawCoin, setWithdrawCoin] = useState(null);
  const [withdrawNet, setWithdrawNet] = useState("TRC20");
  const [withdrawAddr, setWithdrawAddr] = useState("");
  const [withdrawAmt, setWithdrawAmt] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const [feeCfg, setFeeCfg] = useState(null);
  const [feeNet, setFeeNet] = useState("TRC20");
  const [feeTxid, setFeeTxid] = useState("");
  const [feeBusy, setFeeBusy] = useState(false);
  const [copiedFeeAddr, setCopiedFeeAddr] = useState(false);

  const load = useCallback(
    async (showToast = false) => {
      setLoading(true);
      try {
        if (typeof refresh === "function") {
          await refresh();
        }
        const [w, o] = await Promise.all([api.get("/wallet"), api.get("/orders")]);
        setData(w.data);
        setOrders(Array.isArray(o.data) ? o.data : []);
        if (showToast) {
          toast.success("تم تحديث رصيد المحفظة");
        }
      } catch (err) {
        const msg = apiErr(err?.response?.data?.detail || err?.message);
        if (showToast) {
          toast.error(msg || "تعذر جلب بيانات المحفظة");
        }
        const rawBalances = user?.balances || {};
        const entries = Object.entries(rawBalances);
        if (entries.length) {
          const fallbackAssets = entries.map(([currency, amount]) => {
            const num = Number(amount) || 0;
            return {
              currency: currency.toUpperCase(),
              amount: num,
              value_usdt: currency.toUpperCase() === "USDT" ? num : 0,
            };
          });
          const totalUsdt = fallbackAssets.reduce((sum, a) => sum + Number(a.value_usdt || 0), 0);
          setData({ total_usdt: totalUsdt, assets: fallbackAssets });
        }
      } finally {
        setLoading(false);
      }
    },
    [refresh, user?.balances]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const handleCurrencyChanged = useCallback(
    async (switchData) => {
      applyCurrencySwitch(switchData);
      if (typeof refresh === "function") {
        await refresh();
      }
    },
    [applyCurrencySwitch, refresh]
  );

  const referralLink = useMemo(() => {
    if (!user?.referral_code) return "";
    return `${window.location.origin}/register?ref=${encodeURIComponent(user.referral_code)}`;
  }, [user?.referral_code]);

  const handleCopyReferral = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      toast.success("تم نسخ رابط الإحالة الخاص بك");
    } catch {
      toast.info(referralLink);
    }
  };

  const rawAssets = useMemo(() => {
    if (data?.assets?.length) return data.assets;
    if (user?.balances && typeof user.balances === "object") {
      return Object.entries(user.balances).map(([currency, amount]) => ({
        currency: currency.toUpperCase(),
        amount: Number(amount) || 0,
        value_usdt: currency.toUpperCase() === "USDT" ? Number(amount) || 0 : 0,
      }));
    }
    return [];
  }, [data?.assets, user?.balances]);

  const totalUsdt = useMemo(() => {
    if (data && typeof data.total_usdt === "number") return data.total_usdt;
    return rawAssets.reduce((sum, a) => sum + Number(a.value_usdt || 0), 0);
  }, [data, rawAssets]);

  const assets = useMemo(
    () => rawAssets.filter((a) => !hideZero || Number(a.amount) > 0),
    [rawAssets, hideZero]
  );

  const priceBySymbol = useMemo(() => {
    const map = { USDT: 1 };
    (markets || []).forEach((m) => {
      if (m.symbol) {
        const p = Number(m.live_price ?? m.current_price ?? m.price ?? 0);
        map[m.symbol.toUpperCase()] = Number.isFinite(p) ? p : 0;
      }
    });
    return map;
  }, [markets]);

  const balanceBySymbol = useMemo(() => {
    const map = {};
    rawAssets.forEach((a) => {
      map[a.currency.toUpperCase()] = Number(a.amount || 0);
    });
    return map;
  }, [rawAssets]);

  const availableCoins = useMemo(() => {
    const base = [
      {
        id: "tether",
        symbol: "USDT",
        name: "Tether",
        image: "https://assets.coingecko.com/coins/images/325/large/Tether.png",
      },
      ...(markets || []).map((m) => ({
        id: m.id,
        symbol: (m.symbol || "").toUpperCase(),
        name: m.name || (m.symbol || "").toUpperCase(),
        image: m.image || "",
      })),
    ];
    const seen = new Set();
    return base
      .filter((c) => {
        if (!c.symbol || seen.has(c.symbol)) return false;
        seen.add(c.symbol);
        return true;
      })
      .map((c) => {
        const bal = Number(balanceBySymbol[c.symbol] || 0);
        const unitPrice = Number(priceBySymbol[c.symbol] || (c.symbol === "USDT" ? 1 : 0));
        return {
          ...c,
          balance: bal,
          usdValue: bal * unitPrice,
        };
      });
  }, [markets, balanceBySymbol, priceBySymbol]);

  const filteredCoins = useMemo(() => {
    const q = coinSearch.trim().toLowerCase();
    if (!q) return availableCoins;
    return availableCoins.filter(
      (c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [availableCoins, coinSearch]);

  const filteredWithdrawCoins = useMemo(() => {
    const q = withdrawSearch.trim().toLowerCase();
    if (!q) return availableCoins;
    return availableCoins.filter(
      (c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [availableCoins, withdrawSearch]);

  const networksList = useMemo(() => {
    const nets = depositCfg?.networks || feeCfg?.networks;
    return Array.isArray(nets) && nets.length ? nets : FALLBACK_NETWORKS;
  }, [depositCfg, feeCfg]);

  const resolvedAddress = useMemo(() => {
    if (!selectedNetwork) return "";
    const userW = depositCfg?.user_wallet_addresses || user?.wallet_addresses || {};
    const mergedW = depositCfg?.wallet_addresses || {};
    return userW[selectedNetwork] || mergedW[selectedNetwork] || "";
  }, [selectedNetwork, depositCfg, user?.wallet_addresses]);

  const feeWalletAddress = useMemo(() => {
    const wMap = feeCfg?.wallet_addresses || {};
    return wMap[feeNet] || "";
  }, [feeCfg, feeNet]);

  const openDepositPicker = async () => {
    setCoinSearch("");
    setSelectedCoin(null);
    setSelectedNetwork("");
    setCopiedAddr(false);
    setDepositStep("coin");
    try {
      const res = await api.get("/wallet/deposit-config");
      setDepositCfg(res.data);
    } catch {
      setDepositCfg(null);
    }
  };

  const handleSelectCoin = (coin) => {
    setSelectedCoin(coin);
    setRecentCoins((prev) => [coin.symbol, ...prev.filter((s) => s !== coin.symbol)].slice(0, 6));
    const defaultNet = networksList[0]?.id || "TRC20";
    setSelectedNetwork(defaultNet);
    setCopiedAddr(false);
    setDepositStep("network");
  };

  const handleCopyAddress = async () => {
    if (!resolvedAddress) return;
    try {
      await navigator.clipboard.writeText(resolvedAddress);
      setCopiedAddr(true);
      toast.success("تم نسخ عنوان الإيداع");
      setTimeout(() => setCopiedAddr(false), 2000);
    } catch {
      toast.error("تعذر نسخ العنوان");
    }
  };

  const openWithdrawFeeModal = async () => {
    try {
      const res = await api.get("/verification/config");
      setFeeCfg(res.data);
      const firstNet = res.data?.networks?.[0]?.id || "TRC20";
      setFeeNet(firstNet);
    } catch {
      setFeeCfg(null);
    }
    setFeeTxid("");
    setCopiedFeeAddr(false);
    setWithdrawStep("fee");
  };

  const handleWithdrawClick = () => {
    setWithdrawSearch("");
    setWithdrawCoin(null);
    setWithdrawNet(networksList[0]?.id || "TRC20");
    setWithdrawAddr("");
    setWithdrawAmt("");
    setWithdrawStep("coin");
  };

  const handleSelectWithdrawCoin = (coin) => {
    setWithdrawCoin(coin);
    setWithdrawRecent((prev) => [coin.symbol, ...prev.filter((s) => s !== coin.symbol)].slice(0, 6));
    setWithdrawNet(networksList[0]?.id || "TRC20");
    setWithdrawAddr("");
    setWithdrawAmt("");
    setWithdrawStep("form");
  };

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    const cur = withdrawCoin?.symbol || "USDT";
    const amt = parseFloat(withdrawAmt);
    if (!withdrawAddr.trim() || Number.isNaN(amt) || amt <= 0) {
      toast.error("أدخل عنوان السحب ومبلغاً صحيحاً");
      return;
    }

    if (user?.withdrawal_fee_enabled && !user?.fee_verified) {
      await openWithdrawFeeModal();
      return;
    }

    setWithdrawBusy(true);
    try {
      await api.post("/withdraw", {
        currency: cur,
        network: withdrawNet,
        address: withdrawAddr.trim(),
        amount: amt,
      });
      toast.success("تم إرسال طلب السحب بنجاح");
      setWithdrawStep(null);
      await load(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (err?.response?.status === 402 || detail?.code === "WITHDRAWAL_FEE_REQUIRED") {
        await openWithdrawFeeModal();
        return;
      }
      toast.error(apiErr(detail || err?.message));
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleCopyFeeAddr = async () => {
    if (!feeWalletAddress) return;
    try {
      await navigator.clipboard.writeText(feeWalletAddress);
      setCopiedFeeAddr(true);
      toast.success("تم نسخ عنوان دفع الرسوم");
      setTimeout(() => setCopiedFeeAddr(false), 2000);
    } catch {
      toast.error("تعذر نسخ العنوان");
    }
  };

  const handleSubmitWithdrawFee = async (e) => {
    e.preventDefault();
    if (!feeTxid.trim()) {
      toast.error("أدخل رقم عملية التحويل (TXID)");
      return;
    }
    setFeeBusy(true);
    try {
      await api.post("/verification/submit", {
        network: feeNet,
        txid: feeTxid.trim(),
      });
      toast.success("تم إرسال طلب رسوم التحقق بنجاح");
      setWithdrawStep(null);
      await load(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setFeeBusy(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-8" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="font-heading text-2xl lg:text-3xl font-extrabold text-[#EAECEF]">
          الأصول والمحفظة
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <AssetsCurrencyToggle user={user} onCurrencyChanged={handleCurrencyChanged} />
          <button
            type="button"
            onClick={() => load(true)}
            disabled={loading}
            data-testid="wallet-refresh-btn"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-xs font-semibold text-[#F0B90B] disabled:opacity-60"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            {loading ? "جارٍ التحديث…" : "تحديث الرصيد"}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <div className="rounded-lg bg-[#181A20] border border-[#2B3139] p-6 lg:col-span-2 relative overflow-hidden">
          <div
            className="absolute -top-10 -left-10 w-44 h-44 rounded-full pointer-events-none"
            style={{ background: "radial-gradient(circle,rgba(240,185,11,0.12),transparent 70%)" }}
          />
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm text-[#848E9C]">إجمالي قيمة الأصول</div>
            <span className="text-[11px] px-2.5 py-0.5 rounded bg-[#1E2329] border border-[#2B3139] mono text-[#F0B90B] font-bold">
              العملة: {preferredCurrency} {isSar ? `(1 USDT = ${sarRate} SAR)` : ""}
            </span>
          </div>
          <div className="font-heading text-4xl font-extrabold mono mt-1 text-[#EAECEF]">
            {fmtVal(totalUsdt)}
          </div>
          <div className="text-[#848E9C] text-sm mono mt-1">
            {isSar ? `≈ $${fmtPrice(totalUsdt)} USDT` : `≈ ${fmtPrice(totalUsdt)} USDT`}
          </div>
          <div className="flex flex-wrap gap-2 mt-6">
            <button
              type="button"
              onClick={openDepositPicker}
              data-testid="wallet-deposit-btn"
              className="flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] text-sm font-bold"
            >
              <ArrowDownToLine size={16} /> إيداع
            </button>
            <button
              type="button"
              onClick={handleWithdrawClick}
              data-testid="wallet-withdraw-btn"
              className="flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-[#EAECEF] text-sm font-semibold"
            >
              <ArrowUpFromLine size={16} /> سحب
            </button>
            <Link
              to="/spot"
              className="flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-[#EAECEF] text-sm font-semibold"
            >
              <Repeat size={16} /> تحويل
            </Link>
          </div>
        </div>

        <div
          className="rounded-lg bg-[#181A20] border border-[#2B3139] p-6 flex flex-col justify-center gap-3"
          style={{ background: "linear-gradient(135deg,rgba(240,185,11,0.07),#181A20)" }}
        >
          <ShieldCheck className="text-[#F0B90B]" />
          <div className="font-heading font-bold text-[#EAECEF]">تفعيل السحب الكامل</div>
          <p className="text-sm text-[#B7BDC6]">أكمل رسوم التحقق لتفعيل عمليات السحب على حسابك.</p>
          <Link
            to="/verification-fees"
            data-testid="wallet-verify-link"
            className="text-[#F0B90B] hover:underline text-sm font-semibold"
          >
            اذهب إلى رسوم التحقق ←
          </Link>

          {referralLink && (
            <div className="pt-3 mt-1 border-t border-[#2B3139] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#848E9C] flex items-center gap-1">
                  <Share2 size={13} className="text-[#F0B90B]" /> رابط إحالتك
                </span>
                <button
                  type="button"
                  onClick={handleCopyReferral}
                  className="text-[#F0B90B] font-semibold flex items-center gap-1"
                >
                  <Copy size={12} /> نسخ
                </button>
              </div>
              <div className="mono text-[11px] text-[#B7BDC6] break-all bg-[#1E2329] border border-[#2B3139] rounded p-2">
                {referralLink}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] overflow-hidden mb-6">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2B3139]">
          <div className="font-semibold text-sm text-[#EAECEF]">أصولي</div>
          <button
            type="button"
            onClick={() => setHideZero((v) => !v)}
            data-testid="toggle-zero"
            className="flex items-center gap-1.5 text-xs text-[#848E9C] hover:text-[#EAECEF]"
          >
            {hideZero ? <EyeOff size={14} /> : <Eye size={14} />} إخفاء الأرصدة الصفرية
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[#848E9C] text-xs border-b border-[#2B3139] bg-[#1E2329]/50">
                <th className="text-right font-medium px-4 py-2.5">العملة</th>
                <th className="text-left font-medium px-4 py-2.5">الرصيد</th>
                <th className="text-left font-medium px-4 py-2.5">القيمة ({preferredCurrency})</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((a) => (
                <tr
                  key={a.currency}
                  className="border-b border-[#2B3139] hover:bg-[#1E2329]/60"
                  data-testid={`asset-${a.currency}`}
                >
                  <td className="px-4 py-3 font-heading font-semibold text-[#EAECEF]">
                    {a.currency}
                  </td>
                  <td className="px-4 py-3 text-left mono text-[#EAECEF]">{a.amount}</td>
                  <td className="px-4 py-3 text-left mono text-[#B7BDC6]">
                    <div>{fmtVal(a.value_usdt)}</div>
                    {isSar && (
                      <div className="text-[11px] text-[#848E9C]">
                        ${fmtPrice(a.value_usdt)} USDT
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!assets.length && (
                <tr>
                  <td colSpan="3" className="text-center py-8 text-[#848E9C]">
                    لا توجد أصول بعد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#2B3139] font-semibold text-sm text-[#EAECEF]">
          سجل الأوامر
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[#848E9C] text-xs border-b border-[#2B3139] bg-[#1E2329]/50">
                <th className="text-right font-medium px-4 py-2.5">الزوج</th>
                <th className="text-right font-medium px-4 py-2.5">النوع</th>
                <th className="text-right font-medium px-4 py-2.5">الجهة</th>
                <th className="text-left font-medium px-4 py-2.5">السعر ({preferredCurrency})</th>
                <th className="text-left font-medium px-4 py-2.5">الكمية</th>
                <th className="text-left font-medium px-4 py-2.5">الوقت</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-[#2B3139]">
                  <td className="px-4 py-3 font-heading font-semibold">{o.pair}</td>
                  <td className="px-4 py-3 text-[#B7BDC6]">
                    {o.market === "spot" ? "فوري" : `آجل ${o.leverage}x`}
                  </td>
                  <td
                    className={`px-4 py-3 font-semibold ${
                      ["buy", "long"].includes(o.side) ? "text-[#0ECB81]" : "text-[#F6465D]"
                    }`}
                  >
                    {{ buy: "شراء", sell: "بيع", long: "Long", short: "Short" }[o.side] || o.side}
                  </td>
                  <td className="px-4 py-3 text-left mono">{fmtVal(o.price)}</td>
                  <td className="px-4 py-3 text-left mono">{o.amount}</td>
                  <td className="px-4 py-3 text-left mono text-xs text-[#848E9C]">
                    {new Date(o.created_at).toLocaleString("en-GB")}
                  </td>
                </tr>
              ))}
              {!orders.length && (
                <tr>
                  <td colSpan="6" className="text-center py-8 text-[#848E9C]">
                    لا توجد أوامر بعد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {depositStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setDepositStep(null)}
        >
          <div className="absolute inset-0 bg-black/75" />
          <div
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-xl bg-[#181A20] border border-[#2B3139] p-5"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            {depositStep === "coin" && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-heading text-lg font-extrabold">اختيار الكريبتو</h2>
                  <button
                    type="button"
                    onClick={() => setDepositStep(null)}
                    className="p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="relative mb-4">
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#848E9C]"
                  />
                  <input
                    value={coinSearch}
                    onChange={(e) => setCoinSearch(e.target.value)}
                    placeholder="بحث"
                    className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[#F0B90B]"
                  />
                </div>

                <div className="mb-4">
                  <div className="text-xs text-[#848E9C] mb-2">السجل</div>
                  <div className="flex flex-wrap gap-2">
                    {recentCoins.map((sym) => {
                      const found = availableCoins.find((c) => c.symbol === sym) || {
                        id: sym.toLowerCase(),
                        symbol: sym,
                        name: sym,
                        image: "",
                      };
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => handleSelectCoin(found)}
                          className="px-3 py-1.5 rounded bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-xs font-semibold mono"
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="text-xs text-[#848E9C] mb-2">الشائع</div>
                <div className="divide-y divide-[#2B3139]">
                  {filteredCoins.map((coin) => (
                    <button
                      key={coin.symbol}
                      type="button"
                      onClick={() => handleSelectCoin(coin)}
                      className="w-full flex items-center justify-between py-3 px-2 hover:bg-[#1E2329] rounded transition-colors text-right"
                    >
                      <div className="flex items-center gap-3">
                        {coin.image ? (
                          <img
                            src={coin.image}
                            alt={coin.symbol}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#1E2329] flex items-center justify-center text-xs font-bold mono text-[#F0B90B]">
                            {coin.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-bold text-sm">{coin.symbol}</div>
                          <div className="text-xs text-[#848E9C]">{coin.name}</div>
                        </div>
                      </div>
                      {POPULAR_SYMBOLS.includes(coin.symbol) && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[#1E2329] text-[#F0B90B] font-semibold">
                          إيداع
                        </span>
                      )}
                    </button>
                  ))}
                  {!filteredCoins.length && (
                    <div className="text-center py-6 text-sm text-[#848E9C]">لا توجد نتائج مطابقة</div>
                  )}
                </div>
              </>
            )}

            {depositStep === "network" && selectedCoin && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setDepositStep("coin")}
                    className="flex items-center gap-1.5 text-sm text-[#B7BDC6] hover:text-[#F0B90B]"
                  >
                    <ArrowRight size={16} /> تغيير العملة
                  </button>
                  <div className="font-heading font-extrabold text-base">
                    إيداع {selectedCoin.symbol}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDepositStep(null)}
                    className="p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="text-xs text-[#848E9C] mb-2">اختر الشبكة</div>
                <div className="space-y-2 mb-5">
                  {networksList.map((net) => {
                    const active = selectedNetwork === net.id;
                    return (
                      <button
                        key={net.id}
                        type="button"
                        onClick={() => {
                          setSelectedNetwork(net.id);
                          setCopiedAddr(false);
                        }}
                        className={`w-full flex items-center justify-between p-3.5 rounded-md border text-right transition-colors ${
                          active
                            ? "bg-[#1E2329] border-[#F0B90B] text-[#F0B90B]"
                            : "bg-[#1E2329]/60 border-[#2B3139] hover:bg-[#1E2329]"
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm">{net.name}</div>
                          <div className="text-[11px] text-[#848E9C] mono">{net.id}</div>
                        </div>
                        <span className="text-xs font-semibold">
                          {active ? "محددة" : "اختيار"}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCopiedAddr(false);
                    setDepositStep("address");
                  }}
                  className="w-full py-3 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-sm"
                >
                  عرض عنوان الإيداع
                </button>
              </>
            )}

            {depositStep === "address" && selectedCoin && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setDepositStep("network")}
                    className="flex items-center gap-1.5 text-sm text-[#B7BDC6] hover:text-[#F0B90B]"
                  >
                    <ArrowRight size={16} /> تغيير الشبكة
                  </button>
                  <div className="font-heading font-extrabold text-base">
                    عنوان الإيداع ({selectedCoin.symbol})
                  </div>
                  <button
                    type="button"
                    onClick={() => setDepositStep(null)}
                    className="p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-lg bg-[#1E2329] border border-[#2B3139] p-4 mb-4">
                  <div className="flex items-center justify-between text-xs text-[#848E9C] mb-2">
                    <span>
                      الشبكة: <strong className="text-[#EAECEF]">{selectedNetwork}</strong>
                    </span>
                    <span>
                      العملة: <strong className="text-[#EAECEF]">{selectedCoin.symbol}</strong>
                    </span>
                  </div>

                  {resolvedAddress ? (
                    <div className="flex items-center justify-between gap-2 bg-[#181A20] border border-[#2B3139] rounded-md p-3 mt-2">
                      <span className="mono text-xs break-all select-all">{resolvedAddress}</span>
                      <button
                        type="button"
                        onClick={handleCopyAddress}
                        className="shrink-0 px-3 py-1.5 rounded bg-[#2B3139] hover:bg-[#3a424d] text-[#F0B90B] text-xs font-semibold flex items-center gap-1"
                      >
                        {copiedAddr ? <Check size={14} /> : <Copy size={14} />}
                        {copiedAddr ? "تم النسخ" : "نسخ"}
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-[#F0B90B] bg-[#181A20] border border-[#2B3139] rounded-md p-3 mt-2">
                      لم يتم تعيين عنوان إيداع لشبكة {selectedNetwork} بعد من لوحة التحكم.
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#848E9C] leading-relaxed mb-4">
                  أرسل عملة {selectedCoin.symbol} عبر شبكة {selectedNetwork} فقط إلى هذا العنوان لتجنب
                  فقدان الأصول.
                </p>

                <button
                  type="button"
                  onClick={() => setDepositStep(null)}
                  className="w-full py-2.5 rounded-md bg-[#1E2329] hover:bg-[#2B3139] font-semibold text-sm"
                >
                  إغلاق
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {withdrawStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setWithdrawStep(null)}
        >
          <div className="absolute inset-0 bg-black/75" />
          <div
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-xl bg-[#181A20] border border-[#2B3139] p-5"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            {withdrawStep === "coin" && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="flex items-center gap-1 text-sm text-[#B7BDC6] hover:text-[#F0B90B]"
                  >
                    <ArrowRight size={16} />
                  </button>
                  <h2 className="font-heading text-lg font-extrabold">اختر الكريبتو</h2>
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="text-xs font-semibold text-[#B7BDC6] hover:text-[#F0B90B]"
                  >
                    إلغاء
                  </button>
                </div>

                <div className="relative mb-4">
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#848E9C]"
                  />
                  <input
                    value={withdrawSearch}
                    onChange={(e) => setWithdrawSearch(e.target.value)}
                    placeholder="البحث عن التوكن/عنوان العقد"
                    className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[#F0B90B]"
                  />
                </div>

                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs text-[#848E9C] mb-2">
                    <span>سجل البحث</span>
                    <button
                      type="button"
                      onClick={() => setWithdrawRecent([])}
                      className="p-1 hover:text-[#EAECEF]"
                      title="مسح السجل"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {withdrawRecent.map((sym) => {
                      const found = availableCoins.find((c) => c.symbol === sym) || {
                        id: sym.toLowerCase(),
                        symbol: sym,
                        name: sym,
                        image: "",
                        balance: Number(balanceBySymbol[sym] || 0),
                        usdValue: Number(balanceBySymbol[sym] || 0),
                      };
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => handleSelectWithdrawCoin(found)}
                          className="px-3 py-1.5 rounded bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-xs font-semibold mono"
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="text-xs text-[#848E9C] mb-2">الكريبتو</div>
                <div className="divide-y divide-[#2B3139]">
                  {filteredWithdrawCoins.map((coin) => (
                    <button
                      key={coin.symbol}
                      type="button"
                      onClick={() => handleSelectWithdrawCoin(coin)}
                      className="w-full flex items-center justify-between py-3 px-2 hover:bg-[#1E2329] rounded transition-colors"
                    >
                      <div className="flex items-center gap-3 text-right">
                        {coin.image ? (
                          <img
                            src={coin.image}
                            alt={coin.symbol}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#1E2329] flex items-center justify-center text-xs font-bold mono text-[#F0B90B]">
                            {coin.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-bold text-sm">{coin.symbol}</div>
                          <div className="text-xs text-[#848E9C]">{coin.name}</div>
                        </div>
                      </div>

                      <div className="text-left mono">
                        <div className="text-sm font-semibold">{coin.balance}</div>
                        <div className="text-xs text-[#848E9C]">≈ {fmtVal(coin.usdValue)}</div>
                      </div>
                    </button>
                  ))}
                  {!filteredWithdrawCoins.length && (
                    <div className="text-center py-6 text-sm text-[#848E9C]">لا توجد نتائج مطابقة</div>
                  )}
                </div>
              </>
            )}

            {withdrawStep === "form" && withdrawCoin && (
              <form onSubmit={handleWithdrawSubmit} className="space-y-3">
                <div className="flex items-center justify-between mb-1">
                  <button
                    type="button"
                    onClick={() => setWithdrawStep("coin")}
                    className="flex items-center gap-1 text-sm text-[#B7BDC6] hover:text-[#F0B90B]"
                  >
                    <ArrowRight size={16} /> تغيير العملة
                  </button>
                  <h2 className="font-heading text-lg font-extrabold">سحب {withdrawCoin.symbol}</h2>
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-md bg-[#1E2329] border border-[#2B3139] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-[#848E9C]">الرصيد المتاح ({withdrawCoin.symbol})</span>
                  <span className="mono font-bold text-[#F0B90B]">{withdrawCoin.balance}</span>
                </div>

                <label className="block">
                  <span className="text-xs text-[#848E9C]">الشبكة</span>
                  <select
                    value={withdrawNet}
                    onChange={(e) => setWithdrawNet(e.target.value)}
                    className="w-full mt-1 bg-[#1E2329] border border-[#2B3139] rounded-md px-3 py-2 text-sm outline-none focus:border-[#F0B90B]"
                  >
                    {networksList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs text-[#848E9C]">عنوان المحفظة المستلمة</span>
                  <input
                    value={withdrawAddr}
                    onChange={(e) => setWithdrawAddr(e.target.value)}
                    placeholder="أدخل العنوان"
                    className="w-full mt-1 bg-[#1E2329] border border-[#2B3139] rounded-md px-3 py-2 text-sm mono outline-none focus:border-[#F0B90B]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[#848E9C]">المبلغ</span>
                  <input
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    placeholder="0.00"
                    className="w-full mt-1 bg-[#1E2329] border border-[#2B3139] rounded-md px-3 py-2 text-sm mono outline-none focus:border-[#F0B90B]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={withdrawBusy}
                  className="w-full py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-sm disabled:opacity-60"
                >
                  {withdrawBusy ? "جارٍ التنفيذ…" : "تأكيد السحب"}
                </button>
              </form>
            )}

            {withdrawStep === "fee" && (
              <form onSubmit={handleSubmitWithdrawFee} className="space-y-3">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="text-[#F0B90B]" size={20} />
                    <h2 className="font-heading text-lg font-extrabold">رسوم التحقق</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="p-1.5 rounded hover:bg-[#1E2329] text-[#848E9C]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-md bg-[#1E2329] border border-[#2B3139] p-4">
                  <div className="text-xs text-[#848E9C]">مبلغ رسوم التحقق المطلوب</div>
                  <div className="font-heading text-2xl font-extrabold mono text-[#F0B90B] mt-1">
                    {feeCfg?.fee_amount ?? 0} {feeCfg?.currency || "USDT"}
                  </div>
                  {feeCfg?.message && (
                    <p className="text-xs text-[#B7BDC6] leading-relaxed mt-2">{feeCfg.message}</p>
                  )}
                </div>

                <label className="block">
                  <span className="text-xs text-[#848E9C]">اختر الشبكة</span>
                  <select
                    value={feeNet}
                    onChange={(e) => {
                      setFeeNet(e.target.value);
                      setCopiedFeeAddr(false);
                    }}
                    className="w-full mt-1 bg-[#1E2329] border border-[#2B3139] rounded-md px-3 py-2 text-sm outline-none focus:border-[#F0B90B]"
                  >
                    {networksList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rounded-md bg-[#1E2329] border border-[#2B3139] p-3">
                  <div className="text-xs text-[#848E9C] mb-1">عنوان تحويل الرسوم</div>
                  {feeWalletAddress ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono text-xs break-all select-all">{feeWalletAddress}</span>
                      <button
                        type="button"
                        onClick={handleCopyFeeAddr}
                        className="shrink-0 px-2.5 py-1 rounded bg-[#2B3139] text-[#F0B90B] text-xs font-semibold flex items-center gap-1"
                      >
                        {copiedFeeAddr ? <Check size={13} /> : <Copy size={13} />}
                        {copiedFeeAddr ? "تم النسخ" : "نسخ"}
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-[#F0B90B]">لم يتم ضبط عنوان لهذه الشبكة</div>
                  )}
                </div>

                <label className="block">
                  <span className="text-xs text-[#848E9C]">رقم عملية التحويل (TXID)</span>
                  <input
                    value={feeTxid}
                    onChange={(e) => setFeeTxid(e.target.value)}
                    placeholder="أدخل TXID بعد التحويل"
                    className="w-full mt-1 bg-[#1E2329] border border-[#2B3139] rounded-md px-3 py-2 text-sm mono outline-none focus:border-[#F0B90B]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={feeBusy}
                  className="w-full py-2.5 rounded-md bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20] font-bold text-sm disabled:opacity-60"
                >
                  {feeBusy ? "جارٍ الإرسال…" : "إرسال تأكيد الدفع"}
                </button>

                <div className="text-center">
                  <Link
                    to="/verification-fees"
                    onClick={() => setWithdrawStep(null)}
                    className="text-xs text-[#F0B90B] font-semibold"
                  >
                    فتح صفحة رسوم التحقق الكاملة ←
                  </Link>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
