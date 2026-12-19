import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  RefreshCw,
  Search,
  Copy,
  Check,
  X,
  ArrowRight,
  Trash2,
  Share2,
  ArrowLeftRight,
  FileText,
  Sun,
  Moon,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { applyAppTheme, getSavedAppTheme } from "../App";
import BottomNav from "../components/BottomNav";

const WALLET_TABS = ["نظرة عامة على المحفظة", "التمويل", "فورية"];
const POPULAR_SYMBOLS = ["USDT", "BTC", "ETH", "BNB", "SOL", "TRX", "XRP", "USDC"];
const FALLBACK_NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)" },
  { id: "ERC20", name: "Ethereum (ERC20)" },
  { id: "BEP20", name: "BNB Smart Chain (BEP20)" },
  { id: "SOL", name: "Solana" },
  { id: "BTC", name: "Bitcoin" },
  { id: "POLYGON", name: "Polygon" },
];

const formatCommaVal = (n) => {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return "0,00";
  return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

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
      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0ECB81] text-white hover:opacity-95 flex items-center gap-1.5 disabled:opacity-60"
    >
      <ArrowLeftRight size={13} />
      {busy ? "جارٍ التبديل…" : `${currentCurrency} → ${nextCurrency}`}
    </button>
  );
}

export default function Wallet() {
  const { user, refresh, applyCurrencySwitch } = useAuth();
  const { markets = [], preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();

  const [themeMode, setThemeMode] = useState(() => getSavedAppTheme());
  const [activeSubTab, setActiveSubTab] = useState("نظرة عامة على المحفظة");
  const [data, setData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [hideZero, setHideZero] = useState(false);
  const [hideBalances, setHideBalances] = useState(false);
  const [assetSearchOpen, setAssetSearchOpen] = useState(false);
  const [assetSearchQuery, setAssetSearchQuery] = useState("");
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

  const toggleTheme = () => {
    const next = themeMode === "dark" ? "light" : "dark";
    applyAppTheme(next);
    setThemeMode(next);
  };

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

  const priceBySymbol = useMemo(() => {
    const map = { USDT: 1, SAR: 1 / (Number(sarRate) || 3.75) };
    (markets || []).forEach((m) => {
      if (m.symbol) {
        const p = Number(m.live_price ?? m.current_price ?? m.price ?? 0);
        map[m.symbol.toUpperCase()] = Number.isFinite(p) ? p : 0;
      }
    });
    return map;
  }, [markets, sarRate]);

  const metaBySymbol = useMemo(() => {
    const map = {
      USDT: {
        name: "USDT",
        image: "https://assets.coingecko.com/coins/images/325/large/Tether.png",
      },
    };
    (markets || []).forEach((m) => {
      if (m.symbol) {
        map[m.symbol.toUpperCase()] = {
          name: m.name || m.symbol.toUpperCase(),
          image: m.image || "",
        };
      }
    });
    return map;
  }, [markets]);

  // دمج 100% من العملات الموجودة في رصيد المستخدم (سواء من /wallet أو user.balances)
  const rawAssets = useMemo(() => {
    const mergedMap = new Map();

    if (Array.isArray(data?.assets)) {
      data.assets.forEach((a) => {
        const cur = String(a.currency || "").toUpperCase();
        if (!cur) return;
        const amt = Number(a.amount || 0);
        const unitPrice = Number(priceBySymbol[cur] ?? (cur === "USDT" ? 1 : 0));
        const valUsdt =
          typeof a.value_usdt === "number" && Number.isFinite(a.value_usdt)
            ? a.value_usdt
            : amt * unitPrice;
        mergedMap.set(cur, {
          currency: cur,
          amount: amt,
          value_usdt: valUsdt,
        });
      });
    }

    if (user?.balances && typeof user.balances === "object") {
      Object.entries(user.balances).forEach(([currency, amount]) => {
        const cur = String(currency || "").toUpperCase();
        if (!cur) return;
        const amt = Number(amount || 0);
        const unitPrice = Number(priceBySymbol[cur] ?? (cur === "USDT" ? 1 : 0));
        const valUsdt = amt * unitPrice;
        if (!mergedMap.has(cur)) {
          mergedMap.set(cur, {
            currency: cur,
            amount: amt,
            value_usdt: valUsdt,
          });
        } else {
          const existing = mergedMap.get(cur);
          mergedMap.set(cur, {
            ...existing,
            amount: amt,
            value_usdt: amt * unitPrice || existing.value_usdt,
          });
        }
      });
    }

    return Array.from(mergedMap.values());
  }, [data?.assets, user?.balances, priceBySymbol]);

  const totalUsdt = useMemo(() => {
    const computedSum = rawAssets.reduce((sum, a) => sum + Number(a.value_usdt || 0), 0);
    if (computedSum > 0) return computedSum;
    if (data && typeof data.total_usdt === "number") return data.total_usdt;
    return 0;
  }, [data, rawAssets]);

  const assets = useMemo(() => {
    const q = assetSearchQuery.trim().toLowerCase();
    return rawAssets.filter((a) => {
      if (hideZero && Number(a.amount) <= 0) return false;
      if (q) {
        const metaName = (metaBySymbol[a.currency]?.name || "").toLowerCase();
        return a.currency.toLowerCase().includes(q) || metaName.includes(q);
      }
      return true;
    });
  }, [rawAssets, hideZero, assetSearchQuery, metaBySymbol]);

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

  const sarEquivalent = formatCommaVal(totalUsdt * (Number(sarRate) || 3.75));

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      <div className="max-w-3xl mx-auto px-3.5 pt-3 space-y-4">
        {/* Top Sub-Tabs matching screenshot (نظرة عامة على المحفظة | التمويل | فورية) + Theme Toggle */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-2">
          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar text-sm">
            {WALLET_TABS.map((t) => {
              const active = activeSubTab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveSubTab(t)}
                  className={`relative pb-1 whitespace-nowrap transition ${
                    active
                      ? "font-extrabold text-[var(--ax-text)]"
                      : "font-medium text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {t}
                  {active && (
                    <span className="absolute -bottom-2 right-1/2 translate-x-1/2 w-5 h-[3px] rounded-full bg-[#F0B90B]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <AssetsCurrencyToggle user={user} onCurrencyChanged={handleCurrencyChanged} />
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="wallet-theme-toggle"
              aria-label="تبديل الوضع الليلي والنهاري"
              className="w-8 h-8 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)]"
            >
              {themeMode === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              onClick={() => load(true)}
              disabled={loading}
              data-testid="wallet-refresh-btn"
              aria-label="تحديث الرصيد"
              className="w-8 h-8 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Estimated Total Value Header matching screenshot */}
        <section className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setHideBalances((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ax-text2)]"
            >
              <span>القيمة الإجمالية المقدّرة</span>
              {hideBalances ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>

            <Link
              to="/verification-fees"
              aria-label="سجل التحقق"
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <FileText size={18} strokeWidth={1.8} />
            </Link>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="font-heading text-3xl sm:text-4xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
              {hideBalances ? "••••••" : formatCommaVal(totalUsdt)}
            </div>
            <span className="text-xs font-bold mono text-[var(--ax-text2)]">
              {preferredCurrency} ▾
            </span>
          </div>

          <div className="text-xs mono text-[var(--ax-text3)]">
            {hideBalances ? "••••••" : `≈ ${sarEquivalent} ر.س.`}
          </div>

          <div className="flex items-center justify-between text-xs pt-0.5">
            <Link
              to="/futures"
              className="inline-flex items-center gap-1 font-bold text-[var(--ax-text)] hover:text-[#F0B90B]"
            >
              <span>ربح وخسارة اليوم</span>
              <ChevronRight size={14} className="text-[var(--ax-text3)]" />
            </Link>
            <span className="mono font-semibold text-[var(--ax-text2)]">
              {hideBalances ? "••••" : `0,00 ${preferredCurrency} (0,00%)`}
            </span>
          </div>
        </section>

        {/* Three Main Action Buttons matching screenshot: أضف أموال (Yellow) | إرسال | تحويل */}
        <section className="grid grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={openDepositPicker}
            data-testid="wallet-deposit-btn"
            className="py-2.5 px-3 rounded-lg bg-[#F0B90B] hover:bg-[#F8C92A] text-[#1E2329] font-extrabold text-xs sm:text-sm transition"
          >
            أضف أموال
          </button>

          <button
            type="button"
            onClick={handleWithdrawClick}
            data-testid="wallet-withdraw-btn"
            className="py-2.5 px-3 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] font-bold text-xs sm:text-sm transition"
          >
            إرسال
          </button>

          <Link
            to="/spot"
            className="py-2.5 px-3 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] font-bold text-xs sm:text-sm flex items-center justify-center transition"
          >
            تحويل
          </Link>
        </section>

        {/* Small Convert Banner matching screenshot: مبادلة مبلغ صغير */}
        <Link
          to="/spot"
          className="w-full rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-4 py-3 flex items-center justify-center gap-2 text-xs font-bold text-[var(--ax-text)] hover:bg-[var(--ax-s2)] transition"
        >
          <RefreshCw size={15} className="text-[var(--ax-text2)]" />
          <span>مبادلة مبلغ صغير</span>
        </Link>

        {/* الأرصدة Section showing 100% of user's currencies */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">
              الأرصدة ({assets.length})
            </h2>

            <div className="flex items-center gap-3 text-[var(--ax-text2)]">
              <button
                type="button"
                onClick={() => setAssetSearchOpen((v) => !v)}
                aria-label="بحث في الأرصدة"
                className="hover:text-[var(--ax-text)]"
              >
                <Search size={16} />
              </button>
              <button
                type="button"
                onClick={() => setHideZero((v) => !v)}
                data-testid="toggle-zero"
                title={hideZero ? "إظهار الأرصدة الصفرية" : "إخفاء الأرصدة الصفرية"}
                className="hover:text-[var(--ax-text)]"
              >
                {hideZero ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {assetSearchOpen && (
            <div className="relative">
              <Search
                size={15}
                className="text-[var(--ax-text3)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={assetSearchQuery}
                onChange={(e) => setAssetSearchQuery(e.target.value)}
                placeholder="ابحث عن عملة في أرصدتك..."
                className="w-full h-9 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] pr-9 pl-3 text-xs outline-none focus:border-[#F0B90B]"
              />
            </div>
          )}

          {/* All User Balances List */}
          <div className="divide-y divide-[var(--ax-border)]">
            {assets.map((a) => {
              const meta = metaBySymbol[a.currency] || { name: a.currency, image: "" };
              const amtNum = Number(a.amount || 0);
              const valUsdt = Number(a.value_usdt || 0);

              return (
                <div
                  key={a.currency}
                  data-testid={`asset-${a.currency}`}
                  className="py-3 flex items-center justify-between gap-3 px-1"
                >
                  {/* Left: Balance amount & USD/SAR value */}
                  <div className="text-left mono">
                    <div className="font-bold text-sm text-[var(--ax-text)]">
                      {hideBalances
                        ? "••••••"
                        : amtNum.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 6,
                          })}
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)]">
                      {hideBalances ? "••••" : fmtVal(valUsdt)}
                    </div>
                  </div>

                  {/* Right: Coin Symbol + Name + Icon */}
                  <div className="flex items-center gap-2.5 justify-end">
                    <div className="text-right">
                      <div className="font-heading font-extrabold text-sm text-[var(--ax-text)]">
                        {a.currency}
                      </div>
                      <div className="text-[11px] text-[var(--ax-text3)]">{meta.name}</div>
                    </div>

                    {meta.image ? (
                      <img
                        src={meta.image}
                        alt={a.currency}
                        className="w-8 h-8 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#009393]/15 text-[#009393] flex items-center justify-center text-xs font-extrabold mono shrink-0">
                        {a.currency.slice(0, 2)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {!assets.length && (
              <div className="py-10 text-center text-xs text-[var(--ax-text3)]">
                لا توجد أصول متاحة حالياً
              </div>
            )}
          </div>
        </section>

        {/* Referral & Verification Strip */}
        {referralLink && (
          <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ax-text2)] font-bold flex items-center gap-1.5">
                <Share2 size={14} className="text-[#F0B90B]" /> رابط إحالتك الخاص
              </span>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="text-[#F0B90B] font-bold flex items-center gap-1"
              >
                <Copy size={12} /> نسخ
              </button>
            </div>
            <div className="mono text-[11px] text-[var(--ax-text3)] break-all">{referralLink}</div>
          </div>
        )}

        {/* Orders History Compact Card */}
        {orders.length > 0 && (
          <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--ax-border)] font-bold text-xs">
              سجل الأوامر ({orders.length})
            </div>
            <div className="divide-y divide-[var(--ax-border)] text-xs mono">
              {orders.slice(0, 10).map((o) => (
                <div key={o.id} className="px-4 py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-bold">{o.pair}</span>{" "}
                    <span className={["buy", "long"].includes(o.side) ? "text-[#0ECB81]" : "text-[#F6465D]"}>
                      {{ buy: "شراء", sell: "بيع", long: "Long", short: "Short" }[o.side] || o.side}
                    </span>
                  </div>
                  <div className="text-left">
                    <div>{o.amount}</div>
                    <div className="text-[11px] text-[var(--ax-text3)]">{fmtVal(o.price)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Deposit Modal */}
      {depositStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setDepositStep(null)}>
          <div className="absolute inset-0 bg-black/70" />
          <div
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5"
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
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="relative mb-4">
                  <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                  <input
                    value={coinSearch}
                    onChange={(e) => setCoinSearch(e.target.value)}
                    placeholder="بحث"
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[#F0B90B]"
                  />
                </div>

                <div className="mb-4">
                  <div className="text-xs text-[var(--ax-text3)] mb-2">السجل</div>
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
                          className="px-3 py-1.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-xs font-semibold mono"
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="text-xs text-[var(--ax-text3)] mb-2">الشائع</div>
                <div className="divide-y divide-[var(--ax-border)]">
                  {filteredCoins.map((coin) => (
                    <button
                      key={coin.symbol}
                      type="button"
                      onClick={() => handleSelectCoin(coin)}
                      className="w-full flex items-center justify-between py-3 px-2 hover:bg-[var(--ax-s2)] rounded-xl transition-colors text-right"
                    >
                      <div className="flex items-center gap-3">
                        {coin.image ? (
                          <img src={coin.image} alt={coin.symbol} className="w-8 h-8 rounded-full object-cover" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[var(--ax-s3)] flex items-center justify-center text-xs font-bold mono">
                            {coin.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-bold text-sm">{coin.symbol}</div>
                          <div className="text-xs text-[var(--ax-text3)]">{coin.name}</div>
                        </div>
                      </div>
                      {POPULAR_SYMBOLS.includes(coin.symbol) && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--ax-s2)] font-bold">إيداع</span>
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}

            {depositStep === "network" && selectedCoin && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setDepositStep("coin")}
                    className="flex items-center gap-1.5 text-sm text-[var(--ax-text2)]"
                  >
                    <ArrowRight size={16} /> تغيير العملة
                  </button>
                  <div className="font-heading font-extrabold text-base">إيداع {selectedCoin.symbol}</div>
                  <button
                    type="button"
                    onClick={() => setDepositStep(null)}
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="text-xs text-[var(--ax-text3)] mb-2">اختر الشبكة</div>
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
                        className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-right transition-colors ${
                          active
                            ? "bg-[var(--ax-s3)] border-[#F0B90B] font-bold"
                            : "bg-[var(--ax-s2)] border-[var(--ax-border)] hover:bg-[var(--ax-s3)]"
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm">{net.name}</div>
                          <div className="text-[11px] text-[var(--ax-text3)] mono">{net.id}</div>
                        </div>
                        <span className="text-xs font-semibold">{active ? "محددة" : "اختيار"}</span>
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
                  className="w-full py-3 rounded-xl btn-cyan font-bold text-sm"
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
                    className="flex items-center gap-1.5 text-sm text-[var(--ax-text2)]"
                  >
                    <ArrowRight size={16} /> تغيير الشبكة
                  </button>
                  <div className="font-heading font-extrabold text-base">
                    عنوان الإيداع ({selectedCoin.symbol})
                  </div>
                  <button
                    type="button"
                    onClick={() => setDepositStep(null)}
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4 mb-4">
                  <div className="flex items-center justify-between text-xs text-[var(--ax-text3)] mb-2">
                    <span>
                      الشبكة: <strong className="text-[var(--ax-text)]">{selectedNetwork}</strong>
                    </span>
                    <span>
                      العملة: <strong className="text-[var(--ax-text)]">{selectedCoin.symbol}</strong>
                    </span>
                  </div>

                  {resolvedAddress ? (
                    <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl p-3 mt-2">
                      <span className="mono text-xs break-all select-all">{resolvedAddress}</span>
                      <button
                        type="button"
                        onClick={handleCopyAddress}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-semibold flex items-center gap-1"
                      >
                        {copiedAddr ? <Check size={14} /> : <Copy size={14} />}
                        {copiedAddr ? "تم النسخ" : "نسخ"}
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--ax-amber)] bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl p-3 mt-2">
                      لم يتم تعيين عنوان إيداع لشبكة {selectedNetwork} بعد من لوحة التحكم.
                    </div>
                  )}
                </div>

                <p className="text-xs text-[var(--ax-text3)] leading-relaxed mb-4">
                  أرسل عملة {selectedCoin.symbol} عبر شبكة {selectedNetwork} فقط إلى هذا العنوان لتجنب فقدان الأصول.
                </p>

                <button
                  type="button"
                  onClick={() => setDepositStep(null)}
                  className="w-full py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] font-semibold text-sm"
                >
                  إغلاق
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Withdraw Modal */}
      {withdrawStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setWithdrawStep(null)}>
          <div className="absolute inset-0 bg-black/70" />
          <div
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            {withdrawStep === "coin" && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="flex items-center gap-1 text-sm text-[var(--ax-text2)]"
                  >
                    <ArrowRight size={16} />
                  </button>
                  <h2 className="font-heading text-lg font-extrabold">اختر الكريبتو</h2>
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="text-xs font-semibold text-[var(--ax-text2)]"
                  >
                    إلغاء
                  </button>
                </div>

                <div className="relative mb-4">
                  <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                  <input
                    value={withdrawSearch}
                    onChange={(e) => setWithdrawSearch(e.target.value)}
                    placeholder="البحث عن التوكن/عنوان العقد"
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[#F0B90B]"
                  />
                </div>

                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs text-[var(--ax-text3)] mb-2">
                    <span>سجل البحث</span>
                    <button
                      type="button"
                      onClick={() => setWithdrawRecent([])}
                      className="p-1 hover:text-[var(--ax-text)]"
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
                          className="px-3 py-1.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-xs font-semibold mono"
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="text-xs text-[var(--ax-text3)] mb-2">الكريبتو</div>
                <div className="divide-y divide-[var(--ax-border)]">
                  {filteredWithdrawCoins.map((coin) => (
                    <button
                      key={coin.symbol}
                      type="button"
                      onClick={() => handleSelectWithdrawCoin(coin)}
                      className="w-full flex items-center justify-between py-3 px-2 hover:bg-[var(--ax-s2)] rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3 text-right">
                        {coin.image ? (
                          <img src={coin.image} alt={coin.symbol} className="w-8 h-8 rounded-full object-cover" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[var(--ax-s3)] flex items-center justify-center text-xs font-bold mono">
                            {coin.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-bold text-sm">{coin.symbol}</div>
                          <div className="text-xs text-[var(--ax-text3)]">{coin.name}</div>
                        </div>
                      </div>

                      <div className="text-left mono">
                        <div className="text-sm font-semibold">{coin.balance}</div>
                        <div className="text-xs text-[var(--ax-text3)]">≈ {fmtVal(coin.usdValue)}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {withdrawStep === "form" && withdrawCoin && (
              <form onSubmit={handleWithdrawSubmit} className="space-y-3">
                <div className="flex items-center justify-between mb-1">
                  <button
                    type="button"
                    onClick={() => setWithdrawStep("coin")}
                    className="flex items-center gap-1 text-sm text-[var(--ax-text2)]"
                  >
                    <ArrowRight size={16} /> تغيير العملة
                  </button>
                  <h2 className="font-heading text-lg font-extrabold">سحب {withdrawCoin.symbol}</h2>
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-[var(--ax-text3)]">الرصيد المتاح ({withdrawCoin.symbol})</span>
                  <span className="mono font-bold">{withdrawCoin.balance}</span>
                </div>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">الشبكة</span>
                  <select
                    value={withdrawNet}
                    onChange={(e) => setWithdrawNet(e.target.value)}
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none"
                  >
                    {networksList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">عنوان المحفظة المستلمة</span>
                  <input
                    value={withdrawAddr}
                    onChange={(e) => setWithdrawAddr(e.target.value)}
                    placeholder="أدخل العنوان"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">المبلغ</span>
                  <input
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    placeholder="0.00"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={withdrawBusy}
                  className="w-full py-2.5 rounded-xl btn-cyan font-bold text-sm disabled:opacity-60"
                >
                  {withdrawBusy ? "جارٍ التنفيذ…" : "تأكيد السحب"}
                </button>
              </form>
            )}

            {withdrawStep === "fee" && (
              <form onSubmit={handleSubmitWithdrawFee} className="space-y-3">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="font-heading text-lg font-extrabold">رسوم التحقق</h2>
                  <button
                    type="button"
                    onClick={() => setWithdrawStep(null)}
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4">
                  <div className="text-xs text-[var(--ax-text3)]">مبلغ رسوم التحقق المطلوب</div>
                  <div className="font-heading text-2xl font-extrabold mono text-[var(--ax-amber)] mt-1">
                    {feeCfg?.fee_amount ?? 0} {feeCfg?.currency || "USDT"}
                  </div>
                  {feeCfg?.message && (
                    <p className="text-xs text-[var(--ax-text2)] leading-relaxed mt-2">{feeCfg.message}</p>
                  )}
                </div>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">اختر الشبكة</span>
                  <select
                    value={feeNet}
                    onChange={(e) => {
                      setFeeNet(e.target.value);
                      setCopiedFeeAddr(false);
                    }}
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none"
                  >
                    {networksList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3">
                  <div className="text-xs text-[var(--ax-text3)] mb-1">عنوان تحويل الرسوم</div>
                  {feeWalletAddress ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono text-xs break-all select-all">{feeWalletAddress}</span>
                      <button
                        type="button"
                        onClick={handleCopyFeeAddr}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-[var(--ax-s3)] text-xs font-semibold flex items-center gap-1"
                      >
                        {copiedFeeAddr ? <Check size={13} /> : <Copy size={13} />}
                        {copiedFeeAddr ? "تم النسخ" : "نسخ"}
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--ax-amber)]">لم يتم ضبط عنوان لهذه الشبكة</div>
                  )}
                </div>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">رقم عملية التحويل (TXID)</span>
                  <input
                    value={feeTxid}
                    onChange={(e) => setFeeTxid(e.target.value)}
                    placeholder="أدخل TXID بعد التحويل"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={feeBusy}
                  className="w-full py-2.5 rounded-xl btn-cyan font-bold text-sm disabled:opacity-60"
                >
                  {feeBusy ? "جارٍ الإرسال…" : "إرسال تأكيد الدفع"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
