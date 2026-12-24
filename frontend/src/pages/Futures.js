import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronLeft,
  X,
  Search,
  CandlestickChart,
  MoreHorizontal,
  ShieldAlert,
  RefreshCw,
  ChevronUp,
  SlidersHorizontal,
  Menu,
  Sun,
  Moon,
  Share2,
  RotateCcw,
  ScrollText,
  Lock,
} from "lucide-react";
import { useThemeMode } from "../components/Layout";
import FuturesShareCardModal from "../components/FuturesShareCardModal";

const LEVERAGES = ["10x", "20x", "50x", "75x", "100x", "125x", "200x"];
const PROFIT_LOCK_TIERS = [25, 50, 75, 100];
const MARKET_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

function cleanSymbol(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[/_-]?(USDT|SAR)$/i, "")
    .replace(/[^A-Z0-9]/g, "");
}

function getDecimalsByPrice(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num <= 0) return 4;
  if (num >= 1000) return 2;
  if (num >= 10) return 3;
  if (num >= 0.1) return 4;
  return 5;
}

function getDepthBarStyle(pct, isBuy) {
  const widthPct = Math.min(100, Math.max(12, Number(pct) || 12));
  const fillColor = isBuy ? "rgba(16, 185, 129, 0.30)" : "rgba(220, 38, 38, 0.32)";
  return {
    backgroundImage: `linear-gradient(to left, ${fillColor}, ${fillColor})`,
    backgroundPosition: "right center",
    backgroundRepeat: "no-repeat",
    backgroundSize: `${widthPct}% 100%`,
    transition: "background-size 180ms ease-out",
  };
}

function EmptyOrdersState({ isEn }) {
  return (
    <div className="h-[65vh] flex flex-col items-center justify-center text-center px-6">
      <div className="w-16 h-16 rounded-2xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text3)] mb-4">
        <ScrollText size={28} />
      </div>
      <div className="text-sm font-bold text-[var(--ax-text2)]">
        {isEn ? "No data found" : "لم يتم العثور على بيانات"}
      </div>
      <div className="text-xs text-[var(--ax-text3)] mt-1">
        {isEn ? "No matching results found" : "لم يتم العثور على نتائج مطابقة"}
      </div>
    </div>
  );
}

async function submitWalletTransfer(payload) {
  // api.js already prefixes requests with /api; do not append /api a second time.
  return api.post("/wallet/transfer", payload);
}

export default function Futures() {
  const { markets = [], preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user, refresh, isEn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = cleanSymbol(searchParams.get("symbol")) || "BTC";

  const [streamMap, setStreamMap] = useState({});
  const [liveDepth, setLiveDepth] = useState({ bids: [], asks: [] });
  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const depthWsRef = useRef(null);
  const reconnectRef = useRef(null);
  const depthReconnectRef = useRef(null);
  const mountedRef = useRef(true);

  const flushTickers = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    const pairs = Object.keys(batch);
    if (!pairs.length) return;
    pendingRef.current = {};

    setStreamMap((prev) => {
      const next = { ...prev };
      for (const pair of pairs) {
        const t = batch[pair];
        const sym = pair.replace(/USDT$/, "").toLowerCase();
        const old = next[pair] || {};
        const price = Number(t.c ?? old.live_price ?? 0);
        const openPrice = Number(t.o ?? old.openPrice ?? price);
        const pct =
          openPrice > 0
            ? ((price - openPrice) / openPrice) * 100
            : Number(old.price_change_percentage_24h ?? 0);

        next[pair] = {
          ...old,
          id: old.id || sym,
          symbol: sym,
          name: old.name || sym.toUpperCase(),
          image: old.image || "",
          live_price: price > 0 ? price : old.live_price || 0,
          openPrice,
          price_change_percentage_24h: pct,
          _liveTs: Date.now(),
        };
      }
      return next;
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const loadSnapshot = async () => {
      for (const base of MARKET_REST_BASES) {
        try {
          const res = await fetch(`${base}/ticker/24hr`, { cache: "no-store" });
          if (!res.ok) continue;
          const list = await res.json();
          if (!mountedRef.current || !Array.isArray(list)) return;

          const map = {};
          for (const item of list) {
            const pair = String(item?.symbol || "").toUpperCase();
            if (!pair.endsWith("USDT")) continue;
            const sym = pair.replace(/USDT$/, "").toLowerCase();
            const price = Number(item.lastPrice || 0);
            if (!Number.isFinite(price) || price <= 0) continue;
            map[pair] = {
              id: sym,
              symbol: sym,
              name: sym.toUpperCase(),
              image: "",
              live_price: price,
              openPrice: Number(item.openPrice || price),
              price_change_percentage_24h: Number(item.priceChangePercent || 0),
              _liveTs: Date.now(),
            };
          }
          setStreamMap(map);
          return;
        } catch {
          // try fallback
        }
      }
    };

    const connectWs = () => {
      if (!mountedRef.current) return;
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=!miniTicker@arr");
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const parsed = JSON.parse(evt.data);
          const arr = Array.isArray(parsed?.data) ? parsed.data : [];
          for (const t of arr) {
            if (t?.s && String(t.s).endsWith("USDT")) {
              pendingRef.current[String(t.s).toUpperCase()] = t;
            }
          }
          if (!rafRef.current) {
            rafRef.current = window.requestAnimationFrame(flushTickers);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        reconnectRef.current = window.setTimeout(connectWs, 2000);
      };
    };

    loadSnapshot();
    connectWs();

    return () => {
      mountedRef.current = false;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [flushTickers]);

  const liveMarkets = useMemo(() => {
    const map = new Map();
    (markets || []).forEach((m) => {
      const sym = cleanSymbol(m?.symbol);
      if (sym) map.set(`${sym}USDT`, m);
    });
    Object.entries(streamMap).forEach(([pair, b]) => {
      const prev = map.get(pair);
      map.set(pair, {
        ...(prev || {}),
        ...b,
        name: prev?.name || b.name,
        image: prev?.image || b.image,
      });
    });
    return Array.from(map.values());
  }, [markets, streamMap]);

  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [side, setSide] = useState("buy");
  const [marginType, setMarginType] = useState("Cross");
  const [leverage, setLeverage] = useState("20x");
  const [orderType, setOrderType] = useState("Limit");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [reduceOnly, setReduceOnly] = useState(false);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);
  const [entryStopLoss, setEntryStopLoss] = useState("");
  const [entryTakeProfit, setEntryTakeProfit] = useState("");
  const [orderBookStep, setOrderBookStep] = useState("0,1");
  const [orderBookMode, setOrderBookMode] = useState("both");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [showOrdersHistoryModal, setShowOrdersHistoryModal] = useState(false);
  const [historyModalTab, setHistoryModalTab] = useState("open");
  const [historyPairFilter, setHistoryPairFilter] = useState("ALL");
  const [historyTypeFilter, setHistoryTypeFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState("futures");
  const [transferTo, setTransferTo] = useState("spot");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [activeTab, setActiveTab] = useState("positions");
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [closedTrades, setClosedTrades] = useState([]);
  const [orderHistory, setOrderHistory] = useState([]);
  const [historyLoadError, setHistoryLoadError] = useState("");
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [closingId, setClosingId] = useState(null);
  const [loadingPos, setLoadingPos] = useState(false);
  const [sharePositionCard, setSharePositionCard] = useState(null);

  const [managePos, setManagePos] = useState(null);
  const [closePctInput, setClosePctInput] = useState("50");
  const [editSlInput, setEditSlInput] = useState("");
  const [editTpInput, setEditTpInput] = useState("");

  const [profitLockPos, setProfitLockPos] = useState(null);
  const [lockPctInput, setLockPctInput] = useState(25);
  const [autoLockEnabled, setAutoLockEnabled] = useState(true);
  const [autoLockTiers, setAutoLockTiers] = useState(PROFIT_LOCK_TIERS);
  const [lockingProfit, setLockingProfit] = useState(false);

  const symbolUpper = cleanSymbol(selectedSymbol) || "BTC";

  const getCoinMarketData = useCallback(
    (sym) => {
      const clean = cleanSymbol(sym);
      if (!clean) return null;
      const fromStream = streamMap[`${clean}USDT`];
      const fromMarkets = liveMarkets.find((m) => cleanSymbol(m.symbol) === clean);
      if (!fromStream && !fromMarkets) return null;
      return {
        ...(fromMarkets || {}),
        ...(fromStream || {}),
        symbol: clean.toLowerCase(),
      };
    },
    [streamMap, liveMarkets]
  );

  const selectedCoin = useMemo(() => {
    return (
      getCoinMarketData(symbolUpper) || {
        id: symbolUpper.toLowerCase(),
        symbol: symbolUpper.toLowerCase(),
        name: symbolUpper,
        live_price: 0,
        price_change_percentage_24h: 0,
      }
    );
  }, [getCoinMarketData, symbolUpper]);

  const livePrice = Number(selectedCoin?.live_price || selectedCoin?.current_price || 0);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const pairLabel = `${symbolUpper}${isSar ? "SAR" : "USDT"}`;
  const quoteLabel = isSar ? "SAR" : "USDT";

  const futuresBalances = useMemo(() => {
    if (user?.futures_balances && typeof user.futures_balances === "object") {
      return user.futures_balances;
    }
    return {};
  }, [user]);

  const spotBalances = useMemo(() => {
    if (
      user?.spot_balances &&
      typeof user.spot_balances === "object" &&
      Object.keys(user.spot_balances).length > 0
    ) {
      return user.spot_balances;
    }
    if (user?.futures_balances && typeof user.futures_balances === "object") {
      return {};
    }
    return user?.balances || {};
  }, [user]);

  const availableWalletBalance = Number(futuresBalances?.[isSar ? "SAR" : "USDT"] ?? 0);
  const availableUsdt = isSar ? availableWalletBalance / sarRate : availableWalletBalance;
  const availableDisplay = convertVal(availableUsdt);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 20);

  useEffect(() => {
    let active = true;
    setLiveDepth({ bids: [], asks: [] });
    const pairLower = `${symbolUpper.toLowerCase()}usdt`;

    const connectDepth = () => {
      if (!active || !mountedRef.current) return;
      const dWs = new WebSocket(`wss://stream.binance.com:9443/ws/${pairLower}@depth10@100ms`);
      depthWsRef.current = dWs;
      dWs.onmessage = (evt) => {
        if (!active || !mountedRef.current) return;
        try {
          const data = JSON.parse(evt.data);
          if (data?.bids || data?.asks) {
            setLiveDepth({
              bids: (data.bids || []).slice(0, 5),
              asks: (data.asks || []).slice(0, 5),
            });
          }
        } catch {
          // ignore
        }
      };
      dWs.onclose = () => {
        if (!active || !mountedRef.current) return;
        depthReconnectRef.current = window.setTimeout(connectDepth, 2000);
      };
    };

    connectDepth();
    return () => {
      active = false;
      if (depthReconnectRef.current) window.clearTimeout(depthReconnectRef.current);
      if (depthWsRef.current) {
        depthWsRef.current.onclose = null;
        depthWsRef.current.close();
      }
    };
  }, [symbolUpper]);

  useEffect(() => {
    if (livePrice > 0) {
      const displayBase = convertVal(livePrice);
      const dec = getDecimalsByPrice(displayBase);
      setPriceInput(displayBase.toFixed(dec));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate, livePrice > 0]);

  const loadPositions = useCallback(async () => {
    if (!user) {
      setPositions([]);
      setOpenOrders([]);
      setClosedTrades([]);
      setOrderHistory([]);
      setHistoryLoadError("");
      return;
    }
    setLoadingPos(true);
    try {
      const [posRes, ordRes, trdRes, allOrdRes] = await Promise.allSettled([
        api.get("/positions"),
        api.get("/orders/open"),
        api.get("/futures/trades"),
        api.get("/orders"),
      ]);
      if (posRes.status === "fulfilled") {
        setPositions(Array.isArray(posRes.value.data) ? posRes.value.data : []);
      }
      if (ordRes.status === "fulfilled") {
        const futOpen = (Array.isArray(ordRes.value.data) ? ordRes.value.data : []).filter(
          (o) => (o.market || "futures") === "futures"
        );
        setOpenOrders(futOpen);
      }
      const historyErrors = [];
      if (trdRes.status === "fulfilled") {
        setClosedTrades(Array.isArray(trdRes.value.data) ? trdRes.value.data : []);
      } else {
        historyErrors.push(apiErr(trdRes.reason?.response?.data?.detail || (isEn ? "Could not load closed trades" : "تعذر تحميل الصفقات المغلقة")));
      }
      if (allOrdRes.status === "fulfilled") {
        const allFuturesOrders = (Array.isArray(allOrdRes.value.data) ? allOrdRes.value.data : [])
          .filter((o) => String(o.market || "futures").toLowerCase() === "futures");
        setOrderHistory(allFuturesOrders);
      } else {
        historyErrors.push(apiErr(allOrdRes.reason?.response?.data?.detail || (isEn ? "Could not load order history" : "تعذر تحميل سجل الأوامر")));
      }
      setHistoryLoadError(historyErrors.join(" • "));
    } catch {
      // ignore transient error
    } finally {
      setLoadingPos(false);
    }
  }, [user, isEn]);

  useEffect(() => {
    loadPositions();
  }, [loadPositions]);

  const resolvePositionSymbol = useCallback(
    (pos) => {
      const rawField = pos?.symbol || pos?.coin || pos?.asset || pos?.pair || "";
      const cleaned = cleanSymbol(rawField);
      if (cleaned) return cleaned;
      return symbolUpper;
    },
    [symbolUpper]
  );

  const getMarketPriceForSymbol = useCallback(
    (sym) => {
      const clean = cleanSymbol(sym);
      const found = getCoinMarketData(clean);
      const p = Number(found?.live_price || found?.current_price || 0);
      const ts = Number(found?._liveTs || 0);
      if (!Number.isFinite(p) || p <= 0 || !ts || Date.now() - ts > 15000) return 0;
      return p;
    },
    [getCoinMarketData]
  );

  const getPositionQuoteCurrency = useCallback(
    (pos) => {
      const rawPair = String(pos?.pair || "").toUpperCase();
      const quote = rawPair.includes("/") ? rawPair.split("/")[1] : "USDT";
      return quote === "SAR" ? "SAR" : "USDT";
    },
    []
  );

  const convertPositionValue = useCallback((pos, value) => {
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return 0;
    const quote = getPositionQuoteCurrency(pos);
    if (quote === "SAR") return isSar ? n : n / sarRate;
    return isSar ? n * sarRate : n;
  }, [getPositionQuoteCurrency, isSar, sarRate]);

  const displayToPositionQuote = useCallback((pos, value) => {
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return 0;
    const quote = getPositionQuoteCurrency(pos);
    if (quote === "SAR") return isSar ? n : n * sarRate;
    return isSar ? n / sarRate : n;
  }, [getPositionQuoteCurrency, isSar, sarRate]);

  const getPositionMarketPrice = useCallback((pos) => {
    const rawUsdtPrice = getMarketPriceForSymbol(resolvePositionSymbol(pos));
    if (rawUsdtPrice <= 0) return 0;
    return getPositionQuoteCurrency(pos) === "SAR" ? rawUsdtPrice * sarRate : rawUsdtPrice;
  }, [getMarketPriceForSymbol, resolvePositionSymbol, getPositionQuoteCurrency, sarRate]);

  const calcPositionPnl = useCallback(
    (pos) => {
      const posSym = resolvePositionSymbol(pos);
      const entry = Number(pos.entry_price ?? pos.price ?? 0);
      const qty = Number(pos.amount ?? pos.quantity ?? pos.size ?? 0);
      const lev = Math.max(1, Number(pos.leverage || 1));
      const margin = Number(pos.margin || (entry * qty) / lev || 0);
      const rawMarketPrice = getMarketPriceForSymbol(posSym);
      const mktPrice = rawMarketPrice > 0
        ? (getPositionQuoteCurrency(pos) === "SAR" ? rawMarketPrice * sarRate : rawMarketPrice)
        : entry;
      const isLong = ["buy", "long"].includes((pos.side || "").toLowerCase());
      const posMarginMode = String(
        pos.margin_mode || (marginType === "Cross" ? "cross" : "isolated")
      ).toLowerCase();

      const rawPnl = isLong ? (mktPrice - entry) * qty : (entry - mktPrice) * qty;
      const pnl = Number.isFinite(rawPnl) ? rawPnl : 0;
      const roePct = margin > 0 ? (pnl / margin) * 100 : 0;

      const backendLiq = Number(pos.liq_price);
      let liqPrice = 0;
      if (qty > 0 && entry > 0) {
        const validBackendLiq = Number.isFinite(backendLiq) && backendLiq > 0 &&
          (isLong ? backendLiq < entry : backendLiq > entry);
        if (validBackendLiq) {
          liqPrice = backendLiq;
        } else {
          const maintenanceFactor = posMarginMode === "isolated" ? 0.90 : 0.95;
          liqPrice = isLong
            ? Math.max(0, entry * (1 - maintenanceFactor / lev))
            : entry * (1 + maintenanceFactor / lev);
        }
      }

      return {
        posSym,
        pnl,
        roePct,
        mktPrice,
        isLong,
        margin,
        qty,
        lev,
        entry,
        liqPrice,
        posMarginMode,
      };
    },
    [
      resolvePositionSymbol,
      getMarketPriceForSymbol,
      getPositionQuoteCurrency,
      sarRate,
      marginType,
    ]
  );

  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return liveMarkets.slice(0, 120);
    return liveMarkets
      .filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [liveMarkets, searchQuery]);

  const visiblePositions = useMemo(() => {
    if (!hideOtherPairs) return positions;
    return positions.filter((p) => resolvePositionSymbol(p) === symbolUpper);
  }, [positions, hideOtherPairs, resolvePositionSymbol, symbolUpper]);

  const filteredOpenOrders = useMemo(() => {
    return openOrders.filter((o) => {
      const orderQuote = String(o.pair || "").includes("/") ? String(o.pair).split("/")[1].toUpperCase() : "USDT";
      const pairNorm = cleanSymbol(o.pair || o.symbol) + orderQuote;
      if (historyPairFilter !== "ALL" && pairNorm !== historyPairFilter) return false;
      if (historyTypeFilter !== "ALL") {
        const ot = String(o.order_type || "").toLowerCase();
        if (historyTypeFilter === "Limit" && ot !== "limit") return false;
        if (historyTypeFilter === "Market" && ot !== "market") return false;
      }
      return true;
    });
  }, [openOrders, historyPairFilter, historyTypeFilter]);

  const filteredClosedTrades = useMemo(() => {
    return closedTrades.filter((t) => {
      const tradeQuote = String(t.pair || "").includes("/") ? String(t.pair).split("/")[1].toUpperCase() : "USDT";
      const pairNorm = cleanSymbol(t.pair || t.symbol) + tradeQuote;
      if (historyPairFilter !== "ALL" && pairNorm !== historyPairFilter) return false;
      return true;
    });
  }, [closedTrades, historyPairFilter]);

  const filteredOrderHistory = useMemo(() => {
    return orderHistory.filter((o) => {
      const orderQuote = String(o.pair || "").includes("/") ? String(o.pair).split("/")[1].toUpperCase() : "USDT";
      const pairNorm = cleanSymbol(o.pair || o.symbol) + orderQuote;
      if (historyPairFilter !== "ALL" && pairNorm !== historyPairFilter) return false;
      if (historyTypeFilter !== "ALL" && String(o.order_type || "").toLowerCase() !== historyTypeFilter.toLowerCase()) return false;
      return true;
    });
  }, [orderHistory, historyPairFilter, historyTypeFilter]);

  const parsedInputPrice = parseFloat(priceInput);
  const execPriceUsdt =
    orderType === "Limit" && Number.isFinite(parsedInputPrice) && parsedInputPrice > 0
      ? isSar
        ? parsedInputPrice / sarRate
        : parsedInputPrice
      : livePrice;

  const qtyNum = parseFloat(amount) || 0;
  const maxSideQty =
    execPriceUsdt > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPriceUsdt : 0;
  const marginRequiredUsdt =
    execPriceUsdt > 0 && qtyNum > 0 ? (execPriceUsdt * qtyNum) / levNum : 0;

  const { asks, bids, buyRatioPct, sellRatioPct } = useMemo(() => {
    const rawAsks = liveDepth.asks.slice(0, 5).reverse().map((row) => ({
      price: convertVal(Number(row?.[0] || 0)),
      amount: Number(row?.[1] || 0),
    })).filter((row) => row.price > 0 && row.amount >= 0);
    const rawBids = liveDepth.bids.slice(0, 5).map((row) => ({
      price: convertVal(Number(row?.[0] || 0)),
      amount: Number(row?.[1] || 0),
    })).filter((row) => row.price > 0 && row.amount >= 0);

    const sumBids = rawBids.reduce((sum, row) => sum + row.amount, 0);
    const sumAsks = rawAsks.reduce((sum, row) => sum + row.amount, 0);
    const total = sumBids + sumAsks;
    const buyPct = total > 0 ? (sumBids / total) * 100 : 50;
    return {
      asks: rawAsks.map((row) => ({ ...row, depthPct: 35 })),
      bids: rawBids.map((row) => ({ ...row, depthPct: 35 })),
      buyRatioPct: buyPct,
      sellRatioPct: 100 - buyPct,
    };
  }, [liveDepth, convertVal]);


  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error(
        isEn ? `Available futures ${quoteLabel} balance is 0.00` : `رصيد العقود ${quoteLabel} المتاح 0.00`
      );
      return;
    }
    if (execPriceUsdt > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPriceUsdt;
      setAmount(coinQty.toFixed(4));
    }
  };

  const openTransferDialog = () => {
    if (!user) {
      navigate("/login");
      return;
    }
    setTransferFrom("futures");
    setTransferTo("spot");
    setTransferAmount("");
    setShowTransferModal(true);
  };

  const getSourceTransferBalance = () => {
    const currency = isSar ? "SAR" : "USDT";
    const source = transferFrom === "futures" ? futuresBalances : spotBalances;
    return Number(source?.[currency] ?? 0);
  };

  const handleConfirmTransfer = async () => {
    const rawAmt = parseFloat(transferAmount);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      toast.error(
        isEn ? "Please enter a valid amount greater than 0" : "يرجى إدخال مبلغ صحيح أكبر من صفر"
      );
      return;
    }
    const transferCurrency = isSar ? "SAR" : "USDT";
    if (rawAmt > getSourceTransferBalance() + 1e-9) {
      toast.error(
        isEn ? "Insufficient balance in source wallet" : "الرصيد المتاح في المحفظة المصدر غير كافٍ"
      );
      return;
    }
    setTransferring(true);
    try {
      await submitWalletTransfer({
        from_account: transferFrom,
        to_account: transferTo,
        currency: transferCurrency,
        amount: rawAmt,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      toast.success(
        isEn
          ? "Transferred and updated balances across all pages"
          : "تم التحويل وتحديث الرصيد في المحفظة والفوري والعقود"
      );
      setShowTransferModal(false);
      setTransferAmount("");
    } catch (err) {
      const detail = err?.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : err?.response?.status === 404
          ? "مسار التحويل غير موجود في الخادم"
          : "تعذر إتمام التحويل";
      toast.error(apiErr(msg));
    } finally {
      setTransferring(false);
    }
  };

  const handleClosePosition = async (pos, closePct = 100) => {
    if (!pos?.id) return;
    setClosingId(pos.id);
    try {
      const posSym = resolvePositionSymbol(pos);
      const posMktPrice = getPositionMarketPrice(pos);
      const { data } = await api.post(`/positions/${pos.id}/close`, {
        close_price: posMktPrice > 0 ? posMktPrice : undefined,
        close_pct: Number(closePct) || 100,
      });
      const pnlVal = convertPositionValue(pos, Number(data?.pnl || 0));
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      const sign = pnlVal >= 0 ? "+" : "";
      toast.success(
        isEn
          ? `Closed ${data?.close_pct ?? closePct}% (PNL: ${sign}${pnlVal.toFixed(2)} ${quoteLabel})`
          : `تم إغلاق ${data?.close_pct ?? closePct}% (الربح/الخسارة: ${sign}${pnlVal.toFixed(2)} ${quoteLabel})`
      );
      setManagePos(null);
    } catch (err) {
      toast.error(
        apiErr(err?.response?.data?.detail || (isEn ? "Failed to close position" : "تعذر إغلاق الصفقة"))
      );
    } finally {
      setClosingId(null);
    }
  };

  const openManagePositionModal = (pos) => {
    setManagePos(pos);
    setClosePctInput("50");
    setEditSlInput(pos?.stop_loss ? String(convertPositionValue(pos, Number(pos.stop_loss))) : "");
    setEditTpInput(pos?.take_profit ? String(convertPositionValue(pos, Number(pos.take_profit))) : "");
  };

  const handleSaveManageTpSl = async () => {
    if (!managePos?.id) return;
    setClosingId(managePos.id);
    try {
      const slParsed = parseFloat(editSlInput);
      const tpParsed = parseFloat(editTpInput);
      await api.patch(`/positions/${managePos.id}/tpsl`, {
        stop_loss:
          Number.isFinite(slParsed) && slParsed > 0 ? displayToPositionQuote(managePos, slParsed) : null,
        take_profit:
          Number.isFinite(tpParsed) && tpParsed > 0 ? displayToPositionQuote(managePos, tpParsed) : null,
      });
      await loadPositions();
      toast.success(isEn ? "TP/SL updated" : "تم تحديث TP / SL بنجاح");
      setManagePos(null);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || (isEn ? "Failed to save TP/SL" : "تعذر حفظ TP/SL")));
    } finally {
      setClosingId(null);
    }
  };

  const openProfitLockModal = (pos) => {
    setProfitLockPos(pos);
    const enabled = Boolean(pos?.profit_lock_enabled);
    setAutoLockEnabled(enabled);
    const existingTargets = Array.isArray(pos?.tp_targets) ? pos.tp_targets : [];
    const tiers = existingTargets
      .map((t) => Number(t?.pct))
      .filter((p) => PROFIT_LOCK_TIERS.includes(p));
    setAutoLockTiers(tiers.length > 0 ? tiers : PROFIT_LOCK_TIERS);
    setLockPctInput(25);
  };

  const toggleProfitLockTier = (tier) => {
    setAutoLockTiers((prev) => {
      if (prev.includes(tier)) {
        return prev.length > 1 ? prev.filter((t) => t !== tier) : prev;
      }
      return [...prev, tier].sort((a, b) => a - b);
    });
  };

  const handleSaveProfitLockConfig = async () => {
    if (!profitLockPos?.id) return;
    setLockingProfit(true);
    try {
      await api.patch(`/positions/${profitLockPos.id}/profit-lock`, {
        enabled: autoLockEnabled,
        steps_pct: autoLockTiers,
        step_gap_pct: 2.0,
      });
      await loadPositions();
      toast.success(isEn ? "Profit Lock rules saved" : "تم حفظ إعدادات حجز الأرباح");
      setProfitLockPos(null);
    } catch (err) {
      toast.error(
        apiErr(err?.response?.data?.detail || (isEn ? "Failed to save Profit Lock" : "تعذر حفظ إعدادات Profit Lock"))
      );
    } finally {
      setLockingProfit(false);
    }
  };

  const handleManualLockProfit = async (pct = lockPctInput) => {
    if (!profitLockPos?.id) return;
    setLockingProfit(true);
    try {
      const markPrice = getPositionMarketPrice(profitLockPos);
      const { data } = await api.post(`/positions/${profitLockPos.id}/lock-profit`, {
        pct: Number(pct) || 25,
        close_price: markPrice > 0 ? markPrice : undefined,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      toast.success(
        isEn
          ? `Locked ${data?.locked_pct ?? pct}% profit`
          : `تم حجز ${data?.locked_pct ?? pct}% من الصفقة`
      );
      setProfitLockPos(null);
    } catch (err) {
      toast.error(
        apiErr(err?.response?.data?.detail || (isEn ? "Failed to lock profit" : "تعذر حجز الأرباح"))
      );
    } finally {
      setLockingProfit(false);
    }
  };

  const handleCancelOpenOrder = async (orderId) => {
    try {
      await api.delete(`/orders/${orderId}`);
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      toast.success(isEn ? "Order cancelled and margin refunded" : "تم إلغاء الأمر واسترجاع الهامش");
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || (isEn ? "Failed to cancel order" : "تعذر إلغاء الأمر")));
    }
  };

  const handleReversePosition = async (pos) => {
    if (!pos?.id) return;
    const isLong = ["buy", "long"].includes((pos.side || "").toLowerCase());
    const nextSide = isLong ? "short" : "long";
    const posSym = resolvePositionSymbol(pos);
    const posMktPrice = getPositionMarketPrice(pos);
    const reverseMarketPriceUsdt = getMarketPriceForSymbol(posSym);
    const reversePrice = reverseMarketPriceUsdt > 0 ? convertVal(reverseMarketPriceUsdt) : 0;
    const posLev = Math.max(1, Number(pos.leverage || levNum || 20));
    const posMargin = Number(pos.margin || 10);
    const reverseMargin = convertPositionValue(pos, posMargin);
    const nextQty = reversePrice > 0 ? (reverseMargin * posLev) / reversePrice : Number(pos.amount || 0.01);

    setClosingId(pos.id);
    try {
      await api.post(`/positions/${pos.id}/close`, {
        close_price: posMktPrice > 0 ? posMktPrice : undefined,
        close_pct: 100,
      });
      await api.post("/orders", {
        pair: `${posSym}/${isSar ? "SAR" : "USDT"}`,
        symbol: posSym,
        market: "futures",
        side: nextSide,
        order_type: "market",
        price: reversePrice,
        entry_price: reversePrice,
        amount: nextQty,
        leverage: posLev,
        margin_mode: marginType === "Cross" ? "cross" : "isolated",
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      toast.success(
        isEn
          ? `Reversed ${posSym}${quoteLabel} to ${nextSide.toUpperCase()}`
          : `تم عكس صفقة ${posSym}${quoteLabel} إلى ${nextSide === "long" ? "شراء (Long)" : "بيع (Short)"}`
      );
    } catch (err) {
      toast.error(
        apiErr(err?.response?.data?.detail || (isEn ? "Failed to reverse position" : "تعذر عكس الصفقة"))
      );
    } finally {
      setClosingId(null);
    }
  };

  const handleExecute = async () => {
    if (!user) {
      navigate("/login");
      return;
    }

    const activeCoinSym = symbolUpper;
    const activeCoinPrice = getMarketPriceForSymbol(activeCoinSym);
    const targetPriceUsdt =
      orderType === "Limit" && Number.isFinite(parsedInputPrice) && parsedInputPrice > 0
        ? isSar
          ? parsedInputPrice / sarRate
          : parsedInputPrice
        : activeCoinPrice;

    const qty = parseFloat(amount);
    if (!amount || isNaN(qty) || qty <= 0) {
      toast.error(isEn ? "Please enter an amount first" : "يرجى إدخال المبلغ أولاً");
      return;
    }

    if (!targetPriceUsdt || targetPriceUsdt <= 0) {
      toast.error(
        isEn
          ? `Live price for ${activeCoinSym}USDT is unavailable right now`
          : `سعر عملة ${activeCoinSym}USDT غير متاح حالياً`
      );
      return;
    }

    const apiSide = side === "buy" ? "long" : "short";
    const apiOrderType = orderType === "Limit" ? "limit" : "market";
    const apiMarginMode = marginType === "Cross" ? "cross" : "isolated";
    const reducePosition = reduceOnly
      ? positions.find((p) => resolvePositionSymbol(p) === activeCoinSym &&
          String(p.side || "").toLowerCase() === (apiSide === "long" ? "short" : "long"))
      : null;
    const orderQuote = reducePosition
      ? getPositionQuoteCurrency(reducePosition)
      : (isSar ? "SAR" : "USDT");
    if (reduceOnly && apiOrderType !== "market") {
      toast.error(isEn ? "Reduce Only currently supports market orders only" : "تخفيض فقط يدعم أوامر السوق حالياً");
      return;
    }
    const slDisplay = parseFloat(entryStopLoss);
    const tpDisplay = parseFloat(entryTakeProfit);
    const targetPriceQuote = orderQuote === "SAR" ? targetPriceUsdt * sarRate : targetPriceUsdt;
    const stopLossQuote = !reduceOnly && tpSlEnabled && Number.isFinite(slDisplay) && slDisplay > 0 ? slDisplay : null;
    const takeProfitQuote = !reduceOnly && tpSlEnabled && Number.isFinite(tpDisplay) && tpDisplay > 0 ? tpDisplay : null;
    if (tpSlEnabled && !reduceOnly) {
      if (apiSide === "long" && ((stopLossQuote && stopLossQuote >= targetPriceQuote) || (takeProfitQuote && takeProfitQuote <= targetPriceQuote))) {
        toast.error(isEn ? "For Long: Stop Loss must be below entry and Take Profit above entry" : "في صفقة Long يجب أن يكون وقف الخسارة أقل من الدخول وجني الأرباح أعلى منه");
        return;
      }
      if (apiSide === "short" && ((stopLossQuote && stopLossQuote <= targetPriceQuote) || (takeProfitQuote && takeProfitQuote >= targetPriceQuote))) {
        toast.error(isEn ? "For Short: Stop Loss must be above entry and Take Profit below entry" : "في صفقة Short يجب أن يكون وقف الخسارة أعلى من الدخول وجني الأرباح أقل منه");
        return;
      }
    }

    setSubmitting(true);
    try {
      const { data } = await api.post("/orders", {
        pair: `${activeCoinSym}/${orderQuote}`,
        symbol: activeCoinSym,
        market: "futures",
        side: apiSide,
        order_type: apiOrderType,
        price: targetPriceQuote,
        entry_price: targetPriceQuote,
        amount: qty,
        leverage: levNum,
        margin_mode: apiMarginMode,
        stop_loss: stopLossQuote,
        take_profit: takeProfitQuote,
        reduce_only: reduceOnly,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      if (data?.status === "reduced") {
        setActiveTab("history");
        toast.success(isEn ? "Position reduced successfully" : "تم تخفيض الصفقة بنجاح");
      } else if (data?.status === "open") {
        setActiveTab("open");
        toast.success(
          isEn
            ? `Limit order placed for ${activeCoinSym}${quoteLabel}`
            : `تم تسجيل الطلب المعلق لعملة ${activeCoinSym}${quoteLabel} بنجاح`
        );
      } else {
        setActiveTab("positions");
        toast.success(
          isEn
            ? `${side === "buy" ? "Long" : "Short"} ${activeCoinSym}${quoteLabel} opened`
            : `تم فتح صفقة ${side === "buy" ? "شراء" : "بيع"} لعملة ${activeCoinSym}${quoteLabel} بنجاح`
        );
      }
      setAmount("");
      setSliderPct(0);
      setEntryStopLoss("");
      setEntryTakeProfit("");
    } catch (err) {
      toast.error(
        apiErr(err?.response?.data?.detail || (isEn ? "Failed to open position" : "تعذر فتح الصفقة"))
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 select-none"
    >
      <div className="max-w-[540px] mx-auto px-2.5 pt-2 space-y-2">
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-1.5 text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button type="button" className="text-[var(--ax-text)] font-extrabold pb-1">
              USDⓢ-M
            </button>
            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbolUpper}`)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              {isEn ? "Spot" : "الفوري"}
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              {isEn ? "Chart" : "الشارت"}
            </button>
            <button
              type="button"
              onClick={() => navigate("/markets")}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1 mono"
            >
              {isEn ? "Markets" : "الأسواق"}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="futures-theme-toggle"
              aria-label={isEn ? "Toggle Dark/Light Mode" : "تبديل الوضع الليلي والنهاري"}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)]"
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              aria-label={isEn ? "Contracts list" : "قائمة العقود"}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)]"
            >
              <Menu size={14} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-heading font-extrabold text-lg text-[var(--ax-text)] mono"
            >
              <span>{pairLabel}</span>
              <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[11px] font-bold">
                {isEn ? "Perp" : "دائم"}
              </span>
              <ChevronDown size={15} className="text-[var(--ax-text3)]" />
            </button>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-green" : "text-red"}`}>
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              title={isEn ? "Open Chart" : "فتح صفحة الشارت والشموع"}
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}&mode=depth`)}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2.5 items-start">
          <div className="col-span-7 space-y-2">
            <div className="grid grid-cols-2 bg-[var(--ax-s1)] p-0.5 rounded-lg border border-[var(--ax-border)]">
              <button
                type="button"
                onClick={() => setSide("sell")}
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
                  side === "sell"
                    ? "bg-[var(--ax-red)] text-white"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                {isEn ? "Sell" : "بيع"}
              </button>
              <button
                type="button"
                onClick={() => setSide("buy")}
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
                  side === "buy"
                    ? "bg-[var(--ax-green)] text-white"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                {isEn ? "Buy" : "شراء"}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setShowMarginModal(true)}
                className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md px-2 py-1.5 text-[11px] font-bold flex items-center justify-center"
              >
                <span>
                  {marginType === "Cross"
                    ? isEn
                      ? "Cross"
                      : "المتبادل"
                    : isEn
                    ? "Isolated"
                    : "المعزول"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowLeverageModal(true)}
                className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md px-2 py-1.5 text-[11px] font-extrabold mono flex items-center justify-center"
              >
                <span>{leverage}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowStepModal(true)}
                className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md px-2 py-1.5 text-[11px] font-bold flex items-center justify-center"
              >
                <span>{isEn ? "Sec" : "ثانية"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md px-2.5 py-2 text-xs font-bold flex items-center justify-between"
            >
              <div className="flex items-center gap-1 text-[var(--ax-text3)]">
                <ChevronDown size={13} />
                <span>ⓘ</span>
              </div>
              <span>
                {orderType === "Limit"
                  ? isEn
                    ? "Limit"
                    : "طلب حدي"
                  : isEn
                  ? "Market"
                  : "طلب السوق"}
              </span>
            </button>

            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const baseVal = convertVal(livePrice);
                  setPriceInput(baseVal.toFixed(getDecimalsByPrice(baseVal)));
                }}
                className="col-span-4 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md py-2 text-xs font-extrabold mono text-[var(--ax-text)]"
              >
                BBO
              </button>
              <div className="col-span-8 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] rounded-md px-2.5 py-1.5 flex flex-col justify-center">
                <span className="text-[10px] text-[var(--ax-text3)]">
                  {isEn ? `Price (${quoteLabel})` : `سعر (${quoteLabel})`}
                </span>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-full bg-transparent text-xs font-extrabold mono text-[var(--ax-text)] outline-none"
                />
              </div>
            </div>

            <div className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] rounded-md px-2.5 py-2 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setShowCoinModal(true)}
                className="text-xs font-bold text-[var(--ax-text2)] mono flex items-center gap-0.5 shrink-0"
              >
                <ChevronDown size={12} />
                <span>{symbolUpper}</span>
              </button>
              <input
                type="number"
                step="any"
                placeholder={isEn ? "Amount" : "المبلغ"}
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setSliderPct(0);
                }}
                className={`w-full bg-transparent ${
                  isEn ? "text-left" : "text-right"
                } text-xs font-bold mono text-[var(--ax-text)] placeholder-[var(--ax-text3)] outline-none`}
              />
            </div>

            <div className="px-0.5 py-0.5">
              <input
                type="range"
                min="0"
                max="100"
                step="25"
                value={sliderPct}
                onChange={(e) => handlePercent(Number(e.target.value))}
                className="w-full accent-[var(--ax-text)] h-1 bg-[var(--ax-s3)] rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[10px] mono text-[var(--ax-text3)]">
                {[0, 25, 50, 75, 100].map((pct) => (
                  <span key={pct}>◇</span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <button
                type="button"
                onClick={() => toast.info(isEn ? "Time in Force: GTC" : "نوع التنفيذ: GTC")}
                className="text-[var(--ax-text2)] font-bold mono flex items-center gap-0.5"
              >
                <span>▾ GTC</span>
              </button>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--ax-text3)]">{isEn ? "Avail" : "متاح"}</span>
                <button
                  type="button"
                  onClick={openTransferDialog}
                  aria-label={isEn ? "Transfer between Futures and Spot" : "تحويل بين العقود والفوري"}
                  className="w-4 h-4 rounded-full bg-[var(--ax-amber)] text-[#1E2329] inline-flex items-center justify-center text-[10px] font-extrabold"
                >
                  +
                </button>
                <span className="mono font-bold text-[var(--ax-text)]">
                  {availableDisplay > 0 ? availableDisplay.toFixed(2) : "0.00"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-xs pt-0.5">
              <label className="flex items-center justify-between cursor-pointer text-[var(--ax-text2)]">
                <span className="border-b border-dotted border-[var(--ax-text3)]">TP / SL</span>
                <input
                  type="checkbox"
                  checked={tpSlEnabled}
                  onChange={(e) => setTpSlEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded bg-[var(--ax-s1)] border-[var(--ax-border)]"
                />
              </label>
              {tpSlEnabled && (
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg px-2 py-1.5">
                    <span className="block text-[10px] text-[var(--ax-text3)]">{isEn ? "Stop Loss" : "وقف الخسارة"}</span>
                    <input type="number" min="0" step="any" value={entryStopLoss} onChange={(e) => setEntryStopLoss(e.target.value)} placeholder="—" className="w-full bg-transparent outline-none mono text-xs" />
                  </label>
                  <label className="block bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg px-2 py-1.5">
                    <span className="block text-[10px] text-[var(--ax-text3)]">{isEn ? "Take Profit" : "جني الأرباح"}</span>
                    <input type="number" min="0" step="any" value={entryTakeProfit} onChange={(e) => setEntryTakeProfit(e.target.value)} placeholder="—" className="w-full bg-transparent outline-none mono text-xs" />
                  </label>
                </div>
              )}

              <label className="flex items-center justify-between cursor-pointer text-[var(--ax-text2)]">
                <span>{isEn ? "Reduce Only" : "تخفيض فقط"}</span>
                <input
                  type="checkbox"
                  checked={reduceOnly}
                  onChange={(e) => setReduceOnly(e.target.checked)}
                  className="w-3.5 h-3.5 rounded bg-[var(--ax-s1)] border-[var(--ax-border)]"
                />
              </label>
            </div>

            <div className="space-y-1 text-xs pt-0.5">
              <div className="flex items-center justify-between mono">
                <span className="text-[var(--ax-text3)] font-sans">{isEn ? "Max" : "حد أقصى"}</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {maxSideQty > 0 ? maxSideQty.toFixed(3) : "0,000"} {symbolUpper}
                </span>
              </div>
              <div className="flex items-center justify-between mono">
                <span className="text-[var(--ax-text3)] font-sans">{isEn ? "Cost" : "التكلفة"}</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {marginRequiredUsdt > 0 ? convertVal(marginRequiredUsdt).toFixed(2) : "0,00"}{" "}
                  {quoteLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleExecute}
              className={`w-full py-3 rounded-lg font-heading font-extrabold text-sm transition-all ${
                side === "buy"
                  ? "bg-[var(--ax-green)] hover:bg-[var(--ax-green-hover)] text-white"
                  : "bg-[var(--ax-red)] hover:bg-[var(--ax-red-hover)] text-white"
              }`}
            >
              {submitting
                ? isEn
                  ? "Submitting..."
                  : "جارٍ التنفيذ..."
                : user
                ? side === "buy"
                  ? isEn
                    ? `Buy / Long ${symbolUpper}`
                    : `شراء / طويل (${symbolUpper})`
                  : isEn
                  ? `Sell / Short ${symbolUpper}`
                  : `بيع / قصير (${symbolUpper})`
                : isEn
                ? "Sign In"
                : "وثّق حسابك"}
            </button>
          </div>

          <div className="col-span-5 space-y-1">
            <div className="text-[10px] leading-tight pb-1">
              <div className="text-[var(--ax-text3)]">
                {isEn ? "Funding (8h) / Countdown" : "التمويل (8 ساعة) / العد التنازلي"}
              </div>
              <div className="font-bold text-[var(--ax-text)] mono mt-0.5">02:21:59/0,00692%</div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[var(--ax-text3)] pb-1">
              <div>
                <div>{isEn ? "Amount" : "المبلغ"}</div>
                <div>({symbolUpper})</div>
              </div>
              <div className={isEn ? "text-right" : "text-left"}>
                <div>{isEn ? "Price" : "السعر"}</div>
                <div>({quoteLabel})</div>
              </div>
            </div>

            {orderBookMode !== "bids" && (
              <div className="space-y-0.5">
                {asks.map((ask, idx) => (
                  <button
                    type="button"
                    key={idx}
                    style={getDepthBarStyle(ask.depthPct, false)}
                    onClick={() => {
                      setOrderType("Limit");
                      setPriceInput(ask.price.toFixed(getDecimalsByPrice(ask.price)));
                    }}
                    className="w-full flex items-center justify-between text-[11px] mono py-[3px] px-1.5 rounded-sm"
                  >
                    <span className="text-[var(--ax-text)] font-medium">{ask.amount.toFixed(3)}</span>
                    <span className="text-red font-bold">
                      {ask.price.toFixed(getDecimalsByPrice(ask.price))}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="py-1 my-0.5">
              <div className={`text-sm font-extrabold mono ${chg >= 0 ? "text-green" : "text-red"}`}>
                {convertVal(livePrice).toLocaleString("en-US", {
                  minimumFractionDigits: getDecimalsByPrice(convertVal(livePrice)),
                  maximumFractionDigits: getDecimalsByPrice(convertVal(livePrice)),
                })}
              </div>
              <div className="text-[10px] text-[var(--ax-text3)] mono">
                {convertVal(livePrice * 1.00004).toLocaleString("en-US", {
                  minimumFractionDigits: getDecimalsByPrice(convertVal(livePrice * 1.00004)),
                  maximumFractionDigits: getDecimalsByPrice(convertVal(livePrice * 1.00004)),
                })}
              </div>
            </div>

            {orderBookMode !== "asks" && (
              <div className="space-y-0.5">
                {bids.map((bid, idx) => (
                  <button
                    type="button"
                    key={idx}
                    style={getDepthBarStyle(bid.depthPct, true)}
                    onClick={() => {
                      setOrderType("Limit");
                      setPriceInput(bid.price.toFixed(getDecimalsByPrice(bid.price)));
                    }}
                    className="w-full flex items-center justify-between text-[11px] mono py-[3px] px-1.5 rounded-sm"
                  >
                    <span className="text-[var(--ax-text)] font-medium">{bid.amount.toFixed(3)}</span>
                    <span className="text-green font-bold">
                      {bid.price.toFixed(getDecimalsByPrice(bid.price))}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-red">{sellRatioPct.toFixed(2)}%</span>
                <span className="text-green">{buyRatioPct.toFixed(2)}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex">
                <div
                  style={{ width: `${sellRatioPct}%` }}
                  className="bg-[var(--ax-red)] transition-all duration-150"
                />
                <div
                  style={{ width: `${buyRatioPct}%` }}
                  className="bg-[var(--ax-green)] transition-all duration-150"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowStepModal(true)}
                  className="px-2 py-0.5 rounded bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px] mono text-[var(--ax-text)] flex items-center gap-1"
                >
                  <span>{orderBookStep}</span>
                  <ChevronDown size={11} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOrderBookMode((m) => (m === "both" ? "asks" : m === "asks" ? "bids" : "both"))
                  }
                  className="p-1 rounded bg-[var(--ax-s1)] border border-[var(--ax-border)] text-green"
                  title={isEn ? "Toggle Depth Mode" : "تبديل عرض دفتر الأوامر"}
                >
                  <SlidersHorizontal size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2 text-xs font-bold gap-2">
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setHistoryModalTab("open");
                  setShowOrdersHistoryModal(true);
                }}
                title={isEn ? "Futures Orders & History" : "طلبات العقود الآجلة والسجل"}
                aria-label={isEn ? "Futures Orders & History" : "طلبات العقود الآجلة والسجل"}
                data-testid="futures-orders-history-icon"
                className="p-1.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] hover:border-[var(--ax-amber)] transition shrink-0"
              >
                <ScrollText size={14} />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1 whitespace-nowrap"
                    : "text-[var(--ax-text3)] pb-1 whitespace-nowrap"
                }
              >
                {isEn ? `Positions (${visiblePositions.length})` : `الصفقات (${visiblePositions.length})`}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={
                  activeTab === "open"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1 whitespace-nowrap"
                    : "text-[var(--ax-text3)] pb-1 whitespace-nowrap"
                }
              >
                {isEn ? `Open Orders (${openOrders.length})` : `الطلبات المفتوحة (${openOrders.length})`}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={
                  activeTab === "history"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1 whitespace-nowrap"
                    : "text-[var(--ax-text3)] pb-1 whitespace-nowrap"
                }
              >
                {isEn ? `History (${closedTrades.length})` : `السجل (${closedTrades.length})`}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bots")}
                className={
                  activeTab === "bots"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1 whitespace-nowrap"
                    : "text-[var(--ax-text3)] pb-1 whitespace-nowrap"
                }
              >
                {isEn ? "Bots" : "البوتات"}
              </button>
            </div>
            <button
              type="button"
              onClick={loadPositions}
              disabled={loadingPos}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
            >
              <RefreshCw size={13} className={loadingPos ? "animate-spin" : ""} />
            </button>
          </div>

          <label className="flex items-center justify-end gap-2 text-xs text-[var(--ax-text2)] cursor-pointer">
            <span>{isEn ? "Hide Other Pairs" : "إخفاء الأزواج الأخرى"}</span>
            <input
              type="checkbox"
              checked={hideOtherPairs}
              onChange={(e) => setHideOtherPairs(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[var(--ax-s2)] border-[var(--ax-border)]"
            />
          </label>

          {activeTab === "positions" && visiblePositions.length === 0 && (
            <div className="py-5 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text3)] mb-1.5">
                <ShieldAlert size={20} />
              </div>
              <div className="text-xs text-[var(--ax-text3)]">
                {isEn ? "No active positions" : "لا توجد صفقات"}
              </div>
            </div>
          )}

          {activeTab === "positions" &&
            visiblePositions.map((pos) => {
              const {
                posSym,
                pnl,
                roePct,
                mktPrice,
                isLong,
                margin,
                qty,
                lev,
                entry,
                liqPrice: rawLiqPrice,
                posMarginMode,
              } = calcPositionPnl(pos);
              const isProfit = pnl >= 0 && roePct >= 0;
              const displayPnl = convertPositionValue(pos, pnl);
              const displayMktPrice = convertPositionValue(pos, mktPrice);
              const displayEntryPrice = convertPositionValue(pos, entry);
              const dec = getDecimalsByPrice(displayMktPrice || displayEntryPrice);
              const displayLiqPrice = convertPositionValue(pos, rawLiqPrice);
              const riskRatio = Math.min(99.9, Math.max(1.2, (lev / 125) * 18.5)).toFixed(2);
              const pctSign = roePct >= 0 ? "+" : "";
              const pnlSign = displayPnl >= 0 ? "+" : "";
              const lockActive = Boolean(pos?.profit_lock_enabled);
              const triggeredCount = Array.isArray(pos?.tp_targets)
                ? pos.tp_targets.filter((t) => t?.triggered).length
                : 0;

              return (
                <div
                  key={pos.id}
                  className="p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSharePositionCard({
                          symbol: posSym,
                          pair: `${posSym}${quoteLabel}`,
                          side: isLong ? "long" : "short",
                          leverage: lev,
                          marginMode:
                            posMarginMode === "cross"
                              ? isEn
                                ? "Cross"
                                : "متبادل"
                              : isEn
                              ? "Isolated"
                              : "معزول",
                          pnlPct: roePct,
                          pnlUsdt: displayPnl,
                          quoteLabel,
                          entryPrice: displayEntryPrice,
                          markPrice: displayMktPrice,
                          margin: convertPositionValue(pos, margin),
                          size: qty,
                          decimals: dec,
                          timestamp: new Date().toISOString().replace("T", " ").slice(0, 19),
                        })
                      }
                      title={isEn ? "Share Position Card" : "مشاركة بطاقة الصفقة"}
                      className="w-8 h-8 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] transition shrink-0"
                    >
                      <Share2 size={15} />
                    </button>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {lockActive && (
                        <span className="px-2 py-0.5 rounded bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-[10px] font-extrabold mono">
                          LOCK {triggeredCount > 0 ? `(${triggeredCount})` : "ON"}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-[var(--ax-s1)] text-[11px] font-bold text-[var(--ax-text2)] mono">
                        {posMarginMode === "cross"
                          ? isEn
                            ? "Cross"
                            : "متبادل"
                          : isEn
                          ? "Isolated"
                          : "معزول"}{" "}
                        {lev}X
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--ax-s1)] text-[11px] font-bold text-[var(--ax-text2)]">
                        {isEn ? "Perp" : "دائم"}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-extrabold ${
                          isLong ? "bg-[#16C784]/15 text-[#16C784]" : "bg-[#F6465D]/15 text-[#F6465D]"
                        }`}
                      >
                        {isLong ? (isEn ? "L" : "ش") : isEn ? "S" : "ب"}
                      </span>
                      <span className="font-heading font-extrabold text-sm mono text-[var(--ax-text)]">
                        {posSym}
                        {quoteLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`font-mono font-extrabold text-sm ${
                        isProfit ? "text-[#16C784]" : "text-[#F6465D]"
                      }`}
                    >
                      [{pctSign}
                      {roePct.toFixed(2)}%]{pnlSign}
                      {displayPnl.toFixed(2)} {quoteLabel}
                    </div>
                    <div className="text-[11px] font-bold text-[var(--ax-text2)]">
                      {isEn ? `Unrealized PNL (${quoteLabel})` : `(${quoteLabel}) غير المحققة PNL`}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs mono pt-0.5">
                    <div className={isEn ? "text-left" : "text-right"}>
                      <div className="text-[10px] text-[var(--ax-text3)]">
                        {isEn ? "Margin Ratio" : "نسبة التداول الاقتراضي"}
                      </div>
                      <div className="font-bold text-[var(--ax-text)] mt-0.5">{riskRatio}%</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] text-[var(--ax-text3)]">
                        {isEn ? `Margin (${quoteLabel})` : `الهامش (${quoteLabel})`}
                      </div>
                      <div className="font-bold text-[var(--ax-text)] mt-0.5">
                        {convertPositionValue(pos, margin).toFixed(2)}
                      </div>
                    </div>
                    <div className={isEn ? "text-right" : "text-left"}>
                      <div className="text-[10px] text-[var(--ax-text3)]">
                        {isEn ? `Size (${posSym})` : `حجم (${posSym})`}
                      </div>
                      <div className="font-bold text-[var(--ax-text)] mt-0.5">
                        {qty.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs mono">
                    <div className={isEn ? "text-left" : "text-right"}>
                      <div className="text-[10px] text-[var(--ax-text3)]">
                        {isEn ? "Liq. Price" : "سعر التصفية"}
                      </div>
                      <div className="font-bold text-[var(--ax-text)] mt-0.5">
                        {displayLiqPrice > 0 ? displayLiqPrice.toFixed(dec) : "0.00000"}
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] text-[var(--ax-text3)]">
                        {isEn ? "Mark Price" : "السعر العادل"}
                      </div>
                      <div className="font-bold text-[var(--ax-text)] mt-0.5">
                        {displayMktPrice > 0 ? displayMktPrice.toFixed(dec) : "—"}
                      </div>
                    </div>
                    <div className={isEn ? "text-right" : "text-left"}>
                      <div className="text-[10px] text-[var(--ax-text3)]">
                        {isEn ? "Entry Price" : "متوسط السعر"}
                      </div>
                      <div className="font-bold text-[var(--ax-text)] mt-0.5">
                        {displayEntryPrice > 0 ? displayEntryPrice.toFixed(dec) : "—"}
                      </div>
                    </div>
                  </div>

                  {(pos.stop_loss || pos.take_profit) && (
                    <div className="flex items-center justify-between text-[11px] mono text-[var(--ax-text2)] bg-[var(--ax-s1)] px-2.5 py-1.5 rounded-lg">
                      <span>
                        TP: {pos.take_profit ? convertPositionValue(pos, Number(pos.take_profit)).toFixed(dec) : "—"}
                      </span>
                      <span>
                        SL: {pos.stop_loss ? convertPositionValue(pos, Number(pos.stop_loss)).toFixed(dec) : "—"}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-5 gap-1 pt-1">
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos, 100)}
                      className="py-2 rounded-lg bg-[var(--ax-s1)] hover:bg-[var(--ax-s3)] text-[10px] font-bold text-[var(--ax-text)] transition"
                    >
                      {isEn ? "Quick" : "سريع"}
                    </button>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos, 100)}
                      className="py-2 rounded-lg bg-[var(--ax-s1)] hover:bg-[var(--ax-s3)] text-[10px] font-bold text-[var(--ax-text)] transition"
                    >
                      {closingId === pos.id ? "..." : isEn ? "Close" : "إغلاق"}
                    </button>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleReversePosition(pos)}
                      className="py-2 rounded-lg bg-[var(--ax-s1)] hover:bg-[var(--ax-s3)] text-[10px] font-bold text-[var(--ax-text)] inline-flex items-center justify-center gap-0.5 transition"
                    >
                      <RotateCcw size={10} />
                      <span>{isEn ? "Rev" : "عكس"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openManagePositionModal(pos)}
                      className="py-2 rounded-lg bg-[var(--ax-s1)] hover:bg-[var(--ax-s3)] text-[10px] font-bold text-[var(--ax-text)] transition"
                    >
                      TP/SL
                    </button>
                    <button
                      type="button"
                      onClick={() => openProfitLockModal(pos)}
                      className="py-2 rounded-lg bg-[var(--ax-amber)]/15 hover:bg-[var(--ax-amber)]/25 text-[var(--ax-amber)] text-[10px] font-extrabold inline-flex items-center justify-center gap-0.5 transition"
                    >
                      <Lock size={10} />
                      <span>{isEn ? "Lock" : "حجز"}</span>
                    </button>
                  </div>
                </div>
              );
            })}

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              {isEn ? "No open orders right now" : "لا توجد طلبات مفتوحة حالياً"}
            </div>
          )}
          {activeTab === "open" &&
            openOrders.map((o) => {
              const oPrice = Number(o.priceUsdt ?? o.price ?? 0);
              const oSymbol = o.symbol || String(o.pair || "").replace("/", "");
              const oSide =
                o.side === "long" || o.side === "buy"
                  ? isEn
                    ? "Buy / Long"
                    : "شراء / طويل"
                  : o.side === "short" || o.side === "sell"
                  ? isEn
                    ? "Sell / Short"
                    : "بيع / قصير"
                  : o.side;
              return (
                <div
                  key={o.id}
                  className="p-2.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs mono"
                >
                  <div>
                    <span className="font-bold">{oSymbol}</span> — <span>{oSide}</span>
                    <div className="text-[var(--ax-text2)] mt-0.5">
                      {isEn ? "Price" : "السعر"}: {convertPositionValue(o, oPrice).toFixed(2)} {quoteLabel} |{" "}
                      {isEn ? "Qty" : "الكمية"}: {o.amount} | {isEn ? "Lev" : "الرافعة"}: {o.leverage}x
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      typeof o.id === "string"
                        ? handleCancelOpenOrder(o.id)
                        : setOpenOrders((prev) => prev.filter((item) => item.id !== o.id))
                    }
                    className="px-2.5 py-1 rounded bg-[var(--ax-s3)] text-[var(--ax-text)]"
                  >
                    {isEn ? "Cancel" : "إلغاء"}
                  </button>
                </div>
              );
            })}

          {activeTab === "history" && historyLoadError && (
            <div className="py-3 text-center text-xs text-red-400">{historyLoadError}</div>
          )}
          {activeTab === "history" && !historyLoadError && closedTrades.length === 0 && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              {isEn ? "No closed trades history yet" : "لا يوجد سجل صفقات مغلقة بعد"}
            </div>
          )}
          {activeTab === "history" &&
            closedTrades.map((t) => {
              const pnlVal = convertPositionValue(t, Number(t.pnl || 0));
              const entryNum = convertPositionValue(t, Number(t.entry_price || 0));
              const exitNum = convertPositionValue(t, Number(t.exit_price || 0));
              const priceDec = getDecimalsByPrice(exitNum || entryNum);
              const isPos = pnlVal >= 0;
              return (
                <div
                  key={t.id}
                  className="p-2.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs mono"
                >
                  <div>
                    <div className="font-bold">
                      {t.pair || t.symbol} • {String(t.side || "").toUpperCase()} ({t.leverage}x)
                    </div>
                    <div className="text-[var(--ax-text3)] mt-0.5">
                      {isEn ? "Close" : "إغلاق"}: {Number(t.close_pct || 100)}% |{" "}
                      {isEn ? "Entry" : "دخول"}: {entryNum.toFixed(priceDec)} →{" "}
                      {exitNum.toFixed(priceDec)}
                    </div>
                  </div>
                  <div className={`font-extrabold ${isPos ? "text-green" : "text-red"}`}>
                    {isPos ? "+" : ""}
                    {pnlVal.toFixed(2)} {quoteLabel}
                  </div>
                </div>
              );
            })}

          {activeTab === "bots" && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              {isEn ? "No active trading bots" : "لا توجد بوتات نشطة حالياً"}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
          className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs hover:border-[var(--ax-border-active)]"
        >
          <span className="flex items-center gap-1 text-[var(--ax-text2)] font-semibold">
            <ChevronUp size={14} />
          </span>
          <span className="flex items-center gap-2 font-bold text-[var(--ax-text)] mono">
            <span>
              {isEn ? `${pairLabel} Perpetual Chart` : `دائم ${pairLabel} الرسم البياني`}
            </span>
            <CandlestickChart size={15} className="text-[var(--ax-text2)]" />
          </span>
        </button>
      </div>

      {showOrdersHistoryModal && (
        <div
          className="fixed inset-0 z-50 bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
          dir={isEn ? "ltr" : "rtl"}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--ax-border)]">
            <div className="w-8" />
            <h2 className="font-heading font-extrabold text-base">
              {isEn ? "Futures Orders" : "طلبات العقود الآجلة"}
            </h2>
            <button
              type="button"
              onClick={() => setShowOrdersHistoryModal(false)}
              aria-label={isEn ? "Back" : "رجوع"}
              className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text)]"
            >
              <ChevronLeft size={20} className={isEn ? "rotate-180" : ""} />
            </button>
          </div>

          <div className="flex items-center gap-5 px-4 border-b border-[var(--ax-border)] overflow-x-auto no-scrollbar text-xs font-bold">
            {[
              { id: "open", label: isEn ? "Open Orders" : "الطلبات المفتوحة" },
              { id: "trades", label: isEn ? "Trade & Order History" : "سجل التداول والطلبات" },
              { id: "positions", label: isEn ? "Positions" : "الصفقات" },
              { id: "tpsl", label: "TP/SL" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setHistoryModalTab(t.id)}
                className={`py-3 whitespace-nowrap border-b-2 transition ${
                  historyModalTab === t.id
                    ? "text-[var(--ax-text)] border-[var(--ax-text)]"
                    : "text-[var(--ax-text3)] border-transparent"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between px-4 py-2.5 text-xs text-[var(--ax-text2)]">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  setHistoryPairFilter((p) => (p === "ALL" ? `${symbolUpper}${quoteLabel}` : "ALL"))
                }
                className="flex items-center gap-1 font-semibold"
              >
                <span>
                  {historyPairFilter === "ALL"
                    ? isEn
                      ? "All Pairs"
                      : "جميع الأزواج"
                    : historyPairFilter}
                </span>
                <ChevronDown size={13} />
              </button>

              <button
                type="button"
                onClick={() =>
                  setHistoryTypeFilter((t) =>
                    t === "ALL" ? "Limit" : t === "Limit" ? "Market" : "ALL"
                  )
                }
                className="flex items-center gap-1 font-semibold"
              >
                <span>
                  {historyTypeFilter === "ALL"
                    ? isEn
                      ? "Limit"
                      : "الحد"
                    : historyTypeFilter}
                </span>
                <ChevronDown size={13} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
            {historyModalTab === "open" &&
              (filteredOpenOrders.length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                filteredOpenOrders.map((o) => (
                  <div
                    key={o.id}
                    className="p-3 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-between text-xs mono"
                  >
                    <div>
                      <div className="font-bold">
                        {o.pair || o.symbol} • {String(o.side || "").toUpperCase()}
                      </div>
                      <div className="text-[var(--ax-text3)] mt-0.5">
                        {isEn ? "Price" : "السعر"}: {convertPositionValue(o, Number(o.price || 0)).toFixed(2)} {quoteLabel} |{" "}
                        {isEn ? "Qty" : "الكمية"}: {o.amount}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelOpenOrder(o.id)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text)]"
                    >
                      {isEn ? "Cancel" : "إلغاء"}
                    </button>
                  </div>
                ))
              ))}

            {historyModalTab === "trades" && historyLoadError && (
              <div className="py-2 text-center text-xs text-red-400">{historyLoadError}</div>
            )}
            {historyModalTab === "trades" && filteredOrderHistory.length === 0 && filteredClosedTrades.length === 0 && !historyLoadError && (
              <EmptyOrdersState isEn={isEn} />
            )}
            {historyModalTab === "trades" && filteredOrderHistory.map((o) => {
              const status = String(o.status || "").toLowerCase();
              const statusLabel = status === "filled" ? (isEn ? "Filled" : "مكتمل") : status === "cancelled" ? (isEn ? "Cancelled" : "ملغي") : (isEn ? "Open" : "مفتوح");
              return (
                <div key={`order-${o.id}`} className="p-3 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-between text-xs mono">
                  <div>
                    <div className="font-bold">{o.pair || o.symbol} • {String(o.side || "").toUpperCase()} ({o.leverage}x)</div>
                    <div className="text-[var(--ax-text3)] mt-0.5">{String(o.order_type || "").toUpperCase()} · {statusLabel} · {isEn ? "Price" : "السعر"}: {convertPositionValue(o, Number(o.price || 0)).toFixed(2)} {quoteLabel} · {isEn ? "Qty" : "الكمية"}: {o.amount}</div>
                  </div>
                  <div className="text-[var(--ax-text2)] font-bold">{statusLabel}</div>
                </div>
              );
            })}
            {historyModalTab === "trades" && filteredClosedTrades.map((t) => {
                  const pnlVal = convertPositionValue(t, Number(t.pnl || 0));
                  const entryNum = convertPositionValue(t, Number(t.entry_price || 0));
                  const exitNum = convertPositionValue(t, Number(t.exit_price || 0));
                  const priceDec = getDecimalsByPrice(exitNum || entryNum);
                  return (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-between text-xs mono"
                    >
                      <div>
                        <div className="font-bold">
                          {t.pair || t.symbol} • {String(t.side || "").toUpperCase()} ({t.leverage}x)
                        </div>
                        <div className="text-[var(--ax-text3)] mt-0.5">
                          {isEn ? "Close" : "إغلاق"}: {Number(t.close_pct || 100)}% |{" "}
                          {entryNum.toFixed(priceDec)} → {exitNum.toFixed(priceDec)}
                        </div>
                      </div>
                      <div className={pnlVal >= 0 ? "text-green font-bold" : "text-red font-bold"}>
                        {pnlVal >= 0 ? "+" : ""}
                        {pnlVal.toFixed(2)} {quoteLabel}
                      </div>
                    </div>
                  );
                })}

            {historyModalTab === "positions" &&
              (positions.length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                positions.map((pos) => {
                  const { posSym, pnl, isLong, margin, qty, lev, entry } = calcPositionPnl(pos);
                  const entryDisp = convertPositionValue(pos, entry);
                  const dec = getDecimalsByPrice(entryDisp);
                  return (
                    <div
                      key={pos.id}
                      className="p-3 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-between text-xs mono"
                    >
                      <div>
                        <div className="font-bold">
                          {posSym}USDT • {isLong ? "LONG" : "SHORT"} ({lev}x)
                        </div>
                        <div className="text-[var(--ax-text3)] mt-0.5">
                          {isEn ? "Entry" : "دخول"}: {entryDisp.toFixed(dec)} |{" "}
                          {isEn ? "Margin" : "الهامش"}: {convertPositionValue(pos, margin).toFixed(2)} |{" "}
                          {isEn ? "Size" : "الحجم"}: {qty}
                        </div>
                      </div>
                      <div className={pnl >= 0 ? "text-green font-bold" : "text-red font-bold"}>
                        {pnl >= 0 ? "+" : ""}
                        {convertPositionValue(pos, pnl).toFixed(2)} {quoteLabel}
                      </div>
                    </div>
                  );
                })
              ))}

            {historyModalTab === "tpsl" &&
              (positions.filter((p) => p.stop_loss || p.take_profit).length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                positions
                  .filter((p) => p.stop_loss || p.take_profit)
                  .map((pos) => (
                    <div
                      key={pos.id}
                      className="p-3 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-between text-xs mono"
                    >
                      <div className="font-bold">{pos.pair || pos.symbol}</div>
                      <div className="text-[var(--ax-text2)]">
                        TP: {pos.take_profit ? convertPositionValue(pos, Number(pos.take_profit)).toFixed(2) : "—"} | SL: {pos.stop_loss ? convertPositionValue(pos, Number(pos.stop_loss)).toFixed(2) : "—"}
                      </div>
                    </div>
                  ))
              ))}
          </div>
        </div>
      )}

      {profitLockPos && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setProfitLockPos(null)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-sm p-4 space-y-3.5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-bold text-sm mono flex items-center gap-1.5">
                <Lock size={15} className="text-[var(--ax-amber)]" />
                <span>
                  {isEn ? "Profit Lock" : "حجز الأرباح"} — {resolvePositionSymbol(profitLockPos)}
                  {quoteLabel}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setProfitLockPos(null)}
                className="text-[var(--ax-text3)]"
              >
                <X size={18} />
              </button>
            </div>

            <label className="flex items-center justify-between bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2.5 cursor-pointer">
              <span className="font-bold">
                {isEn ? "Auto Profit Lock" : "تفعيل حجز الأرباح التلقائي"}
              </span>
              <input
                type="checkbox"
                checked={autoLockEnabled}
                onChange={(e) => setAutoLockEnabled(e.target.checked)}
                className="w-4 h-4 accent-[var(--ax-amber)]"
              />
            </label>

            <div className="space-y-1.5">
              <div className="text-[var(--ax-text3)]">
                {isEn ? "Auto-lock Tiers (%)" : "شرائح الحجز التلقائي (%)"}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PROFIT_LOCK_TIERS.map((tier) => {
                  const active = autoLockTiers.includes(tier);
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => toggleProfitLockTier(tier)}
                      className={`py-1.5 rounded-lg border font-bold mono ${
                        active
                          ? "border-[var(--ax-amber)] text-[var(--ax-amber)] bg-[var(--ax-s2)]"
                          : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text3)]"
                      }`}
                    >
                      {tier}%
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={lockingProfit}
              onClick={handleSaveProfitLockConfig}
              className="w-full py-2.5 rounded-xl bg-[var(--ax-amber)] text-[#1E2329] font-extrabold"
            >
              {lockingProfit
                ? isEn
                  ? "Saving..."
                  : "جارٍ الحفظ..."
                : isEn
                ? "Save Profit Lock Rules"
                : "حفظ قواعد الحجز التلقائي"}
            </button>

            <div className="border-t border-[var(--ax-border)] pt-3 space-y-2">
              <div className="text-[var(--ax-text3)]">
                {isEn ? "Instant Profit Lock (%)" : "حجز نسبة فورية من الصفقة (%)"}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PROFIT_LOCK_TIERS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setLockPctInput(pct)}
                    className={`py-1.5 rounded-lg border font-bold mono ${
                      Number(lockPctInput) === pct
                        ? "border-[#16C784] text-[#16C784] bg-[var(--ax-s2)]"
                        : "border-[var(--ax-border)] bg-[var(--ax-bg)]"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={lockingProfit}
                onClick={() => handleManualLockProfit(lockPctInput)}
                className="w-full py-2.5 rounded-xl bg-[#16C784] text-white font-extrabold"
              >
                {lockingProfit
                  ? isEn
                    ? "Locking..."
                    : "جارٍ الحجز..."
                  : isEn
                  ? `Lock ${lockPctInput}% Profit Now`
                  : `حجز ${lockPctInput}% من الأرباح الآن`}
              </button>
            </div>
          </div>
        </div>
      )}

      {managePos && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setManagePos(null)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-sm p-4 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-bold text-sm mono">
                {isEn ? "Manage Position" : "إدارة الصفقة"} — {resolvePositionSymbol(managePos)}
                {quoteLabel}
              </h3>
              <button type="button" onClick={() => setManagePos(null)} className="text-[var(--ax-text3)]">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[var(--ax-text3)]">
                {isEn ? "Take Profit (TP)" : "جني الأرباح (TP)"}
              </label>
              <input
                type="number"
                step="any"
                value={editTpInput}
                onChange={(e) => setEditTpInput(e.target.value)}
                placeholder="0.00"
                className="w-full bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl px-3 py-2 mono outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[var(--ax-text3)]">
                {isEn ? "Stop Loss (SL)" : "وقف الخسارة (SL)"}
              </label>
              <input
                type="number"
                step="any"
                value={editSlInput}
                onChange={(e) => setEditSlInput(e.target.value)}
                placeholder="0.00"
                className="w-full bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl px-3 py-2 mono outline-none"
              />
            </div>

            <button
              type="button"
              disabled={closingId === managePos.id}
              onClick={handleSaveManageTpSl}
              className="w-full py-2.5 rounded-xl bg-[var(--ax-amber)] text-[#1E2329] font-extrabold"
            >
              {isEn ? "Save TP / SL" : "حفظ TP / SL"}
            </button>

            <div className="border-t border-[var(--ax-border)] pt-2.5 space-y-2">
              <label className="text-[var(--ax-text3)]">
                {isEn ? "Partial Close (%)" : "إغلاق جزئي (%)"}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setClosePctInput(String(pct))}
                    className={`py-1.5 rounded-lg border font-bold mono ${
                      Number(closePctInput) === pct
                        ? "border-[var(--ax-amber)] text-[var(--ax-amber)] bg-[var(--ax-s2)]"
                        : "border-[var(--ax-border)] bg-[var(--ax-bg)]"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={closingId === managePos.id}
                onClick={() => handleClosePosition(managePos, Number(closePctInput) || 100)}
                className="w-full py-2.5 rounded-xl bg-[var(--ax-red)] text-white font-extrabold"
              >
                {isEn ? `Close ${closePctInput}%` : `تنفيذ إغلاق ${closePctInput}%`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTransferModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowTransferModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-sm p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-bold text-sm">
                {isEn ? "Transfer Futures ↔ Spot" : "تحويل بين العقود والفوري"}
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="text-[var(--ax-text3)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--ax-text3)]">{isEn ? "From" : "من"}</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {transferFrom === "futures"
                    ? isEn
                      ? "Futures Wallet"
                      : "محفظة العقود الآجلة (Futures)"
                    : isEn
                    ? "Spot Wallet"
                    : "محفظة التداول الفوري (Spot)"}
                </span>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom((prev) => (prev === "futures" ? "spot" : "futures"));
                    setTransferTo((prev) => (prev === "spot" ? "futures" : "spot"));
                    setTransferAmount("");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)] font-bold text-[11px]"
                >
                  {isEn ? "Switch Direction ⇅" : "تبديل الاتجاه ⇅"}
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ax-text3)]">{isEn ? "To" : "إلى"}</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {transferTo === "spot"
                    ? isEn
                      ? "Spot Wallet"
                      : "محفظة التداول الفوري (Spot)"
                    : isEn
                    ? "Futures Wallet"
                    : "محفظة العقود الآجلة (Futures)"}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--ax-text2)]">
              <span>{isEn ? "Available in source wallet:" : "الرصيد المتاح في المحفظة المحددة:"}</span>
              <span className="font-bold mono text-[var(--ax-text)]">
                {getSourceTransferBalance().toFixed(2)} {quoteLabel}
              </span>
            </div>

            <div className="bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <input
                type="number"
                step="any"
                placeholder={isEn ? `Enter amount (${quoteLabel})` : `أدخل المبلغ (${quoteLabel})`}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full bg-transparent text-xs font-bold mono outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setTransferAmount(getSourceTransferBalance().toFixed(2))
                }
                className="text-[11px] font-bold text-[var(--ax-amber)] shrink-0"
              >
                {isEn ? "Max" : "الحد الأقصى"}
              </button>
            </div>

            <button
              type="button"
              disabled={transferring}
              onClick={handleConfirmTransfer}
              className="w-full py-2.5 rounded-xl bg-[var(--ax-amber)] text-[#1E2329] font-extrabold text-xs"
            >
              {transferring
                ? isEn
                  ? "Transferring..."
                  : "جارٍ التحويل..."
                : isEn
                ? "Confirm Transfer"
                : "تأكيد التحويل"}
            </button>
          </div>
        </div>
      )}

      {showCoinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowCoinModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-md p-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base">
                {isEn ? `Select Contract (${liveMarkets.length})` : `اختر العقد الدائم (${liveMarkets.length})`}
              </h3>
              <button type="button" onClick={() => setShowCoinModal(false)} className="p-1 text-[var(--ax-text3)]">
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                type="text"
                placeholder={isEn ? "Search coin..." : "ابحث عن أي عملة..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]">
              {filteredMarkets.map((m) => {
                const mChg = Number(m.price_change_percentage_24h || 0);
                const mPrice = Number(m.live_price || m.current_price || 0);
                const mSym = cleanSymbol(m.symbol);
                return (
                  <button
                    type="button"
                    key={m.id || mSym}
                    onClick={() => {
                      setSelectedSymbol(mSym || "BTC");
                      setShowCoinModal(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image ? (
                        <img src={m.image} alt={mSym} className="w-6 h-6 rounded-full" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center justify-center text-[10px] font-bold mono">
                          {mSym.slice(0, 2)}
                        </div>
                      )}
                      <span className="font-bold text-sm mono">
                        {mSym}
                        {quoteLabel}
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div>{fmtVal(mPrice)}</div>
                      <div className={mChg >= 0 ? "text-green" : "text-red"}>
                        {mChg >= 0 ? "+" : ""}
                        {mChg.toFixed(2)}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showLeverageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowLeverageModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-sm p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-base mb-4">
              {isEn ? "Select Leverage" : "اختر الرافعة المالية"}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {LEVERAGES.map((l) => (
                <button
                  type="button"
                  key={l}
                  onClick={() => {
                    setLeverage(l);
                    setShowLeverageModal(false);
                  }}
                  className={`py-2.5 rounded-xl font-bold mono text-sm border ${
                    leverage === l
                      ? "bg-[var(--ax-amber)] text-[#1E2329] border-[var(--ax-amber)]"
                      : "bg-[var(--ax-bg)] border-[var(--ax-border)]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showMarginModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowMarginModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-2">
              {isEn ? "Margin Mode" : "اختر نوع الهامش"}
            </h3>
            {[
              { id: "Cross", label: isEn ? "Cross" : "المتبادل (Cross)" },
              { id: "Isolated", label: isEn ? "Isolated" : "المعزول (Isolated)" },
            ].map((m) => (
              <button
                type="button"
                key={m.id}
                onClick={() => {
                  setMarginType(m.id);
                  setShowMarginModal(false);
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold border ${
                  marginType === m.id
                    ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                    : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showOrderTypeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-2">
              {isEn ? "Order Type" : "اختر نوع الأمر"}
            </h3>
            {[
              { id: "Limit", label: isEn ? "Limit" : "طلب حدي (Limit)" },
              { id: "Market", label: isEn ? "Market" : "طلب السوق (Market)" },
            ].map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setOrderType(item.id);
                  setShowOrderTypeModal(false);
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold border ${
                  orderType === item.id
                    ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                    : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showStepModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowStepModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-2">
              {isEn ? "Order Book Precision" : "دقة دفتر الأوامر"}
            </h3>
            {["0,1", "0,5", "1", "5", "10"].map((step) => (
              <button
                type="button"
                key={step}
                onClick={() => {
                  setOrderBookStep(step);
                  setShowStepModal(false);
                }}
                className={`w-full py-2 rounded-xl text-xs font-bold mono border ${
                  orderBookStep === step
                    ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                    : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text)]"
                }`}
              >
                {step}
              </button>
            ))}
          </div>
        </div>
      )}

      {sharePositionCard && (
        <FuturesShareCardModal
          position={sharePositionCard}
          card={sharePositionCard}
          quoteLabel={quoteLabel}
          isEn={isEn}
          onClose={() => setSharePositionCard(null)}
        />
      )}
    </div>
  );
}
