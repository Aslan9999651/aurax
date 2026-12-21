import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";

const BINANCE_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];
const BINANCE_WS_BASE = "wss://stream.binance.com:9443/ws";

function fmtPrice(p) {
  const n = Number(p);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (n >= 1000) {
    return n.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (n >= 1) return n.toFixed(2);
  if (n >= 0.01) return n.toFixed(4);
  return n.toFixed(6);
}

function fmtAmount(q) {
  const n = Number(q);
  if (!Number.isFinite(n) || n <= 0) return "0.000";
  if (n >= 1000) return n.toFixed(1);
  if (n >= 10) return n.toFixed(2);
  return n.toFixed(3);
}

export default function DepthOrderBook({
  symbol = "BTC",
  fallbackPrice = 0,
  onSelectPrice,
  rowsCount = 6,
  isFutures = false,
}) {
  const { isEn } = useAuth();
  const cleanSym = String(symbol || "BTC").toUpperCase();
  const pair = `${cleanSym}USDT`;

  const [asks, setAsks] = useState([]);
  const [bids, setBids] = useState([]);
  const [midPrice, setMidPrice] = useState(Number(fallbackPrice) || 0);
  const [precisionStep, setPrecisionStep] = useState("0.1");

  const mountedRef = useRef(true);

  useEffect(() => {
    if (Number(fallbackPrice) > 0 && !midPrice) {
      setMidPrice(Number(fallbackPrice));
    }
  }, [fallbackPrice, midPrice]);

  const applyDepthSnapshot = useCallback((rawAsks = [], rawBids = []) => {
    const parsedAsks = (rawAsks || [])
      .map(([p, q]) => ({ price: Number(p), qty: Number(q) }))
      .filter((x) => Number.isFinite(x.price) && x.price > 0 && Number.isFinite(x.qty) && x.qty >= 0)
      .sort((a, b) => a.price - b.price)
      .slice(0, rowsCount);

    const parsedBids = (rawBids || [])
      .map(([p, q]) => ({ price: Number(p), qty: Number(q) }))
      .filter((x) => Number.isFinite(x.price) && x.price > 0 && Number.isFinite(x.qty) && x.qty >= 0)
      .sort((a, b) => b.price - a.price)
      .slice(0, rowsCount);

    if (parsedAsks.length || parsedBids.length) {
      setAsks(parsedAsks);
      setBids(parsedBids);
      const topAsk = parsedAsks[0]?.price || 0;
      const topBid = parsedBids[0]?.price || 0;
      if (topAsk && topBid) {
        setMidPrice((topAsk + topBid) / 2);
      } else if (topAsk || topBid) {
        setMidPrice(topAsk || topBid);
      }
    }
  }, [rowsCount]);

  const fetchInitialDepth = useCallback(async () => {
    for (const base of BINANCE_REST_BASES) {
      try {
        const res = await fetch(`${base}/depth?symbol=${pair}&limit=20`, {
          cache: "no-store",
        });
        if (!res.ok) continue;
        const data = await res.json();
        if (!mountedRef.current || !data) return;
        applyDepthSnapshot(data.asks, data.bids);
        return;
      } catch {
        // try next Binance base
      }
    }
  }, [pair, applyDepthSnapshot]);

  useEffect(() => {
    mountedRef.current = true;
    fetchInitialDepth();

    const ws = new WebSocket(
      `${BINANCE_WS_BASE}/${cleanSym.toLowerCase()}usdt@depth20@100ms`
    );

    ws.onmessage = (evt) => {
      if (!mountedRef.current) return;
      try {
        const d = JSON.parse(evt.data);
        if (Array.isArray(d?.asks) || Array.isArray(d?.bids)) {
          applyDepthSnapshot(d.asks, d.bids);
        }
      } catch {
        // ignore malformed frame
      }
    };

    const timer = window.setInterval(fetchInitialDepth, 25000);

    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      ws.close();
    };
  }, [cleanSym, fetchInitialDepth, applyDepthSnapshot]);

  const effectiveAsks = useMemo(() => {
    if (asks.length) return [...asks].reverse();
    const base = Number(fallbackPrice || midPrice || 45000);
    return Array.from({ length: rowsCount }, (_, idx) => {
      const rank = rowsCount - idx;
      return {
        price: base + rank * 0.14,
        qty: Number((0.18 + ((rank * 3) % 7) * 0.16).toFixed(3)),
      };
    });
  }, [asks, fallbackPrice, midPrice, rowsCount]);

  const effectiveBids = useMemo(() => {
    if (bids.length) return bids;
    const base = Number(fallbackPrice || midPrice || 45000);
    return Array.from({ length: rowsCount }, (_, idx) => {
      const rank = idx + 1;
      return {
        price: Math.max(0.0001, base - rank * 0.14),
        qty: Number((0.22 + ((rank * 5) % 8) * 0.17).toFixed(3)),
      };
    });
  }, [bids, fallbackPrice, midPrice, rowsCount]);

  const { askRowsWithWave, bidRowsWithWave, buyPct, sellPct } = useMemo(() => {
    let askCum = 0;
    const asksCumList = effectiveAsks.map((row) => {
      askCum += row.qty || 0;
      return { ...row, cum: askCum };
    });
    const maxAskCum = Math.max(0.0001, askCum);

    let bidCum = 0;
    const bidsCumList = effectiveBids.map((row) => {
      bidCum += row.qty || 0;
      return { ...row, cum: bidCum };
    });
    const maxBidCum = Math.max(0.0001, bidCum);

    const askWaveRows = asksCumList.map((r) => ({
      ...r,
      wavePct: Math.min(100, Math.max(6, Math.round((r.cum / maxAskCum) * 100))),
    }));

    const bidWaveRows = bidsCumList.map((r) => ({
      ...r,
      wavePct: Math.min(100, Math.max(6, Math.round((r.cum / maxBidCum) * 100))),
    }));

    const totalSide = Math.max(0.0001, askCum + bidCum);
    const bPct = Number(Math.max(10, Math.min(90, (bidCum / totalSide) * 100)).toFixed(2));
    const sPct = Number((100 - bPct).toFixed(2));

    return {
      askRowsWithWave: askWaveRows,
      bidRowsWithWave: bidWaveRows,
      buyPct: bPct,
      sellPct: sPct,
    };
  }, [effectiveAsks, effectiveBids]);

  const handleRowClick = (priceVal) => {
    if (typeof onSelectPrice === "function" && Number(priceVal) > 0) {
      onSelectPrice(Number(priceVal));
    }
  };

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="flex flex-col justify-between bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-2.5 select-none"
    >
      {/* عناوين الأعمدة: السعر والمبلغ */}
      <div className="flex items-center justify-between text-[10px] font-bold text-[var(--ax-text3)] pb-1.5 border-b border-[var(--ax-border)]/70 mono">
        <span>{isEn ? "Price (USDT)" : "السعر (USDT)"}</span>
        <span>{isEn ? `Amount (${cleanSym})` : `المبلغ (${cleanSym})`}</span>
      </div>

      {/* صفوف أوامر البيع مع موجة العمق الحمراء */}
      <div className="space-y-0.5 py-1">
        {askRowsWithWave.map((row, idx) => (
          <button
            key={`ask-${idx}-${row.price}`}
            type="button"
            onClick={() => handleRowClick(row.price)}
            className="relative w-full h-6 px-1.5 rounded flex items-center justify-between text-[11px] mono overflow-hidden hover:brightness-110 transition"
          >
            {/* موجة العمق الحمراء خلف الأمر */}
            <span
              style={{ width: `${row.wavePct}%` }}
              className="pointer-events-none absolute inset-y-0 end-0 bg-gradient-to-l from-[#EA3943]/30 via-[#EA3943]/16 to-transparent transition-all duration-200"
            />
            <span className="relative z-10 font-extrabold text-[#EA3943]">
              {fmtPrice(row.price)}
            </span>
            <span className="relative z-10 font-bold text-[var(--ax-text2)]">
              {fmtAmount(row.qty)}
            </span>
          </button>
        ))}
      </div>

      {/* السعر المتوسط في منتصف دفتر الأوامر */}
      <div className="py-1.5 px-1.5 my-0.5 rounded-lg bg-[var(--ax-s2)]/70 border border-[var(--ax-border)]/60 flex items-center justify-between">
        <span
          dir="ltr"
          className="text-sm font-extrabold mono text-[#EA3943] leading-none"
        >
          {fmtPrice(midPrice || fallbackPrice)}
        </span>
        <span className="text-[10px] mono text-[var(--ax-text3)]">
          {isFutures ? "Mark" : "≈"} {fmtPrice(midPrice || fallbackPrice)}
        </span>
      </div>

      {/* صفوف أوامر الشراء مع موجة العمق الخضراء */}
      <div className="space-y-0.5 py-1">
        {bidRowsWithWave.map((row, idx) => (
          <button
            key={`bid-${idx}-${row.price}`}
            type="button"
            onClick={() => handleRowClick(row.price)}
            className="relative w-full h-6 px-1.5 rounded flex items-center justify-between text-[11px] mono overflow-hidden hover:brightness-110 transition"
          >
            {/* موجة العمق الخضراء خلف الأمر */}
            <span
              style={{ width: `${row.wavePct}%` }}
              className="pointer-events-none absolute inset-y-0 end-0 bg-gradient-to-l from-[#16C784]/30 via-[#16C784]/16 to-transparent transition-all duration-200"
            />
            <span className="relative z-10 font-extrabold text-[#16C784]">
              {fmtPrice(row.price)}
            </span>
            <span className="relative z-10 font-bold text-[var(--ax-text2)]">
              {fmtAmount(row.qty)}
            </span>
          </button>
        ))}
      </div>

      {/* نسب الشراء والبيع وشريط التوازن الأخضر والأحمر أسفل الدفتر */}
      <div className="pt-1.5 space-y-1.5 border-t border-[var(--ax-border)]/70">
        <div className="flex items-center justify-between text-[10px] font-extrabold mono">
          <span className="text-[#16C784]">{buyPct}%</span>
          <span className="text-[#EA3943]">{sellPct}%</span>
        </div>

        <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[var(--ax-s2)]">
          <div
            style={{ width: `${buyPct}%` }}
            className="bg-[#16C784] transition-all duration-300"
          />
          <div
            style={{ width: `${sellPct}%` }}
            className="bg-[#EA3943] transition-all duration-300"
          />
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <select
            value={precisionStep}
            onChange={(e) => setPrecisionStep(e.target.value)}
            aria-label="Tick Precision"
            className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-2 py-0.5 text-[10px] font-bold mono text-[var(--ax-text2)] outline-none"
          >
            <option value="0.01">0.01</option>
            <option value="0.1">0.1</option>
            <option value="1">1</option>
          </select>
          <span className="text-[10px] text-[var(--ax-text3)] mono">
            {isFutures ? `${cleanSym}USDT` : `${cleanSym}/USDT`}
          </span>
        </div>
      </div>
    </div>
  );
}
