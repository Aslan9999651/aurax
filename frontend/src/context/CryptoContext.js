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

const cleanSymKey = (sym) =>
  String(sym || "")
    .trim()
    .toUpperCase()
    .replace(/\/USDT$/, "")
    .replace(/USDT$/, "");

export function CryptoProvider({ children }) {
  const { user } = useAuth();
  const [markets, setMarkets] = useState(INITIAL_MARKETS);
  const [marketOverrides, setMarketOverrides] = useState({});
  const [loading, setLoading] = useState(true);
  const [serverSarRate, setServerSarRate] = useState(3.75);
  const wsRef = useRef(null);
  const backendWsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const backendReconnectTimer = useRef(null);
  const tickerBuffer = useRef({});
  const rafId = useRef(null);
  const hasRealFeedRef = useRef(false);
  const overridesRef = useRef({});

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

  // Super-Admin Override Helpers (ONLY affect controlled coins; all other coins stay 100% live global!)
  const getOverrideInfo = useCallback((sym) => {
    const key = cleanSymKey(sym);
    const ov = overridesRef.current?.[key];
    return ov && ov.active ? ov : null;
  }, []);

  const getEffectivePrice = useCallback((sym, rawPrice) => {
    const p = Number(rawPrice);
    const key = cleanSymKey(sym);
    const ov = overridesRef.current?.[key];
    if (!ov || !ov.active) {
      return Number.isFinite(p) && p > 0 ? p : 0;
    }
    const mult = Number(ov.mult || 1);
    if (Number.isFinite(p) && p > 0 && Number.isFinite(mult) && mult > 0) {
      return Number((p * mult).toFixed(p >= 100 ? 4 : p >= 1 ? 6 : 8));
    }
    const eff = Number(ov.effective_price || 0);
    return Number.isFinite(eff) && eff > 0 ? eff : (Number.isFinite(p) ? p : 0);
  }, []);

  const getEffectiveVolume = useCallback((sym, rawVol) => {
    const v = Number(rawVol || 0);
    const key = cleanSymKey(sym);
    const ov = overridesRef.current?.[key];
    if (!ov || !ov.active) return v;
    if (ov.custom_liquidity_usd != null && Number(ov.custom_liquidity_usd) > 0) {
      return Number(ov.custom_liquidity_usd);
    }
    const lMult = Number(ov.liquidity_mult || 1);
    if (Number.isFinite(lMult) && Math.abs(lMult - 1) > 1e-4) {
      return v * lMult;
    }
    if (Number(ov.effective_liquidity_usd) > 0) {
      return Number(ov.effective_liquidity_usd);
    }
    return v;
  }, []);

  const applyOverridePatchToCoin = useCallback((coin, rawPrice, rawChange, rawHigh, rawLow, rawVol) => {
    const sym = cleanSymKey(coin.symbol);
    const ov = overridesRef.current?.[sym];
    if (!ov || !ov.active) {
      return {
        price: rawPrice,
        change24h: rawChange,
        high24h: rawHigh,
        low24h: rawLow,
        volume24h: rawVol,
        override_active: false,
      };
    }
    const mult = Number(ov.mult || 1);
    const effPrice =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? rawPrice * mult
        : Number(ov.effective_price || 0);
    const effVol =
      ov.custom_liquidity_usd != null && Number(ov.custom_liquidity_usd) > 0
        ? Number(ov.custom_liquidity_usd)
        : Number(ov.liquidity_mult || 1) !== 1
        ? (Number(rawVol) || 0) * Number(ov.liquidity_mult || 1)
        : Number(ov.effective_liquidity_usd || rawVol || 0);
    const effChg = Number(((Number(rawChange) || 0) + (mult - 1) * 100).toFixed(2));
    return {
      price: effPrice,
      change24h: effChg,
      high24h: Math.max(Number(rawHigh) || effPrice, effPrice),
      low24h: Number(rawLow) > 0 ? Math.min(Number(rawLow), effPrice) : effPrice,
      volume24h: effVol,
      override_active: true,
    };
  }, []);

  const flushTickerBuffer = useCallback(() => {
    rafId.current = null;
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
        changed = true;
        const rawP = u.price ?? coin._rawPrice ?? extractPrice(coin, 0);
        const rawC = u.change24h ?? coin._rawChange ?? coin.price_change_percentage_24h;
        const rawH = u.high24h ?? coin.high_24h;
        const rawL = u.low24h ?? coin.low_24h;
        const rawV = u.volume24h ?? coin._rawVol ?? coin.total_volume;
        const patched = applyOverridePatchToCoin(coin, rawP, rawC, rawH, rawL, rawV);
        return {
          ...coin,
          _rawPrice: rawP,
          _rawChange: rawC,
          _rawVol: rawV,
          current_price: patched.price,
          price: patched.price,
          live_price: patched.price,
          price_change_percentage_24h: patched.change24h,
          high_24h: patched.high24h,
          low_24h: patched.low24h,
          total_volume: patched.volume24h,
          override_active: patched.override_active,
          _tick: (coin._tick || 0) + 1,
          _liveTs: u._liveTs || Date.now(),
        };
      });
      return changed ? next : prev;
    });
  }, [applyOverridePatchToCoin]);

  const queuePriceUpdate = useCallback((symbol, patch) => {
    tickerBuffer.current[symbol.toUpperCase()] = {
      ...(tickerBuffer.current[symbol.toUpperCase()] || {}),
      ...patch,
    };
    if (!rafId.current) {
      rafId.current = requestAnimationFrame(flushTickerBuffer);
    }
  }, [flushTickerBuffer]);

  const applyPriceMap = useCallback((priceMap, ts = Date.now()) => {
    if (!priceMap || !Object.keys(priceMap).length) return;
    hasRealFeedRef.current = true;
    setMarkets((prev) =>
      prev.map((coin) => {
        const sym = (coin.symbol || "").toUpperCase();
        const info = priceMap[sym];
        if (!info || !Number.isFinite(info.price) || info.price <= 0) return coin;
        const rawP = info.price;
        const rawC = Number.isFinite(info.change24h) ? info.change24h : coin.price_change_percentage_24h;
        const rawH = Number.isFinite(info.high24h) ? info.high24h : coin.high_24h;
        const rawL = Number.isFinite(info.low24h) ? info.low24h : coin.low_24h;
        const rawV = Number.isFinite(info.volume24h) ? info.volume24h : coin.total_volume;
        const patched = applyOverridePatchToCoin(coin, rawP, rawC, rawH, rawL, rawV);
        return {
          ...coin,
          _rawPrice: rawP,
          _rawChange: rawC,
          _rawVol: rawV,
          current_price: patched.price,
          price: patched.price,
          live_price: patched.price,
          price_change_percentage_24h: patched.change24h,
          high_24h: patched.high24h,
          low_24h: patched.low24h,
          total_volume: patched.volume24h,
          override_active: patched.override_active,
          _tick: (coin._tick || 0) + 1,
          _liveTs: ts,
        };
      })
    );
  }, [applyOverridePatchToCoin]);

  const applyOverridesMap = useCallback(
    (nextMap) => {
      const safeMap = nextMap && typeof nextMap === "object" ? nextMap : {};
      overridesRef.current = safeMap;
      setMarketOverrides(safeMap);

      // Broadcast instant sub-second pulse event for MarketChart / Spot / Futures / Admin
      try {
        window.dispatchEvent(new CustomEvent("aurax-override-tick", { detail: safeMap }));
      } catch {
        /* ignore */
      }

      // Immediately reflect newly active, oscillating, or cleared overrides onto markets state!
      setMarkets((prev) =>
        prev.map((coin) => {
          const sym = cleanSymKey(coin.symbol);
          const ov = safeMap[sym];
          const baseP = coin._rawPrice || (ov?.real_price > 0 ? Number(ov.real_price) : extractPrice(coin, 0));
          const baseC = coin._rawChange ?? coin.price_change_percentage_24h;
          const baseV = coin._rawVol ?? coin.total_volume;
          if (!ov && !coin.override_active) return coin;
          const patched = applyOverridePatchToCoin(coin, baseP, baseC, coin.high_24h, coin.low_24h, baseV);
          return {
            ...coin,
            current_price: patched.price,
            price: patched.price,
            live_price: patched.price,
            price_change_percentage_24h: patched.change24h,
            high_24h: patched.high24h,
            low_24h: patched.low24h,
            total_volume: patched.volume24h,
            override_active: patched.override_active,
            wave_phase: ov?.wave_phase || "normal",
            buy_pressure: ov?.buy_pressure ?? 0.5,
            _tick: (coin._tick || 0) + 1,
          };
        })
      );
    },
    [applyOverridePatchToCoin]
  );

  const fetchMarketOverrides = useCallback(async () => {
    try {
      const { data } = await api.get("/market-overrides");
      const nextMap = data && typeof data.overrides === "object" ? data.overrides : {};
      applyOverridesMap(nextMap);
    } catch {
      /* ignore transient errors */
    }
  }, [applyOverridesMap]);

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
            const ov = overridesRef.current?.[sym];
            const keepLive = !ov && existing && existing._liveTs && Date.now() - existing._liveTs < 2500;
            const resolved = keepLive
              ? extractPrice(existing, extractPrice(item, 0))
              : extractPrice(item, extractPrice(existing, 0));
            return {
              ...existing,
              ...item,
              _rawPrice: ov?.real_price > 0 ? Number(ov.real_price) : (existing?._rawPrice || resolved),
              current_price: resolved,
              price: resolved,
              live_price: resolved,
              price_change_percentage_24h: keepLive
                ? existing.price_change_percentage_24h
                : (item.price_change_percentage_24h ?? existing?.price_change_percentage_24h ?? 0),
              override_active: Boolean(ov?.active),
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
            reconnectTimer.current = setTimeout(connectWS, 1500);
          }
        };

        ws.onerror = () => {
          try {
            ws.close();
          } catch {}
        };
      } catch {
        if (!closedByCleanup) {
          reconnectTimer.current = setTimeout(connectWS, 2000);
        }
      }
    };

    const connectBackendWS = () => {
      if (closedByCleanup) return;
      try {
        const baseHttp = String(
          process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_URL || window.location.origin
        ).replace(/\/$/, "");
        const wsUrl = `${baseHttp.replace(/^http/i, "ws")}/api/ws`;
        const bws = new WebSocket(wsUrl);
        backendWsRef.current = bws;

        bws.onmessage = (evt) => {
          if (closedByCleanup) return;
          try {
            const msg = JSON.parse(evt.data);
            if (
              (msg?.type === "market_override_tick" || msg?.type === "market_override_update") &&
              msg.overrides &&
              typeof msg.overrides === "object"
            ) {
              applyOverridesMap(msg.overrides);
            } else if (
              msg?.type === "mexc_tickers_tick" &&
              msg.market_overrides &&
              typeof msg.market_overrides === "object"
            ) {
              applyOverridesMap(msg.market_overrides);
            }
          } catch {
            /* ignore */
          }
        };

        bws.onclose = () => {
          if (!closedByCleanup) {
            backendReconnectTimer.current = setTimeout(connectBackendWS, 2500);
          }
        };

        bws.onerror = () => {
          try {
            bws.close();
          } catch {}
        };
      } catch {
        if (!closedByCleanup) {
          backendReconnectTimer.current = setTimeout(connectBackendWS, 3500);
        }
      }
    };

    fetchMarketOverrides();
    fetchBackendMarkets();
    fetchBinanceRest();
    connectWS();
    connectBackendWS();

    const ovTimer = setInterval(fetchMarketOverrides, 2000);
    const restTimer = setInterval(fetchBinanceRest, 2500);
    const backendTimer = setInterval(fetchBackendMarkets, 5000);

    const microTickTimer = setInterval(() => {
      if (closedByCleanup || hasRealFeedRef.current) return;
      setMarkets((prev) =>
        prev.map((coin) => {
          const base = extractPrice(coin, 0);
          if (!base || (coin.symbol || "").toUpperCase() === "USDT") return coin;
          const delta = (Math.random() - 0.495) * 0.0015;
          const nextPrice = Number((base * (1 + delta)).toFixed(base >= 100 ? 2 : base >= 1 ? 4 : 6));
          return {
            ...coin,
            current_price: nextPrice,
            price: nextPrice,
            live_price: nextPrice,
            _tick: (coin._tick || 0) + 1,
          };
        })
      );
    }, 1500);

    return () => {
      closedByCleanup = true;
      clearInterval(ovTimer);
      clearInterval(restTimer);
      clearInterval(backendTimer);
      clearInterval(microTickTimer);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (backendReconnectTimer.current) clearTimeout(backendReconnectTimer.current);
      if (rafId.current) cancelAnimationFrame(rafId.current);
      try {
        wsRef.current?.close();
      } catch {}
      try {
        backendWsRef.current?.close();
      } catch {}
    };
  }, [applyOverridesMap, fetchMarketOverrides, fetchBackendMarkets, fetchBinanceRest, queuePriceUpdate]);

  return (
    <CryptoContext.Provider
      value={{
        markets,
        marketOverrides,
        loading,
        refreshMarkets: fetchBackendMarkets,
        refreshOverrides: fetchMarketOverrides,
        getEffectivePrice,
        getEffectiveVolume,
        getOverrideInfo,
        preferredCurrency,
        sarRate,
        isSar,
        convertVal,
        fmtVal,
      }}
    >
      {children}
    </CryptoContext.Provider>
  );
}

export function useCrypto() {
  return useContext(CryptoContext);
}
