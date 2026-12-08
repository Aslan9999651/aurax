import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "../lib/api";

const CryptoContext = createContext(null);
export const useCrypto = () => useContext(CryptoContext);

export function CryptoProvider({ children }) {
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchMarkets = useCallback(async () => {
    try {
      const { data } = await api.get("/crypto/markets");
      const list = Array.isArray(data) ? data : [];
      setMarkets((prev) =>
        list.map((m) => {
          const old = prev.find((p) => p.id === m.id);
          const nextPrice = Number(m.current_price ?? 0);
          const prevPrice = Number(old?.live_price ?? nextPrice);
          const dir = nextPrice > prevPrice ? 1 : nextPrice < prevPrice ? -1 : 0;
          return {
            ...m,
            current_price: nextPrice,
            live_price: nextPrice,
            dir,
          };
        })
      );
      setLoading(false);
    } catch {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMarkets();
    const iv = setInterval(fetchMarkets, 6000);
    return () => clearInterval(iv);
  }, [fetchMarkets]);

  const getCoin = useCallback((id) => markets.find((m) => m.id === id), [markets]);

  const getBySymbol = useCallback(
    (sym) => {
      if (!sym) return undefined;
      const clean = String(sym)
        .toUpperCase()
        .replace("/USDT", "")
        .replace("USDT", "")
        .trim();
      return markets.find((m) => (m.symbol || "").toUpperCase() === clean);
    },
    [markets]
  );

  return (
    <CryptoContext.Provider value={{ markets, loading, getCoin, getBySymbol, refresh: fetchMarkets }}>
      {children}
    </CryptoContext.Provider>
  );
}

export function fmtPrice(v) {
  if (v == null || Number.isNaN(Number(v))) return "-";
  const num = Number(v);
  if (num >= 1000) return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num >= 1) return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  if (num >= 0.01) return num.toFixed(4);
  return num.toFixed(8);
}

export function fmtNum(v) {
  if (v == null || Number.isNaN(Number(v))) return "-";
  const num = Number(v);
  if (num >= 1e9) return (num / 1e9).toFixed(2) + "B";
  if (num >= 1e6) return (num / 1e6).toFixed(2) + "M";
  if (num >= 1e3) return (num / 1e3).toFixed(2) + "K";
  return num.toLocaleString("en-US");
}
