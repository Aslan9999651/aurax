import React, { createContext, useContext, useEffect, useState, useRef, useCallback, useMemo } from "react";
import api from "../lib/api";
import { useAuth } from "./AuthContext";

const CryptoContext = createContext(null);

export const fmtPrice = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0.00";
  if (n === 0) return "0.00";
  if (Math.abs(n) >= 1000) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (Math.abs(n) >= 1) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  if (Math.abs(n) >= 0.01) return n.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 });
  return n.toLocaleString("en-US", { minimumFractionDigits: 6, maximumFractionDigits: 8 });
};

export const fmtNum = (v, digits = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0.00";
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(digits)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(digits)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(digits)}K`;
  return fmtPrice(n);
};

export const convertUsdtAmount = (usdtVal, currency = "USDT", sarRate = 3.75) => {
  const n = Number(usdtVal);
  if (!Number.isFinite(n)) return 0;
  const rate = Number(sarRate) > 0 ? Number(sarRate) : 3.75;
  return (currency || "USDT").toUpperCase() === "SAR" ? n * rate : n;
};

export const formatMoney = (usdtVal, currency = "USDT", sarRate = 3.75) => {
  const cur = (currency || "USDT").toUpperCase();
  const converted = convertUsdtAmount(usdtVal, cur, sarRate);
  if (cur === "SAR") {
    return `${fmtPrice(converted)} SAR`;
  }
  return `$${fmtPrice(converted)}`;
};

const INITIAL_MARKETS = [
  { id: "bitcoin", symbol: "btc", name: "Bitcoin", current_price: 67250.0, price: 67250.0, live_price: 67250.0, price_change_percentage_24h: 1.85, high_24h: 68100, low_24h: 66200, total_volume: 28000000000, image: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png" },
  { id: "ethereum", symbol: "eth", name: "Ethereum", current_price: 3480.0, price: 3480.0, live_price: 3480.0, price_change_percentage_24h: 2.4, high_24h: 3550, low_24h: 3390, total_volume: 15000000000, image: "https://assets.coingecko.com/coins/images/279/large/ethereum.png" },
  { id: "tether", symbol: "usdt", name: "Tether", current_price: 1.0, price: 1.0, live_price: 1.0, price_change_percentage_24h: 0.01, high_24h: 1.001, low_24h: 0.999, total_volume: 45000000000, image: "https://assets.coingecko.com/coins/images/325/large/Tether.png" },
  { id: "binancecoin", symbol: "bnb", name: "BNB", current_price: 605.0, price: 605.0, live_price: 605.0, price_change_percentage_24h: -0.75, high_24h: 615, low_24h: 598, total_volume: 1800000000, image: "https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png" },
  { id: "solana", symbol: "sol", name: "Solana", current_price: 168.5, price: 168.5, live_price: 168.5, price_change_percentage_24h: 4.2, high_24h: 172, low_24h: 160, total_volume: 3200000000, image: "https://assets.coingecko.com/coins/images/4128/large/solana.png" },
  { id: "ripple", symbol: "xrp", name: "XRP", current_price: 0.612, price: 0.612, live_price: 0.612, price_change_percentage_24h: 1.1, high_24h: 0.62, low_24h: 0.6, total_volume: 1100000000, image: "https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png" },
  { id: "usd-coin", symbol: "usdc", name: "USD Coin", current_price: 1.0, price: 1.0, live_price: 1.0, price_change_percentage_24h: 0.0, high_24h: 1.001, low_24h: 0.999, total_volume: 5000000000, image: "https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png" },
  { id: "dogecoin", symbol: "doge", name: "Dogecoin", current_price: 0.158, price: 0.158, live_price: 0.158, price_change_percentage_24h: 5.6, high_24h: 0.164, low_24h: 0.149, total_volume: 1400000000, image: "https://assets.coingecko.com/coins/images/5/large/dogecoin.png" },
  { id: "cardano", symbol: "ada", name: "Cardano", current_price: 0.452, price: 0.452, live_price: 0.452, price_change_percentage_24h: -1.3, high_24h: 0.46, low_24h: 0.445, total_volume: 420000000, image: "https://assets.coingecko.com/coins/images/975/large/cardano.png" },
  { id: "tron", symbol: "trx", name: "TRON", current_price: 0.128, price: 0.128, live_price: 0.128, price_change_percentage_24h: 0.9, high_24h: 0.13, low_24h: 0.126, total_volume: 320000000, image: "https://assets.coingecko.com/coins/images/1094/large/tron-logo.png" },
];

const extractPrice = (item, fallback = 0) => {
  const candidates = [
    item?.live_price,
    item?.current_price,
    item?.price,
    item?.lastPrice,
    item?.last_price,
  ];
  for (const c of candidates) {
    const num = Number(c);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return fallback;
};

export function CryptoProvider({ children }) {
  const { user } = useAuth();
  const [markets, setMarkets] = useState(INITIAL_MARKETS);
  const [loading, setLoading] = useState(false);
  const [serverSarRate, setServerSarRate] = useState(3.75);
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const tickerBuffer = useRef({});
  const flushTimer = useRef(null);
  const hasRealFeedRef = useRef(false);

  const preferredCurrency = useMemo(
    () => (user?.preferred_currency || "USDT").toUpperCase(),
    [user?.preferred_currency]
  );

  const sarRate = useMemo(() => {
    const rate = Number(user?.sar_rate || serverSarRate || 3.75);
    return Number.isFinite(rate) && rate > 0 ? rate : 3.75;
  }, [user?.sar_rate, serverSarRate]);

  const isSar = preferredCurrency === "SAR";

  const convertVal = useCallback(
    (usdtAmount) => convertUsdtAmount(usdtAmount, preferredCurrency, sarRate),
    [preferredCurrency, sarRate]
  );

  const fmtVal = useCallback(
    (usdtAmount) => formatMoney(usdtAmount, preferredCurrency, sarRate),
    [preferredCurrency, sarRate]
  );

  const flushTickerBuffer = useCallback(() => {
    flushTimer.current = null;
    const updates = tickerBuffer.current;
    tickerBuffer.current = {};
    const keys = Object.keys(updates);
    if (!keys.length) return;

    hasRealFeedRef.current = true;
    setMarkets((prev) => {
      let changed = false;
      const next = prev.map((coin) => {
        const sym = (coin.symbol || "").toUpperCase();
        const u = updates[sym];
        if (!u) return coin;
        const oldPrice = extractPrice(coin, 0);
        const resolvedPrice = u.price ?? oldPrice;
        if (Math.abs(resolvedPrice - oldPrice) < 1e-9 && u.change24h === coin.price_change_percentage_24h) {
          return coin;
        }
        changed = true;
        return {
          ...coin,
          current_price: resolvedPrice,
          price: resolvedPrice,
          live_price: resolvedPrice,
          price_change_percentage_24h: u.change24h ?? coin.price_change_percentage_24h,
          high_24h: u.high24h ?? coin.high_24h,
          low_24h: u.low24h ?? coin.low24h,
          total_volume: u.volume24h ?? coin.total_volume,
          _liveTs: u._liveTs || Date.now(),
        };
      });
      return changed ? next : prev;
    });
  }, []);

  const queuePriceUpdate = useCallback(
    (symbol, patch) => {
      tickerBuffer.current[symbol.toUpperCase()] = {
        ...(tickerBuffer.current[symbol.toUpperCase()] || {}),
        ...patch,
      };
      if (!flushTimer.current) {
        flushTimer.current = setTimeout(flushTickerBuffer, 1200);
      }
    },
    [flushTickerBuffer]
  );

  const applyPriceMap = useCallback((priceMap, ts = Date.now()) => {
    if (!priceMap || !Object.keys(priceMap).length) return;
    hasRealFeedRef.current = true;
    setMarkets((prev) => {
      let changed = false;
      const next = prev.map((coin) => {
        const sym = (coin.symbol || "").toUpperCase();
        const info = priceMap[sym];
        if (!info || !Number.isFinite(info.price) || info.price <= 0) return coin;
        const oldPrice = extractPrice(coin, 0);
        if (Math.abs(info.price - oldPrice) < 1e-9) return coin;
        changed = true;
        return {
          ...coin,
          current_price: info.price,
          price: info.price,
          live_price: info.price,
          price_change_percentage_24h:
            Number.isFinite(info.change24h) ? info.change24h : coin.price_change_percentage_24h,
          high_24h: Number.isFinite(info.high24h) ? info.high24h : coin.high_24h,
          low_24h: Number.isFinite(info.low24h) ? info.low24h : coin.low_24h,
          total_volume: Number.isFinite(info.volume24h) ? info.volume24h : coin.total_volume,
          _liveTs: ts,
        };
      });
      return changed ? next : prev;
    });
  }, []);

  const fetchBinanceRest = useCallback(async () => {
    try {
      const res = await fetch("https://api.binance.com/api/v3/ticker/24hr", { cache: "no-store" });
      if (!res.ok) return;
      const arr = await res.json();
      if (!Array.isArray(arr)) return;
      const map = {};
      for (let i = 0; i < arr.length; i++) {
        const t = arr[i];
        const pair = t?.symbol || "";
        if (!pair.endsWith("USDT")) continue;
        const sym = pair.slice(0, -4);
        const price = parseFloat(t.lastPrice);
        if (!Number.isFinite(price) || price <= 0) continue;
        map[sym] = {
          price,
          change24h: Number.isFinite(parseFloat(t.priceChangePercent))
            ? Number(parseFloat(t.priceChangePercent).toFixed(2))
            : undefined,
          high24h: Number.isFinite(parseFloat(t.highPrice)) ? parseFloat(t.highPrice) : undefined,
          low24h: Number.isFinite(parseFloat(t.lowPrice)) ? parseFloat(t.lowPrice) : undefined,
          volume24h: Number.isFinite(parseFloat(t.quoteVolume)) ? parseFloat(t.quoteVolume) : undefined,
        };
      }
      applyPriceMap(map, Date.now());
    } catch {
      // Fallback to backend / WebSocket
    }
  }, [applyPriceMap]);

  const fetchBackendMarkets = useCallback(async () => {
    try {
      const { data } = await api.get("/crypto/markets");
      const listPayload = Array.isArray(data) ? data : data?.markets;
      if (!Array.isArray(data) && Number(data?.sar_rate) > 0) {
        setServerSarRate(Number(data.sar_rate));
      }
      if (Array.isArray(listPayload) && listPayload.length) {
        setMarkets((prev) => {
          const prevMap = new Map(prev.map((c) => [(c.symbol || "").toUpperCase(), c]));
          return listPayload.map((item) => {
            const sym = (item.symbol || "").toUpperCase();
            const existing = prevMap.get(sym);
            const keepLive = existing && existing._liveTs && Date.now() - existing._liveTs < 4000;
            const resolved = keepLive
              ? extractPrice(existing, extractPrice(item, 0))
              : extractPrice(item, extractPrice(existing, 0));
            return {
              ...existing,
              ...item,
              current_price: resolved,
              price: resolved,
              live_price: resolved,
              price_change_percentage_24h: keepLive
                ? existing.price_change_percentage_24h
                : (item.price_change_percentage_24h ?? existing?.price_change_percentage_24h ?? 0),
              _liveTs: existing?._liveTs || 0,
            };
          });
        });
      }
    } catch {
      // Keep current live state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let closedByCleanup = false;

    const connectWS = () => {
      if (closedByCleanup) return;
      try {
        const ws = new WebSocket("wss://stream.binance.com:9443/ws/!ticker@arr");
        wsRef.current = ws;

        ws.onmessage = (event) => {
          if (closedByCleanup) return;
          try {
            const arr = JSON.parse(event.data);
            if (!Array.isArray(arr)) return;
            const ts = Date.now();
            for (let i = 0; i < arr.length; i++) {
              const t = arr[i];
              const pair = t?.s || "";
              if (!pair.endsWith("USDT")) continue;
              const baseSym = pair.slice(0, -4);
              const lastPrice = parseFloat(t.c);
              if (!Number.isFinite(lastPrice) || lastPrice <= 0) continue;
              queuePriceUpdate(baseSym, {
                price: lastPrice,
                change24h: Number.isFinite(parseFloat(t.P)) ? Number(parseFloat(t.P).toFixed(2)) : undefined,
                high24h: Number.isFinite(parseFloat(t.h)) ? parseFloat(t.h) : undefined,
                low24h: Number.isFinite(parseFloat(t.l)) ? parseFloat(t.l) : undefined,
                volume24h: Number.isFinite(parseFloat(t.q)) ? parseFloat(t.q) : undefined,
                _liveTs: ts,
              });
            }
          } catch {
            // Ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (!closedByCleanup) {
            reconnectTimer.current = setTimeout(connectWS, 3000);
          }
        };

        ws.onerror = () => {
          try {
            ws.close();
          } catch {}
        };
      } catch {
        if (!closedByCleanup) {
          reconnectTimer.current = setTimeout(connectWS, 3000);
        }
      }
    };

    fetchBackendMarkets();
    fetchBinanceRest();
    connectWS();

    const restTimer = setInterval(fetchBinanceRest, 8000);
    const backendTimer = setInterval(fetchBackendMarkets, 10000);

    return () => {
      closedByCleanup = true;
      clearInterval(restTimer);
      clearInterval(backendTimer);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (flushTimer.current) clearTimeout(flushTimer.current);
      try {
        wsRef.current?.close();
      } catch {}
    };
  }, [fetchBackendMarkets, fetchBinanceRest, queuePriceUpdate]);

  const contextValue = useMemo(
    () => ({
      markets,
      loading,
      refreshMarkets: fetchBackendMarkets,
      preferredCurrency,
      sarRate,
      isSar,
      convertVal,
      fmtVal,
    }),
    [markets, loading, fetchBackendMarkets, preferredCurrency, sarRate, isSar, convertVal, fmtVal]
  );

  return <CryptoContext.Provider value={contextValue}>{children}</CryptoContext.Provider>;
}

export function useCrypto() {
  return useContext(CryptoContext);
}
