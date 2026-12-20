import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { toast } from "sonner";
import {
  ChevronDown,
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
} from "lucide-react";
import { useThemeMode } from "../components/Layout";

const LEVERAGES = ["10x", "20x", "50x", "75x", "100x", "125x", "200x"];
const MARKET_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

export default function Futures() {
  const { markets = [], preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = (searchParams.get("symbol") || "BTC").toUpperCase();

  const [streamMap, setStreamMap] = useState({});
  const [liveDepth, setLiveDepth] = useState({ bids: [], asks: [] });
  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const depthWsRef = useRef(null);
  const reconnectRef = useRef(null);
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
      const sym = String(m?.symbol || "").toUpperCase();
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
  const [orderBookStep, setOrderBookStep] = useState("0,1");
  const [orderBookMode, setOrderBookMode] = useState("both");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("positions");
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [closingId, setClosingId] = useState(null);
  const [loadingPos, setLoadingPos] = useState(false);

  const selectedCoin = useMemo(() => {
    return (
      liveMarkets.find((m) => (m.symbol || "").toUpperCase() === selectedSymbol.toUpperCase()) || {
        id: selectedSymbol.toLowerCase(),
        symbol: selectedSymbol.toLowerCase(),
        name: selectedSymbol,
        live_price: 0,
        price_change_percentage_24h: 0,
      }
    );
  }, [liveMarkets, selectedSymbol]);

  const livePrice = Number(selectedCoin?.live_price || selectedCoin?.current_price || 0);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const pairLabel = `${symbolUpper}${isSar ? "SAR" : "USDT"}`;
  const quoteLabel = isSar ? "SAR" : "USDT";
  const availableUsdt = Number(user?.balances?.USDT ?? 0);
  const availableDisplay = convertVal(availableUsdt);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 20);

  useEffect(() => {
    const pairLower = `${symbolUpper.toLowerCase()}usdt`;
    const dWs = new WebSocket(`wss://stream.binance.com:9443/ws/${pairLower}@depth10@100ms`);
    depthWsRef.current = dWs;
    dWs.onmessage = (evt) => {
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
    return () => dWs.close();
  }, [symbolUpper]);

  useEffect(() => {
    if (livePrice > 0) {
      const displayBase = convertVal(livePrice);
      setPriceInput(displayBase.toFixed(displayBase >= 100 ? 1 : 2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate]);

  const loadPositions = useCallback(async () => {
    if (!user) {
      setPositions([]);
      return;
    }
    setLoadingPos(true);
    try {
      const { data } = await api.get("/positions");
      setPositions(Array.isArray(data) ? data : []);
    } catch {
      // Keep current state on transient network error
    } finally {
      setLoadingPos(false);
    }
  }, [user]);

  useEffect(() => {
    loadPositions();
  }, [loadPositions]);

  const getMarketPriceForSymbol = (sym) => {
    const clean = (sym || "").replace(/(USDT|SAR)$/i, "").toUpperCase();
    const found = liveMarkets.find((m) => (m.symbol || "").toUpperCase() === clean);
    if (found?.live_price) return Number(found.live_price);
    if (clean === symbolUpper && livePrice > 0) return livePrice;
    return null;
  };

  const calcPositionPnl = (pos) => {
    const entry = Number(pos.entry_price || 0);
    const qty = Number(pos.amount || 0);
    const lev = Math.max(1, Number(pos.leverage || 1));
    const margin = Number(pos.margin || (entry * qty) / lev || 1);
    const mktPrice = getMarketPriceForSymbol(pos.symbol || pos.pair) ?? entry;
    const isLong = ["buy", "long"].includes((pos.side || "").toLowerCase());
    const rawPnl = isLong ? (mktPrice - entry) * qty : (entry - mktPrice) * qty;
    const pnl = Number.isFinite(rawPnl) ? rawPnl : 0;
    const roePct = margin > 0 ? (pnl / margin) * 100 : 0;
    return { pnl, roePct, mktPrice, isLong, margin };
  };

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
    return positions.filter((p) => {
      const clean = (p.pair || p.symbol || "").replace(/[/_-]?(USDT|SAR)$/i, "").toUpperCase();
      return clean === symbolUpper;
    });
  }, [positions, hideOtherPairs, symbolUpper]);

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
    const stepUnit = Math.max(0.0001, livePrice * 0.00003);
    const asksArr = Array.from({ length: 5 }, (_, idx) => {
      const wsRow = liveDepth.asks[4 - idx];
      const p = wsRow ? parseFloat(wsRow[0]) : livePrice + (5 - idx) * stepUnit;
      const amt = wsRow ? parseFloat(wsRow[1]) : 0.05 + idx * 0.14;
      return { price: convertVal(p), amount: amt };
    });

    const bidsArr = Array.from({ length: 5 }, (_, idx) => {
      const wsRow = liveDepth.bids[idx];
      const p = wsRow ? parseFloat(wsRow[0]) : Math.max(0.00001, livePrice - (idx + 1) * stepUnit);
      const amt = wsRow ? parseFloat(wsRow[1]) : 0.06 + idx * 0.16;
      return { price: convertVal(p), amount: amt };
    });

    const sumBids = bidsArr.reduce((s, r) => s + r.amount, 0);
    const sumAsks = asksArr.reduce((s, r) => s + r.amount, 0);
    const tot = sumBids + sumAsks;
    const buyPct = tot > 0 ? Math.min(90, Math.max(10, (sumBids / tot) * 100)) : 50;

    return {
      asks: asksArr,
      bids: bidsArr,
      buyRatioPct: buyPct,
      sellRatioPct: 100 - buyPct,
    };
  }, [livePrice, liveDepth, convertVal]);

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error(`رصيد ${quoteLabel} المتاح 0.00`);
      return;
    }
    if (execPriceUsdt > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPriceUsdt;
      setAmount(coinQty.toFixed(4));
    }
  };

  const handleClosePosition = async (pos) => {
    if (!pos?.id) return;
    setClosingId(pos.id);
    try {
      const { data } = await api.post(`/positions/${pos.id}/close`);
      const pnlVal = convertVal(Number(data?.pnl || 0));
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      const sign = pnlVal >= 0 ? "+" : "";
      toast.success(`تم إغلاق الصفقة وتسوية الرصيد (${sign}${pnlVal.toFixed(2)} ${quoteLabel})`);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إغلاق الصفقة"));
    } finally {
      setClosingId(null);
    }
  };

  const handleExecute = async () => {
    if (!user) {
      navigate("/login");
      return;
    }

    const qty = parseFloat(amount);
    if (!amount || isNaN(qty) || qty <= 0) {
      toast.error("يرجى إدخال المبلغ أولاً");
      return;
    }

    const apiSide = side === "buy" ? "long" : "short";

    if (orderType === "Limit") {
      setOpenOrders((prev) => [
        {
          id: Date.now(),
          symbol: pairLabel,
          side: side === "buy" ? "شراء / طويل" : "بيع / قصير",
          leverage,
          priceUsdt: execPriceUsdt,
          amount: qty,
        },
        ...prev,
      ]);
      toast.success("تم تسجيل الطلب المعلق بنجاح");
      setAmount("");
      setSliderPct(0);
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/orders", {
        pair: `${symbolUpper}/USDT`,
        market: "futures",
        side: apiSide,
        order_type: "market",
        price: execPriceUsdt,
        amount: qty,
        leverage: levNum,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      setActiveTab("positions");
      toast.success(`تم فتح صفقة ${side === "buy" ? "شراء" : "بيع"} بنجاح`);
      setAmount("");
      setSliderPct(0);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر فتح الصفقة"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 text-right select-none">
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
              الفوري
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              الشارت
            </button>
            <button
              type="button"
              onClick={() => navigate("/markets")}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1 mono"
            >
              الأسواق
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="futures-theme-toggle"
              aria-label="تبديل الوضع الليلي والنهاري"
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)]"
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              aria-label="قائمة العقود"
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
                دائم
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
              title="فتح صفحة الشارت والشموع"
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
                بيع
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
                شراء
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setShowMarginModal(true)}
                className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md px-2 py-1.5 text-[11px] font-bold flex items-center justify-center"
              >
                <span>{marginType === "Cross" ? "المتبادل" : "المعزول"}</span>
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
                <span>ثانية</span>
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
              <span>{orderType === "Limit" ? "طلب حدي" : "طلب السوق"}</span>
            </button>

            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() => setPriceInput(convertVal(livePrice).toFixed(1))}
                className="col-span-4 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md py-2 text-xs font-extrabold mono text-[var(--ax-text)]"
              >
                BBO
              </button>
              <div className="col-span-8 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] rounded-md px-2.5 py-1.5 flex flex-col justify-center">
                <span className="text-[10px] text-[var(--ax-text3)]">سعر ({quoteLabel})</span>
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
                placeholder="المبلغ"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setSliderPct(0);
                }}
                className="w-full bg-transparent text-right text-xs font-bold mono text-[var(--ax-text)] placeholder-[var(--ax-text3)] outline-none"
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
                onClick={() => toast.info("نوع التنفيذ: GTC")}
                className="text-[var(--ax-text2)] font-bold mono flex items-center gap-0.5"
              >
                <span>▾ GTC</span>
              </button>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--ax-text3)]">متاح</span>
                <button
                  type="button"
                  onClick={() => navigate("/wallet")}
                  className="w-4 h-4 rounded-full bg-[var(--ax-amber)] text-[#1E2329] inline-flex items-center justify-center text-[10px] font-extrabold"
                >
                  +
                </button>
                <span className="mono font-bold text-[var(--ax-text)]">
                  {availableDisplay > 0 ? availableDisplay.toFixed(2) : "--"}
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

              <label className="flex items-center justify-between cursor-pointer text-[var(--ax-text2)]">
                <span>تخفيض فقط</span>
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
                <span className="text-[var(--ax-text3)] font-sans">حد أقصى</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {maxSideQty > 0 ? maxSideQty.toFixed(3) : "0,000"} {symbolUpper}
                </span>
              </div>
              <div className="flex items-center justify-between mono">
                <span className="text-[var(--ax-text3)] font-sans">التكلفة</span>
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
                ? "جارٍ التنفيذ..."
                : user
                ? side === "buy"
                  ? "شراء / طويل"
                  : "بيع / قصير"
                : "وثّق حسابك"}
            </button>
          </div>

          <div className="col-span-5 space-y-1">
            <div className="text-[10px] leading-tight pb-1">
              <div className="text-[var(--ax-text3)]">التمويل (8 ساعة) / العد التنازلي</div>
              <div className="font-bold text-[var(--ax-text)] mono mt-0.5">02:21:59/0,00692%</div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[var(--ax-text3)] pb-1">
              <div>
                <div>المبلغ</div>
                <div>({symbolUpper})</div>
              </div>
              <div className="text-left">
                <div>السعر</div>
                <div>({quoteLabel})</div>
              </div>
            </div>

            {orderBookMode !== "bids" && (
              <div className="space-y-0.5">
                {asks.map((ask, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      setOrderType("Limit");
                      setPriceInput(ask.price.toFixed(1));
                    }}
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[var(--ax-s1)]"
                  >
                    <span className="text-[var(--ax-text2)]">{ask.amount.toFixed(3)}</span>
                    <span className="text-red font-bold">{ask.price.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="py-1 my-0.5">
              <div className={`text-sm font-extrabold mono ${chg >= 0 ? "text-green" : "text-red"}`}>
                {convertVal(livePrice).toLocaleString("en-US", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </div>
              <div className="text-[10px] text-[var(--ax-text3)] mono">
                {convertVal(livePrice * 1.00004).toLocaleString("en-US", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </div>
            </div>

            {orderBookMode !== "asks" && (
              <div className="space-y-0.5">
                {bids.map((bid, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      setOrderType("Limit");
                      setPriceInput(bid.price.toFixed(1));
                    }}
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[var(--ax-s1)]"
                  >
                    <span className="text-[var(--ax-text2)]">{bid.amount.toFixed(3)}</span>
                    <span className="text-green font-bold">{bid.price.toFixed(1)}</span>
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
                  title="تبديل عرض دفتر الأوامر"
                >
                  <SlidersHorizontal size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1 whitespace-nowrap"
                    : "text-[var(--ax-text3)] pb-1 whitespace-nowrap"
                }
              >
                الصفقات ({visiblePositions.length})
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
                الطلبات المفتوحة ({openOrders.length})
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
                البوتات
              </button>
            </div>
            <button
              type="button"
              onClick={loadPositions}
              disabled={loadingPos}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
            >
              <RefreshCw size={13} className={loadingPos ? "animate-spin" : ""} />
            </button>
          </div>

          <label className="flex items-center justify-end gap-2 text-xs text-[var(--ax-text2)] cursor-pointer">
            <span>إخفاء الأزواج الأخرى</span>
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
              <div className="text-xs text-[var(--ax-text3)]">لا توجد صفقات</div>
            </div>
          )}

          {activeTab === "positions" &&
            visiblePositions.map((pos) => {
              const { pnl, roePct, mktPrice, isLong, margin } = calcPositionPnl(pos);
              const isProfit = pnl >= 0;
              const displayPnl = convertVal(pnl);
              return (
                <div
                  key={pos.id}
                  className="p-2.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span className="mono">
                        {(pos.pair || pos.symbol || `${symbolUpper}/USDT`).replace("/", "")}
                      </span>
                      <span className={isLong ? "text-green" : "text-red"}>
                        {isLong ? "طويل (Long)" : "قصير (Short)"}
                      </span>
                      <span className="mono text-cyan">{pos.leverage || 1}x</span>
                    </div>
                    <div className="text-[var(--ax-text2)] mono mt-0.5">
                      الهامش: {fmtVal(margin)} | الدخول: {fmtVal(pos.entry_price)} | الحالي:{" "}
                      {fmtVal(mktPrice)}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className={`mono font-bold ${isProfit ? "text-green" : "text-red"}`}>
                      {isProfit ? "+" : ""}
                      {displayPnl.toFixed(2)} {quoteLabel} ({isProfit ? "+" : ""}
                      {roePct.toFixed(2)}%)
                    </div>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos)}
                      className="mt-1 px-2.5 py-1 rounded bg-[var(--ax-red)]/15 text-red font-bold"
                    >
                      {closingId === pos.id ? "جارٍ الإغلاق..." : "إغلاق"}
                    </button>
                  </div>
                </div>
              );
            })}

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              لا توجد طلبات مفتوحة حالياً
            </div>
          )}
          {activeTab === "open" &&
            openOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{o.symbol}</span> — <span>{o.side}</span>
                  <div className="text-[var(--ax-text2)] mt-0.5">
                    السعر: {fmtVal(o.priceUsdt)} | الكمية: {o.amount} | الرافعة: {o.leverage}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((item) => item.id !== o.id))}
                  className="px-2.5 py-1 rounded bg-[var(--ax-s3)] text-[var(--ax-text)]"
                >
                  إلغاء
                </button>
              </div>
            ))}

          {activeTab === "bots" && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              لا توجد بوتات نشطة حالياً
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
            <span>دائم {pairLabel} الرسم البياني</span>
            <CandlestickChart size={15} className="text-[var(--ax-text2)]" />
          </span>
        </button>
      </div>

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
              <h3 className="font-bold text-base">اختر عقد التداول ({liveMarkets.length})</h3>
              <button type="button" onClick={() => setShowCoinModal(false)} className="p-1 text-[var(--ax-text3)]">
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                type="text"
                placeholder="ابحث عن أي عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]">
              {filteredMarkets.map((m) => {
                const mChg = Number(m.price_change_percentage_24h || 0);
                const mPrice = Number(m.live_price || m.current_price || 0);
                return (
                  <button
                    type="button"
                    key={m.id || m.symbol}
                    onClick={() => {
                      setSelectedSymbol((m.symbol || "BTC").toUpperCase());
                      setShowCoinModal(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image ? (
                        <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center justify-center text-[10px] font-bold mono">
                          {(m.symbol || "").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="font-bold text-sm mono">
                        {(m.symbol || "").toUpperCase()}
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
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-3">اختر الرافعة المالية</h3>
            <div className="grid grid-cols-3 gap-2">
              {LEVERAGES.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => {
                    setLeverage(lvl);
                    setShowLeverageModal(false);
                  }}
                  className={`py-2 rounded-xl text-xs font-bold mono border ${
                    leverage.toLowerCase() === lvl.toLowerCase()
                      ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                      : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text)]"
                  }`}
                >
                  {lvl}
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
            <h3 className="font-bold text-sm mb-2">اختر وضع الهامش</h3>
            {[
              { id: "Cross", label: "المتبادل (Cross)" },
              { id: "Isolated", label: "المعزول (Isolated)" },
            ].map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setMarginType(item.id);
                  setShowMarginModal(false);
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold border ${
                  marginType === item.id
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

      {showOrderTypeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-2">اختر نوع الأمر</h3>
            {[
              { id: "Limit", label: "طلب حدي (Limit)" },
              { id: "Market", label: "طلب السوق (Market)" },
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
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-3">دقة دفتر الأوامر</h3>
            <div className="grid grid-cols-3 gap-2">
              {["0,01", "0,1", "1", "10", "50", "100"].map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => {
                    setOrderBookStep(st);
                    setShowStepModal(false);
                  }}
                  className={`py-2 rounded-lg text-xs font-bold mono border ${
                    orderBookStep === st
                      ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                      : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text)]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
