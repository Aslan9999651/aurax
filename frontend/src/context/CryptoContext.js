import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import api from "../lib/api";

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

const INITIAL_MARKETS = [
  { id: "bitcoin", symbol: "btc", name: "Bitcoin", current_price: 67250.0, price_change_percentage_24h: 1.85, high_24h: 68100, low_24h: 66200, total_volume: 28000000000, image: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png" },
  { id: "ethereum", symbol: "eth", name: "Ethereum", current_price: 3480.0, price_change_percentage_24h: 2.4, high_24h: 3550, low_24h: 3390, total_volume: 15000000000, image: "https://assets.coingecko.com/coins/images/279/large/ethereum.png" },
  { id: "tether", symbol: "usdt", name: "Tether", current_price: 1.0, price_change_percentage_24h: 0.01, high_24h: 1.001, low_24h: 0.999, total_volume: 45000000000, image: "https://assets.coingecko.com/coins/images/325/large/Tether.png" },
  { id: "binancecoin", symbol: "bnb", name: "BNB", current_price: 605.0, price_change_percentage_24h: -0.75, high_24h: 615, low_24h: 598, total_volume: 1800000000, image: "https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png" },
  { id: "solana", symbol: "sol", name: "Solana", current_price: 168.5, price_change_percentage_24h: 4.2, high_24h: 172, low_24h: 160, total_volume: 3200000000, image: "https://assets.coingecko.com/coins/images/4128/large/solana.png" },
  { id: "ripple", symbol: "xrp", name: "XRP", current_price: 0.612, price_change_percentage_24h: 1.1, high_24h: 0.62, low_24h: 0.6, total_volume: 1100000000, image: "https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png" },
  { id: "usd-coin", symbol: "usdc", name: "USD Coin", current_price: 1.0, price_change_percentage_24h: 0.0, high_24h: 1.001, low_24h: 0.999, total_volume: 5000000000, image: "https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png" },
  { id: "dogecoin", symbol: "doge", name: "Dogecoin", current_price: 0.158, price_change_percentage_24h: 5.6, high_24h: 0.164, low_24h: 0.149, total_volume: 1400000000, image: "https://assets.coingecko.com/coins/images/5/large/dogecoin.png" },
  { id: "cardano", symbol: "ada", name: "Cardano", current_price: 0.452, price_change_percentage_24h: -1.3, high_24h: 0.46, low_24h: 0.445, total_volume: 420000000, image: "https://assets.coingecko.com/coins/images/975/large/cardano.png" },
  { id: "tron", symbol: "trx", name: "TRON", current_price: 0.128, price_change_percentage_24h: 0.9, high_24h: 0.13, low_24h: 0.126, total_volume: 320000000, image: "https://assets.coingecko.com/coins/images/1094/large/tron-logo.png" },
];

export function CryptoProvider({ children }) {
  const [markets, setMarkets] = useState(INITIAL_MARKETS);
  const [loading, setLoading] = useState(true);
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const tickerBuffer = useRef({});
  const rafId = useRef(null);

  const flushTickerBuffer = useCallback(() => {
    rafId.current = null;
    const updates = tickerBuffer.current;
    tickerBuffer.current = {};
    const keys = Object.keys(updates);
    if (!keys.length) return;

    setMarkets((prev) => {
      let changed = false;
      const next = prev.map((coin) => {
        const sym = (coin.symbol || "").toUpperCase();
        const u = updates[sym];
        if (!u) return coin;
        changed = true;
        return {
          ...coin,
          current_price: u.price ?? coin.current_price,
          price_change_percentage_24h: u.change24h ?? coin.price_change_percentage_24h,
          high_24h: u.high24h ?? coin.high_24h,
          low_24h: u.low24h ?? coin.low_24h,
          total_volume: u.volume24h ?? coin.total_volume,
          _tick: (coin._tick || 0) + 1,
        };
      });
      return changed ? next : prev;
    });
  }, []);

  const queuePriceUpdate = useCallback((symbol, patch) => {
    tickerBuffer.current[symbol.toUpperCase()] = {
      ...(tickerBuffer.current[symbol.toUpperCase()] || {}),
      ...patch,
    };
    if (!rafId.current) {
      rafId.current = requestAnimationFrame(flushTickerBuffer);
    }
  }, [flushTickerBuffer]);

  const fetchBackendMarkets = useCallback(async () => {
    try {
      const { data } = await api.get("/crypto/markets");
      if (Array.isArray(data) && data.length) {
        setMarkets((prev) => {
          const prevMap = new Map(prev.map((c) => [(c.symbol || "").toUpperCase(), c]));
          return data.map((item) => {
            const sym = (item.symbol || "").toUpperCase();
            const existing = prevMap.get(sym);
            const backendPrice = Number(item.current_price || 0);
            const keepLive = existing && existing._liveTs && Date.now() - existing._liveTs < 3000;
            return {
              ...item,
              current_price: keepLive ? existing.current_price : (backendPrice || existing?.current_price || 0),
              price_change_percentage_24h: keepLive
                ? existing.price_change_percentage_24h
                : (item.price_change_percentage_24h ?? existing?.price_change_percentage_24h ?? 0),
              _liveTs: existing?._liveTs || 0,
            };
          });
        });
      }
    } catch {
      // Keep live WebSocket / current state smoothly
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

    fetchBackendMarkets();
    connectWS();

    const syncInterval = setInterval(fetchBackendMarkets, 10000);

    return () => {
      closedByCleanup = true;
      clearInterval(syncInterval);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (rafId.current) cancelAnimationFrame(rafId.current);
      try {
        wsRef.current?.close();
      } catch {}
    };
  }, [fetchBackendMarkets, queuePriceUpdate]);

  return (
    <CryptoContext.Provider value={{ markets, loading, refreshMarkets: fetchBackendMarkets }}>
      {children}
    </CryptoContext.Provider>
  );
}

export function useCrypto() {
  return useContext(CryptoContext);
}
