import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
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
  ChevronDown,
  ChevronLeft,
  Sun,
  Moon,
  Landmark,
  Coins,
  ArrowDown,
  ArrowUp,
  Repeat,
  Zap,
  Percent,
  Clock,
  SlidersHorizontal,
  TrendingUp,
  TrendingDown,
  Lock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { useCrypto } from "../context/CryptoContext";
import { useThemeMode } from "../components/Layout";

const POPULAR_SYMBOLS = ["USDT", "BTC", "ETH", "BNB", "SOL", "TRX", "XRP", "USDC"];
const FALLBACK_NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)" },
  { id: "ERC20", name: "Ethereum (ERC20)" },
  { id: "BEP20", name: "BNB Smart Chain (BEP20)" },
  { id: "SOL", name: "Solana" },
  { id: "BTC", name: "Bitcoin" },
  { id: "POLYGON", name: "Polygon" },
];

const EXTERNAL_PLATFORMS = [
  "Binance",
  "MEXC",
  "OKX",
  "Bybit",
  "KuCoin",
  "Gate.io",
  "Trust Wallet",
  "MetaMask",
  "Phantom",
  "محفظة خارجية أخرى",
];

const FIAT_CATALOG = [
  {
    symbol: "EUR",
    name: "Euro",
    badge: "€",
    bgClass: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  },
  {
    symbol: "BRL",
    name: "Brazilian Real",
    badge: "R$",
    bgClass: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  },
  {
    symbol: "MXN",
    name: "Mexican Peso",
    badge: "$",
    bgClass: "bg-sky-500/20 text-sky-400 border-sky-500/30",
  },
  {
    symbol: "SAR",
    name: "Saudi Riyal",
    badge: "ر.س",
    bgClass: "bg-teal-500/20 text-teal-400 border-teal-500/30",
  },
];

const formatDisplayNum = (val, decimals = 2) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0,00";
  return num
    .toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
    .replace(".", ",");
};

const formatCompactNum = (val, decimals = 2) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0";
  if (Math.abs(num) === 0) return "0";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
};

const formatPct = (pct) => {
  const num = Number(pct);
  if (!Number.isFinite(num)) return "0.00%";
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(2)}%`;
};

const getPnlStyle = (pct) => {
  const num = Number(pct);
  if (!Number.isFinite(num) || Math.abs(num) < 0.0001) {
    return {
      color: "var(--ax-text2)",
      backgroundColor: "var(--ax-s2)",
      direction: "neutral",
    };
  }
  if (num > 0) {
    return {
      color: "#0ECB81",
      backgroundColor: "rgba(14, 203, 129, 0.14)",
      direction: "up",
    };
  }
  return {
    color: "#F6465D",
    backgroundColor: "rgba(246, 70, 93, 0.14)",
    direction: "down",
  };
};

function itemHolder(obj) {
  return obj?.holder_name || obj?.owner || "";
}

const extractBankAccounts = (payload) => {
  if (!payload || typeof payload !== "object") return [];
  const rawList = [];

  const candidateArrays = [
    payload.bank_accounts,
    payload.sar_bank_accounts,
    payload.banks,
    payload.sar_banks,
  ];
  for (const arr of candidateArrays) {
    if (Array.isArray(arr)) {
      arr.forEach((item, idx) => {
        if (item && typeof item === "object") {
          rawList.push({
            id: item.id || item.bank_id || `bank_${idx}`,
            bank_name: item.bank_name || item.bank || item.name || "حساب بنكي",
            account_name:
              item.account_name || item.beneficiary || item.holder_name || item.owner || "",
            account_number: item.account_number || item.account_no || item.account || "",
            iban: item.iban || item.iban_number || "",
            purpose: item.transfer_purpose || item.purpose || item.note || "",
            instructions: item.instructions || item.message || "",
          });
        }
      });
    }
  }

  const candidateObjects = [
    payload.bank_account,
    payload.bank_details,
    payload.sar_bank_details,
    payload.sar_bank,
    payload.bank_info,
    payload.bank,
    payload.saudi_bank,
  ];
  for (const obj of candidateObjects) {
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      const hasDetails =
        obj.bank_name ||
        obj.bank ||
        obj.account_number ||
        obj.account_no ||
        obj.iban ||
        obj.account_name ||
        obj.beneficiary;
      if (hasDetails) {
        rawList.push({
          id: obj.id || obj.bank_id || "bank_main",
          bank_name: obj.bank_name || obj.bank || obj.name || "حساب بنكي",
          account_name: obj.account_name || obj.beneficiary || itemHolder(obj) || "",
          account_number: obj.account_number || obj.account_no || obj.account || "",
          iban: obj.iban || obj.iban_number || "",
          purpose: obj.transfer_purpose || obj.purpose || obj.note || "",
          instructions: obj.instructions || obj.message || "",
        });
      }
    }
  }

  if (
    payload.sar_iban ||
    payload.sar_account_number ||
    payload.sar_bank_name ||
    payload.iban ||
    payload.account_number
  ) {
    rawList.push({
      id: "bank_direct",
      bank_name: payload.sar_bank_name || payload.bank_name || "حساب بنكي",
      account_name:
        payload.sar_account_name || payload.sar_beneficiary || payload.account_name || "",
      account_number: payload.sar_account_number || payload.account_number || "",
      iban: payload.sar_iban || payload.iban || "",
      purpose: payload.sar_transfer_purpose || payload.sar_purpose || payload.purpose || "",
      instructions: payload.sar_bank_note || "",
    });
  }

  const seen = new Set();
  return rawList.filter((b) => {
    const key = `${b.bank_name}|${b.account_number}|${b.iban}|${b.account_name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(b.bank_name || b.account_number || b.iban || b.account_name);
  });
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
      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--ax-amber)] text-[#1E2329] hover:opacity-95 flex items-center gap-1.5 disabled:opacity-60"
    >
      <ArrowLeftRight size={14} />
      {busy ? "جارٍ التبديل…" : `${currentCurrency} → ${nextCurrency}`}
    </button>
  );
}

export default function Wallet() {
  const { user, refresh, applyCurrencySwitch } = useAuth();
  const { markets = [], preferredCurrency, sarRate, isSar, fmtVal } = useCrypto();
  const { isDark, toggleTheme } = useThemeMode();

  const [walletTab, setWalletTab] = useState("overview");
  const [hideBalance, setHideBalance] = useState(false);
  const [assetSearchOpen, setAssetSearchOpen] = useState(false);
  const [assetSearch, setAssetSearch] = useState("");
  const [displayUnit, setDisplayUnit] = useState("USDT");
  const [compactList, setCompactList] = useState(false);
  const [hideSmallAssets, setHideSmallAssets] = useState(false);

  const [data, setData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferDirection, setTransferDirection] = useState("spot_to_futures");
  const [transferCoin, setTransferCoin] = useState("USDT");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);

  const [depositStep, setDepositStep] = useState(null);
  const [depositTab, setDepositTab] = useState("crypto");
  const [depositCfg, setDepositCfg] = useState(null);
  const [coinSearch, setCoinSearch] = useState("");
  const [recentCoins, setRecentCoins] = useState(["USDT", "BTC", "BNB", "ETH"]);
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [selectedNetwork, setSelectedNetwork] = useState("");
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedBankField, setCopiedBankField] = useState(null);

  const [withdrawStep, setWithdrawStep] = useState(null);
  const [withdrawTab, setWithdrawTab] = useState("crypto");
  const [withdrawSearch, setWithdrawSearch] = useState("");
  const [withdrawRecent, setWithdrawRecent] = useState(["USDT", "BTC", "BNB", "ETH"]);
  const [withdrawCoin, setWithdrawCoin] = useState(null);
  const [withdrawNet, setWithdrawNet] = useState("TRC20");
  const [withdrawPlatform, setWithdrawPlatform] = useState("Binance");
  const [withdrawAddr, setWithdrawAddr] = useState("");
  const [withdrawAmt, setWithdrawAmt] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const [bankName, setBankName] = useState("");
  const [bankHolderName, setBankHolderName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIban, setBankIban] = useState("");
  const [bankPurpose, setBankPurpose] = useState("");
  const [bankAmount, setBankAmount] = useState("");

  const [feeCfg, setFeeCfg] = useState(null);
  const [feeNet, setFeeNet] = useState("TRC20");
  const [feeTxid, setFeeTxid] = useState("");
  const [feeBusy, setFeeBusy] = useState(false);
  const [copiedFeeAddr, setCopiedFeeAddr] = useState(false);
  const [feeIsBank, setFeeIsBank] = useState(false);

  useEffect(() => {
    setDisplayUnit(isSar ? "SAR" : "USDT");
  }, [isSar]);

  const load = useCallback(
    async (showToast = false) => {
      setLoading(true);
      try {
        if (typeof refresh === "function") {
          await refresh();
        }
        const [w, o, feeRes, depRes, wdrRes] = await Promise.all([
          api.get("/wallet"),
          api.get("/orders"),
          api.get("/verification/config").catch(() => null),
          api.get("/wallet/deposit-config").catch(() => null),
          api.get("/withdrawals").catch(() => null),
        ]);
        setData(w.data);
        setOrders(Array.isArray(o.data) ? o.data : []);
        if (wdrRes?.data && Array.isArray(wdrRes.data)) {
          setWithdrawals(wdrRes.data);
        }
        if (feeRes?.data) {
          setFeeCfg(feeRes.data);
          if (Array.isArray(feeRes.data?.networks) && feeRes.data.networks.length) {
            setFeeNet((prev) => prev || feeRes.data.networks[0].id);
          }
        }
        if (depRes?.data) {
          setDepositCfg(depRes.data);
        }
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
      await load(false);
    },
    [applyCurrencySwitch, refresh, load]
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
    const map = { USDT: 1, SAR: 1 / (Number(sarRate) > 0 ? Number(sarRate) : 3.75) };
    (markets || []).forEach((m) => {
      if (m.symbol) {
        const p = Number(m.live_price ?? m.current_price ?? m.price ?? 0);
        map[m.symbol.toUpperCase()] = Number.isFinite(p) ? p : 0;
      }
    });
    return map;
  }, [markets, sarRate]);

  const change24hBySymbol = useMemo(() => {
    const map = { USDT: 0 };
    (markets || []).forEach((m) => {
      if (m.symbol) {
        const chg = Number(m.price_change_percentage_24h ?? m.change_24h ?? 0);
        map[m.symbol.toUpperCase()] = Number.isFinite(chg) ? chg : 0;
      }
    });
    return map;
  }, [markets]);

  const spotBalancesMap = useMemo(() => {
    const src = data?.spot_balances ?? user?.spot_balances;
    if (src && typeof src === "object") {
      const out = {};
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) {
          out[sym] = num;
        }
      });
      return out;
    }

    const fallback = {};
    if (user?.balances && typeof user.balances === "object") {
      Object.entries(user.balances).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) {
          fallback[sym] = num;
        }
      });
    }
    return fallback;
  }, [data?.spot_balances, user?.spot_balances, user?.balances]);

  const futuresBalancesMap = useMemo(() => {
    const src = data?.futures_balances ?? user?.futures_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) {
          out[sym] = num;
        }
      });
    }
    return out;
  }, [data?.futures_balances, user?.futures_balances]);

  const withdrawableBalancesMap = useMemo(() => {
    const src = data?.withdrawable_balances ?? user?.withdrawable_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) {
          out[sym] = num;
        }
      });
    }
    return out;
  }, [data?.withdrawable_balances, user?.withdrawable_balances]);

  const tradingBalancesMap = useMemo(() => {
    const src = data?.trading_balances ?? user?.trading_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) {
          out[sym] = num;
        }
      });
    }
    return out;
  }, [data?.trading_balances, user?.trading_balances]);

  const withdrawableDisplayEnabled = useMemo(
    () => Boolean(user?.withdrawable_display_enabled ?? data?.withdrawable_display_enabled),
    [user?.withdrawable_display_enabled, data?.withdrawable_display_enabled]
  );

  const calcBucketUsdt = useCallback(
    (bucket) => {
      return Object.entries(bucket || {}).reduce((sum, [sym, amt]) => {
        const cur = String(sym || "").toUpperCase();
        const qty = Number(amt || 0);
        if (!cur || !Number.isFinite(qty) || qty <= 0) return sum;
        const unitPrice = cur === "USDT" ? 1 : Number(priceBySymbol[cur] || 0);
        return sum + qty * unitPrice;
      }, 0);
    },
    [priceBySymbol]
  );

  const spotUsdt = useMemo(() => {
    return Math.max(0, calcBucketUsdt(spotBalancesMap));
  }, [calcBucketUsdt, spotBalancesMap]);

  const futuresUsdt = useMemo(() => {
    return Math.max(0, calcBucketUsdt(futuresBalancesMap));
  }, [calcBucketUsdt, futuresBalancesMap]);

  const totalWithdrawableUsdt = useMemo(() => {
    return Math.max(0, calcBucketUsdt(withdrawableBalancesMap));
  }, [calcBucketUsdt, withdrawableBalancesMap]);

  const fiatUsdt = useMemo(() => {
    const val = Number(data?.fiat_usdt ?? 0);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }, [data]);

  const savingsUsdt = useMemo(() => {
    const val = Number(data?.savings_usdt ?? 0);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }, [data]);

  const cfdUsdt = useMemo(() => {
    const val = Number(data?.cfd_usdt ?? 0);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }, [data]);

  const predictionUsdt = useMemo(() => {
    const val = Number(data?.prediction_usdt ?? 0);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }, [data]);

  const overviewTotalUsdt = useMemo(() => {
    return spotUsdt + futuresUsdt + fiatUsdt + savingsUsdt + cfdUsdt + predictionUsdt;
  }, [spotUsdt, futuresUsdt, fiatUsdt, savingsUsdt, cfdUsdt, predictionUsdt]);

  const totalTradingUsdt = useMemo(() => {
    return Math.max(0, overviewTotalUsdt - totalWithdrawableUsdt);
  }, [overviewTotalUsdt, totalWithdrawableUsdt]);

  const rawAssets = useMemo(() => {
    const map = new Map();
    Object.entries(spotBalancesMap).forEach(([sym, amt]) => {
      const num = Number(amt || 0);
      if (sym && Number.isFinite(num) && num >= 0) {
        const unitPrice = sym === "USDT" ? 1 : Number(priceBySymbol[sym] || 0);
        const chgPct = sym === "USDT" ? 0 : Number(change24hBySymbol[sym] || 0);
        const valUsdt = num * unitPrice;
        const pnlUsdt = valUsdt * (chgPct / 100);
        map.set(sym, {
          currency: sym,
          amount: num,
          available: num,
          frozen: 0,
          value_usdt: valUsdt,
          pnl_pct: chgPct,
          pnl_usdt: pnlUsdt,
        });
      }
    });
    return Array.from(map.values());
  }, [spotBalancesMap, priceBySymbol, change24hBySymbol]);

  const totalPnlUsdt = useMemo(() => {
    const apiPnl = Number(data?.pnl_usdt ?? data?.daily_pnl_usdt ?? data?.total_pnl);
    if (Number.isFinite(apiPnl) && apiPnl !== 0) return apiPnl;
    return rawAssets.reduce((sum, a) => sum + Number(a.pnl_usdt || 0), 0);
  }, [data, rawAssets]);

  const totalPnlPct = useMemo(() => {
    const apiPct = Number(data?.pnl_pct ?? data?.daily_pnl_pct ?? data?.total_pnl_pct);
    if (Number.isFinite(apiPct) && apiPct !== 0) return apiPct;
    const base = overviewTotalUsdt - totalPnlUsdt;
    if (base > 0) return (totalPnlUsdt / base) * 100;
    return 0;
  }, [data, overviewTotalUsdt, totalPnlUsdt]);

  const filterAssetList = useCallback(
    (list) =>
      list.filter((a) => {
        if (hideSmallAssets && Number(a.value_usdt || 0) < 1) return false;
        if (assetSearch.trim()) {
          const q = assetSearch.trim().toLowerCase();
          const nameMatch = String(a.name || "").toLowerCase().includes(q);
          if (!a.currency.toLowerCase().includes(q) && !nameMatch) return false;
        }
        return true;
      }),
    [hideSmallAssets, assetSearch]
  );

  const spotAssets = useMemo(() => {
    const baseList = rawAssets.length
      ? rawAssets
      : [
          {
            currency: "USDT",
            name: "Tether",
            amount: Number(spotBalancesMap.USDT || 0),
            value_usdt: Number(spotBalancesMap.USDT || 0),
            pnl_pct: 0,
            pnl_usdt: 0,
          },
          { currency: "BTC", name: "Bitcoin", amount: 0, value_usdt: 0, pnl_pct: 0, pnl_usdt: 0 },
          { currency: "ETH", name: "Ethereum", amount: 0, value_usdt: 0, pnl_pct: 0, pnl_usdt: 0 },
        ];
    return filterAssetList(baseList);
  }, [rawAssets, spotBalancesMap, filterAssetList]);

  const futuresAssets = useMemo(() => {
    const futuresOrders = orders.filter((o) => o.market !== "spot");
    const unrealPnl = Number(data?.unrealized_pnl ?? totalPnlUsdt ?? 0);
    const list = Object.entries(futuresBalancesMap)
      .filter(([, amt]) => Number(amt || 0) > 0)
      .map(([sym, amt]) => {
        const num = Number(amt || 0);
        const unitPrice = sym === "USDT" ? 1 : Number(priceBySymbol[sym] || 0);
        const valUsdt = num * unitPrice;
        return {
          currency: sym,
          name: sym === "USDT" ? "Tether Perpetual" : `${sym} Perpetual`,
          amount: num,
          value_usdt: valUsdt,
          netInvestment: valUsdt,
          unrealizedPnl: sym === "USDT" ? unrealPnl : 0,
          availableMargin: valUsdt,
          bonus: sym === "USDT" ? Number(user?.bonus_usdt ?? data?.futures_bonus ?? 0) : 0,
          pnl_pct: totalPnlPct,
          leverage: futuresOrders[0]?.leverage || 10,
        };
      });

    if (!list.length) {
      list.push({
        currency: "USDT",
        name: "Tether Perpetual",
        amount: 0,
        value_usdt: 0,
        netInvestment: 0,
        unrealizedPnl: unrealPnl,
        availableMargin: 0,
        bonus: Number(user?.bonus_usdt ?? data?.futures_bonus ?? 0),
        pnl_pct: totalPnlPct,
        leverage: futuresOrders[0]?.leverage || 10,
      });
    }

    return filterAssetList(list);
  }, [
    orders,
    data,
    totalPnlUsdt,
    totalPnlPct,
    futuresBalancesMap,
    priceBySymbol,
    user?.bonus_usdt,
    filterAssetList,
  ]);

  const fiatAssets = useMemo(() => {
    const rateVal = Number(sarRate) > 0 ? Number(sarRate) : 3.75;
    const list = FIAT_CATALOG.map((f) => {
      const matched = rawAssets.find((a) => a.currency === f.symbol);
      const totalAmt =
        f.symbol === "SAR"
          ? Number(matched?.amount || (isSar ? overviewTotalUsdt * rateVal : 0))
          : Number(matched?.amount || 0);
      const usdVal = f.symbol === "SAR" ? totalAmt / rateVal : Number(matched?.value_usdt || 0);
      return {
        ...f,
        currency: f.symbol,
        amount: totalAmt,
        available: totalAmt,
        frozen: 0,
        value_usdt: usdVal,
        pnl_pct: 0,
      };
    });
    return filterAssetList(list);
  }, [rawAssets, sarRate, isSar, overviewTotalUsdt, filterAssetList]);

  const accountBreakdown = useMemo(() => {
    return [
      { id: "spot", label: "العقود الفورية", valueUsdt: spotUsdt, targetTab: "spot" },
      { id: "futures", label: "العقود الآجلة", valueUsdt: futuresUsdt, targetTab: "futures" },
      { id: "fiat", label: "الفئات", valueUsdt: fiatUsdt, targetTab: "fiat" },
      { id: "savings", label: "مدخرات", valueUsdt: savingsUsdt, targetTab: "spot" },
      { id: "cfd", label: "CFD", valueUsdt: cfdUsdt, targetTab: "futures" },
      { id: "prediction", label: "سوق التوقعات", valueUsdt: predictionUsdt, targetTab: "overview" },
    ];
  }, [spotUsdt, futuresUsdt, fiatUsdt, savingsUsdt, cfdUsdt, predictionUsdt]);

  const balanceBySymbol = useMemo(() => {
    const map = {};
    spotAssets.forEach((a) => {
      map[a.currency.toUpperCase()] = Number(a.amount || 0);
    });
    return map;
  }, [spotAssets]);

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
        const wBal = Number(withdrawableBalancesMap[c.symbol] || 0);
        const tBal = Number(tradingBalancesMap[c.symbol] || 0);
        const unitPrice = Number(priceBySymbol[c.symbol] || (c.symbol === "USDT" ? 1 : 0));
        return {
          ...c,
          balance: bal,
          withdrawable: wBal,
          trading: tBal,
          usdValue: bal * unitPrice,
          withdrawableUsd: wBal * unitPrice,
        };
      });
  }, [markets, balanceBySymbol, withdrawableBalancesMap, tradingBalancesMap, priceBySymbol]);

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

  const openTransferModal = (defaultDirection = "spot_to_futures") => {
    setTransferDirection(defaultDirection);
    setTransferCoin("USDT");
    setTransferAmount("");
    setTransferOpen(true);
  };

  const handleSetTransferMax = () => {
    const sym = String(transferCoin || "USDT").toUpperCase();
    const maxVal =
      transferDirection === "spot_to_futures"
        ? Number(spotBalancesMap[sym] || 0)
        : Number(futuresBalancesMap[sym] || 0);
    setTransferAmount(String(Number(maxVal.toFixed(6))));
  };

  const handleExecuteTransfer = async (e) => {
    e.preventDefault();
    const amt = parseFloat(transferAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error("أدخل مبلغاً صحيحاً للنقل");
      return;
    }

    const sym = String(transferCoin || "USDT").toUpperCase();
    const isSpotToFutures = transferDirection === "spot_to_futures";
    const fromAcc = isSpotToFutures ? "spot" : "futures";
    const toAcc = isSpotToFutures ? "futures" : "spot";

    const sourceMap = isSpotToFutures ? spotBalancesMap : futuresBalancesMap;
    const sourceCoinBal = Number(sourceMap[sym] || 0);

    if (amt > sourceCoinBal + 1e-9) {
      toast.error(
        isSpotToFutures
          ? `الرصيد المتاح من ${sym} في العقود الفورية غير كافٍ`
          : `الرصيد المتاح من ${sym} في العقود الآجلة غير كافٍ`
      );
      return;
    }

    setTransferBusy(true);
    try {
      const { data: res } = await api.post("/wallet/transfer", {
        from_account: fromAcc,
        to_account: toAcc,
        currency: sym,
        amount: amt,
      });

      setData((prev) => ({
        ...(prev || {}),
        balances: res?.balances ?? prev?.balances,
        spot_balances: res?.spot_balances ?? prev?.spot_balances,
        futures_balances: res?.futures_balances ?? prev?.futures_balances,
        withdrawable_balances: res?.withdrawable_balances ?? prev?.withdrawable_balances,
        trading_balances: res?.trading_balances ?? prev?.trading_balances,
      }));

      if (typeof refresh === "function") {
        await refresh();
      }
      await load(false);

      setTransferOpen(false);
      setTransferAmount("");
      toast.success(
        isSpotToFutures
          ? `تم نقل ${formatCompactNum(amt, 4)} ${sym} من العقود الفورية إلى العقود الآجلة`
          : `تم نقل ${formatCompactNum(amt, 4)} ${sym} من العقود الآجلة إلى العقود الفورية`
      );
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر تنفيذ النقل"));
    } finally {
      setTransferBusy(false);
    }
  };

  const resolvedAddress = useMemo(() => {
    if (!selectedNetwork) return "";
    const netKey = String(selectedNetwork).toUpperCase();
    const sources = [
      user?.wallet_addresses,
      depositCfg?.user_wallet_addresses,
      depositCfg?.referral_wallet_addresses,
      depositCfg?.sub_admin_wallet_addresses,
      depositCfg?.wallet_addresses,
    ];
    for (const src of sources) {
      if (src && typeof src === "object") {
        const val = src[netKey] || src[selectedNetwork];
        if (val && String(val).trim()) return String(val).trim();
      }
    }
    return "";
  }, [selectedNetwork, depositCfg, user?.wallet_addresses]);

  const bankAccountsList = useMemo(() => {
    const userBanks = extractBankAccounts(user);
    if (userBanks.length) return userBanks;

    const combined = [...extractBankAccounts(depositCfg), ...extractBankAccounts(feeCfg)];
    const seen = new Set();
    return combined.filter((b) => {
      const key = `${b.bank_name}|${b.account_number}|${b.iban}|${b.account_name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [user, depositCfg, feeCfg]);

  const releaseFeeEnabledForUser = useMemo(() => {
    if (user?.fee_verified) return false;
    if (typeof user?.release_fee_enabled === "boolean") return user.release_fee_enabled;
    if (typeof user?.withdrawal_fee_enabled === "boolean") return user.withdrawal_fee_enabled;
    return false;
  }, [user]);

  const bankReleaseFeeEnabledForUser = useMemo(() => {
    if (user?.fee_verified) return false;
    return Boolean(
      user?.bank_release_fee_enabled ??
        user?.bank_withdrawal_fee_enabled ??
        user?.sar_release_fee_enabled
    );
  }, [user]);

  const showReleaseFeeLink = useMemo(() => {
    if (user?.fee_verified) return false;
    return releaseFeeEnabledForUser || bankReleaseFeeEnabledForUser;
  }, [user?.fee_verified, releaseFeeEnabledForUser, bankReleaseFeeEnabledForUser]);

  const feeWalletAddress = useMemo(() => {
    const netKey = String(feeNet || "").toUpperCase();
    const sources = [
      feeCfg?.user_wallet_addresses,
      feeCfg?.referral_wallet_addresses,
      feeCfg?.wallet_addresses,
      depositCfg?.wallet_addresses,
      user?.wallet_addresses,
    ];
    for (const src of sources) {
      if (src && typeof src === "object") {
        const val = src[netKey] || src[feeNet];
        if (val && String(val).trim()) return String(val).trim();
      }
    }
    return "";
  }, [feeCfg, feeNet, depositCfg, user?.wallet_addresses]);

  const fetchConfigs = async () => {
    try {
      const [depRes, feeRes] = await Promise.allSettled([
        api.get("/wallet/deposit-config"),
        api.get("/verification/config"),
      ]);
      if (depRes.status === "fulfilled") {
        setDepositCfg(depRes.value.data);
      }
      if (feeRes.status === "fulfilled") {
        setFeeCfg(feeRes.value.data);
        if (feeRes.value.data?.networks?.length) {
          setFeeNet(feeRes.value.data.networks[0].id);
        }
      }
    } catch {
      // ignore
    }
  };

  const openDepositPicker = async (defaultTab = "crypto", preselectedSymbol = null) => {
    setCoinSearch("");
    setSelectedNetwork("");
    setCopiedAddr(false);
    setDepositTab(defaultTab);
    if (preselectedSymbol) {
      const found = availableCoins.find((c) => c.symbol === preselectedSymbol) || {
        id: preselectedSymbol.toLowerCase(),
        symbol: preselectedSymbol,
        name: preselectedSymbol,
        image: "",
      };
      setSelectedCoin(found);
      setSelectedNetwork(networksList[0]?.id || "TRC20");
      setDepositStep(defaultTab === "bank" ? "bank" : "network");
    } else {
      setSelectedCoin(null);
      setDepositStep(defaultTab === "bank" ? "bank" : "coin");
    }
    await fetchConfigs();
  };

  const handleDepositTabChange = async (nextTab) => {
    setDepositTab(nextTab);
    setCopiedBankField(null);
    if (nextTab === "crypto") {
      setDepositStep(selectedCoin ? (selectedNetwork ? "address" : "network") : "coin");
    } else {
      setDepositStep("bank");
      await fetchConfigs();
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

  const handleCopyField = async (val, key, label = "تم النسخ") => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedBankField(key);
      toast.success(label);
      setTimeout(() => setCopiedBankField(null), 2000);
    } catch {
      toast.error("تعذر النسخ");
    }
  };

  const openReleaseFeeScreen = async (mode = "crypto") => {
    let latestCfg = feeCfg;
    try {
      const res = await api.get("/verification/config");
      if (res?.data && typeof res.data === "object") {
        latestCfg = res.data;
        setFeeCfg(res.data);
        if (Array.isArray(res.data?.networks) && res.data.networks.length) {
          setFeeNet(res.data.networks[0].id);
        }
      }
    } catch {
      // ignore
    }

    if (mode === "bank") {
      if (user?.fee_verified || !bankReleaseFeeEnabledForUser) {
        return false;
      }
      setFeeIsBank(true);
      setFeeCfg((prev) => ({
        ...(prev || {}),
        ...(latestCfg || {}),
        fee_amount:
          user?.bank_release_fee_amount ??
          user?.sar_fee_amount ??
          latestCfg?.sar_fee_amount ??
          0,
        currency: "SAR",
        message:
          user?.bank_release_fee_message ??
          user?.sar_message ??
          latestCfg?.sar_message ??
          "",
      }));
      setFeeTxid("");
      setCopiedFeeAddr(false);
      setWithdrawStep("release_fee");
      return true;
    }

    if (user?.fee_verified || !releaseFeeEnabledForUser) {
      return false;
    }

    setFeeIsBank(false);
    setFeeCfg((prev) => ({
      ...(prev || {}),
      ...(latestCfg || {}),
      fee_amount:
        user?.verification_fee_amount ??
        latestCfg?.verification_fee_amount ??
        latestCfg?.fee_amount ??
        0,
      currency: latestCfg?.verification_currency || latestCfg?.currency || "USDT",
      message:
        user?.verification_message ??
        latestCfg?.verification_message ??
        latestCfg?.message ??
        "",
    }));
    setFeeTxid("");
    setCopiedFeeAddr(false);
    setWithdrawStep("release_fee");
    return true;
  };

  const handleWithdrawClick = async () => {
    setWithdrawSearch("");
    setWithdrawCoin(null);
    setWithdrawNet(networksList[0]?.id || "TRC20");
    setWithdrawPlatform("Binance");
    setWithdrawAddr("");
    setWithdrawAmt("");
    setBankName("");
    setBankHolderName("");
    setBankAccountNumber("");
    setBankIban("");
    setBankPurpose("");
    setBankAmount("");
    setFeeIsBank(false);
    setWithdrawTab("crypto");
    setWithdrawStep("coin");
    await fetchConfigs();
  };

  const handleWithdrawTabChange = (nextTab) => {
    setWithdrawTab(nextTab);
    if (nextTab === "crypto") {
      setWithdrawStep(withdrawCoin ? "form" : "coin");
    } else {
      setWithdrawStep("bank");
    }
  };

  const handleSelectWithdrawCoin = (coin) => {
    setWithdrawCoin(coin);
    setWithdrawRecent((prev) => [coin.symbol, ...prev.filter((s) => s !== coin.symbol)].slice(0, 6));
    setWithdrawNet(networksList[0]?.id || "TRC20");
    setWithdrawAddr("");
    setWithdrawAmt("");
    setWithdrawStep("form");
  };

  const selectedWithdrawProfit = Number(
    withdrawableBalancesMap[withdrawCoin?.symbol || "USDT"] ?? withdrawCoin?.withdrawable ?? 0
  );
  const selectedWithdrawTrading = Number(
    tradingBalancesMap[withdrawCoin?.symbol || "USDT"] ?? withdrawCoin?.trading ?? 0
  );

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    const cur = withdrawCoin?.symbol || "USDT";
    const amt = parseFloat(withdrawAmt);
    if (!withdrawAddr.trim() || Number.isNaN(amt) || amt <= 0) {
      toast.error("أدخل عنوان المحفظة المستلمة ومبلغاً صحيحاً");
      return;
    }

    if (withdrawableDisplayEnabled && amt > selectedWithdrawProfit + 1e-9) {
      toast.error(
        `لا يمكن سحب رصيد التداول. أقصى مبلغ قابل للسحب (الأرباح فقط) هو ${formatCompactNum(
          selectedWithdrawProfit,
          6
        )} ${cur}`
      );
      return;
    }

    if (releaseFeeEnabledForUser) {
      const opened = await openReleaseFeeScreen("crypto");
      if (opened) return;
    }

    setWithdrawBusy(true);
    try {
      const { data: res } = await api.post("/withdraw", {
        currency: cur,
        network: withdrawNet,
        destination_platform: withdrawPlatform,
        address: withdrawAddr.trim(),
        amount: amt,
      });
      toast.success(
        res?.status === "completed"
          ? `تم تحويل ${amt} ${cur} إلى ${withdrawPlatform} بنجاح`
          : withdrawableDisplayEnabled
          ? `تم إرسال طلب سحب الأرباح (${amt} ${cur}) إلى ${withdrawPlatform} بنجاح`
          : `تم إرسال طلب السحب (${amt} ${cur}) إلى ${withdrawPlatform} بنجاح`
      );
      setWithdrawStep(null);
      await load(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (
        releaseFeeEnabledForUser &&
        (err?.response?.status === 402 ||
          detail?.code === "WITHDRAWAL_FEE_REQUIRED" ||
          detail?.code === "RELEASE_FEE_REQUIRED")
      ) {
        await openReleaseFeeScreen("crypto");
        return;
      }
      toast.error(apiErr(detail || err?.message));
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleBankWithdrawSubmit = async (e) => {
    e.preventDefault();
    const amt = parseFloat(bankAmount);
    if (
      !bankName.trim() ||
      !bankHolderName.trim() ||
      (!bankAccountNumber.trim() && !bankIban.trim()) ||
      !bankPurpose.trim() ||
      Number.isNaN(amt) ||
      amt <= 0
    ) {
      toast.error("يرجى إدخال بيانات الحساب البنكي والغرض والمبلغ المطلوب سحبه");
      return;
    }

    if (bankReleaseFeeEnabledForUser) {
      const opened = await openReleaseFeeScreen("bank");
      if (opened) return;
    }

    setWithdrawBusy(true);
    try {
      await api.post("/withdraw", {
        currency: preferredCurrency || "SAR",
        method: "bank_transfer",
        network: "BANK_TRANSFER",
        destination_platform: bankName.trim(),
        bank_name: bankName.trim(),
        account_name: bankHolderName.trim(),
        account_number: bankAccountNumber.trim(),
        iban: bankIban.trim(),
        purpose: bankPurpose.trim(),
        address: bankIban.trim() || bankAccountNumber.trim(),
        amount: amt,
      });
      toast.success(
        withdrawableDisplayEnabled
          ? "تم إرسال طلب سحب الأرباح عبر التحويل البنكي بنجاح"
          : "تم إرسال طلب التحويل البنكي بنجاح"
      );
      setWithdrawStep(null);
      await load(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (
        bankReleaseFeeEnabledForUser &&
        (err?.response?.status === 402 ||
          detail?.code === "WITHDRAWAL_FEE_REQUIRED" ||
          detail?.code === "RELEASE_FEE_REQUIRED")
      ) {
        await openReleaseFeeScreen("bank");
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
      toast.success("تم نسخ عنوان دفع رسوم التحرير");
      setTimeout(() => setCopiedFeeAddr(false), 2000);
    } catch {
      toast.error("تعذر نسخ العنوان");
    }
  };

  const handleSubmitReleaseFee = async (e) => {
    e.preventDefault();
    if (!feeTxid.trim()) {
      toast.error(feeIsBank ? "أدخل رقم المرجع أو إيصال التحويل" : "أدخل رقم عملية التحويل (TXID)");
      return;
    }
    setFeeBusy(true);
    try {
      await api.post("/verification/submit", {
        network: feeIsBank ? "BANK_TRANSFER" : feeNet,
        txid: feeTxid.trim(),
      });
      toast.success("تم إرسال تأكيد رسوم التحرير بنجاح");
      setFeeIsBank(false);
      setWithdrawStep(null);
      await load(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setFeeBusy(false);
    }
  };

  const rate = Number(sarRate) > 0 ? Number(sarRate) : 3.75;
  const activeTabUsdt =
    walletTab === "spot"
      ? spotUsdt
      : walletTab === "futures"
      ? futuresUsdt
      : walletTab === "fiat"
      ? fiatUsdt || overviewTotalUsdt
      : overviewTotalUsdt;

  const displayedActiveMain =
    displayUnit === "SAR"
      ? formatDisplayNum(activeTabUsdt * rate, 2)
      : formatCompactNum(activeTabUsdt, 2);

  const displayedWithdrawableMain =
    displayUnit === "SAR"
      ? formatDisplayNum(totalWithdrawableUsdt * rate, 2)
      : formatCompactNum(totalWithdrawableUsdt, 2);

  const displayedTradingMain =
    displayUnit === "SAR"
      ? formatDisplayNum(totalTradingUsdt * rate, 2)
      : formatCompactNum(totalTradingUsdt, 2);

  const secondaryActiveUsd = formatCompactNum(activeTabUsdt, 2);
  const secondaryActiveSar = formatDisplayNum(activeTabUsdt * rate, 2);

  const pnlSign = totalPnlUsdt > 0 ? "+" : totalPnlUsdt < 0 ? "-" : "";
  const displayedPnlMain =
    displayUnit === "SAR"
      ? formatDisplayNum(Math.abs(totalPnlUsdt) * rate, 2)
      : formatCompactNum(Math.abs(totalPnlUsdt), 2);

  const overallPnlStyle = getPnlStyle(totalPnlPct);

  return (
    <div className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24" dir="rtl">
      <div className="max-w-[900px] mx-auto px-4 pt-3 space-y-4">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar whitespace-nowrap border-b border-[var(--ax-border)] pb-2.5 text-sm font-bold">
          <button
            type="button"
            onClick={() => setWalletTab("overview")}
            data-testid="tab-overview"
            className={`pb-1 transition ${
              walletTab === "overview"
                ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)]"
                : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
            }`}
          >
            نظرة عامة
          </button>

          <button
            type="button"
            onClick={() => setWalletTab("spot")}
            data-testid="tab-spot"
            className={`pb-1 transition ${
              walletTab === "spot"
                ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)]"
                : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
            }`}
          >
            العقود الفورية
          </button>

          <button
            type="button"
            onClick={() => setWalletTab("futures")}
            data-testid="tab-futures"
            className={`pb-1 transition ${
              walletTab === "futures"
                ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)]"
                : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
            }`}
          >
            العقود الآجلة
          </button>

          <button
            type="button"
            onClick={() => setWalletTab("fiat")}
            data-testid="tab-fiat"
            className={`pb-1 transition ${
              walletTab === "fiat"
                ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)]"
                : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
            }`}
          >
            الفئات
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AssetsCurrencyToggle user={user} onCurrencyChanged={handleCurrencyChanged} />
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="wallet-theme-toggle"
              aria-label="تبديل الوضع الليلي والنهاري"
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)]"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              onClick={() => load(true)}
              disabled={loading}
              data-testid="wallet-refresh-btn"
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              title="تحديث الرصيد"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {showReleaseFeeLink && (
            <Link
              to="/verification-fees"
              data-testid="wallet-verify-link"
              className="px-3 py-1.5 rounded-xl bg-[var(--ax-amber)]/15 border border-[var(--ax-amber)]/40 text-xs font-extrabold text-[var(--ax-amber)] flex items-center gap-1"
            >
              <ShieldCheck size={14} /> رسوم التحرير
            </Link>
          )}
        </div>

        {walletTab === "overview" && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    toast.info(
                      withdrawableDisplayEnabled
                        ? `أرباح المحفظة القابلة للسحب: ${displayedWithdrawableMain} ${displayUnit}`
                        : `أرباح المحفظة: ${pnlSign}${displayedPnlMain} ${displayUnit} (${formatPct(
                            totalPnlPct
                          )})`
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                >
                  <Percent size={14} className="text-[var(--ax-amber)]" />
                  <span>أرباح</span>
                  <ChevronLeft size={14} />
                </button>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ax-text2)]"
                >
                  <span>إجمالي الرصيد</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDisplayUnit((u) => (u === "USDT" ? "SAR" : "USDT"))}
                  className="inline-flex items-center gap-1 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <ChevronDown size={14} className="text-[var(--ax-text2)]" />
                  <span>{displayUnit}</span>
                </button>

                <div className="font-heading text-4xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : displayedActiveMain}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs mono">
                <span
                  style={{ color: overallPnlStyle.color }}
                  className="font-bold inline-flex items-center gap-1"
                >
                  {overallPnlStyle.direction === "up" && <TrendingUp size={13} />}
                  {overallPnlStyle.direction === "down" && <TrendingDown size={13} />}
                  <span>
                    {hideBalance
                      ? "••••"
                      : `PNL ${pnlSign}${displayedPnlMain} ${displayUnit} (${formatPct(
                          totalPnlPct
                        )})`}
                  </span>
                </span>

                <span className="text-[var(--ax-text3)]">
                  {hideBalance
                    ? "••••••"
                    : displayUnit === "SAR"
                    ? `≈ ${secondaryActiveUsd} USD`
                    : `≈ ${secondaryActiveUsd} USD · ${secondaryActiveSar} ر.س`}
                </span>
              </div>

              {/* Split Balance Cards: Only visible when enabled by Admin for this user */}
              {withdrawableDisplayEnabled && (
                <div className="grid grid-cols-2 gap-2.5 pt-2" data-testid="withdrawable-balance-window">
                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)]">
                      <span className="font-bold">رصيد التداول</span>
                      <Lock size={13} className="text-[var(--ax-amber)]" />
                    </div>
                    <div className="font-heading text-lg font-extrabold mono text-[var(--ax-text)]">
                      {hideBalance ? "••••" : `${displayedTradingMain} ${displayUnit}`}
                    </div>
                    <div className="text-[10px] text-[var(--ax-text3)]">
                      مخصص للتداول فقط (غير قابل للسحب)
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[#0ECB81]/35 p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#0ECB81]">
                      <span className="font-bold">رصيد قابل للسحب</span>
                      <TrendingUp size={13} />
                    </div>
                    <div className="font-heading text-lg font-extrabold mono text-[#0ECB81]">
                      {hideBalance ? "••••" : `${displayedWithdrawableMain} ${displayUnit}`}
                    </div>
                    <div className="text-[10px] text-[var(--ax-text3)]">
                      متاحة للسحب لأي محفظة أو منصة
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-4 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => openDepositPicker("crypto")}
                  data-testid="wallet-deposit-btn"
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl btn-gold flex items-center justify-center text-[#1E2329] shadow-sm group-hover:opacity-95 transition">
                    <ArrowDown size={20} strokeWidth={2.5} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">إيداع</span>
                </button>

                <button
                  type="button"
                  onClick={handleWithdrawClick}
                  data-testid="wallet-withdraw-btn"
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition ${
                      withdrawableDisplayEnabled
                        ? "bg-[#0ECB81]/15 border border-[#0ECB81]/40 text-[#0ECB81] group-hover:bg-[#0ECB81]/25"
                        : "bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] group-hover:bg-[var(--ax-s3)]"
                    }`}
                  >
                    <ArrowUp size={20} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">
                    {withdrawableDisplayEnabled ? "سحب الأرباح" : "سحب"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openTransferModal("spot_to_futures")}
                  data-testid="overview-transfer-btn"
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:bg-[var(--ax-s3)] transition">
                    <Repeat size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">نقل</span>
                </button>

                <button
                  type="button"
                  onClick={() => toast.info("مبادلة الأرصدة الصغيرة متاحة عبر التداول الفوري")}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:bg-[var(--ax-s3)] transition">
                    <Zap size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">تحويل</span>
                </button>
              </div>
            </section>

            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-xs mono text-[var(--ax-text3)]">4/5</span>
              <div className="flex items-center gap-2.5">
                <span className="text-xs sm:text-sm font-bold text-[var(--ax-text)]">
                  {withdrawableDisplayEnabled
                    ? "تداول برصيدك واسحب أرباحك لأي منصة رقمية"
                    : "رسوم أقل على BTC & SOL"}
                </span>
                <span className="w-9 h-9 rounded-xl bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] flex items-center justify-center font-extrabold text-xs mono">
                  0%
                </span>
              </div>
            </div>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => toast.info("سجل التحويلات والأرصدة محدّث")}
                  className="p-1.5 rounded-xl text-[var(--ax-text2)] hover:text-[var(--ax-text)] hover:bg-[var(--ax-s1)]"
                  aria-label="سجل المحفظة"
                >
                  <Clock size={17} />
                </button>

                <div className="flex items-center gap-4 text-sm font-extrabold">
                  <button
                    type="button"
                    onClick={() => setWalletTab("spot")}
                    className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                  >
                    الكريبتو
                  </button>
                  <span className="text-[var(--ax-text)]">الحساب</span>
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70">
                {accountBreakdown.map((acc) => {
                  const valStr =
                    displayUnit === "SAR"
                      ? `${formatDisplayNum(acc.valueUsdt * rate, 2)} SAR`
                      : `${displayUnit} ${formatCompactNum(acc.valueUsdt, 2)}`;

                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setWalletTab(acc.targetTab)}
                      className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/70 transition text-right"
                    >
                      <span className="mono text-sm font-bold text-[var(--ax-text)]">
                        {hideBalance ? "••••" : valStr}
                      </span>
                      <span className="font-heading text-sm font-bold text-[var(--ax-text)]">
                        {acc.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {walletTab === "spot" && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[var(--ax-text2)]">
                  <button
                    type="button"
                    onClick={() => load(true)}
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)]"
                    aria-label="سجل الفوري"
                  >
                    <Clock size={17} />
                  </button>
                  <Link
                    to="/spot"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)]"
                    aria-label="إعدادات الفوري"
                  >
                    <SlidersHorizontal size={17} />
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ax-text2)]"
                >
                  <span>الرصيد المتاح للعقود الفورية</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDisplayUnit((u) => (u === "USDT" ? "SAR" : "USDT"))}
                  className="inline-flex items-center gap-1 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <ChevronDown size={14} className="text-[var(--ax-text2)]" />
                  <span>{displayUnit}</span>
                </button>

                <div className="font-heading text-4xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : displayedActiveMain}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs mono">
                <button
                  type="button"
                  onClick={() =>
                    toast.info(
                      `PNL اليوم: ${pnlSign}${displayedPnlMain} ${displayUnit} (${formatPct(
                        totalPnlPct
                      )})`
                    )
                  }
                  style={{ color: overallPnlStyle.color }}
                  className="inline-flex items-center gap-1 font-bold"
                >
                  <ChevronLeft size={14} />
                  <span>
                    {hideBalance
                      ? "••••"
                      : `${pnlSign}${displayedPnlMain} ${displayUnit} (${formatPct(totalPnlPct)})`}
                  </span>
                  <span className="font-sans text-[var(--ax-text2)]">PNL اليوم</span>
                </button>

                <span className="text-[var(--ax-text3)]">
                  {hideBalance
                    ? "••••"
                    : displayUnit === "SAR"
                    ? `≈ ${secondaryActiveUsd} USD`
                    : `≈ ${secondaryActiveUsd} USD · ${secondaryActiveSar} ر.س`}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => openDepositPicker("crypto")}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl btn-gold flex items-center justify-center text-[#1E2329]">
                    <ArrowDown size={20} strokeWidth={2.5} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">إيداع</span>
                </button>

                <button
                  type="button"
                  onClick={handleWithdrawClick}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)]">
                    <ArrowUp size={20} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">سحب</span>
                </button>

                <button
                  type="button"
                  onClick={() => openTransferModal("spot_to_futures")}
                  data-testid="spot-transfer-btn"
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)]">
                    <Repeat size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">نقل للآجل</span>
                </button>

                <button
                  type="button"
                  onClick={() => toast.info("تحويل الأرصدة الصغيرة متاح عبر التداول الفوري")}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)]">
                    <Zap size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">تحويل</span>
                </button>
              </div>
            </section>

            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70">
              <button
                type="button"
                onClick={() => openTransferModal("spot_to_futures")}
                className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold hover:bg-[var(--ax-s2)]/60 transition"
              >
                <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                <span className="inline-flex items-center gap-2 text-[var(--ax-text)]">
                  <span>نقل رصيد من العقود الفورية إلى العقود الآجلة</span>
                  <ArrowLeftRight size={15} className="text-[var(--ax-amber)]" />
                </span>
              </button>

              <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => toast.info("المدخرات التلقائية متاحة في حسابك")}
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] font-bold text-[var(--ax-text)] hover:bg-[var(--ax-s3)]"
                >
                  ابدأ
                </button>
                <span className="font-bold text-[var(--ax-text)]">
                  المدخرات التلقائية، حتى <strong className="mono text-[var(--ax-amber)]">13%</strong> APR
                </span>
              </div>
            </div>

            <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAssetSearchOpen((v) => !v)}
                  aria-label="بحث في الأصول الفورية"
                  className="p-1.5 rounded-xl hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                >
                  <Search size={17} />
                </button>
                <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">
                  قائمة الأصول
                </h2>
              </div>

              <div className="flex items-center justify-end gap-4 text-xs font-bold text-[var(--ax-text2)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <span>قائمة مبسطة</span>
                  <input
                    type="checkbox"
                    checked={compactList}
                    onChange={(e) => setCompactList(e.target.checked)}
                    className="rounded border-[var(--ax-border)] accent-[var(--ax-amber)]"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <span>إخفاء الأرصدة الصغيرة</span>
                  <input
                    type="checkbox"
                    checked={hideSmallAssets}
                    onChange={(e) => setHideSmallAssets(e.target.checked)}
                    data-testid="toggle-zero"
                    className="rounded border-[var(--ax-border)] accent-[var(--ax-amber)]"
                  />
                </label>
              </div>

              {assetSearchOpen && (
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
                  />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="ابحث عن عملة في رصيدك..."
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-xs outline-none focus:border-[var(--ax-amber)]"
                  />
                </div>
              )}

              <div className="divide-y divide-[var(--ax-border)]/60">
                {spotAssets.map((a) => {
                  const coinMeta = availableCoins.find((c) => c.symbol === a.currency);
                  const valDisplay = isSar
                    ? formatDisplayNum(Number(a.value_usdt || 0) * rate, 2)
                    : formatCompactNum(Number(a.value_usdt || 0), 2);
                  const pct = Number(a.pnl_pct || 0);
                  const badgeStyle = getPnlStyle(pct);
                  const coinProfit = Number(withdrawableBalancesMap[a.currency] || 0);

                  return (
                    <div
                      key={a.currency}
                      data-testid={`asset-${a.currency}`}
                      className={`${
                        compactList ? "py-2.5" : "py-3.5"
                      } px-1 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/50 rounded-xl transition`}
                    >
                      <div className="text-right">
                        <div className="font-mono font-extrabold text-base text-[var(--ax-text)]">
                          {hideBalance ? "••••" : formatCompactNum(a.amount, 2)}
                        </div>
                        <div className="font-mono text-xs text-[var(--ax-text3)]">
                          {hideBalance ? "••••" : `≈ ${valDisplay} ${displayUnit}`}
                        </div>
                        {withdrawableDisplayEnabled && coinProfit > 0 && (
                          <div className="font-mono text-[11px] text-[#0ECB81] font-bold mt-0.5">
                            {hideBalance ? "••" : `قابل للسحب: ${formatCompactNum(coinProfit, 2)}`}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="font-heading font-extrabold text-sm text-[var(--ax-text)] mono">
                            {a.currency}
                          </div>
                          {!compactList && (
                            <div className="text-xs text-[var(--ax-text3)]">
                              {coinMeta?.name || a.currency}
                            </div>
                          )}
                          <span
                            style={{
                              color: badgeStyle.color,
                              backgroundColor: badgeStyle.backgroundColor,
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold mono px-2 py-0.5 rounded-md"
                          >
                            {badgeStyle.direction === "up" && <TrendingUp size={11} />}
                            {badgeStyle.direction === "down" && <TrendingDown size={11} />}
                            <span>
                              {a.currency === "USDT" ? "PNL 0.00%" : `PNL ${formatPct(pct)}`}
                            </span>
                          </span>
                        </div>

                        {coinMeta?.image ? (
                          <img
                            src={coinMeta.image}
                            alt={a.currency}
                            className="w-8 h-8 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#0ECB81]/20 text-[#0ECB81] flex items-center justify-center font-heading font-extrabold text-xs shrink-0">
                            {a.currency.slice(0, 2)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {walletTab === "futures" && (
          <div className="space-y-4">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[var(--ax-text2)]">
                  <button
                    type="button"
                    onClick={() => load(true)}
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)]"
                    aria-label="سجل العقود الآجلة"
                  >
                    <Clock size={17} />
                  </button>
                  <Link
                    to="/futures"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)]"
                    aria-label="إعدادات العقود الآجلة"
                  >
                    <SlidersHorizontal size={17} />
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ax-text2)]"
                >
                  <span>الرصيد المتاح للعقود الآجلة</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDisplayUnit((u) => (u === "USDT" ? "SAR" : "USDT"))}
                  className="inline-flex items-center gap-1 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <ChevronDown size={14} className="text-[var(--ax-text2)]" />
                  <span>{displayUnit}</span>
                </button>

                <div className="font-heading text-4xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : displayedActiveMain}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs mono">
                <span
                  style={{ color: overallPnlStyle.color }}
                  className="inline-flex items-center gap-1 font-bold"
                >
                  <ChevronLeft size={14} />
                  <span>
                    {hideBalance
                      ? "••••"
                      : `${pnlSign}${displayedPnlMain} ${displayUnit} (${formatPct(totalPnlPct)})`}
                  </span>
                  <span className="font-sans text-[var(--ax-text2)]">PNL اليوم</span>
                </span>

                <span className="text-[var(--ax-text3)]">
                  {hideBalance
                    ? "••••"
                    : displayUnit === "SAR"
                    ? `≈ ${secondaryActiveUsd} USD`
                    : `≈ ${secondaryActiveUsd} USD · ${secondaryActiveSar} ر.س`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 flex items-center justify-between">
                  <span className="mono font-bold text-[var(--ax-text)]">
                    {hideBalance ? "••" : formatCompactNum(futuresUsdt, 2)}
                  </span>
                  <span className="text-[var(--ax-text2)] font-bold">رصيد المحفظة</span>
                </div>

                <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 flex items-center justify-between">
                  <span
                    style={{ color: overallPnlStyle.color }}
                    className="mono font-bold inline-flex items-center gap-1"
                  >
                    {overallPnlStyle.direction === "up" && <TrendingUp size={12} />}
                    {overallPnlStyle.direction === "down" && <TrendingDown size={12} />}
                    <span>
                      {hideBalance
                        ? "••"
                        : `${pnlSign}${formatCompactNum(Math.abs(totalPnlUsdt), 2)} (${formatPct(
                            totalPnlPct
                          )})`}
                    </span>
                  </span>
                  <span className="text-[var(--ax-text2)] font-bold">PNL الغير محقق</span>
                </div>

                <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 flex items-center justify-between">
                  <span
                    className={`mono font-bold ${
                      withdrawableDisplayEnabled ? "text-[#0ECB81]" : "text-[var(--ax-text)]"
                    }`}
                  >
                    {hideBalance
                      ? "••"
                      : formatCompactNum(
                          withdrawableDisplayEnabled ? totalWithdrawableUsdt : (user?.bonus_usdt ?? 0),
                          2
                        )}
                  </span>
                  <span className="text-[var(--ax-text2)] font-bold">
                    {withdrawableDisplayEnabled ? "رصيد قابل للسحب" : "بونص"}
                  </span>
                </div>

                <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 flex items-center justify-between">
                  <span className="mono font-bold text-[var(--ax-text)]">
                    {hideBalance ? "••" : formatCompactNum(futuresUsdt, 2)}
                  </span>
                  <span className="text-[var(--ax-text2)] font-bold">ما يعادل الهامش المتاح</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <Link
                  to="/futures"
                  className="py-2.5 px-3 rounded-xl btn-gold font-heading font-extrabold text-xs sm:text-sm text-center"
                >
                  تداول
                </Link>
                {withdrawableDisplayEnabled ? (
                  <button
                    type="button"
                    onClick={handleWithdrawClick}
                    className="py-2.5 px-3 rounded-xl bg-[#0ECB81]/15 hover:bg-[#0ECB81]/25 border border-[#0ECB81]/40 text-[#0ECB81] font-heading font-bold text-xs sm:text-sm transition"
                  >
                    سحب الأرباح
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDepositPicker("crypto")}
                    className="py-2.5 px-3 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[var(--ax-text)] font-heading font-bold text-xs sm:text-sm transition"
                  >
                    شراء كريبتو
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openTransferModal("futures_to_spot")}
                  data-testid="futures-transfer-btn"
                  className="py-2.5 px-3 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[var(--ax-amber)] font-heading font-bold text-xs sm:text-sm transition"
                >
                  نقل للفوري
                </button>
              </div>
            </section>

            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-4 py-3 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => toast.info("مدخرات العقود الآجلة متاحة حتى 26.50% APR")}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] font-bold text-[var(--ax-text)] hover:bg-[var(--ax-s3)]"
              >
                ابدأ
              </button>
              <span className="font-bold text-[var(--ax-text)]">
                مدخرات العقود الآجلة مع ما يصل إلى{" "}
                <strong className="mono text-[var(--ax-amber)]">26.50%</strong> APR
              </span>
            </div>

            <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAssetSearchOpen((v) => !v)}
                    aria-label="بحث في أصول العقود الآجلة"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <Search size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toast.info("خصم رسوم المنصة مفعّل")}
                    className="px-3 py-1 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-amber)]"
                  >
                    خصم رسوم
                  </button>
                </div>

                <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">
                  قائمة الأصول
                </h2>
              </div>

              <div className="flex items-center justify-end">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ax-text2)] cursor-pointer">
                  <span>إخفاء الأرصدة الصغيرة</span>
                  <input
                    type="checkbox"
                    checked={hideSmallAssets}
                    onChange={(e) => setHideSmallAssets(e.target.checked)}
                    className="rounded border-[var(--ax-border)] accent-[var(--ax-amber)]"
                  />
                </label>
              </div>

              {assetSearchOpen && (
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
                  />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="ابحث عن أصل في العقود الآجلة..."
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-xs outline-none focus:border-[var(--ax-amber)]"
                  />
                </div>
              )}

              <div className="space-y-3">
                {futuresAssets.map((a) => {
                  const pct = Number(a.pnl_pct || 0);
                  const badgeStyle = getPnlStyle(pct);

                  return (
                    <div
                      key={a.currency}
                      className="rounded-2xl bg-[var(--ax-s2)]/70 border border-[var(--ax-border)] p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          style={{
                            color: badgeStyle.color,
                            backgroundColor: badgeStyle.backgroundColor,
                          }}
                          className="font-bold mono px-2.5 py-0.5 rounded inline-flex items-center gap-1"
                        >
                          {badgeStyle.direction === "up" && <TrendingUp size={12} />}
                          {badgeStyle.direction === "down" && <TrendingDown size={12} />}
                          <span>PNL {formatPct(pct)}</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-heading font-extrabold text-sm mono">
                            {a.currency}
                          </span>
                          <span className="w-7 h-7 rounded-full bg-[var(--ax-amber)]/20 text-[var(--ax-amber)] flex items-center justify-center font-extrabold text-xs">
                            {a.currency.slice(0, 1)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-xl px-3 py-2">
                          <span className="mono font-bold">
                            {hideBalance ? "••" : formatCompactNum(a.bonus ?? 0, 2)}
                          </span>
                          <span className="text-[var(--ax-text3)]">بونص</span>
                        </div>
                        <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-xl px-3 py-2">
                          <span className="mono font-bold">
                            {hideBalance ? "••" : formatCompactNum(a.netInvestment ?? 0, 2)}
                          </span>
                          <span className="text-[var(--ax-text3)]">صافي الاستثمار</span>
                        </div>
                        <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-xl px-3 py-2">
                          <span className="mono font-bold">
                            {hideBalance ? "••" : formatCompactNum(a.amount ?? 0, 2)}
                          </span>
                          <span className="text-[var(--ax-text3)]">رصيد المحفظة</span>
                        </div>
                        <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-xl px-3 py-2">
                          <span
                            style={{ color: badgeStyle.color }}
                            className="mono font-bold"
                          >
                            {hideBalance ? "••" : `${formatCompactNum(a.unrealizedPnl ?? 0, 2)}`}
                          </span>
                          <span className="text-[var(--ax-text3)]">PNL غير المحققة</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-xl px-3 py-2">
                        <span className="mono font-bold">
                          {hideBalance ? "••" : formatCompactNum(a.availableMargin ?? 0, 2)}
                        </span>
                        <span className="text-[var(--ax-text3)]">الهامش المتاح</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {walletTab === "fiat" && (
          <div className="space-y-4">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => load(true)}
                  className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)] text-[var(--ax-text2)]"
                  aria-label="سجل الفئات"
                >
                  <Clock size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ax-text2)]"
                >
                  <span>قيمة الأسهم</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setDisplayUnit((u) => (u === "USDT" ? "SAR" : "USDT"))}
                  className="inline-flex items-center gap-1 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <ChevronDown size={14} className="text-[var(--ax-text2)]" />
                  <span>{displayUnit}</span>
                </button>

                <div className="font-heading text-4xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : displayedActiveMain}
                </div>
              </div>

              <div className="text-xs mono text-[var(--ax-text3)] text-left">
                {hideBalance
                  ? "••••"
                  : displayUnit === "SAR"
                  ? `≈ ${secondaryActiveUsd} USD`
                  : `≈ ${secondaryActiveUsd} USD · ${secondaryActiveSar} ر.س`}
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => openDepositPicker("bank")}
                  className="py-2.5 px-3 rounded-xl btn-gold font-heading font-extrabold text-xs sm:text-sm"
                >
                  شراء كريبتو
                </button>
                <button
                  type="button"
                  onClick={handleWithdrawClick}
                  className="py-2.5 px-3 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[var(--ax-text)] font-heading font-bold text-xs sm:text-sm transition"
                >
                  {withdrawableDisplayEnabled ? "سحب الأرباح" : "بيع"}
                </button>
                <button
                  type="button"
                  onClick={() => openTransferModal("spot_to_futures")}
                  className="py-2.5 px-3 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[var(--ax-text)] font-heading font-bold text-xs sm:text-sm transition"
                >
                  نقل
                </button>
              </div>
            </section>

            <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAssetSearchOpen((v) => !v)}
                  aria-label="بحث في الفئات"
                  className="p-1.5 rounded-xl hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                >
                  <Search size={17} />
                </button>
                <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">
                  قائمة الأصول
                </h2>
              </div>

              <div className="flex items-center justify-end">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ax-text2)] cursor-pointer">
                  <span>إخفاء الأرصدة الصغيرة</span>
                  <input
                    type="checkbox"
                    checked={hideSmallAssets}
                    onChange={(e) => setHideSmallAssets(e.target.checked)}
                    className="rounded border-[var(--ax-border)] accent-[var(--ax-amber)]"
                  />
                </label>
              </div>

              {assetSearchOpen && (
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
                  />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="ابحث عن عملة ورقية..."
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-xs outline-none focus:border-[var(--ax-amber)]"
                  />
                </div>
              )}

              <div className="space-y-3">
                {fiatAssets.map((f) => (
                  <div
                    key={f.symbol}
                    className="rounded-2xl bg-[var(--ax-s2)]/70 border border-[var(--ax-border)] p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => openDepositPicker("bank")}
                        className="px-4 py-1.5 rounded-xl bg-[var(--ax-s3)] hover:bg-[var(--ax-amber)] hover:text-[#1E2329] text-[var(--ax-text)] font-bold transition"
                      >
                        إيداع
                      </button>

                      <div className="flex items-center gap-2.5">
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 font-bold text-[11px]">
                          الفئات
                        </span>
                        <span className="font-heading font-extrabold text-sm mono text-[var(--ax-text)]">
                          {f.symbol}
                        </span>
                        <span
                          className={`w-8 h-8 rounded-full border flex items-center justify-center font-extrabold text-xs ${f.bgClass}`}
                        >
                          {f.badge}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="text-left mono">
                        <div className="font-bold text-sm text-[var(--ax-text)]">
                          {hideBalance ? "••" : formatCompactNum(f.amount, 2)}
                        </div>
                        <div className="text-[11px] text-[var(--ax-text3)]">
                          {hideBalance ? "••" : `≈ ${formatCompactNum(f.value_usdt, 2)} USD`}
                        </div>
                      </div>
                      <span className="text-[var(--ax-text3)] font-semibold">المجموع</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="mono font-bold text-[var(--ax-text)]">
                        {hideBalance ? "••" : formatCompactNum(f.available, 2)}
                      </span>
                      <span className="text-[var(--ax-text3)] font-semibold">متاح</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="mono font-bold text-[var(--ax-text)]">
                        {hideBalance ? "••" : formatCompactNum(f.frozen, 2)}
                      </span>
                      <span className="text-[var(--ax-text3)] font-semibold">مجمدة</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {referralLink && (
          <div className="panel p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ax-text2)] font-bold flex items-center gap-1">
                <Share2 size={14} className="text-[var(--ax-amber)]" /> رابط إحالتك
              </span>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="text-[var(--ax-amber)] font-bold flex items-center gap-1"
              >
                <Copy size={12} /> نسخ
              </button>
            </div>
            <div className="mono text-[11px] text-[var(--ax-text3)] break-all bg-[var(--ax-s2)] rounded-lg p-2">
              {referralLink}
            </div>
          </div>
        )}

        {/* User Withdrawals History */}
        {(withdrawableDisplayEnabled || withdrawals.length > 0) && (
        <div className="panel overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--ax-border)] flex items-center justify-between text-xs">
            <span className="font-semibold">
              {withdrawableDisplayEnabled ? "سجل سحب وتحويل الأرباح الخارجي" : "سجل عمليات السحب"}
            </span>
            <span className="mono text-[var(--ax-text3)]">{withdrawals.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[var(--ax-text3)] border-b border-[var(--ax-border)]">
                  <th className="text-right font-medium px-4 py-2.5">العملة والمبلغ</th>
                  <th className="text-right font-medium px-4 py-2.5">المنصة / الشبكة</th>
                  <th className="text-right font-medium px-4 py-2.5">العنوان / TXID</th>
                  <th className="text-right font-medium px-4 py-2.5">الحالة</th>
                  <th className="text-left font-medium px-4 py-2.5">الوقت</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id} className="border-b border-[var(--ax-border)]">
                    <td className="px-4 py-2.5 mono font-bold text-[var(--ax-text)]">
                      {formatCompactNum(w.amount, 4)} {w.currency}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--ax-text2)]">
                      <div>{w.destination_platform || "محفظة خارجية"}</div>
                      <div className="mono text-[10px] text-[var(--ax-amber)]">{w.network}</div>
                    </td>
                    <td className="px-4 py-2.5 mono text-[11px] max-w-[200px]">
                      <div className="truncate text-[var(--ax-text2)]" title={w.address}>
                        {w.address || "—"}
                      </div>
                      {w.tx_hash && (
                        <button
                          type="button"
                          onClick={() => handleCopyField(w.tx_hash, `tx_${w.id}`, "تم نسخ TXID")}
                          className="text-[10px] text-[#0ECB81] flex items-center gap-1 mt-0.5"
                        >
                          <Copy size={10} /> TXID: {w.tx_hash.slice(0, 14)}…
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          w.status === "completed"
                            ? "bg-[#0ECB81]/15 text-[#0ECB81]"
                            : w.status === "rejected"
                            ? "bg-[#F6465D]/15 text-[#F6465D]"
                            : "bg-[var(--ax-amber)]/15 text-[var(--ax-amber)]"
                        }`}
                      >
                        {{
                          pending: "قيد المراجعة",
                          completed: "مكتمل",
                          rejected: "مرفوض (مسترجع)",
                        }[w.status] || w.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-left mono text-[var(--ax-text3)] whitespace-nowrap">
                      {new Date(w.created_at).toLocaleString("en-GB")}
                    </td>
                  </tr>
                ))}
                {!withdrawals.length && (
                  <tr>
                    <td colSpan="5" className="text-center py-5 text-[var(--ax-text3)]">
                      {withdrawableDisplayEnabled ? "لا توجد عمليات سحب أرباح بعد" : "لا توجد عمليات سحب بعد"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}

        <div className="panel overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--ax-border)] font-semibold text-xs">
            سجل الأوامر
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[var(--ax-text3)] border-b border-[var(--ax-border)]">
                  <th className="text-right font-medium px-4 py-2.5">الزوج</th>
                  <th className="text-right font-medium px-4 py-2.5">النوع</th>
                  <th className="text-right font-medium px-4 py-2.5">الجهة</th>
                  <th className="text-left font-medium px-4 py-2.5">السعر ({preferredCurrency})</th>
                  <th className="text-left font-medium px-4 py-2.5">الكمية</th>
                  <th className="text-left font-medium px-4 py-2.5">نسبة الربح/الخسارة</th>
                  <th className="text-left font-medium px-4 py-2.5">الوقت</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const baseSym = String(o.pair || "")
                    .split(/[/_-]/)[0]
                    .toUpperCase();
                  const livePx = Number(priceBySymbol[baseSym] || 0);
                  const orderPx = Number(o.price || 0);
                  const explicitOrderPct = Number(o.pnl_pct ?? o.roe_pct ?? o.profit_pct);
                  let calcPct = 0;
                  if (Number.isFinite(explicitOrderPct) && o.pnl_pct !== undefined) {
                    calcPct = explicitOrderPct;
                  } else if (orderPx > 0 && livePx > 0) {
                    const isShortSide = ["sell", "short"].includes(
                      String(o.side || "").toLowerCase()
                    );
                    calcPct = isShortSide
                      ? ((orderPx - livePx) / orderPx) * 100
                      : ((livePx - orderPx) / orderPx) * 100;
                  }
                  const rowPnlStyle = getPnlStyle(calcPct);
                  const isBuyOrLong = ["buy", "long"].includes(o.side);

                  return (
                    <tr key={o.id} className="border-b border-[var(--ax-border)]">
                      <td className="px-4 py-2.5 font-heading font-semibold">{o.pair}</td>
                      <td className="px-4 py-2.5 text-[var(--ax-text2)]">
                        {o.market === "spot" ? "فوري" : `آجل ${o.leverage}x`}
                      </td>
                      <td
                        style={{ color: isBuyOrLong ? "#0ECB81" : "#F6465D" }}
                        className="px-4 py-2.5 font-bold"
                      >
                        {{ buy: "شراء", sell: "بيع", long: "Long", short: "Short" }[o.side] ||
                          o.side}
                      </td>
                      <td className="px-4 py-2.5 text-left mono">{fmtVal(o.price)}</td>
                      <td className="px-4 py-2.5 text-left mono">{o.amount}</td>
                      <td className="px-4 py-2.5 text-left mono">
                        <span
                          style={{
                            color: rowPnlStyle.color,
                            backgroundColor: rowPnlStyle.backgroundColor,
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold"
                        >
                          {rowPnlStyle.direction === "up" && <TrendingUp size={11} />}
                          {rowPnlStyle.direction === "down" && <TrendingDown size={11} />}
                          <span>{formatPct(calcPct)}</span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-left mono text-[var(--ax-text3)]">
                        {new Date(o.created_at).toLocaleString("en-GB")}
                      </td>
                    </tr>
                  );
                })}
                {!orders.length && (
                  <tr>
                    <td colSpan="7" className="text-center py-6 text-[var(--ax-text3)]">
                      لا توجد أوامر بعد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {transferOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setTransferOpen(false)}
        >
          <div className="absolute inset-0 bg-black/70" />
          <form
            onSubmit={handleExecuteTransfer}
            data-testid="wallet-transfer-modal"
            className="relative w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold">نقل بين المحافظ</h2>
              <button
                type="button"
                onClick={() => setTransferOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--ax-text3)]">من</span>
                <span className="font-extrabold text-[var(--ax-text)]">
                  {transferDirection === "spot_to_futures" ? "العقود الفورية" : "العقود الآجلة"}
                </span>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setTransferDirection((d) =>
                      d === "spot_to_futures" ? "futures_to_spot" : "spot_to_futures"
                    );
                    setTransferAmount("");
                  }}
                  className="p-2 rounded-xl bg-[var(--ax-s3)] hover:bg-[var(--ax-amber)] hover:text-[#1E2329] text-[var(--ax-amber)] transition"
                  title="عكس الاتجاه"
                >
                  <ArrowLeftRight size={16} />
                </button>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--ax-text3)]">إلى</span>
                <span className="font-extrabold text-[var(--ax-amber)]">
                  {transferDirection === "spot_to_futures" ? "العقود الآجلة" : "العقود الفورية"}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[var(--ax-text3)]">الرصيد المتاح للنقل</span>
              <span className="mono font-bold text-[var(--ax-amber)]">
                {formatCompactNum(
                  transferDirection === "spot_to_futures"
                    ? Number(spotBalancesMap[transferCoin] || 0)
                    : Number(futuresBalancesMap[transferCoin] || 0),
                  4
                )}{" "}
                {transferCoin}
              </span>
            </div>

            <label className="block">
              <span className="text-xs text-[var(--ax-text3)]">العملة</span>
              <select
                value={transferCoin}
                onChange={(e) => setTransferCoin(e.target.value)}
                className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
              >
                <option value="USDT">USDT</option>
                {availableCoins
                  .filter((c) => c.symbol !== "USDT")
                  .map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.symbol}
                    </option>
                  ))}
              </select>
            </label>

            <label className="block">
              <div className="flex items-center justify-between text-xs text-[var(--ax-text3)] mb-1">
                <span>المبلغ</span>
                <button
                  type="button"
                  onClick={handleSetTransferMax}
                  className="text-[var(--ax-amber)] font-bold"
                >
                  الحد الأقصى
                </button>
              </div>
              <input
                type="number"
                step="any"
                min="0"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
              />
            </label>

            <button
              type="submit"
              disabled={transferBusy}
              className="w-full py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
            >
              {transferBusy ? "جارٍ النقل…" : "تأكيد النقل"}
            </button>
          </form>
        </div>
      )}

      {depositStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setDepositStep(null)}
        >
          <div className="absolute inset-0 bg-black/70" />
          <div
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-heading text-lg font-extrabold">إضافة أموال</h2>
              <button
                type="button"
                onClick={() => setDepositStep(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] mb-4">
              <button
                type="button"
                onClick={() => handleDepositTabChange("crypto")}
                data-testid="deposit-tab-crypto"
                className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  depositTab === "crypto"
                    ? "btn-gold text-[#1E2329]"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                <Coins size={14} /> Crypto
              </button>
              <button
                type="button"
                onClick={() => handleDepositTabChange("bank")}
                data-testid="deposit-tab-bank"
                className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  depositTab === "bank"
                    ? "btn-gold text-[#1E2329]"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                <Landmark size={14} /> الإيداع البنكي
              </button>
            </div>

            {depositStep === "bank" && (
              <div className="space-y-3">
                {bankAccountsList.length ? (
                  bankAccountsList.map((bank) => (
                    <div
                      key={bank.id}
                      className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4 space-y-2.5"
                    >
                      <div className="font-heading font-extrabold text-sm text-[var(--ax-amber)] flex items-center gap-1.5">
                        <Landmark size={15} /> {bank.bank_name}
                      </div>

                      {bank.account_name && (
                        <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                          <span className="text-[var(--ax-text3)]">اسم المستفيد</span>
                          <span className="font-bold">{bank.account_name}</span>
                        </div>
                      )}

                      {bank.account_number && (
                        <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                          <div>
                            <span className="text-[var(--ax-text3)] block">رقم الحساب</span>
                            <span className="font-bold mono">{bank.account_number}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyField(
                                bank.account_number,
                                `${bank.id}_acc`,
                                "تم نسخ رقم الحساب"
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center gap-1"
                          >
                            {copiedBankField === `${bank.id}_acc` ? (
                              <Check size={13} />
                            ) : (
                              <Copy size={13} />
                            )}
                            نسخ
                          </button>
                        </div>
                      )}

                      {bank.iban && (
                        <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                          <div>
                            <span className="text-[var(--ax-text3)] block">رقم الآيبان (IBAN)</span>
                            <span className="font-bold mono break-all">{bank.iban}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyField(bank.iban, `${bank.id}_iban`, "تم نسخ الآيبان")
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center gap-1 shrink-0"
                          >
                            {copiedBankField === `${bank.id}_iban` ? (
                              <Check size={13} />
                            ) : (
                              <Copy size={13} />
                            )}
                            نسخ
                          </button>
                        </div>
                      )}

                      {bank.purpose && (
                        <div className="bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                          <span className="text-[var(--ax-text3)]">الغرض: </span>
                          <span className="font-semibold">{bank.purpose}</span>
                        </div>
                      )}

                      {bank.instructions && (
                        <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                          {bank.instructions}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4 text-xs text-[var(--ax-amber)]">
                    لم يتم إضافة حساب بنكي بعد من لوحة الإدارة.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setDepositStep(null)}
                  className="w-full py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] font-semibold text-sm"
                >
                  إغلاق
                </button>
              </div>
            )}

            {depositStep === "coin" && (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-heading text-base font-extrabold">اختيار الكريبتو</h3>
                </div>

                <div className="relative mb-4">
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
                  />
                  <input
                    value={coinSearch}
                    onChange={(e) => setCoinSearch(e.target.value)}
                    placeholder="بحث"
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[var(--ax-amber)]"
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
                          <img
                            src={coin.image}
                            alt={coin.symbol}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[var(--ax-s3)] flex items-center justify-center text-xs font-bold mono text-[var(--ax-amber)]">
                            {coin.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-bold text-sm">{coin.symbol}</div>
                          <div className="text-xs text-[var(--ax-text3)]">{coin.name}</div>
                        </div>
                      </div>
                      {POPULAR_SYMBOLS.includes(coin.symbol) && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--ax-s2)] text-[var(--ax-amber)]">
                          إيداع
                        </span>
                      )}
                    </button>
                  ))}
                  {!filteredCoins.length && (
                    <div className="text-center py-6 text-sm text-[var(--ax-text3)]">
                      لا توجد نتائج مطابقة
                    </div>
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
                    className="flex items-center gap-1.5 text-sm text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                  >
                    <ArrowRight size={16} /> تغيير العملة
                  </button>
                  <div className="font-heading font-extrabold text-base">
                    إيداع {selectedCoin.symbol}
                  </div>
                  <span className="w-10" />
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
                            ? "bg-[var(--ax-s3)] border-[var(--ax-amber)] text-[var(--ax-amber)]"
                            : "bg-[var(--ax-s2)] border-[var(--ax-border)] hover:bg-[var(--ax-s3)]"
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm">{net.name}</div>
                          <div className="text-[11px] text-[var(--ax-text3)] mono">{net.id}</div>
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
                  className="w-full py-3 rounded-xl btn-gold font-bold text-sm"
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
                    className="flex items-center gap-1.5 text-sm text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                  >
                    <ArrowRight size={16} /> تغيير الشبكة
                  </button>
                  <div className="font-heading font-extrabold text-base">
                    عنوان الإيداع ({selectedCoin.symbol})
                  </div>
                  <span className="w-10" />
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
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-[var(--ax-s3)] hover:bg-[var(--ax-s2)] text-[var(--ax-amber)] text-xs font-semibold flex items-center gap-1"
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

      {withdrawStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => {
            setFeeIsBank(false);
            setWithdrawStep(null);
          }}
        >
          <div className="absolute inset-0 bg-black/70" />
          <div
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            {withdrawStep !== "release_fee" && (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-heading text-lg font-extrabold">
                    {withdrawableDisplayEnabled ? "سحب الأرباح" : "سحب"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setFeeIsBank(false);
                      setWithdrawStep(null);
                    }}
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] mb-4">
                  <button
                    type="button"
                    onClick={() => handleWithdrawTabChange("crypto")}
                    data-testid="withdraw-tab-crypto"
                    className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      withdrawTab === "crypto"
                        ? "btn-gold text-[#1E2329]"
                        : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                    }`}
                  >
                    <Coins size={14} /> Crypto (محفظة / منصة)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWithdrawTabChange("bank")}
                    data-testid="withdraw-tab-bank"
                    className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      withdrawTab === "bank"
                        ? "btn-gold text-[#1E2329]"
                        : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                    }`}
                  >
                    <Landmark size={14} /> التحويل البنكي
                  </button>
                </div>
              </>
            )}

            {withdrawStep === "bank" && (
              <form onSubmit={handleBankWithdrawSubmit} className="space-y-3">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="font-heading text-base font-extrabold">بيانات التحويل البنكي</h3>
                </div>

                {withdrawableDisplayEnabled && (
                  <div className="rounded-xl bg-[var(--ax-s2)] border border-[#0ECB81]/35 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[var(--ax-text3)]">الرصيد القابل للسحب</span>
                    <span className="mono font-bold text-[#0ECB81]">
                      {displayedWithdrawableMain} {displayUnit}
                    </span>
                  </div>
                )}

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">اسم البنك</span>
                  <input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="مثال: مصرف الراجحي / البنك الأهلي"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">اسم صاحب الحساب البنكي</span>
                  <input
                    value={bankHolderName}
                    onChange={(e) => setBankHolderName(e.target.value)}
                    placeholder="الاسم الكامل كما في الحساب البنكي"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">رقم الحساب</span>
                  <input
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    placeholder="أدخل رقم الحساب البنكي"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">رقم الآيبان (IBAN)</span>
                  <input
                    value={bankIban}
                    onChange={(e) => setBankIban(e.target.value)}
                    placeholder="SA0000000000000000000000"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">الغرض من السحب</span>
                  <input
                    value={bankPurpose}
                    onChange={(e) => setBankPurpose(e.target.value)}
                    placeholder="مثال: سحب أرباح / تحويل شخصي"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">المبلغ المطلوب سحبه</span>
                  <input
                    value={bankAmount}
                    onChange={(e) => setBankAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={withdrawBusy}
                  data-testid="bank-withdraw-submit-btn"
                  className="w-full py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
                >
                  {withdrawBusy ? "جارٍ التنفيذ…" : withdrawableDisplayEnabled ? "سحب الأرباح" : "سحب"}
                </button>
              </form>
            )}

            {withdrawStep === "coin" && (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-heading text-base font-extrabold">
                    {withdrawableDisplayEnabled ? "اختيار عملة سحب الأرباح" : "اختيار الكريبتو"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setFeeIsBank(false);
                      setWithdrawStep(null);
                    }}
                    className="text-xs font-semibold text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                  >
                    إلغاء
                  </button>
                </div>

                <div className="relative mb-4">
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
                  />
                  <input
                    value={withdrawSearch}
                    onChange={(e) => setWithdrawSearch(e.target.value)}
                    placeholder="البحث عن التوكن/عنوان العقد"
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2.5 pr-9 pl-3 text-sm outline-none focus:border-[var(--ax-amber)]"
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
                        withdrawable: Number(withdrawableBalancesMap[sym] || 0),
                        trading: Number(tradingBalancesMap[sym] || 0),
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

                <div className="text-xs text-[var(--ax-text3)] mb-2">
                  {withdrawableDisplayEnabled ? "الكريبتو (القابل للسحب)" : "الكريبتو"}
                </div>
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
                          <img
                            src={coin.image}
                            alt={coin.symbol}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[var(--ax-s3)] flex items-center justify-center text-xs font-bold mono text-[var(--ax-amber)]">
                            {coin.symbol.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-bold text-sm">{coin.symbol}</div>
                          <div className="text-xs text-[var(--ax-text3)]">{coin.name}</div>
                        </div>
                      </div>

                      {withdrawableDisplayEnabled ? (
                        <div className="text-left mono">
                          <div className="text-sm font-bold text-[#0ECB81]">
                            {formatCompactNum(coin.withdrawable, 4)}
                          </div>
                          <div className="text-[11px] text-[var(--ax-text3)]">
                            الإجمالي: {formatCompactNum(coin.balance, 4)}
                          </div>
                        </div>
                      ) : (
                        <div className="text-left mono">
                          <div className="text-sm font-semibold">{coin.balance}</div>
                          <div className="text-xs text-[var(--ax-text3)]">
                            ≈ {fmtVal(coin.usdValue)}
                          </div>
                        </div>
                      )}
                    </button>
                  ))}
                  {!filteredWithdrawCoins.length && (
                    <div className="text-center py-6 text-sm text-[var(--ax-text3)]">
                      لا توجد نتائج مطابقة
                    </div>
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
                    className="flex items-center gap-1 text-sm text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                  >
                    <ArrowRight size={16} /> تغيير العملة
                  </button>
                  <h3 className="font-heading text-base font-extrabold">
                    {withdrawableDisplayEnabled
                      ? `سحب أرباح ${withdrawCoin.symbol}`
                      : `سحب ${withdrawCoin.symbol}`}
                  </h3>
                  <span className="w-10" />
                </div>

                {withdrawableDisplayEnabled ? (
                  <>
                    <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#0ECB81] font-bold">الرصيد القابل للسحب</span>
                        <span className="mono font-extrabold text-[#0ECB81]">
                          {formatCompactNum(selectedWithdrawProfit, 6)} {withdrawCoin.symbol}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[var(--ax-text3)]">
                        <span className="flex items-center gap-1">
                          <Lock size={11} /> رصيد التداول (غير قابل للسحب)
                        </span>
                        <span className="mono">
                          {formatCompactNum(selectedWithdrawTrading, 4)} {withdrawCoin.symbol}
                        </span>
                      </div>
                    </div>

                    {selectedWithdrawProfit <= 0 && (
                      <div className="rounded-xl bg-[var(--ax-amber)]/10 border border-[var(--ax-amber)]/35 p-3 text-xs text-[var(--ax-amber)] leading-relaxed">
                        لا توجد أرباح قابلة للسحب لعملة {withdrawCoin.symbol} حالياً. تداول برصيدك في الفوري أو العقود الآجلة، وستُضاف أرباحك تلقائياً هنا للسحب لأي محفظة أو منصة.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[var(--ax-text3)]">
                      الرصيد المتاح ({withdrawCoin.symbol})
                    </span>
                    <span className="mono font-bold text-[var(--ax-amber)]">
                      {withdrawCoin.balance}
                    </span>
                  </div>
                )}

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">المحفظة أو المنصة المستلمة</span>
                  <select
                    value={withdrawPlatform}
                    onChange={(e) => setWithdrawPlatform(e.target.value)}
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
                  >
                    {EXTERNAL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">الشبكة</span>
                  <select
                    value={withdrawNet}
                    onChange={(e) => setWithdrawNet(e.target.value)}
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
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
                    placeholder="أدخل عنوان المحفظة بدقة"
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <label className="block">
                  <div className="flex items-center justify-between text-xs text-[var(--ax-text3)] mb-1">
                    <span>{withdrawableDisplayEnabled ? "المبلغ (من الأرباح فقط)" : "المبلغ"}</span>
                    {withdrawableDisplayEnabled && (
                      <button
                        type="button"
                        onClick={() =>
                          setWithdrawAmt(String(Number(selectedWithdrawProfit.toFixed(6))))
                        }
                        className="text-[#0ECB81] font-bold"
                      >
                        سحب كامل الأرباح
                      </button>
                    )}
                  </div>
                  <input
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={withdrawBusy || (withdrawableDisplayEnabled && selectedWithdrawProfit <= 0)}
                  data-testid="crypto-withdraw-submit-btn"
                  className="w-full py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-50"
                >
                  {withdrawBusy
                    ? "جارٍ التنفيذ…"
                    : withdrawableDisplayEnabled
                    ? `تأكيد سحب الأرباح إلى ${withdrawPlatform}`
                    : "سحب"}
                </button>
              </form>
            )}

            {withdrawStep === "release_fee" && (
              <form
                onSubmit={handleSubmitReleaseFee}
                className="space-y-3"
                data-testid="release-fee-modal"
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="text-[var(--ax-amber)]" size={20} />
                    <h2 className="font-heading text-lg font-extrabold">رسوم التحرير</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFeeIsBank(false);
                      setWithdrawStep(null);
                    }}
                    className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4">
                  <div className="text-xs text-[var(--ax-text3)]">مبلغ رسوم التحرير المطلوب</div>
                  <div className="font-heading text-2xl font-extrabold mono text-[var(--ax-amber)] mt-1">
                    {feeCfg?.currency || (feeIsBank ? "SAR" : "USDT")} {feeCfg?.fee_amount ?? 0}
                  </div>
                  {feeCfg?.message && (
                    <p className="text-xs text-[var(--ax-text2)] leading-relaxed mt-2">
                      {feeCfg.message}
                    </p>
                  )}
                </div>

                {feeIsBank ? (
                  <div className="space-y-2.5">
                    {bankAccountsList.length ? (
                      bankAccountsList.map((bank) => (
                        <div
                          key={bank.id}
                          className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3.5 space-y-2"
                        >
                          <div className="font-heading font-extrabold text-sm text-[var(--ax-amber)] flex items-center gap-1.5">
                            <Landmark size={15} /> {bank.bank_name}
                          </div>

                          {bank.account_name && (
                            <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-lg p-2 text-xs">
                              <span className="text-[var(--ax-text3)]">اسم المستفيد</span>
                              <span className="font-bold">{bank.account_name}</span>
                            </div>
                          )}

                          {bank.account_number && (
                            <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] rounded-lg p-2 text-xs">
                              <div>
                                <span className="text-[var(--ax-text3)] block">رقم الحساب</span>
                                <span className="font-bold mono">{bank.account_number}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyField(
                                    bank.account_number,
                                    `fee_${bank.id}_acc`,
                                    "تم نسخ رقم الحساب"
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center gap-1"
                              >
                                {copiedBankField === `fee_${bank.id}_acc` ? (
                                  <Check size={13} />
                                ) : (
                                  <Copy size={13} />
                                )}
                                نسخ
                              </button>
                            </div>
                          )}

                          {bank.iban && (
                            <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] rounded-lg p-2 text-xs">
                              <div>
                                <span className="text-[var(--ax-text3)] block">
                                  رقم الآيبان (IBAN)
                                </span>
                                <span className="font-bold mono break-all">{bank.iban}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyField(
                                    bank.iban,
                                    `fee_${bank.id}_iban`,
                                    "تم نسخ الآيبان"
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center gap-1 shrink-0"
                              >
                                {copiedBankField === `fee_${bank.id}_iban` ? (
                                  <Check size={13} />
                                ) : (
                                  <Copy size={13} />
                                )}
                                نسخ
                              </button>
                            </div>
                          )}

                          {bank.purpose && (
                            <div className="bg-[var(--ax-s1)] rounded-lg p-2 text-xs">
                              <span className="text-[var(--ax-text3)]">الغرض: </span>
                              <span className="font-semibold">{bank.purpose}</span>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3 text-xs text-[var(--ax-amber)]">
                        لم يتم إضافة حساب بنكي لهذا المستخدم بعد من لوحة الإدارة.
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <label className="block">
                      <span className="text-xs text-[var(--ax-text3)]">اختر الشبكة</span>
                      <select
                        value={feeNet}
                        onChange={(e) => {
                          setFeeNet(e.target.value);
                          setCopiedFeeAddr(false);
                        }}
                        className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
                      >
                        {networksList.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3">
                      <div className="text-xs text-[var(--ax-text3)] mb-1">
                        عنوان تحويل رسوم التحرير
                      </div>
                      {feeWalletAddress ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="mono text-xs break-all select-all">{feeWalletAddress}</span>
                          <button
                            type="button"
                            onClick={handleCopyFeeAddr}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-[var(--ax-s3)] text-[var(--ax-amber)] text-xs font-semibold flex items-center gap-1"
                          >
                            {copiedFeeAddr ? <Check size={13} /> : <Copy size={13} />}
                            {copiedFeeAddr ? "تم النسخ" : "نسخ"}
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-[var(--ax-amber)]">
                          لم يتم ضبط عنوان لهذه الشبكة
                        </div>
                      )}
                    </div>
                  </>
                )}

                <label className="block">
                  <span className="text-xs text-[var(--ax-text3)]">
                    رقم عملية التحويل / المرجع (TXID)
                  </span>
                  <input
                    value={feeTxid}
                    onChange={(e) => setFeeTxid(e.target.value)}
                    placeholder={
                      feeIsBank ? "أدخل رقم المرجع أو إيصال التحويل" : "أدخل TXID بعد التحويل"
                    }
                    className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={feeBusy}
                  className="w-full py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
                >
                  {feeBusy ? "جارٍ الإرسال…" : "إرسال تأكيد رسوم التحرير"}
                </button>

                <div className="text-center">
                  <Link
                    to="/verification-fees"
                    onClick={() => {
                      setFeeIsBank(false);
                      setWithdrawStep(null);
                    }}
                    className="text-xs text-[var(--ax-amber)] font-semibold"
                  >
                    فتح صفحة رسوم التحرير الكاملة ←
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
