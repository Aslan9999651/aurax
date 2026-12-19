import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useCrypto, fmtNum } from "../context/CryptoContext";

const TABS = ["الكل", "USDT", "Layer 1", "Meme", "DeFi"];
const CATS = {
  "Layer 1": ["bitcoin", "ethereum", "solana", "cardano", "avalanche-2", "near", "aptos", "tron", "polkadot"],
  Meme: ["dogecoin", "shiba-inu", "pepe"],
  DeFi: ["uniswap", "chainlink", "aave"],
};

function Spark({ data }) {
  if (!data?.length) return <div className="w-24 h-8" />;
  const pts = data.slice(-24);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const rng = max - min || 1;
  const up = pts[pts.length - 1] >= pts[0];
  const d = pts
    .map((v, i) => `${(i / (pts.length - 1)) * 96},${32 - ((v - min) / rng) * 30}`)
    .join(" ");
  return (
    <svg width="96" height="32" className="hidden sm:block">
      <polyline points={d} fill="none" stroke={up ? "#0ECB81" : "#F6465D"} strokeWidth="1.5" />
    </svg>
  );
}

const getMarketPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

export default function Markets() {
  const { markets = [], preferredCurrency, isSar, convertVal, fmtVal } = useCrypto();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("الكل");
  const nav = useNavigate();

  const list = useMemo(() => {
    let items = Array.isArray(markets) ? [...markets] : [];
    if (tab === "USDT") {
      items = items.filter((m) => (m.symbol || "").toLowerCase() !== "usdt");
    } else if (CATS[tab]) {
      items = items.filter((m) => CATS[tab].includes(m.id));
    }
    if (q.trim()) {
      const term = q.trim().toLowerCase();
      items = items.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(term) ||
          (m.name || "").toLowerCase().includes(term)
      );
    }
    return items;
  }, [markets, tab, q]);

  const openChart = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    nav(`/chart?symbol=${sym}&coin=${m.id}`);
  };

  return (
    <div dir="rtl" className="max-w-[1400px] mx-auto px-4 lg:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <h1 className="font-heading text-2xl lg:text-3xl font-extrabold text-[#EAECEF]">الأسواق</h1>
          <span className="text-xs px-2.5 py-1 rounded bg-[#1E2329] border border-[#2B3139] mono text-[#F0B90B] font-bold">
            {preferredCurrency}
          </span>
        </div>
        <div className="relative w-full md:w-72">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#848E9C]" />
          <input
            data-testid="markets-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث عن عملة…"
            className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md py-2.5 pr-9 pl-3 text-sm text-[#EAECEF] placeholder-[#848E9C] focus:border-[#F0B90B] outline-none"
          />
        </div>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            data-testid={`market-tab-${t}`}
            className={`px-4 py-2 rounded-md text-sm whitespace-nowrap transition-colors ${
              tab === t
                ? "bg-[#F0B90B] text-[#181A20] font-bold"
                : "bg-[#181A20] border border-[#2B3139] text-[#B7BDC6] hover:bg-[#1E2329]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="rounded-lg bg-[#181A20] border border-[#2B3139] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[#848E9C] text-xs border-b border-[#2B3139] bg-[#1E2329]/50">
                <th className="text-right font-medium px-4 py-3">#</th>
                <th className="text-right font-medium px-4 py-3">الزوج</th>
                <th className="text-left font-medium px-4 py-3">السعر ({preferredCurrency})</th>
                <th className="text-left font-medium px-4 py-3">تغير 24س</th>
                <th className="text-left font-medium px-4 py-3 hidden md:table-cell">أعلى/أدنى 24س</th>
                <th className="text-left font-medium px-4 py-3 hidden lg:table-cell">حجم 24س</th>
                <th className="text-center font-medium px-4 py-3 hidden sm:table-cell">مخطط</th>
                <th className="text-center font-medium px-4 py-3">تداول</th>
              </tr>
            </thead>
            <tbody>
              {list.map((m, i) => {
                const chg = Number(m.price_change_percentage_24h || 0);
                const price = getMarketPrice(m);
                const sym = (m.symbol || "").toUpperCase();
                return (
                  <tr
                    key={m.id || sym || i}
                    onClick={() => openChart(m)}
                    className="border-b border-[#2B3139] hover:bg-[#1E2329] transition-colors cursor-pointer"
                    data-testid={`market-row-${m.id}`}
                  >
                    <td className="px-4 py-3 text-[#848E9C]">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {m.image ? (
                          <img src={m.image} alt="" className="w-7 h-7 rounded-full object-cover" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#1E2329] flex items-center justify-center text-[10px] font-bold mono text-[#F0B90B]">
                            {sym.slice(0, 2)}
                          </div>
                        )}
                        <div>
                          <div className="font-heading font-semibold text-[#EAECEF]">
                            {sym}
                            <span className="text-[#848E9C] text-xs">/{isSar ? "SAR" : "USDT"}</span>
                          </div>
                          <div className="text-xs text-[#848E9C]">{m.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-left mono text-[#EAECEF]">{fmtVal(price)}</td>
                    <td
                      className={`px-4 py-3 text-left mono font-semibold ${
                        chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"
                      }`}
                    >
                      {chg >= 0 ? "+" : ""}
                      {chg.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-left mono text-xs text-[#B7BDC6] hidden md:table-cell">
                      {fmtVal(m.high_24h)}
                      <br />
                      {fmtVal(m.low_24h)}
                    </td>
                    <td className="px-4 py-3 text-left mono text-[#B7BDC6] hidden lg:table-cell">
                      {isSar ? `${fmtNum(convertVal(m.total_volume))} SAR` : `$${fmtNum(m.total_volume)}`}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <div className="flex justify-center">
                        <Spark data={m.sparkline_in_7d?.price} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          nav(`/spot?coin=${m.id}`);
                        }}
                        data-testid={`trade-btn-${m.id}`}
                        className="px-3 py-1.5 rounded text-xs font-bold bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20]"
                      >
                        تداول
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!list.length && <div className="text-center py-12 text-[#848E9C]">لا توجد نتائج</div>}
      </div>
    </div>
  );
}
