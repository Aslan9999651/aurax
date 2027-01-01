import React, { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Search,
  LayoutGrid,
  Flame,
  Pencil,
  Check,
  ChevronDown,
  ChevronLeft,
  Gift,
  Sparkles,
  X,
  Star,
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Infinity as InfinityIcon,
} from "lucide-react";
import { useCrypto, getCoinIconUrl } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

/* ============================================================================
 * EXACT MEXC 3-STATE SORT TRIANGLES (▲ / ▼ — video_1.mp4 00:00..00:20)
 * ============================================================================ */
function SortArrows({ active = false, dir = "desc" }) {
  const upCol = active && dir === "asc" ? "var(--ax-text)" : "#525D70";
  const downCol = active && dir === "desc" ? "var(--ax-text)" : "#525D70";
  return (
    <svg width="8" height="11" viewBox="0 0 8 11" fill="none" className="shrink-0" aria-hidden="true">
      <path d="M4 0.5L7.4 4.5H0.6L4 0.5Z" fill={upCol} />
      <path d="M4 10.5L0.6 6.5H7.4L4 10.5Z" fill={downCol} />
    </svg>
  );
}

/* ============================================================================
 * FORMATTING HELPERS (EXACT MEXC COMPACT ZEROS, VOLUME & PRICE)
 * ============================================================================ */
function fmtMexcPrice(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (n >= 1000) {
    return n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  }
  if (n >= 100) {
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (n >= 1) {
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  if (n >= 0.001) {
    return n.toFixed(5).replace(/0+$/, "").replace(/\.$/, ".0");
  }
  // Exact MEXC compact zero notation: e.g. 0.000003834 -> 0.0{5}3834
  const fixed = n.toFixed(12);
  const m = fixed.match(/^0\.(0+)(\d{1,4})/);
  if (m && m[1].length >= 4) {
    return `0.0{${m[1].length}}${m[2]}`;
  }
  return n.toFixed(7).replace(/0+$/, "");
}

function fmtUsdSub(raw, isSar, sarRate) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return isSar ? "0.00 SAR" : "$0.00";
  const val = isSar ? n * Number(sarRate || 3.75) : n;
  const prefix = isSar ? "" : "$";
  const suffix = isSar ? " SAR" : "";
  if (val >= 1000) {
    return `${prefix}${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
  }
  if (val >= 1) {
    return `${prefix}${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
  }
  if (val >= 0.001) {
    return `${prefix}${val.toFixed(4).replace(/0+$/, "")}${suffix}`;
  }
  return `${prefix}${val.toFixed(7).replace(/0+$/, "")}${suffix}`;
}

function fmtMexcVol(raw) {
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) return "0.00";
  if (v >= 1e9) return `${(v / 1e9).toFixed(3)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(3)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(3)}K`;
  return v.toFixed(2);
}

/* ============================================================================
 * MINI SVG SPARKLINE (EXACT MEXC INSIGHTS & INDICES CHARTS)
 * ============================================================================ */
function MiniSparkline({ points = [], positive = true, width = 76, height = 30 }) {
  if (!points || points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const stepX = width / (points.length - 1);
  const coords = points.map((p, idx) => {
    const x = idx * stepX;
    const y = height - 3 - ((p - min) / span) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = positive ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)";
  const lastCoord = coords[coords.length - 1].split(",");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(" ")}
      />
      <circle cx={lastCoord[0]} cy={lastCoord[1]} r="2" fill={stroke} />
    </svg>
  );
}

/* ============================================================================
 * COIN / ASSET AVATAR WITH IMAGE FALLBACK
 * ============================================================================ */
const ASSET_COLORS = {
  BTC: "#F7931A",
  ETH: "#627EEA",
  SOL: "#14F195",
  ZEC: "#181C26",
  MX: "#1D4ED8",
  PEPE: "#4CAF50",
  ADA: "#2563EB",
  AVAX: "#E84142",
  LUNA: "#F59E0B",
  DOGE: "#C2A633",
  APT: "#111827",
  XRP: "#38BDF8",
  BNB: "#F3BA2F",
  TRX: "#EF4444",
  LINK: "#2A5ADA",
  DOT: "#E6007A",
  SHIB: "#F97316",
  LTC: "#345D9D",
  UNI: "#FF007A",
  NEAR: "#10B981",
  INJ: "#0EA5E9",
  KAS: "#49EACB",
  "GOLD(XAU)": "#EAB308",
  "SILVER(XAG)": "#94A3B8",
  CYPH: "#10B981",
  ANT: "#111827",
  NVDA: "#76B900",
  MU: "#1D4ED8",
  TSLA: "#DC2626",
  PLTR: "#334155",
  AAPL: "#475569",
  CRWD: "#E11D48",
  PANW: "#F97316",
  US30: "#2563EB",
  NAS100: "#7C3AED",
  SPX500: "#059669",
  HK50: "#E11D48",
  USOIL: "#334155",
  BRENT: "#1E293B",
  EURUSD: "#2563EB",
  GBPUSD: "#4F46E5",
  SPACEX: "#0F172A",
  OPENAI: "#10A37F",
  STRIPE: "#635BFF",
  MAGMA: "#EF4444",
  MONAD: "#8B5CF6",
  TRUMP: "#D97706",
  "OIL(WTI)": "#0EA5E9",
  "COPPER(XCU)": "#D97706",
  MSTR: "#DC2626",
  FCX: "#2563EB",
  SOXL: "#1D4ED8",
  XAUUSD: "#EAB308",
  XAGUSD: "#94A3B8",
  XAGAUD: "#64748B",
  AUDUSD: "#059669",
  SPI200: "#7C3AED",
  BTCUSD: "#F7931A",
  ETHUSD: "#627EEA",
};

function CoinBadgeIcon({ symbol, image, size = 34 }) {
  const clean = String(symbol || "A").replace(/\(.*\)/, "").trim().toUpperCase();
  const proxyUrl = getCoinIconUrl(clean);
  const primarySrc = image || proxyUrl;
  const [stage, setStage] = useState(0); // 0 = primary, 1 = backend proxy, 2 = colored initials

  useEffect(() => {
    setStage(0);
  }, [clean, image]);

  const bg = ASSET_COLORS[symbol] || ASSET_COLORS[clean] || "#2563EB";
  const short = clean.slice(0, 2).toUpperCase();

  const activeSrc =
    stage === 0 ? primarySrc : stage === 1 && proxyUrl && proxyUrl !== primarySrc ? proxyUrl : "";

  if (activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={symbol}
        loading="lazy"
        decoding="async"
        onError={() => setStage((s) => (s === 0 && proxyUrl && proxyUrl !== primarySrc ? 1 : 2))}
        style={{ width: size, height: size }}
        className="rounded-full object-cover shrink-0 bg-white/5 border border-[var(--ax-border)]"
      />
    );
  }

  return (
    <span
      style={{ width: size, height: size, backgroundColor: bg }}
      className="rounded-full shrink-0 flex items-center justify-center text-white font-heading font-black text-[11px] border border-white/15 shadow-sm"
    >
      {short}
    </span>
  );
}

/* ============================================================================
 * CATALOGS & STATIC METADATA (MERGED WITH LIVE MEXC / BINANCE STREAM)
 * ============================================================================ */
const PRIMARY_TABS = [
  { id: "insights", label: "الرؤى" },
  { id: "favorites", label: "المفضلة" },
  { id: "crypto", label: "الكريبتو" },
  { id: "stocks", label: "سهم" },
  { id: "tradfi", label: "TradFi" },
  { id: "preipo", label: "Pre-IPO" },
  { id: "cfd", label: "CFD" },
  { id: "fiat", label: "الفيات" },
];

const SPOT_FILTERS = [
  { id: "all", label: "الكل" },
  { id: "new", label: "جديد", hot: true },
  { id: "main", label: "الرئيسي" },
  { id: "tokenized_stocks", label: "الأسهم المرمّزة", hot: true },
  { id: "tradfi", label: "TradFi" },
  { id: "quantum", label: "Quantum", hot: true },
  { id: "meme", label: "MEME", hot: true },
  { id: "innovation", label: "الابتكار" },
  { id: "privacy", label: "خصوصية" },
  { id: "metals", label: "المعادن الثمينة" },
  { id: "dex", label: "توكنات DEX" },
  { id: "launchpad", label: "Launchpad" },
  { id: "rwa", label: "RWA" },
  { id: "pow", label: "Proof of Work" },
  { id: "btc_eco", label: "النظام البيئي BTC" },
  { id: "zk", label: "ZK" },
  { id: "ai", label: "الذكاء الاصطناعي" },
  { id: "desci", label: "DeSci" },
  { id: "infofi", label: "InfoFi" },
  { id: "cex", label: "توكن CEX" },
];

const FUTURES_FILTERS = [
  { id: "all", label: "الكل" },
  { id: "new", label: "جديد" },
  { id: "zero_fee", label: "منطقة بدون رسوم" },
  { id: "stocks", label: "سهم" },
  { id: "tradfi", label: "TradFi" },
  { id: "quantum", label: "Quantum" },
  { id: "preipo", label: "Pre-IPO" },
  { id: "main", label: "الرئيسي" },
  { id: "robinhood", label: "النظام البيئي Robinhood" },
  { id: "semiconductors", label: "أشباه الموصلات" },
  { id: "gamefi", label: "GameFi" },
  { id: "nft", label: "NFT" },
  { id: "storage", label: "التخزين" },
  { id: "ai_gov", label: "حوكمة AI" },
  { id: "ai_apps", label: "طبقة تطبيقات الذكاء الاصطناعي" },
  { id: "stablecoins", label: "العملات الرقمية المستقرة" },
  { id: "cyber", label: "Cyber Security" },
  { id: "privacy", label: "خصوصية" },
  { id: "crude_oil", label: "Crude Oil" },
];

const SPOT_QUOTES = ["USDT", "USDC", "USD1", "ETH", "BTC", "USDF", "EUR", "USDE", "BRL", "SAR"];
const FUTURES_QUOTES = ["USDT-M", "USDC-M", "USD1-M", "COIN-M"];
const FIAT_CURRENCIES = ["ALL", "EUR", "AUD", "TWD", "CAD", "JPY", "AED", "NZD", "SAR", "USD"];

const HOT_SEARCH_TERMS = [
  { term: "STRK", symbol: "STRK" },
  { term: "صعود النحاس", symbol: "COPPER(XCU)" },
  { term: "أسهم أمن ترتفع", symbol: "CRWD" },
  { term: "Palantir قياسي", symbol: "PLTR" },
  { term: "فضة 15% COPPER", symbol: "GOLD(XAU)" },
  { term: "MAGMA", symbol: "MAGMA" },
  { term: "ENJ", symbol: "ENJ" },
];

const CFD_FILTERS = [
  { id: "all", label: "الكل" },
  { id: "crypto", label: "العملات المشفرة" },
  { id: "indices", label: "مؤشرات الأسهم" },
  { id: "commodities", label: "السلع" },
  { id: "forex", label: "الفوركس" },
  { id: "crude_oil", label: "Crude Oil" },
];

const CFD_SEED = [
  { symbol: "XAUUSD", displayPair: "XAUUSD", subLabel: "Gold US Dollar", liveKey: "PAXG", price: 3576.95, change: 1.56, volume: 428000000, cat: "commodities", closed: false },
  { symbol: "EURUSD", displayPair: "EURUSD", subLabel: "Euro vs US Dollar", price: 1.05408, change: -0.55, volume: 312000000, cat: "forex", closed: false },
  { symbol: "XAGUSD", displayPair: "XAGUSD", subLabel: "Silver US Dollar", price: 42.209, change: 4.41, volume: 185000000, cat: "commodities", closed: false },
  { symbol: "NAS100", displayPair: "NAS100", subLabel: "NAS100 Cash", price: 27246.17, change: -1.14, volume: 589000000, cat: "indices", closed: false },
  { symbol: "AUDUSD", displayPair: "AUDUSD", subLabel: "Australian Dollar vs US Dollar", price: 0.64708, change: -0.06, volume: 142000000, cat: "forex", closed: true },
  { symbol: "USOIL", displayPair: "USOIL", subLabel: "WTI Crude Oil Cash", price: 80.809, change: 4.46, volume: 218000000, cat: "crude_oil", closed: false },
  { symbol: "SPI200", displayPair: "SPI200", subLabel: "S&P/ASX 200 Index Cash", price: 6056.25, change: -1.03, volume: 96000000, cat: "indices", closed: true },
  { symbol: "XAGAUD", displayPair: "XAGAUD", subLabel: "Silver vs Australian Dollar", price: 65.221, change: 4.37, volume: 78000000, cat: "commodities", closed: false },
  { symbol: "GBPUSD", displayPair: "GBPUSD", subLabel: "British Pound vs US Dollar", price: 1.2684, change: -0.18, volume: 204000000, cat: "forex", closed: false },
  { symbol: "US30", displayPair: "US30", subLabel: "Dow Jones 30 Cash", price: 49932.52, change: -0.70, volume: 412000000, cat: "indices", closed: false },
  { symbol: "SPX500", displayPair: "SPX500", subLabel: "S&P 500 Cash", price: 7307.1, change: -0.75, volume: 634000000, cat: "indices", closed: false },
  { symbol: "BRENT", displayPair: "BRENT", subLabel: "UK Brent Crude Cash", price: 83.42, change: 3.12, volume: 144000000, cat: "crude_oil", closed: false },
  { symbol: "BTCUSD", displayPair: "BTCUSD", subLabel: "Bitcoin vs US Dollar", liveKey: "BTC", price: 67250.8, change: -0.05, volume: 980000000, cat: "crypto", closed: false },
  { symbol: "ETHUSD", displayPair: "ETHUSD", subLabel: "Ethereum vs US Dollar", liveKey: "ETH", price: 3480.5, change: -0.14, volume: 540000000, cat: "crypto", closed: false },
];

const FIAT_OTC_SEED = [
  { symbol: "TRUMP", fiat: "EUR", fiatSymbol: "€", rateFromUsd: 0.92, baseUsdFallback: 0.7637, change: 0.80, volLabel: "> 0.2M", badge: "صفر رسوم", hot: true, local: false },
  { symbol: "TRUMP", fiat: "AUD", fiatSymbol: "$A", rateFromUsd: 1.54, baseUsdFallback: 0.7402, change: 0.88, volLabel: "> 0.2M", badge: "صفر رسوم", hot: true, local: false },
  { symbol: "TRUMP", fiat: "TWD", fiatSymbol: "$NT", rateFromUsd: 32.15, baseUsdFallback: 0.7633, change: 0.82, volLabel: "> 0.2M", badge: "صفر رسوم", hot: false, local: false },
  { symbol: "TRUMP", fiat: "CAD", fiatSymbol: "$C", rateFromUsd: 1.40, baseUsdFallback: 0.7643, change: 0.94, volLabel: "> 0.2M", badge: "صفر رسوم", hot: false, local: false },
  { symbol: "TRUMP", fiat: "JPY", fiatSymbol: "¥", rateFromUsd: 158.0, baseUsdFallback: 0.7638, change: 0.81, volLabel: "> 0.2M", badge: "صفر رسوم", hot: true, local: false },
  { symbol: "TRUMP", fiat: "AED", fiatSymbol: "د.إ", rateFromUsd: 3.6725, baseUsdFallback: 0.7406, change: 1.11, volLabel: "> 0.2M", badge: "صفر رسوم", hot: true, local: true },
  { symbol: "TRUMP", fiat: "NZD", fiatSymbol: "$", rateFromUsd: 1.82, baseUsdFallback: 0.7637, change: 0.72, volLabel: "> 0.2M", badge: "صفر رسوم", hot: false, local: false },
  { symbol: "USDT", fiat: "SAR", fiatSymbol: "ر.س", rateFromUsd: 3.75, baseUsdFallback: 1.0, change: 0.01, volLabel: "> 1.8M", badge: "صفر رسوم", hot: true, local: true },
  { symbol: "BTC", fiat: "SAR", fiatSymbol: "ر.س", rateFromUsd: 3.75, baseUsdFallback: 67250.0, change: -0.05, volLabel: "> 5.4M", badge: "صفر رسوم", hot: true, local: true },
  { symbol: "ETH", fiat: "SAR", fiatSymbol: "ر.س", rateFromUsd: 3.75, baseUsdFallback: 3480.0, change: -0.14, volLabel: "> 2.9M", badge: "صفر رسوم", hot: true, local: true },
  { symbol: "USDT", fiat: "EUR", fiatSymbol: "€", rateFromUsd: 0.92, baseUsdFallback: 1.0, change: 0.02, volLabel: "> 3.1M", badge: "صفر رسوم", hot: true, local: false },
  { symbol: "USDT", fiat: "AED", fiatSymbol: "د.إ", rateFromUsd: 3.6725, baseUsdFallback: 1.0, change: 0.00, volLabel: "> 2.2M", badge: "صفر رسوم", hot: true, local: true },
];

const FIAT_P2P_OFFERS = [
  { id: "p2p_1", merchant: "الراجحي إكسبرس", verified: true, completion: "99.8%", orders: 1420, coin: "USDT", fiat: "SAR", price: 3.76, min: 100, max: 50000, method: "تحويل مصرف الراجحي" },
  { id: "p2p_2", merchant: "الخليج للسيولة", verified: true, completion: "99.4%", orders: 980, coin: "USDT", fiat: "SAR", price: 3.77, min: 200, max: 25000, method: "البنك الأهلي SNB / STC Pay" },
  { id: "p2p_3", merchant: "دبي كريبتو OTC", verified: true, completion: "99.6%", orders: 2150, coin: "USDT", fiat: "AED", price: 3.68, min: 500, max: 100000, method: "تحويل بنكي إماراتي" },
  { id: "p2p_4", merchant: "EuroFast Desk", verified: true, completion: "99.1%", orders: 640, coin: "USDT", fiat: "EUR", price: 0.924, min: 50, max: 15000, method: "SEPA Instant" },
];

const AI_TICKER_QUESTIONS = [
  {
    q: "تراجع سهم MU لمدة 8 أيام، وتشكيل تقاطع الموت — هل تشتري أم تبيع؟",
    symbol: "MU",
    market: "futures",
    summary:
      "يشهد سهم Micron Technology ضغطاً بيعياً مستمراً قبيل سريان قواعد تصدير الرقائق الجديدة. منطقة الدعم المحورية تقع قرب 91.50$، بينما تظل إشارة تقاطع الموت تحذيراً من تقلبات حادة على المدى القصير.",
    bias: "محايد يميل للحذر",
  },
  {
    q: "رفعت YZi Labs حصتها في BNB إلى 21%، هل ستتبع؟",
    symbol: "BNB",
    market: "spot",
    summary:
      "زيادة الحيازة المؤسسية على BNB تعزز السيولة وثقة السوق على الإطار المتوسط. راقب مستوى المقاومة النفسية واستخدم إدارة مخاطر منضبطة قبل زيادة التعرض.",
    bias: "إيجابي على المدى المتوسط",
  },
  {
    q: "أكبر المحركين اليوم، أي منها فاتتك؟",
    symbol: "SOL",
    market: "futures",
    summary:
      "تتصدر ZEC وSOL وPEPE وNVDA أحجام التداول والزخم اليومي في العقود الآجلة مع نشاط ملحوظ من محافظ الأموال الذكية.",
    bias: "زخم تداول مرتفع",
  },
  {
    q: "محضر الفيدرالي يتسم بالتشدد، وارتفع البيتكوين بنسبة 0.5% — هل هو ملاذ آمن؟",
    symbol: "BTC",
    market: "futures",
    summary:
      "رغم نبرة التشدد النقدي في محضر الاحتياطي الفيدرالي، أظهر BTC تماسكاً قوياً فوق مناطق الطلب اليومية مع تدفقات إيجابية في عقود USDT-M الدائمة.",
    bias: "تماسك قوي مع ترقب",
  },
  {
    q: "ودائع Aave V4 على Avalanche تصل إلى 675 مليون دولار، هل تطاردها؟",
    symbol: "AVAX",
    market: "spot",
    summary:
      "نمو القيمة المقفلة (TVL) على شبكة Avalanche يدعم أساسيات AVAX، مع أهمية عدم مطاردة القمم اللحظية والانتظار لإعادة اختبار الدعم.",
    bias: "إيجابي أساسياً",
  },
  {
    q: "تتجاوز المعاملات اليومية لعملة البيتكوين مليون معاملة — هل يمكن الوثوق بذلك؟",
    symbol: "BTC",
    market: "spot",
    summary:
      "ارتفاع نشاط الشبكة يعكس طلباً متجدداً على التسوية على السلسلة، لكن يُفضّل دائماً تأكيد الاتجاه عبر حجم التداول الفوري ومعدلات التمويل.",
    bias: "إشارة شبكة قوية",
  },
  {
    q: "هل ينبغي أن أبدأ بحجم صغير أم أدخل بقوة على TRUMP؟",
    symbol: "TRUMP",
    market: "futures",
    summary:
      "عملات الميم والأحداث تتسم بتقلبات سعرية حادة؛ الدخول التدريجي بحجم صغير مع وقف خسارة محدد هو الخيار الأكثر أماناً لحماية رأس المال.",
    bias: "تقلب مرتفع جداً",
  },
];

// Curated Spot Seed Catalog (synced live with Binance/MEXC prices for all crypto symbols)
const SPOT_SEED = [
  { symbol: "MX", name: "AuraX Token", price: 1.413, change: 0.04, volume: 666937, tags: ["all", "main", "launchpad"], image: "" },
  { symbol: "BTC", name: "Bitcoin", price: 67250.86, change: -0.98, volume: 190804000, tags: ["all", "main"], image: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png" },
  { symbol: "ETH", name: "Ethereum", price: 3480.84, change: -1.06, volume: 129361000, tags: ["all", "main", "dex"], image: "https://assets.coingecko.com/coins/images/279/large/ethereum.png" },
  { symbol: "PEPE", name: "Pepe", price: 0.000003834, change: -0.54, volume: 4512000, tags: ["all", "meme", "innovation"], image: "https://assets.coingecko.com/coins/images/29850/large/pepe-token.jpeg" },
  { symbol: "ADA", name: "Cardano", price: 0.4527, change: -1.91, volume: 4279000, tags: ["all", "main", "quantum"], image: "https://assets.coingecko.com/coins/images/975/large/cardano.png" },
  { symbol: "AVAX", name: "Avalanche", price: 36.511, change: -1.64, volume: 2065000, tags: ["all", "main", "dex"], image: "https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png" },
  { symbol: "LUNA", name: "Terra", price: 0.02666, change: -1.40, volume: 55613, tags: ["all", "innovation"], image: "https://assets.coingecko.com/coins/images/25767/small/01_Luna_color.png" },
  { symbol: "SOL", name: "Solana", price: 168.42, change: -1.91, volume: 89430000, tags: ["all", "main", "dex"], image: "https://assets.coingecko.com/coins/images/4128/large/solana.png" },
  { symbol: "ZEC", name: "Zcash", price: 52.72, change: 0.43, volume: 24404000, tags: ["all", "privacy", "quantum"], image: "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png" },
  { symbol: "DOGE", name: "Dogecoin", price: 0.1576, change: -1.59, volume: 61800000, tags: ["all", "main", "meme"], image: "https://assets.coingecko.com/coins/images/5/large/dogecoin.png" },
  { symbol: "APT", name: "Aptos", price: 8.3195, change: -3.44, volume: 18420000, tags: ["all", "main", "launchpad"], image: "https://assets.coingecko.com/coins/images/26455/large/aptos_round.png" },
  { symbol: "XRP", name: "XRP", price: 0.6124, change: 1.12, volume: 74200000, tags: ["all", "main"], image: "https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png" },
  { symbol: "BNB", name: "BNB", price: 605.4, change: 0.85, volume: 48300000, tags: ["all", "main", "launchpad"], image: "https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png" },
  { symbol: "SHIB", name: "Shiba Inu", price: 0.0000172, change: 2.34, volume: 32500000, tags: ["all", "meme"], image: "https://assets.coingecko.com/coins/images/11939/large/shiba.png" },
  { symbol: "LINK", name: "Chainlink", price: 14.82, change: 2.15, volume: 19400000, tags: ["all", "main", "dex"], image: "https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png" },
  { symbol: "GOLD(XAU)", name: "الذهب الفوري", liveKey: "PAXG", price: 3526.79, change: -0.47, volume: 31371600, tags: ["all", "tradfi", "metals"], image: "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png" },
  { symbol: "NVDA", name: "NVIDIA المرمّز", price: 136.05, change: -1.18, volume: 14948000, tags: ["all", "tokenized_stocks", "tradfi"], image: "" },
  { symbol: "TSLA", name: "Tesla المرمّز", price: 258.4, change: 1.42, volume: 11200000, tags: ["all", "tokenized_stocks", "tradfi"], image: "" },
  { symbol: "PLTR", name: "Palantir المرمّز", price: 78.65, change: 2.84, volume: 9850000, tags: ["all", "tokenized_stocks", "quantum"], image: "" },
  { symbol: "TRUMP", name: "OFFICIAL TRUMP", price: 14.28, change: 4.15, volume: 28400000, tags: ["all", "meme", "innovation"], image: "" },
  { symbol: "KAS", name: "Kaspa", price: 0.142, change: 1.88, volume: 12800000, tags: ["all", "quantum", "innovation"], image: "https://assets.coingecko.com/coins/images/25751/small/kaspa-icon-exchanges.png" },
];

// Curated Futures Perpetual Seed Catalog matching 1000148317 / 1000148319 / 1000148321 EXACTLY
const FUTURES_SEED = [
  {
    symbol: "BTC",
    displayPair: "BTCUSDT",
    price: 67250.4,
    change: -0.94,
    volume: 2816000000,
    badge: "خصم رسوم 50% <",
    subLabel: "",
    hot: false,
    tags: ["all", "main", "zero_fee", "robinhood"],
    image: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
  },
  {
    symbol: "ETH",
    displayPair: "ETHUSDT",
    price: 3480.56,
    change: -1.03,
    volume: 584332000,
    badge: "200X",
    subLabel: "",
    hot: false,
    tags: ["all", "main", "robinhood"],
    image: "https://assets.coingecko.com/coins/images/279/large/ethereum.png",
  },
  {
    symbol: "GOLD(XAU)",
    displayPair: "GOLD(XAU)USDT",
    liveKey: "PAXG",
    price: 3526.79,
    change: -0.47,
    volume: 313716000,
    badge: "200X",
    subLabel: "الذهب",
    hot: false,
    tags: ["all", "tradfi", "metals"],
    image: "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png",
  },
  {
    symbol: "ZEC",
    displayPair: "ZECUSDT",
    price: 52.72,
    change: 0.43,
    volume: 894404000,
    badge: "صفر رسوم",
    subLabel: "",
    hot: true,
    tags: ["all", "zero_fee", "privacy", "quantum"],
    image: "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png",
  },
  {
    symbol: "CYPH",
    displayPair: "CYPHUSDT",
    price: 20.062,
    change: -0.68,
    volume: 1503000,
    badge: "الأسهم",
    subLabel: "تقنية سايفريا...",
    hot: true,
    tags: ["all", "new", "stocks", "quantum", "preipo"],
    image: "",
  },
  {
    symbol: "ANT",
    displayPair: "ANTUSDT",
    price: 152.0,
    change: 1.50,
    volume: 69612000,
    badge: "صفر رسوم",
    subLabel: "أنثروبيك",
    hot: false,
    tags: ["all", "new", "zero_fee", "preipo", "stocks"],
    image: "",
  },
  {
    symbol: "NVDA",
    displayPair: "NVDAUSDT",
    price: 136.03,
    change: -1.19,
    volume: 51953000,
    badge: "صفر رسوم",
    subLabel: "NVIDIA",
    hot: false,
    tags: ["all", "zero_fee", "stocks", "tradfi", "robinhood"],
    image: "",
  },
  {
    symbol: "SOL",
    displayPair: "SOLUSDT",
    price: 168.42,
    change: -1.91,
    volume: 612400000,
    badge: "صفر رسوم",
    subLabel: "",
    hot: true,
    tags: ["all", "main", "zero_fee", "robinhood"],
    image: "https://assets.coingecko.com/coins/images/4128/large/solana.png",
  },
  {
    symbol: "MU",
    displayPair: "MUUSDT",
    price: 94.18,
    change: -0.94,
    volume: 38400000,
    badge: "الأسهم",
    subLabel: "Micron",
    hot: false,
    tags: ["all", "stocks", "tradfi"],
    image: "",
  },
  {
    symbol: "PLTR",
    displayPair: "PLTRUSDT",
    price: 78.65,
    change: 2.84,
    volume: 42150000,
    badge: "صفر رسوم",
    subLabel: "Palantir",
    hot: true,
    tags: ["all", "stocks", "tradfi", "quantum", "robinhood"],
    image: "",
  },
  {
    symbol: "TSLA",
    displayPair: "TSLAUSDT",
    price: 258.4,
    change: 1.42,
    volume: 88200000,
    badge: "50X",
    subLabel: "Tesla",
    hot: false,
    tags: ["all", "stocks", "tradfi", "robinhood"],
    image: "",
  },
  {
    symbol: "USOIL",
    displayPair: "USOILUSDT",
    price: 71.84,
    change: 0.92,
    volume: 145600000,
    badge: "100X",
    subLabel: "النفط الخام WTI",
    hot: false,
    tags: ["all", "tradfi", "crude_oil"],
    image: "",
  },
  {
    symbol: "BRENT",
    displayPair: "BRENTUSDT",
    price: 75.42,
    change: 0.78,
    volume: 92400000,
    badge: "100X",
    subLabel: "نفط برنت",
    hot: false,
    tags: ["all", "tradfi", "crude_oil"],
    image: "",
  },
  {
    symbol: "SPACEX",
    displayPair: "SPACEXUSDT",
    price: 198.5,
    change: 3.12,
    volume: 27800000,
    badge: "Pre-IPO",
    subLabel: "SpaceX",
    hot: true,
    tags: ["all", "new", "preipo"],
    image: "",
  },
  {
    symbol: "OPENAI",
    displayPair: "OPENAIUSDT",
    price: 312.4,
    change: 2.25,
    volume: 44900000,
    badge: "Pre-IPO",
    subLabel: "OpenAI",
    hot: true,
    tags: ["all", "new", "preipo", "zero_fee"],
    image: "",
  },
  {
    symbol: "CRWD",
    displayPair: "CRWDUSDT",
    price: 348.2,
    change: 0.85,
    volume: 19400000,
    badge: "الأسهم",
    subLabel: "CrowdStrike",
    hot: true,
    tags: ["all", "stocks", "tradfi"],
    image: "",
  },
  {
    symbol: "PANW",
    displayPair: "PANWUSDT",
    price: 191.6,
    change: -0.42,
    volume: 16200000,
    badge: "الأسهم",
    subLabel: "Palo Alto",
    hot: false,
    tags: ["all", "stocks", "tradfi"],
    image: "",
  },
  {
    symbol: "OIL(WTI)",
    displayPair: "OIL(WTI)USDT",
    price: 81.46,
    change: 1.07,
    volume: 13672000,
    badge: "Crude Oil",
    subLabel: "WTI Crude...",
    hot: false,
    tags: ["all", "tradfi", "crude_oil"],
    image: "",
  },
  {
    symbol: "COPPER(XCU)",
    displayPair: "COPPER(XCU)USDT",
    price: 6.025,
    change: -0.06,
    volume: 847871,
    badge: "",
    subLabel: "النحاس",
    hot: false,
    tags: ["all", "tradfi", "metals"],
    image: "",
  },
  {
    symbol: "MSTR",
    displayPair: "MSTRUSDT",
    price: 64.35,
    change: 0.00,
    volume: 9814000,
    badge: "",
    subLabel: "Strategy",
    hot: false,
    tags: ["all", "stocks", "tradfi", "robinhood"],
    image: "",
  },
  {
    symbol: "FCX",
    displayPair: "FCXUSDT",
    price: 56.42,
    change: 0.01,
    volume: 133896,
    badge: "",
    subLabel: "Freeport...",
    hot: false,
    tags: ["all", "stocks", "tradfi"],
    image: "",
  },
  {
    symbol: "SOXL",
    displayPair: "SOXLUSDT",
    price: 33.71,
    change: 0.00,
    volume: 4210000,
    badge: "أشباه الموصلات",
    subLabel: "Semiconductor 3X",
    hot: false,
    tags: ["all", "stocks", "tradfi", "semiconductors"],
    image: "",
  },
  {
    symbol: "MAGMA",
    displayPair: "MAGMAUSDT",
    price: 0.482,
    change: 6.45,
    volume: 22100000,
    badge: "جديد",
    subLabel: "Magma Finance",
    hot: true,
    tags: ["all", "new", "preipo"],
    image: "",
  },
];

// Global Indices for Insights -> سهم & TradFi Tab
const GLOBAL_INDICES_SEED = [
  { symbol: "US30", name: "داو جونز 30", price: 49932.52, change: -0.70, volume: 412000000, pts: [50280, 50250, 50265, 50240, 50210, 50150, 50040, 49980, 49932] },
  { symbol: "NAS100", name: "ناسداك 100", price: 27436.0, change: -0.79, volume: 589000000, pts: [27650, 27620, 27680, 27640, 27670, 27590, 27520, 27490, 27436] },
  { symbol: "SPX500", name: "إس آند بي 500", price: 7307.1, change: -0.75, volume: 634000000, pts: [7362, 7358, 7364, 7355, 7359, 7342, 7330, 7318, 7307] },
  { symbol: "HK50", name: "هانغ سنغ 50", price: 25530.53, change: -0.21, volume: 218000000, pts: [25590, 25580, 25588, 25560, 25570, 25550, 25545, 25536, 25530] },
];

const TRADFI_EXTRAS = [
  { symbol: "GOLD(XAU)", displayPair: "GOLD(XAU)USDT", liveKey: "PAXG", subLabel: "الذهب", badge: "200X", price: 3583.33, change: -0.03, volume: 45092000, cat: "metals" },
  { symbol: "OIL(WTI)", displayPair: "OIL(WTI)USDT", subLabel: "WTI Crude...", badge: "Crude Oil", price: 81.48, change: 1.10, volume: 13672000, cat: "energy" },
  { symbol: "COPPER(XCU)", displayPair: "COPPER(XCU)USDT", subLabel: "النحاس", badge: "", price: 6.021, change: -0.16, volume: 847871, cat: "metals" },
  { symbol: "MSTR", displayPair: "MSTRUSDT", subLabel: "Strategy", badge: "", price: 64.35, change: 0.00, volume: 9814000, cat: "indices" },
  { symbol: "ANT", displayPair: "ANTUSDT", subLabel: "أنثروبيك", badge: "صفر رسوم", price: 142.54, change: -0.15, volume: 34453000, cat: "indices" },
  { symbol: "NVDA", displayPair: "NVDAUSDT", subLabel: "NVIDIA", badge: "صفر رسوم", price: 135.59, change: 0.00, volume: 22000000, cat: "indices" },
  { symbol: "FCX", displayPair: "FCXUSDT", subLabel: "Freeport...", badge: "", price: 56.42, change: 0.01, volume: 133896, cat: "metals" },
  { symbol: "SOXL", displayPair: "SOXLUSDT", subLabel: "Semiconductor 3X", badge: "", price: 33.71, change: 0.00, volume: 4210000, cat: "indices" },
  { symbol: "SILVER(XAG)", displayPair: "SILVER(XAG)USDT", subLabel: "الفضة الفورية", badge: "100X", price: 42.209, change: 0.64, volume: 84200000, cat: "metals" },
  { symbol: "BRENT", displayPair: "BRENTUSDT", subLabel: "خام برنت", badge: "100X", price: 83.42, change: 0.78, volume: 92400000, cat: "energy" },
  { symbol: "EURUSD", displayPair: "EUR/USD", subLabel: "اليورو / الدولار", badge: "200X", price: 1.05408, change: -0.55, volume: 215000000, cat: "forex" },
];

const PREIPO_ITEMS = [
  { symbol: "ANT", displayPair: "ANTUSDT", subLabel: "أنثروبيك • Anthropic", badge: "صفر رسوم", price: 152.0, change: 1.50, volume: 69612000, hot: true },
  { symbol: "SPACEX", displayPair: "SPACEXUSDT", subLabel: "سبيس إكس • SpaceX", badge: "Pre-IPO", price: 198.5, change: 3.12, volume: 27800000, hot: true },
  { symbol: "OPENAI", displayPair: "OPENAIUSDT", subLabel: "أوبن إيه آي • OpenAI", badge: "صفر رسوم", price: 312.4, change: 2.25, volume: 44900000, hot: true },
  { symbol: "STRIPE", displayPair: "STRIPEUSDT", subLabel: "سترايب • Stripe", badge: "Pre-IPO", price: 86.2, change: 0.95, volume: 18400000, hot: false },
  { symbol: "CYPH", displayPair: "CYPHUSDT", subLabel: "تقنية سايفريا...", badge: "الأسهم", price: 20.062, change: -0.68, volume: 1503000, hot: true },
  { symbol: "MAGMA", displayPair: "MAGMAUSDT", subLabel: "ماغما • Magma", badge: "جديد", price: 0.482, change: 6.45, volume: 22100000, hot: true },
  { symbol: "MONAD", displayPair: "MONADUSDT", subLabel: "موناد • Monad Pre-Market", badge: "Pre-Market", price: 4.18, change: 4.82, volume: 31500000, hot: true },
];

const STOCK_TRENDING_STORIES = [
  {
    id: "mu_story",
    symbol: "MU",
    company: "Micron",
    title: "سهم Micron يتراجع لليوم الثامن على التوالي: ما الذي يحدث؟",
    desc: "تتراجع أسهم Micron Technology الأربعاء، متجهة إلى خسارتها الثامنة على التوالي، قبيل سريان قانون أمريكي جديد لتصدير الرقائق في 1 يناير.",
    tag: "قانون تصدير الرقائق يقترب",
    pts: [98.2, 97.6, 98.1, 97.4, 97.9, 96.5, 95.8, 96.2, 94.18],
    aiSummary:
      "يتحرك سهم Micron (MU) داخل قناة هابطة قصيرة الأمد بعد 8 جلسات من التراجع المتواصل. مؤشر القوة النسبية (RSI) يقترب من منطقة التشبع البيعي (31)، مما يجعل مستويات 91.50$ – 93.00$ منطقة مراقبة رئيسية لارتداد فني محتمل.",
  },
  {
    id: "nvda_story",
    symbol: "NVDA",
    company: "NVIDIA",
    title: "ترقب نتائج الطلب على رقائق الذكاء الاصطناعي لـ NVIDIA في الربع القادم",
    desc: "تستقر أسهم NVIDIA قرب مستويات دعم محورية وسط تقييم المستثمرين لتوسع مراكز البيانات وتوقعات الإيرادات العالمية.",
    tag: "زخم الذكاء الاصطناعي",
    pts: [139.2, 138.8, 137.9, 138.4, 137.2, 136.9, 136.5, 136.03],
    aiSummary:
      "يحافظ سهم NVIDIA (NVDA) على هيكل صاعد على الإطار الأسبوعي، بينما يشهد تصحيحاً صحياً قصيراً قرب 136$. اختراق 141$ يعيد الزخم الشرائي نحو القمم السابقة.",
  },
  {
    id: "pltr_story",
    symbol: "PLTR",
    company: "Palantir",
    title: "سهم Palantir يجذب أعلى حجم بحث في عقود الأسهم الآجلة",
    desc: "ارتفاع ملحوظ في عقود PLTR الدائمة بدعم من عقود الحوسبة السحابية والتحليلات المؤسسية الجديدة.",
    tag: "الأكثر بحثاً اليوم",
    pts: [74.5, 75.1, 75.8, 76.2, 76.9, 77.4, 78.1, 78.65],
    aiSummary:
      "يظهر سهم Palantir (PLTR) تفوقاً واضحاً في الزخم النسبي مع ارتفاع حجم التداول 2.1x مقارنة بمتوسط 7 أيام. الدعم القريب عند 75.20$.",
  },
];

const FAV_RECOMMENDATIONS = {
  spot: ["BTC", "ETH", "MX", "APT", "DOGE", "PEPE"],
  futures: ["BTC", "ETH", "GOLD(XAU)", "ZEC", "SOL", "NVDA"],
  cfd: ["US30", "NAS100", "SPX500", "GOLD(XAU)", "USOIL", "EURUSD"],
};

export default function Markets() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    markets = [],
    mexcSpot = [],
    mexcFutures = [],
    marketOverrides,
    getOverrideInfo,
    getEffectivePrice,
    getEffectiveVolume,
    sarRate = 3.75,
    isSar = false,
  } = useCrypto();
  const [visibleCount, setVisibleCount] = useState(80);
  const { isEn } = useAuth();

  // Primary & Sub-tab States
  const initialTab = searchParams.get("tab") || "crypto";
  const [primaryTab, setPrimaryTab] = useState(
    PRIMARY_TABS.some((t) => t.id === initialTab) ? initialTab : "crypto"
  );
  const [insightsSubTab, setInsightsSubTab] = useState("all_assets"); // "all_assets" | "stocks"
  const [favSubTab, setFavSubTab] = useState("spot"); // "spot" | "futures" | "cfd"
  const [cryptoSubTab, setCryptoSubTab] = useState("spot"); // "spot" | "futures" (exact video_1.mp4 00:00)
  const [spotFilter, setSpotFilter] = useState("all");
  const [futuresFilter, setFuturesFilter] = useState("all");
  const [tradfiFilter, setTradfiFilter] = useState("all");
  const [cfdFilter, setCfdFilter] = useState("all");
  const [fiatSubTab, setFiatSubTab] = useState("otc"); // "otc" | "p2p"
  const [fiatTagFilter, setFiatTagFilter] = useState("all"); // "all" | "hot" | "local"
  const [fiatCurrencyFilter, setFiatCurrencyFilter] = useState("ALL");
  const [fiatPickerOpen, setFiatPickerOpen] = useState(false);

  // Quote currency selectors (Bottom Sheet Modal matching video_1.mp4 00:30 & 00:42)
  const [spotQuote, setSpotQuote] = useState(isSar ? "SAR" : "USDT");
  const [futuresQuote, setFuturesQuote] = useState("USDT-M");
  const [quoteMenuOpen, setQuoteMenuOpen] = useState(false);

  // Exact MEXC 3-State Sorting ("default" -> active 1st dir -> active 2nd dir -> "default")
  const [sortBy, setSortBy] = useState("default"); // "default" | "name" | "volume" | "price" | "change"
  const [sortDir, setSortDir] = useState("desc"); // "asc" | "desc"

  // Search & Modals
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [hotSearchIdx, setHotSearchIdx] = useState(0);
  const [aiTickerIdx, setAiTickerIdx] = useState(0);
  const [aiSheetData, setAiSheetData] = useState(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [lossCoverageOpen, setLossCoverageOpen] = useState(false);
  const [lossCoverageJoined, setLossCoverageJoined] = useState(() => {
    try {
      return localStorage.getItem("aurax_loss_coverage_joined") === "true";
    } catch {
      return false;
    }
  });
  const [smartMoneyOpen, setSmartMoneyOpen] = useState(false);

  // Favorites state (persisted in localStorage, starts empty so user sees the exact MEXC 1000148315 onboarding!)
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_markets_favorites_v2") || "null");
      if (saved && typeof saved === "object") {
        return {
          spot: Array.isArray(saved.spot) ? saved.spot : [],
          futures: Array.isArray(saved.futures) ? saved.futures : [],
          cfd: Array.isArray(saved.cfd) ? saved.cfd : [],
        };
      }
    } catch {
      /* ignore */
    }
    return { spot: [], futures: [], cfd: [] };
  });
  const [favEditMode, setFavEditMode] = useState(false);
  const [favPickerChecked, setFavPickerChecked] = useState(() => ({
    spot: [...FAV_RECOMMENDATIONS.spot],
    futures: [...FAV_RECOMMENDATIONS.futures],
    cfd: [...FAV_RECOMMENDATIONS.cfd],
  }));

  // Live streaming ticker overrides (Binance WS + micro-ticks for Stocks/TradFi/Pre-IPO)
  const [liveMap, setLiveMap] = useState({});
  const [simDrift, setSimDrift] = useState({});

  useEffect(() => {
    if (isSar) setSpotQuote("SAR");
  }, [isSar]);

  useEffect(() => {
    setVisibleCount(80);
  }, [primaryTab, cryptoSubTab, spotFilter, futuresFilter, sortBy, sortDir]);

  // Rotate hot search placeholder & bottom AI market news ticker cleanly
  useEffect(() => {
    const id = window.setInterval(() => {
      setHotSearchIdx((i) => (i + 1) % HOT_SEARCH_TERMS.length);
      setAiTickerIdx((i) => (i + 1) % AI_TICKER_QUESTIONS.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, []);

  // Real-time Binance miniTicker stream so crypto prices tick live every second
  useEffect(() => {
    let ws = null;
    let closed = false;
    let reconnectTimer = null;

    const loadRestSnapshot = async () => {
      for (const base of ["https://data-api.binance.vision/api/v3", "https://api.binance.com/api/v3"]) {
        try {
          const res = await fetch(`${base}/ticker/24hr`, { cache: "no-store" });
          if (!res.ok) continue;
          const list = await res.json();
          if (closed || !Array.isArray(list)) return;
          const map = {};
          for (let i = 0; i < list.length; i += 1) {
            const item = list[i];
            const rawSym = String(item?.symbol || "");
            if (!rawSym.endsWith("USDT")) continue;
            const baseSym = rawSym.slice(0, -4);
            const c = parseFloat(item.lastPrice);
            const p = parseFloat(item.priceChangePercent);
            const q = parseFloat(item.quoteVolume);
            if (!Number.isFinite(c) || c <= 0) continue;
            map[baseSym] = {
              price: c,
              change: Number.isFinite(p) ? p : 0,
              volume: Number.isFinite(q) ? q : 0,
            };
          }
          setLiveMap((prev) => ({ ...map, ...prev }));
          return;
        } catch {
          /* try fallback */
        }
      }
    };
    loadRestSnapshot();

    const connect = () => {
      if (closed) return;
      try {
        ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=!miniTicker@arr");
        ws.onmessage = (ev) => {
          if (closed) return;
          try {
            const parsed = JSON.parse(ev.data);
            const arr = Array.isArray(parsed?.data) ? parsed.data : [];
            if (!arr.length) return;
            setLiveMap((prev) => {
              let changed = false;
              const next = { ...prev };
              for (let i = 0; i < arr.length; i += 1) {
                const t = arr[i];
                const rawSym = String(t.s || "");
                if (!rawSym.endsWith("USDT")) continue;
                const base = rawSym.slice(0, -4);
                const c = parseFloat(t.c);
                const o = parseFloat(t.o);
                const q = parseFloat(t.q);
                if (!Number.isFinite(c) || c <= 0) continue;
                const pct = o > 0 ? ((c - o) / o) * 100 : 0;
                next[base] = { price: c, change: pct, volume: Number.isFinite(q) ? q : 0 };
                changed = true;
              }
              return changed ? next : prev;
            });
          } catch {
            /* ignore parse error */
          }
        };
        ws.onclose = () => {
          if (!closed) {
            reconnectTimer = window.setTimeout(connect, 5000);
          }
        };
      } catch {
        /* ignore */
      }
    };
    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  // Gentle live micro-ticks for non-Binance symbols (Stocks, Indices, Crude Oil, Pre-IPO, MX)
  useEffect(() => {
    const nonCrypto = [
      "MX", "CYPH", "ANT", "NVDA", "MU", "PLTR", "TSLA", "CRWD", "PANW",
      "US30", "NAS100", "SPX500", "HK50", "USOIL", "BRENT", "SILVER(XAG)",
      "EURUSD", "GBPUSD", "SPACEX", "OPENAI", "STRIPE", "MAGMA", "MONAD", "TRUMP",
    ];
    const id = window.setInterval(() => {
      setSimDrift((prev) => {
        const next = { ...prev };
        for (let i = 0; i < 6; i += 1) {
          const sym = nonCrypto[Math.floor(Math.random() * nonCrypto.length)];
          const cur = Number(prev[sym] || 0);
          const step = (Math.random() - 0.5) * 0.0022;
          next[sym] = Math.max(-0.015, Math.min(0.015, cur + step));
        }
        return next;
      });
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  // Build backend CoinGecko/MEXC lookup map
  const backendMarketMap = useMemo(() => {
    const m = {};
    (markets || []).forEach((item) => {
      const sym = String(item.symbol || "").toUpperCase();
      if (!sym) return;
      m[sym] = {
        price: Number(item.current_price || 0),
        change: Number(item.price_change_percentage_24h || 0),
        volume: Number(item.total_volume || 0),
        image: item.image || "",
        name: item.name || sym,
      };
    });
    return m;
  }, [markets]);

  // Unified live price resolver (real Binance/MEXC stream + super-admin overrides)
  const resolveAssetLive = useCallback(
    (item) => {
      const lookupKey = String(item.liveKey || item.symbol || "").toUpperCase();
      const wsTick = liveMap[lookupKey];
      const bgTick = backendMarketMap[lookupKey];
      const drift = Number(simDrift[item.symbol] || 0);
      const ov =
        (marketOverrides?.[lookupKey]?.active ? marketOverrides[lookupKey] : null) ||
        (getOverrideInfo ? getOverrideInfo(lookupKey) : null);

      let price = Number(item.price || 0);
      let change = Number(item.change || 0);
      let volume = Number(item.volume || 0);
      const image = item.image || bgTick?.image || "";

      if (wsTick && wsTick.price > 0) {
        price = ov ? getEffectivePrice(lookupKey, wsTick.price) : wsTick.price;
        change = ov
          ? Number((wsTick.change + (Number(ov.mult || 1) - 1) * 100).toFixed(2))
          : wsTick.change;
        if (wsTick.volume > 0) {
          volume = ov ? getEffectiveVolume(lookupKey, wsTick.volume) : wsTick.volume;
        }
      } else if (bgTick && bgTick.price > 0) {
        price = bgTick.price;
        change = bgTick.change;
        if (bgTick.volume > 0) volume = bgTick.volume;
      } else if (drift !== 0) {
        price = price * (1 + drift);
        change = change + drift * 100;
      }

      return { ...item, price, change, volume, image };
    },
    [liveMap, backendMarketMap, simDrift, marketOverrides, getOverrideInfo, getEffectivePrice, getEffectiveVolume]
  );

  // Helper to classify MEXC coins into exact MEXC category tabs
  const buildCoinTags = useCallback((sym, vol, isNewFlag, zoneStr, zeroFeeFlag) => {
    const tags = ["all"];
    if (isNewFlag) tags.push("new");
    if (zeroFeeFlag) tags.push("zero_fee");
    const z = String(zoneStr || "").toUpperCase();
    if (vol > 10_000_000 || z.includes("MAIN")) tags.push("main");
    if (z.includes("INNOV") || z.includes("ASSESS")) tags.push("innovation");
    if (["FET", "RNDR", "RENDER", "TAO", "WLD", "NEAR", "ICP", "GRT", "ARKM", "AGIX", "AKT", "VIRTUAL", "AI16Z", "AIXBT"].includes(sym)) tags.push("ai", "ai_apps", "ai_gov");
    if (["ZK", "STRK", "MANTA", "IMX", "LRC", "MINA", "SCR", "ZRO"].includes(sym)) tags.push("zk");
    if (["ONDO", "OM", "PENDLE", "MKR", "LINK", "POLYX", "TRU", "PLUME", "CFG"].includes(sym)) tags.push("rwa");
    if (["BTC", "LTC", "DOGE", "BCH", "ETC", "KAS", "ZEC", "RVN", "DASH", "FLUX", "CKB", "XMR"].includes(sym)) tags.push("pow");
    if (["ZEC", "XMR", "DASH", "SCRT", "ZEN", "ROSE", "DUSK"].includes(sym)) tags.push("privacy");
    if (["ORDI", "SATS", "STX", "RUNE", "CKB", "BB", "FB", "DOG"].includes(sym)) tags.push("btc_eco");
    if (["PEPE", "DOGE", "SHIB", "WIF", "FLOKI", "BONK", "MEME", "BOME", "NEIRO", "PNUT", "TURBO", "TRUMP", "POPCAT", "BRETT", "MOG", "SPX", "FARTCOIN"].includes(sym)) tags.push("meme");
    if (["UNI", "CAKE", "DYDX", "ORCA", "RAY", "JUP", "CRV", "SUSHI", "1INCH", "GMX", "SNX", "AERO", "HYPE"].includes(sym)) tags.push("dex");
    if (["BNB", "OKB", "MX", "KCS", "GT", "CRO", "BGB"].includes(sym)) tags.push("cex");
    if (["BIO", "TRAC", "VITA", "RIF", "URO"].includes(sym)) tags.push("desci");
    if (["KAITO", "ARKM", "COOKIE", "CGPT"].includes(sym)) tags.push("infofi");
    if (["AXS", "GALA", "IMX", "SAND", "MANA", "BEAM", "PIXEL", "SUPER", "RON", "ENJ", "BIGTIME"].includes(sym)) tags.push("gamefi", "nft");
    if (["FIL", "AR", "STORJ", "SC", "BTT", "HOT"].includes(sym)) tags.push("storage");
    if (["USDC", "USDE", "FDUSD", "DAI", "TUSD", "USDD", "PYUSD", "USD1"].includes(sym)) tags.push("stablecoins");
    return tags;
  }, []);

  // Merged Spot list: ALL 2,000+ live MEXC Spot coins + curated seeds + newly listed MEXC coins!
  const allSpotRows = useMemo(() => {
    const seen = new Set();
    const seedMap = new Map(SPOT_SEED.map((s) => [s.symbol, s]));
    const out = [];

    // 1. Seeded MEXC leaders first (enriched with live MEXC price & official icon)
    const mexcSpotMap = new Map((mexcSpot || []).map((x) => [x.symbol, x]));
    SPOT_SEED.forEach((s) => {
      seen.add(s.symbol);
      const liveM = mexcSpotMap.get(s.symbol);
      const mergedItem = liveM
        ? {
            ...s,
            name: liveM.name || s.name,
            price: liveM.price || s.price,
            change: liveM.price_change_percentage_24h ?? s.change,
            volume: liveM.total_volume || s.volume,
            image: liveM.image || s.image || getCoinIconUrl(s.symbol),
            isNew: Boolean(liveM.isNew),
            hot: Boolean(liveM.hot),
            zeroFee: Boolean(liveM.zeroFee),
            openTime: Number(liveM.openTime || 0),
            tags: Array.from(new Set([...(s.tags || []), ...(liveM.isNew ? ["new"] : [])])),
          }
        : s;
      out.push(resolveAssetLive(mergedItem));
    });

    // 2. ALL remaining MEXC Spot coins (2,000+ coins + brand-new MEXC listings automatically!)
    (mexcSpot || []).forEach((m) => {
      const sym = String(m.symbol || "").toUpperCase();
      if (!sym || sym === "USDT" || sym === "USDC" || seen.has(sym)) return;
      seen.add(sym);
      const tags = buildCoinTags(sym, m.total_volume, m.isNew, m.zone, m.zeroFee);
      out.push(
        resolveAssetLive({
          symbol: sym,
          name: m.name || sym,
          price: Number(m.price || 0),
          change: Number(m.price_change_percentage_24h || 0),
          volume: Number(m.total_volume || 0),
          tags,
          image: m.image || getCoinIconUrl(sym),
          isNew: Boolean(m.isNew),
          hot: Boolean(m.hot),
          zeroFee: Boolean(m.zeroFee),
          openTime: Number(m.openTime || 0),
        })
      );
    });

    // 3. Fallback backend markets + Binance live pairs if MEXC snapshot is still warming up
    (markets || []).forEach((m) => {
      const sym = String(m.symbol || "").toUpperCase();
      if (!sym || sym === "USDT" || sym === "USDC" || seen.has(sym)) return;
      seen.add(sym);
      const seed = seedMap.get(sym);
      out.push(
        resolveAssetLive({
          symbol: sym,
          name: m.name || sym,
          price: Number(m.current_price || 0),
          change: Number(m.price_change_percentage_24h || 0),
          volume: Number(m.total_volume || 0),
          tags: seed?.tags || buildCoinTags(sym, Number(m.total_volume || 0), m.isNew, "", m.zeroFee),
          image: m.image || getCoinIconUrl(sym),
          isNew: Boolean(m.isNew),
          openTime: Number(m.openTime || 0),
        })
      );
    });

    if (out.length < 150) {
      Object.entries(liveMap)
        .filter(([sym, v]) => sym && !seen.has(sym) && sym !== "USDT" && sym !== "USDC" && sym !== "FDUSD" && v.price > 0)
        .sort((a, b) => Number(b[1].volume || 0) - Number(a[1].volume || 0))
        .slice(0, 180)
        .forEach(([sym, v]) => {
          seen.add(sym);
          out.push(
            resolveAssetLive({
              symbol: sym,
              name: sym,
              price: v.price,
              change: v.change,
              volume: v.volume,
              tags: buildCoinTags(sym, v.volume, false, "", false),
              image: getCoinIconUrl(sym),
            })
          );
        });
    }
    return out;
  }, [mexcSpot, markets, liveMap, resolveAssetLive, buildCoinTags]);

  // Merged Futures list: ALL 700+ live MEXC Perpetual Contracts + curated Stocks/Metals/Pre-IPO!
  const allFuturesRows = useMemo(() => {
    const seen = new Set();
    const mexcFutMap = new Map((mexcFutures || []).map((x) => [x.symbol, x]));
    const out = [];

    // 1. Curated leaders & TradFi/Stocks/Pre-IPO contracts (updated live if present in MEXC Futures)
    FUTURES_SEED.forEach((f) => {
      seen.add(f.symbol);
      const liveF = mexcFutMap.get(f.symbol);
      const mergedF = liveF
        ? {
            ...f,
            price: liveF.price || f.price,
            change: liveF.price_change_percentage_24h ?? f.change,
            volume: liveF.total_volume || f.volume,
            image: liveF.image || f.image || getCoinIconUrl(f.symbol),
            hot: f.hot || Boolean(liveF.hot),
            isNew: Boolean(liveF.isNew),
            openTime: Number(liveF.openTime || 0),
            tags: Array.from(new Set([...(f.tags || []), ...(liveF.isNew ? ["new"] : [])])),
          }
        : f;
      out.push(resolveAssetLive(mergedF));
    });

    // 2. ALL remaining live MEXC Futures perpetual contracts (700+ contracts + instant new listings!)
    (mexcFutures || []).forEach((f) => {
      const sym = String(f.symbol || "").toUpperCase();
      if (!sym || sym === "USDT" || sym === "USDC" || seen.has(sym)) return;
      seen.add(sym);
      const tags = buildCoinTags(sym, f.total_volume, f.isNew, "", f.zeroFee);
      const badge = f.isNew
        ? "جديد"
        : f.zeroFee
        ? "صفر رسوم"
        : `${Number(f.maxLeverage || 100)}X`;
      out.push(
        resolveAssetLive({
          symbol: sym,
          displayPair: `${sym}USDT`,
          price: Number(f.price || 0),
          change: Number(f.price_change_percentage_24h || 0),
          volume: Number(f.total_volume || 0),
          badge,
          subLabel: f.name && f.name !== sym ? f.name : "",
          hot: Boolean(f.hot || f.isNew),
          isNew: Boolean(f.isNew),
          openTime: Number(f.openTime || 0),
          tags,
          image: f.image || getCoinIconUrl(sym),
        })
      );
    });

    // 3. Fallback if MEXC futures list is still warming up
    if (out.length < 60) {
      (markets || []).slice(0, 60).forEach((m) => {
        const sym = String(m.symbol || "").toUpperCase();
        if (!sym || sym === "USDT" || sym === "USDC" || seen.has(sym)) return;
        seen.add(sym);
        out.push(
          resolveAssetLive({
            symbol: sym,
            displayPair: `${sym}USDT`,
            price: Number(m.current_price || 0),
            change: Number(m.price_change_percentage_24h || 0),
            volume: Number(m.total_volume || 0) * 1.6,
            badge: "100X",
            subLabel: "",
            hot: false,
            tags: ["all", "main"],
            image: m.image || getCoinIconUrl(sym),
          })
        );
      });
    }
    return out;
  }, [mexcFutures, markets, resolveAssetLive, buildCoinTags]);

  // Live Global Indices, TradFi, Pre-IPO, Stocks, CFD & Fiat OTC lists
  const liveIndices = useMemo(() => GLOBAL_INDICES_SEED.map(resolveAssetLive), [resolveAssetLive]);
  const liveTradfiRows = useMemo(() => TRADFI_EXTRAS.map(resolveAssetLive), [resolveAssetLive]);
  const livePreIpoRows = useMemo(() => PREIPO_ITEMS.map(resolveAssetLive), [resolveAssetLive]);
  const liveCfdRows = useMemo(() => CFD_SEED.map(resolveAssetLive), [resolveAssetLive]);
  const liveStocksRows = useMemo(
    () => allFuturesRows.filter((r) => (r.tags || []).includes("stocks")),
    [allFuturesRows]
  );

  const liveFiatOtcRows = useMemo(() => {
    return FIAT_OTC_SEED.map((item) => {
      const liveBase = item.symbol === "USDT"
        ? { price: 1, change: item.change }
        : resolveAssetLive({ symbol: item.symbol, price: item.baseUsdFallback, change: item.change, volume: 250000 });
      const baseUsd = liveBase.price > 0 ? liveBase.price : item.baseUsdFallback;
      const converted = baseUsd * item.rateFromUsd;
      return {
        ...item,
        displayPair: `${item.symbol}/${item.fiat}`,
        price: converted,
        change: item.symbol === "USDT" ? item.change : liveBase.change,
        volume: 250000,
      };
    });
  }, [resolveAssetLive]);

  // Save favorites helper
  const persistFavorites = useCallback((nextObj) => {
    setFavorites(nextObj);
    try {
      localStorage.setItem("aurax_markets_favorites_v2", JSON.stringify(nextObj));
    } catch {
      /* ignore */
    }
  }, []);

  const toggleFavoriteSymbol = useCallback(
    (bucket, sym) => {
      const curList = favorites[bucket] || [];
      const exists = curList.includes(sym);
      const nextList = exists ? curList.filter((s) => s !== sym) : [...curList, sym];
      persistFavorites({ ...favorites, [bucket]: nextList });
      toast.success(exists ? `تمت إزالة ${sym} من المفضلة` : `تمت إضافة ${sym} إلى المفضلة`);
    },
    [favorites, persistFavorites]
  );

  const handleAddCheckedRecommendations = () => {
    const selected = favPickerChecked[favSubTab] || [];
    if (!selected.length) {
      toast.error("اختر زوجاً واحداً على الأقل أولاً");
      return;
    }
    const merged = Array.from(new Set([...(favorites[favSubTab] || []), ...selected]));
    persistFavorites({ ...favorites, [favSubTab]: merged });
    toast.success(`تمت إضافة ${selected.length} أزواج إلى المفضلة`);
  };

  // Exact MEXC 3-state sort cycle (tap 1 -> desc/asc, tap 2 -> opposite, tap 3 -> default order!)
  const handleCycleSort = (field) => {
    const firstDir = field === "name" ? "asc" : "desc";
    const secondDir = firstDir === "asc" ? "desc" : "asc";
    if (sortBy !== field) {
      setSortBy(field);
      setSortDir(firstDir);
    } else if (sortDir === firstDir) {
      setSortDir(secondDir);
    } else {
      setSortBy("default");
      setSortDir("desc");
    }
  };

  const sortRows = useCallback(
    (rows) => {
      if (sortBy === "default") return rows;
      const copy = [...rows];
      copy.sort((a, b) => {
        if (sortBy === "name") {
          return sortDir === "asc"
            ? String(a.symbol).localeCompare(String(b.symbol))
            : String(b.symbol).localeCompare(String(a.symbol));
        }
        const av = Number(a[sortBy] || 0);
        const bv = Number(b[sortBy] || 0);
        return sortDir === "asc" ? av - bv : bv - av;
      });
      return copy;
    },
    [sortBy, sortDir]
  );

  // Convert display price for all MEXC Spot quotes (USDT/USDC/USD1/ETH/BTC/USDF/EUR/USDE/BRL/SAR)
  const btcLivePrice = useMemo(() => {
    const b = allSpotRows.find((r) => r.symbol === "BTC");
    return b && b.price > 0 ? b.price : 67250;
  }, [allSpotRows]);

  const ethLivePrice = useMemo(() => {
    const e = allSpotRows.find((r) => r.symbol === "ETH");
    return e && e.price > 0 ? e.price : 3480;
  }, [allSpotRows]);

  const convertSpotDisplayPrice = useCallback(
    (usdPrice) => {
      if (spotQuote === "BTC") return usdPrice / btcLivePrice;
      if (spotQuote === "ETH") return usdPrice / ethLivePrice;
      if (spotQuote === "EUR") return usdPrice * 0.92;
      if (spotQuote === "BRL") return usdPrice * 5.75;
      if (spotQuote === "SAR") return usdPrice * Number(sarRate || 3.75);
      return usdPrice;
    },
    [spotQuote, btcLivePrice, ethLivePrice, sarRate]
  );

  // Filtered Crypto Spot & Futures rows (with newest MEXC listings first in "جديد" tab!)
  const displayedSpotRows = useMemo(() => {
    let list =
      spotFilter === "all"
        ? allSpotRows
        : allSpotRows.filter((r) => (r.tags || []).includes(spotFilter));
    if (spotFilter === "new" && sortBy === "default") {
      list = [...list].sort((a, b) => Number(b.openTime || 0) - Number(a.openTime || 0));
    }
    return sortRows(list);
  }, [allSpotRows, spotFilter, sortBy, sortRows]);

  const displayedFuturesRows = useMemo(() => {
    let list =
      futuresFilter === "all"
        ? allFuturesRows
        : allFuturesRows.filter((r) => (r.tags || []).includes(futuresFilter));
    if (futuresFilter === "new" && sortBy === "default") {
      list = [...list].sort((a, b) => Number(b.openTime || 0) - Number(a.openTime || 0));
    }
    return sortRows(list);
  }, [allFuturesRows, futuresFilter, sortBy, sortRows]);

  const displayedTradfiRows = useMemo(() => {
    const list =
      tradfiFilter === "all"
        ? liveTradfiRows
        : liveTradfiRows.filter((r) => r.cat === tradfiFilter);
    return sortRows(list);
  }, [liveTradfiRows, tradfiFilter, sortRows]);

  const displayedCfdRows = useMemo(() => {
    const list =
      cfdFilter === "all"
        ? liveCfdRows
        : liveCfdRows.filter((r) => r.cat === cfdFilter);
    return sortRows(list);
  }, [liveCfdRows, cfdFilter, sortRows]);

  const displayedFiatOtcRows = useMemo(() => {
    let list = liveFiatOtcRows;
    if (fiatTagFilter === "hot") list = list.filter((r) => r.hot);
    else if (fiatTagFilter === "local") list = list.filter((r) => r.local);
    if (fiatCurrencyFilter !== "ALL") list = list.filter((r) => r.fiat === fiatCurrencyFilter);
    return sortRows(list);
  }, [liveFiatOtcRows, fiatTagFilter, fiatCurrencyFilter, sortRows]);

  // Global Search Results across Spot + Futures + TradFi + Pre-IPO
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = [
      ...allFuturesRows.map((r) => ({ ...r, _mtype: "futures" })),
      ...allSpotRows.map((r) => ({ ...r, _mtype: "spot" })),
      ...liveTradfiRows.map((r) => ({ ...r, _mtype: "cfd" })),
    ];
    if (!q) return pool.slice(0, 18);
    return pool
      .filter(
        (item) =>
          String(item.symbol || "").toLowerCase().includes(q) ||
          String(item.name || "").toLowerCase().includes(q) ||
          String(item.subLabel || "").toLowerCase().includes(q) ||
          String(item.displayPair || "").toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [searchQuery, allFuturesRows, allSpotRows, liveTradfiRows]);

  // Trade navigation helper (persists chosen symbol for Spot & Futures)
  const openTrade = (symbol, marketType = "futures") => {
    const clean = String(symbol || "BTC").replace(/\(.*\)/, "").trim().toUpperCase();
    try {
      if (marketType === "spot") {
        localStorage.setItem("aurax_spot_last_symbol", clean);
      } else {
        localStorage.setItem("aurax_futures_last_symbol", clean);
      }
    } catch {
      /* ignore */
    }
    if (marketType === "spot") {
      navigate(`/spot?symbol=${encodeURIComponent(clean)}`);
    } else {
      navigate(`/futures?symbol=${encodeURIComponent(clean)}`);
    }
  };

  // Market Overview quick stats (for top-left 4-pane grid icon)
  const overviewStats = useMemo(() => {
    const gainers = allSpotRows.filter((r) => r.change >= 0).length;
    const losers = allSpotRows.length - gainers;
    const topGainers = [...allSpotRows].sort((a, b) => b.change - a.change).slice(0, 4);
    const topLosers = [...allSpotRows].sort((a, b) => a.change - b.change).slice(0, 4);
    return { gainers, losers, topGainers, topLosers };
  }, [allSpotRows]);

  // Insight cards data (1000148311.jpg)
  const insightBtc = useMemo(
    () => allSpotRows.find((r) => r.symbol === "BTC") || resolveAssetLive(SPOT_SEED[1]),
    [allSpotRows, resolveAssetLive]
  );
  const insightZec = useMemo(
    () => allSpotRows.find((r) => r.symbol === "ZEC") || resolveAssetLive(SPOT_SEED[8]),
    [allSpotRows, resolveAssetLive]
  );
  const insightEth = useMemo(
    () => allSpotRows.find((r) => r.symbol === "ETH") || resolveAssetLive(SPOT_SEED[2]),
    [allSpotRows, resolveAssetLive]
  );
  const insightSol = useMemo(
    () => allSpotRows.find((r) => r.symbol === "SOL") || resolveAssetLive(SPOT_SEED[7]),
    [allSpotRows, resolveAssetLive]
  );

  const activeHotSearch = HOT_SEARCH_TERMS[hotSearchIdx] || HOT_SEARCH_TERMS[0];
  const activeAiTicker = AI_TICKER_QUESTIONS[aiTickerIdx] || AI_TICKER_QUESTIONS[0];

  // Favorites active list
  const activeFavRows = useMemo(() => {
    const favSymbols = favorites[favSubTab] || [];
    const source =
      favSubTab === "spot"
        ? allSpotRows
        : favSubTab === "futures"
        ? allFuturesRows
        : liveTradfiRows;
    const rows = favSymbols
      .map((sym) => source.find((r) => r.symbol === sym))
      .filter(Boolean);
    return sortRows(rows);
  }, [favorites, favSubTab, allSpotRows, allFuturesRows, liveTradfiRows, sortRows]);

  // Reusable Market Row renderer matching 1000148317..327 pixel-for-pixel
  const renderSpotRow = (row, idx, showRemove = false) => {
    const isUp = row.change >= 0;
    const dispPrice = convertSpotDisplayPrice(row.price);
    const quoteDisplay = spotQuote;
    return (
      <div
        key={`spot_${row.symbol}_${idx}`}
        onClick={() => !showRemove && openTrade(row.symbol, "spot")}
        data-testid={`market-spot-row-${row.symbol}`}
        className="w-full py-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--ax-s1)]/70 transition rounded-xl px-1"
      >
        {/* Right: Icon + Pair + Volume */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {showRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavoriteSymbol("spot", row.symbol);
              }}
              className="p-1 text-[#F6465D] hover:opacity-80 shrink-0"
              aria-label="حذف"
            >
              <Trash2 size={15} />
            </button>
          )}
          <CoinBadgeIcon symbol={row.symbol} image={row.image} size={34} />
          <div className="min-w-0">
            <div className="flex items-baseline gap-0.5 truncate" dir="ltr">
              <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                {row.symbol}
              </span>
              <span className="text-[11.5px] font-semibold text-[var(--ax-text3)]">
                /{quoteDisplay}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span dir="ltr" className="text-[11.5px] mono text-[var(--ax-text3)]">
                {fmtMexcVol(row.volume)}
              </span>
              {row.isNew && (
                <span className="px-1.5 py-[1px] rounded bg-[#16C784]/18 text-[#16C784] text-[9.5px] font-extrabold leading-tight shrink-0">
                  جديد
                </span>
              )}
              {!row.isNew && row.zeroFee && (
                <span className="px-1.5 py-[1px] rounded bg-[#1D4ED8]/22 text-[#60A5FA] text-[9.5px] font-bold leading-tight shrink-0">
                  صفر رسوم
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center: Last Price + USD/SAR sub-value */}
        <div className="text-left shrink-0 min-w-[92px]" dir="ltr">
          <div className="font-heading text-[15px] font-extrabold mono text-[var(--ax-text)]">
            {fmtMexcPrice(dispPrice)}
          </div>
          <div className="text-[11px] mono text-[var(--ax-text3)]">
            {fmtUsdSub(row.price, isSar || spotQuote === "SAR", sarRate)}
          </div>
        </div>

        {/* Left: Colored 24h % Pill */}
        <div className="shrink-0">
          <span
            dir="ltr"
            style={{
              backgroundColor: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
            }}
            className="inline-flex items-center justify-center min-w-[80px] h-[34px] px-2.5 rounded-lg text-white font-heading font-extrabold text-[13px] mono shadow-sm"
          >
            {isUp ? "+" : ""}
            {row.change.toFixed(2)}%
          </span>
        </div>
      </div>
    );
  };

  const renderFuturesRow = (row, idx, showRemove = false, favBucket = "futures") => {
    const isUp = row.change >= 0;
    const qSuffix =
      futuresQuote === "USDC-M"
        ? "USDC"
        : futuresQuote === "USD1-M"
        ? "USD1"
        : futuresQuote === "COIN-M"
        ? "USD"
        : "USDT";
    const pairTitle =
      futuresQuote === "USDT-M"
        ? row.displayPair || `${row.symbol}USDT`
        : `${row.symbol}${qSuffix}`;
    return (
      <div
        key={`fut_${row.symbol}_${idx}`}
        onClick={() => !showRemove && openTrade(row.symbol, "futures")}
        data-testid={`market-futures-row-${row.symbol}`}
        className="w-full py-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--ax-s1)]/70 transition rounded-xl px-1"
      >
        {/* Right: Icon + Pair + دائم + Blue Flame + Volume & MEXC Pill Tag */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {showRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavoriteSymbol(favBucket, row.symbol);
              }}
              className="p-1 text-[#F6465D] hover:opacity-80 shrink-0"
              aria-label="حذف"
            >
              <Trash2 size={15} />
            </button>
          )}
          <CoinBadgeIcon symbol={row.symbol} image={row.image} size={34} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span dir="ltr" className="font-heading text-[14.5px] font-extrabold text-[var(--ax-text)] truncate">
                {pairTitle}
              </span>
              <span className="text-[11px] font-semibold text-[var(--ax-text3)] shrink-0">دائم</span>
              {row.hot && <Flame size={13} className="text-[#3B82F6] fill-[#3B82F6] shrink-0" />}
            </div>

            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              {row.subLabel && (
                <span className="text-[11px] text-[var(--ax-text3)] truncate max-w-[90px]">
                  {row.subLabel} •
                </span>
              )}
              <span dir="ltr" className="text-[11px] mono text-[var(--ax-text3)]">
                {fmtMexcVol(row.volume)}
              </span>
              {row.badge && (
                <span className="px-1.5 py-[1px] rounded bg-[#1D4ED8]/22 text-[#60A5FA] text-[10px] font-bold leading-tight shrink-0">
                  {row.badge}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center: Last Price + USD/SAR sub-value */}
        <div className="text-left shrink-0 min-w-[88px]" dir="ltr">
          <div className="font-heading text-[15px] font-extrabold mono text-[var(--ax-text)]">
            {fmtMexcPrice(row.price)}
          </div>
          <div className="text-[11px] mono text-[var(--ax-text3)]">
            {fmtUsdSub(row.price, isSar, sarRate)}
          </div>
        </div>

        {/* Left: Colored 24h % Pill */}
        <div className="shrink-0">
          <span
            dir="ltr"
            style={{
              backgroundColor: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
            }}
            className="inline-flex items-center justify-center min-w-[80px] h-[34px] px-2.5 rounded-lg text-white font-heading font-extrabold text-[13px] mono shadow-sm"
          >
            {isUp ? "+" : ""}
            {row.change.toFixed(2)}%
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-[198px] md:pb-[150px] select-none"
    >
      {/* STICKY TOP BAR: SEARCH + PRIMARY TABS */}
      <div
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md"
      >
        <div className="max-w-[580px] mx-auto px-3.5 pt-1.5">
          {/* 1. Search Pill + Grid Overview Icon */}
          <div className="flex items-center gap-3 pb-2.5">
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchOpen(true);
              }}
              data-testid="markets-search-trigger"
              className="flex-1 h-[38px] rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 flex items-center gap-2 text-xs text-[var(--ax-text3)] hover:border-[var(--ax-amber)]/40 transition"
            >
              <Search size={16} className="text-[var(--ax-text3)] shrink-0" />
              <Flame size={13} className="text-[#3B82F6] fill-[#3B82F6] shrink-0" />
              <span className="truncate font-semibold">{activeHotSearch.term}</span>
            </button>

            <button
              type="button"
              onClick={() => setOverviewOpen(true)}
              aria-label="نظرة عامة على السوق"
              data-testid="markets-overview-grid-btn"
              className="p-2 rounded-xl text-[var(--ax-text)] hover:bg-[var(--ax-s1)] transition shrink-0"
            >
              <LayoutGrid size={19} />
            </button>
          </div>

          {/* 2. Primary Horizontal Tabs: الرؤى | المفضلة | الكريبتو | سهم | TradFi | Pre-IPO */}
          <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar pb-2">
            {PRIMARY_TABS.map((t) => {
              const active = primaryTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setPrimaryTab(t.id);
                    setQuoteMenuOpen(false);
                  }}
                  data-testid={`markets-tab-${t.id}`}
                  className={`shrink-0 text-[15.5px] transition whitespace-nowrap py-1 ${
                    active
                      ? "font-heading font-extrabold text-[var(--ax-text)]"
                      : "font-bold text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MAIN CONTENT BODY */}
      <div className="max-w-[580px] mx-auto px-3.5">
        {/* ==================================================================== */}
        {/* TAB 1: الرؤى (INSIGHTS — EXACT 1000148311.jpg & 1000148313.jpg)      */}
        {/* ==================================================================== */}
        {primaryTab === "insights" && (
          <div className="space-y-4">
            {/* Sub-tabs: كل الأصول | سهم */}
            <div className="flex items-center gap-6 border-b border-[var(--ax-border)]">
              {[
                { id: "all_assets", label: "كل الأصول" },
                { id: "stocks", label: "سهم" },
              ].map((st) => {
                const active = insightsSubTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setInsightsSubTab(st.id)}
                    className={`relative pb-2.5 text-sm font-bold transition ${
                      active ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {st.label}
                    {active && (
                      <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[var(--ax-text)]" />
                    )}
                  </button>
                );
              })}
            </div>

            {insightsSubTab === "all_assets" ? (
              /* EXACT 2-COLUMN INSIGHTS GRID (1000148311.jpg) */
              <div className="grid grid-cols-2 gap-3 pt-1">
                {/* Right Column */}
                <div className="space-y-3">
                  {/* BTC Insight Card */}
                  <div
                    onClick={() => openTrade("BTC", "futures")}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3 cursor-pointer hover:border-[var(--ax-amber)]/35 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <CoinBadgeIcon symbol="BTC" image={insightBtc.image} size={32} />
                      <MiniSparkline
                        points={[67800, 67720, 67890, 67640, 67750, 67980, 67680, insightBtc.price]}
                        positive={insightBtc.change >= 0}
                        width={62}
                        height={28}
                      />
                    </div>
                    <div>
                      <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">BTC</div>
                      <div
                        dir="ltr"
                        style={{
                          color: insightBtc.change >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                        }}
                        className="text-xs font-extrabold mono text-right mt-0.5"
                      >
                        {insightBtc.change >= 0 ? "+" : ""}
                        {insightBtc.change.toFixed(2)}%
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-[#F6465D]">الهابط 77%</div>
                      <div className="h-1.5 rounded-full bg-[var(--ax-s2)] overflow-hidden flex">
                        <span className="h-full bg-[#F6465D]" style={{ width: "77%" }} />
                        <span className="h-full bg-[#16C784]" style={{ width: "23%" }} />
                      </div>
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)] font-medium">
                      • 4.887K يقومون بالبحث
                    </div>
                  </div>

                  {/* Futures Loss Coverage Promo Card */}
                  <div
                    onClick={() => setLossCoverageOpen(true)}
                    className="rounded-2xl bg-gradient-to-b from-[#171A23] to-[#11131A] border border-white/10 p-4 flex flex-col items-center text-center space-y-3 cursor-pointer hover:border-[var(--ax-amber)]/45 transition"
                  >
                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-b from-[#2A2F3D] to-[#0E1016] border border-white/15 flex flex-col items-center justify-center shadow-inner relative">
                      <span className="text-[9px] tracking-widest mono text-[#9AA4B8] mb-1">??????</span>
                      <ShieldCheck size={30} className="text-[#E5C78B]" />
                    </div>
                    <div className="font-heading text-sm font-extrabold text-white leading-snug">
                      Futures Loss Coverage
                    </div>
                    <span className="px-6 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-xs font-extrabold text-white transition">
                      {lossCoverageJoined ? "تم الانضمام ✓" : "Join"}
                    </span>
                  </div>

                  {/* SOL Insight Card */}
                  <div
                    onClick={() => openTrade("SOL", "futures")}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3 cursor-pointer hover:border-[var(--ax-amber)]/35 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <CoinBadgeIcon symbol="SOL" image={insightSol.image} size={32} />
                      <MiniSparkline
                        points={[172, 171.2, 171.8, 170.5, 169.8, 170.1, 169.1, insightSol.price]}
                        positive={insightSol.change >= 0}
                        width={62}
                        height={28}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">SOL</span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold text-[var(--ax-text2)]">
                          صفر رسوم
                        </span>
                      </div>
                      <div
                        dir="ltr"
                        style={{
                          color: insightSol.change >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                        }}
                        className="text-xs font-extrabold mono text-right mt-0.5"
                      >
                        {insightSol.change >= 0 ? "+" : ""}
                        {insightSol.change.toFixed(2)}%
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-[#16C784]">الصاعد 74.2%</div>
                      <div className="h-1.5 rounded-full bg-[var(--ax-s2)] overflow-hidden flex">
                        <span className="h-full bg-[#16C784]" style={{ width: "74%" }} />
                        <span className="h-full bg-[#F6465D]" style={{ width: "26%" }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Left Column */}
                <div className="space-y-3">
                  {/* ZEC Insight Card */}
                  <div
                    onClick={() => openTrade("ZEC", "futures")}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3 cursor-pointer hover:border-[var(--ax-amber)]/35 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <CoinBadgeIcon symbol="ZEC" image={insightZec.image} size={32} />
                      <MiniSparkline
                        points={[49.8, 50.4, 51.1, 50.9, 51.7, 52.1, 52.4, insightZec.price]}
                        positive={insightZec.change >= 0}
                        width={62}
                        height={28}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">ZEC</span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold text-[var(--ax-text2)]">
                          صفر رسوم
                        </span>
                      </div>
                      <div
                        dir="ltr"
                        style={{
                          color: insightZec.change >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                        }}
                        className="text-xs font-extrabold mono text-right mt-0.5"
                      >
                        {insightZec.change >= 0 ? "+" : ""}
                        {insightZec.change.toFixed(2)}%
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-[#16C784]">الصاعد 83.4%</div>
                      <div className="h-1.5 rounded-full bg-[var(--ax-s2)] overflow-hidden flex">
                        <span className="h-full bg-[#16C784]" style={{ width: "83.4%" }} />
                        <span className="h-full bg-[#F6465D]" style={{ width: "16.6%" }} />
                      </div>
                    </div>
                    <div className="space-y-1 text-[11px] text-[var(--ax-text3)] leading-relaxed">
                      <div>• الأداء مقابل BTC خلال 24 ساعة: +8.13%</div>
                      <div>• 3K يتتبع الأموال الذكية</div>
                    </div>
                  </div>

                  {/* ETH Insight Card */}
                  <div
                    onClick={() => openTrade("ETH", "futures")}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3 cursor-pointer hover:border-[var(--ax-amber)]/35 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <CoinBadgeIcon symbol="ETH" image={insightEth.image} size={32} />
                      <MiniSparkline
                        points={[3530, 3520, 3510, 3525, 3518, 3500, 3492, insightEth.price]}
                        positive={insightEth.change >= 0}
                        width={62}
                        height={28}
                      />
                    </div>
                    <div>
                      <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">ETH</div>
                      <div
                        dir="ltr"
                        style={{
                          color: insightEth.change >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                        }}
                        className="text-xs font-extrabold mono text-right mt-0.5"
                      >
                        {insightEth.change >= 0 ? "+" : ""}
                        {insightEth.change.toFixed(2)}%
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-[#16C784]">الصاعد 83.1%</div>
                      <div className="h-1.5 rounded-full bg-[var(--ax-s2)] overflow-hidden flex">
                        <span className="h-full bg-[#16C784]" style={{ width: "83.1%" }} />
                        <span className="h-full bg-[#F6465D]" style={{ width: "16.9%" }} />
                      </div>
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)] font-medium">
                      • 3K يتتبع الأموال الذكية
                    </div>
                  </div>

                  {/* Smart Money Bundle Card (bottom-left of 1000148311.jpg) */}
                  <div
                    onClick={() => setSmartMoneyOpen(true)}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 flex flex-col items-center text-center space-y-2.5 cursor-pointer hover:border-[var(--ax-amber)]/35 transition"
                  >
                    <div className="flex items-center justify-center -space-x-2 space-x-reverse">
                      <span className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#22C55E] to-[#16A34A] border-2 border-[var(--ax-s1)] flex items-center justify-center text-white font-black text-xs">
                        M
                      </span>
                      <span className="w-9 h-9 rounded-full bg-[#111827] border-2 border-[var(--ax-s1)] flex items-center justify-center text-white font-black text-xs">
                        CAT
                      </span>
                      <span className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#EC4899] via-[#8B5CF6] to-[#3B82F6] border-2 border-[var(--ax-s1)] flex items-center justify-center text-white font-black text-xs">
                        AI
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-[var(--ax-text)] leading-snug">
                      أبرز 10 عملات تتابعها الأموال الذكية
                    </div>
                    <div className="text-[10.5px] text-[var(--ax-text3)]">اضغط لاستعراض القائمة الكاملة</div>
                  </div>
                </div>
              </div>
            ) : (
              /* INSIGHTS -> سهم (EXACT 1000148313.jpg) */
              <div className="space-y-5 pt-1">
                {/* 4 Horizontal Global Indices Cards */}
                <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {liveIndices.map((idxItem) => {
                    const isUp = idxItem.change >= 0;
                    return (
                      <div
                        key={idxItem.symbol}
                        onClick={() => openTrade(idxItem.symbol, "futures")}
                        className="min-w-[126px] rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 space-y-2 cursor-pointer hover:border-[var(--ax-amber)]/35 transition shrink-0"
                      >
                        <div className="text-xs font-bold text-[var(--ax-text2)] mono">{idxItem.symbol}</div>
                        <div
                          dir="ltr"
                          style={{
                            color: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                          }}
                          className="font-heading text-sm font-extrabold mono text-right"
                        >
                          {fmtMexcPrice(idxItem.price)}
                        </div>
                        <div
                          dir="ltr"
                          style={{
                            color: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                          }}
                          className="text-[11px] font-bold mono text-right"
                        >
                          {isUp ? "+" : ""}
                          {idxItem.change.toFixed(2)}%
                        </div>
                        <div className="pt-1 flex justify-center">
                          <MiniSparkline points={idxItem.pts} positive={isUp} width={96} height={26} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Section: شائع (Trending Stories Carousel) */}
                <div className="space-y-3">
                  <h3 className="font-heading text-base font-extrabold text-[var(--ax-text)]">شائع</h3>
                  <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
                    {STOCK_TRENDING_STORIES.map((story) => {
                      const liveSt =
                        allFuturesRows.find((r) => r.symbol === story.symbol) || {
                          price: 94.18,
                          change: -0.94,
                        };
                      const isUp = liveSt.change >= 0;
                      return (
                        <div
                          key={story.id}
                          className="min-w-[88%] sm:min-w-[360px] rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3.5 shrink-0"
                        >
                          <div className="flex items-start gap-2.5">
                            <CoinBadgeIcon symbol={story.symbol} size={36} />
                            <div className="font-heading text-[14.5px] font-extrabold leading-snug text-[var(--ax-text)]">
                              {story.title}
                            </div>
                          </div>

                          <p className="text-xs leading-relaxed text-[var(--ax-text2)] line-clamp-3">
                            {story.desc}
                          </p>

                          {/* Embedded Mini Chart Card */}
                          <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3 flex items-center justify-between gap-2">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="font-heading text-sm font-extrabold text-[var(--ax-text)] mono">
                                  {story.symbol}
                                </span>
                                <span
                                  dir="ltr"
                                  style={{
                                    color: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                                  }}
                                  className="text-xs font-extrabold mono"
                                >
                                  {isUp ? "+" : ""}
                                  {liveSt.change.toFixed(2)}%
                                </span>
                              </div>
                              <span className="inline-block px-2 py-0.5 rounded bg-[#F6465D]/15 text-[#F6465D] text-[10.5px] font-bold">
                                {story.tag}
                              </span>
                            </div>

                            <MiniSparkline points={story.pts} positive={isUp} width={88} height={32} />
                          </div>

                          {/* Bottom Row: العقود الآجلة White Pill + AI Button */}
                          <div className="flex items-center gap-2.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAiSheetData({
                                  q: story.title,
                                  symbol: story.symbol,
                                  market: "futures",
                                  summary: story.aiSummary,
                                  bias: isUp ? "زخم صاعد" : "ضغط بيعي قصير الأمد",
                                })
                              }
                              className="w-11 h-10 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] flex items-center justify-center font-heading text-xs font-black text-[var(--ax-text)] shrink-0 transition"
                              aria-label="تحليل AI"
                            >
                              AI
                            </button>
                            <button
                              type="button"
                              onClick={() => openTrade(story.symbol, "futures")}
                              className="flex-1 h-10 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading text-xs font-extrabold hover:opacity-90 transition"
                            >
                              العقود الآجلة
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section: محركات السوق */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setPrimaryTab("stocks")}
                    className="w-full flex items-center justify-between py-1"
                  >
                    <h3 className="font-heading text-base font-extrabold text-[var(--ax-text)]">
                      محركات السوق
                    </h3>
                    <ChevronLeft size={17} className="text-[var(--ax-text3)]" />
                  </button>
                  <div className="divide-y divide-[var(--ax-border)]/50">
                    {liveStocksRows.slice(0, 5).map((row, i) => renderFuturesRow(row, i))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 2: المفضلة (FAVORITES — EXACT 1000148315.jpg)                    */}
        {/* ==================================================================== */}
        {primaryTab === "favorites" && (
          <div className="space-y-4">
            {/* Sub-tabs: العقود الفورية | العقود الآجلة | CFD + Edit Pencil Icon */}
            <div className="flex items-center justify-between border-b border-[var(--ax-border)]">
              <div className="flex items-center gap-5">
                {[
                  { id: "spot", label: "العقود الفورية" },
                  { id: "futures", label: "العقود الآجلة" },
                  { id: "cfd", label: "CFD" },
                ].map((st) => {
                  const active = favSubTab === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setFavSubTab(st.id);
                        setFavEditMode(false);
                      }}
                      className={`relative pb-2.5 text-sm font-bold transition ${
                        active ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)]"
                      }`}
                    >
                      {st.label}
                      {active && (
                        <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[var(--ax-text)]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setFavEditMode((v) => !v)}
                aria-label="تعديل المفضلة"
                className={`p-1.5 mb-1.5 rounded-lg transition ${
                  favEditMode
                    ? "bg-[var(--ax-amber)]/20 text-[var(--ax-amber)]"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                <Pencil size={17} />
              </button>
            </div>

            {activeFavRows.length === 0 ? (
              /* EXACT MEXC EMPTY FAVORITES ONBOARDING (1000148315.jpg) */
              <div className="space-y-4 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  {(FAV_RECOMMENDATIONS[favSubTab] || []).map((sym) => {
                    const source =
                      favSubTab === "spot"
                        ? allSpotRows
                        : favSubTab === "futures"
                        ? allFuturesRows
                        : liveTradfiRows;
                    const item = source.find((r) => r.symbol === sym) || {
                      symbol: sym,
                      price: 1,
                      change: 0,
                      image: "",
                    };
                    const checked = (favPickerChecked[favSubTab] || []).includes(sym);
                    const isUp = item.change >= 0;
                    const pairLabel =
                      favSubTab === "spot"
                        ? `USDT/${sym}`
                        : favSubTab === "futures"
                        ? `${sym}USDT`
                        : item.displayPair || sym;

                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => {
                          setFavPickerChecked((prev) => {
                            const cur = prev[favSubTab] || [];
                            const next = cur.includes(sym)
                              ? cur.filter((x) => x !== sym)
                              : [...cur, sym];
                            return { ...prev, [favSubTab]: next };
                          });
                        }}
                        className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 text-right space-y-2.5 hover:border-[var(--ax-amber)]/40 transition"
                      >
                        <div className="flex items-center justify-between">
                          <CoinBadgeIcon symbol={sym} image={item.image} size={30} />
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                              checked
                                ? "bg-[var(--ax-text)] border-[var(--ax-text)] text-[var(--ax-bg)]"
                                : "border-[var(--ax-border)] bg-transparent"
                            }`}
                          >
                            {checked && <Check size={13} strokeWidth={3} />}
                          </span>
                        </div>

                        <div dir="ltr" className="text-right font-heading text-xs font-extrabold text-[var(--ax-text)]">
                          <span className="text-[var(--ax-text3)] font-semibold">
                            {favSubTab === "spot" ? "USDT/" : ""}
                          </span>
                          <span>{favSubTab === "spot" ? sym : pairLabel}</span>
                        </div>

                        <div className="flex items-center justify-between gap-1 text-xs mono">
                          <span
                            dir="ltr"
                            style={{
                              color: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                            }}
                            className="font-bold"
                          >
                            {isUp ? "+" : ""}
                            {item.change.toFixed(2)}%
                          </span>
                          <span dir="ltr" className="font-extrabold text-[var(--ax-text)]">
                            {fmtMexcPrice(item.price)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Big White Pill: أضف أعلاه إلى المفضلة */}
                <button
                  type="button"
                  onClick={handleAddCheckedRecommendations}
                  data-testid="fav-add-recommended-btn"
                  className="w-full h-12 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-sm hover:opacity-90 transition"
                >
                  أضف أعلاه إلى المفضلة
                </button>

                {/* Big Dark Pill: إضافة أزواج أخرى */}
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchOpen(true);
                  }}
                  className="w-full h-12 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] font-heading font-bold text-sm text-[var(--ax-text2)] transition"
                >
                  إضافة أزواج أخرى
                </button>
              </div>
            ) : (
              /* POPULATED FAVORITES TABLE */
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] py-1 px-1">
                  <div className="flex items-center gap-1.5 flex-1">
                    <button
                      type="button"
                      onClick={() => handleCycleSort("name")}
                      className={`inline-flex items-center gap-1 ${sortBy === "name" ? "text-[var(--ax-text)]" : ""}`}
                    >
                      <span>زوج</span>
                      <SortArrows active={sortBy === "name"} dir={sortDir} />
                    </button>
                    <span>/</span>
                    <button
                      type="button"
                      onClick={() => handleCycleSort("volume")}
                      className={`inline-flex items-center gap-1 ${sortBy === "volume" ? "text-[var(--ax-text)]" : ""}`}
                    >
                      <span>الحجم</span>
                      <SortArrows active={sortBy === "volume"} dir={sortDir} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCycleSort("price")}
                    className={`inline-flex items-center gap-1 min-w-[88px] justify-end ${sortBy === "price" ? "text-[var(--ax-text)]" : ""}`}
                  >
                    <span>آخر سعر</span>
                    <SortArrows active={sortBy === "price"} dir={sortDir} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleSort("change")}
                    className={`inline-flex items-center gap-1 min-w-[80px] justify-end ${sortBy === "change" ? "text-[var(--ax-text)]" : ""}`}
                  >
                    <span>تغيير %</span>
                    <SortArrows active={sortBy === "change"} dir={sortDir} />
                  </button>
                </div>

                <div className="divide-y divide-[var(--ax-border)]/40">
                  {activeFavRows.map((row, idx) =>
                    favSubTab === "spot"
                      ? renderSpotRow(row, idx, favEditMode)
                      : renderFuturesRow(row, idx, favEditMode, favSubTab)
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchOpen(true);
                  }}
                  className="mt-3 w-full h-11 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-extrabold text-[var(--ax-text2)] inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Plus size={15} />
                  <span>إضافة أزواج أخرى</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 3: الكريبتو (CRYPTO — EXACT 1000148317..327)                     */}
        {/* ==================================================================== */}
        {primaryTab === "crypto" && (
          <div className="space-y-2.5">
            {/* Sub-tabs: العقود الفورية | العقود الآجلة */}
            <div className="flex items-center gap-6 border-b border-[var(--ax-border)]">
              {[
                { id: "spot", label: "العقود الفورية" },
                { id: "futures", label: "العقود الآجلة" },
              ].map((st) => {
                const active = cryptoSubTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setCryptoSubTab(st.id);
                      setQuoteMenuOpen(false);
                    }}
                    data-testid={`crypto-subtab-${st.id}`}
                    className={`relative pb-2.5 text-sm font-bold transition ${
                      active ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {st.label}
                    {active && (
                      <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[var(--ax-text)]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Category Pills Strip + Quote Currency Dropdown on Far Left */}
            <div className="flex items-center justify-between gap-2 pt-0.5 relative">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5">
                {(cryptoSubTab === "spot" ? SPOT_FILTERS : FUTURES_FILTERS).map((chip) => {
                  const active =
                    cryptoSubTab === "spot"
                      ? spotFilter === chip.id
                      : futuresFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() =>
                        cryptoSubTab === "spot"
                          ? setSpotFilter(chip.id)
                          : setFuturesFilter(chip.id)
                      }
                      className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 transition ${
                        active
                          ? "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)]"
                          : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                      }`}
                    >
                      <span>{chip.label}</span>
                      {chip.hot && (
                        <Flame size={11} className="text-[#94A3B8] fill-[#94A3B8]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quote Bottom Sheet Trigger (USDT ▾ / USDT-M ▾ — Exact 00:30 & 00:42) */}
              <div className="shrink-0 pr-1.5 border-r border-[var(--ax-border)]">
                <button
                  type="button"
                  onClick={() => setQuoteMenuOpen(true)}
                  data-testid="markets-quote-btn"
                  className="inline-flex items-center gap-1 text-xs font-extrabold mono text-[var(--ax-text)] py-1 px-1.5 hover:text-[var(--ax-amber)] transition"
                >
                  <span>{cryptoSubTab === "spot" ? spotQuote : futuresQuote}</span>
                  <ChevronDown size={13} />
                </button>
              </div>
            </div>

            {/* Exact MEXC 3-State Sortable Table Header (زوج ▲▼ / الحجم ▲▼ | آخر سعر ▲▼ | تغيير % ▲▼) */}
            <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] pt-1 pb-0.5 px-1">
              <div className="flex items-center gap-1.5 flex-1">
                <button
                  type="button"
                  onClick={() => handleCycleSort("name")}
                  data-testid="sort-btn-name"
                  className={`inline-flex items-center gap-1 py-0.5 transition ${
                    sortBy === "name" ? "text-[var(--ax-text)]" : "hover:text-[var(--ax-text2)]"
                  }`}
                >
                  <span>زوج</span>
                  <SortArrows active={sortBy === "name"} dir={sortDir} />
                </button>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => handleCycleSort("volume")}
                  data-testid="sort-btn-volume"
                  className={`inline-flex items-center gap-1 py-0.5 transition ${
                    sortBy === "volume" ? "text-[var(--ax-text)]" : "hover:text-[var(--ax-text2)]"
                  }`}
                >
                  <span>الحجم</span>
                  <SortArrows active={sortBy === "volume"} dir={sortDir} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleCycleSort("price")}
                data-testid="sort-btn-price"
                className={`inline-flex items-center gap-1 min-w-[88px] justify-end py-0.5 transition ${
                  sortBy === "price" ? "text-[var(--ax-text)]" : "hover:text-[var(--ax-text2)]"
                }`}
              >
                <span>آخر سعر</span>
                <SortArrows active={sortBy === "price"} dir={sortDir} />
              </button>

              <button
                type="button"
                onClick={() => handleCycleSort("change")}
                data-testid="sort-btn-change"
                className={`inline-flex items-center gap-1 min-w-[80px] justify-end py-0.5 transition ${
                  sortBy === "change" ? "text-[var(--ax-text)]" : "hover:text-[var(--ax-text2)]"
                }`}
              >
                <span>تغيير %</span>
                <SortArrows active={sortBy === "change"} dir={sortDir} />
              </button>
            </div>

            {/* Market Rows (Smooth pagination across ALL 2,000+ MEXC Spot & 700+ MEXC Futures pairs) */}
            <div className="divide-y divide-[var(--ax-border)]/35">
              {cryptoSubTab === "spot"
                ? displayedSpotRows.slice(0, visibleCount).map((row, i) => renderSpotRow(row, i))
                : displayedFuturesRows.slice(0, visibleCount).map((row, i) => renderFuturesRow(row, i))}
            </div>

            {((cryptoSubTab === "spot" ? displayedSpotRows.length : displayedFuturesRows.length) > visibleCount) && (
              <div className="pt-3 pb-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + 80)}
                  className="px-6 py-2.5 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-extrabold text-[var(--ax-text)] transition"
                >
                  عرض المزيد ({Math.min(visibleCount, cryptoSubTab === "spot" ? displayedSpotRows.length : displayedFuturesRows.length)} / {cryptoSubTab === "spot" ? displayedSpotRows.length : displayedFuturesRows.length})
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 4: سهم (STOCKS PERPETUALS & TOKENIZED EQUITIES)                  */}
        {/* ==================================================================== */}
        {primaryTab === "stocks" && (
          <div className="space-y-3 pt-1">
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-heading text-sm font-extrabold text-[var(--ax-text)]">
                  عقود الأسهم الأمريكية الآجلة 24/7
                </div>
                <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                  تداول NVDA وTSLA وPLTR وMU برافعة مرنة وصفر رسوم صانع
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#1D4ED8]/20 text-[#60A5FA] text-[11px] font-extrabold shrink-0">
                صفر رسوم
              </span>
            </div>

            <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] px-1">
              <div className="flex items-center gap-1.5 flex-1">
                <button type="button" onClick={() => handleCycleSort("name")} className={`inline-flex items-center gap-1 ${sortBy === "name" ? "text-[var(--ax-text)]" : ""}`}>
                  <span>زوج</span>
                  <SortArrows active={sortBy === "name"} dir={sortDir} />
                </button>
                <span>/</span>
                <button type="button" onClick={() => handleCycleSort("volume")} className={`inline-flex items-center gap-1 ${sortBy === "volume" ? "text-[var(--ax-text)]" : ""}`}>
                  <span>الحجم</span>
                  <SortArrows active={sortBy === "volume"} dir={sortDir} />
                </button>
              </div>
              <button type="button" onClick={() => handleCycleSort("price")} className={`inline-flex items-center gap-1 min-w-[88px] justify-end ${sortBy === "price" ? "text-[var(--ax-text)]" : ""}`}>
                <span>آخر سعر</span>
                <SortArrows active={sortBy === "price"} dir={sortDir} />
              </button>
              <button type="button" onClick={() => handleCycleSort("change")} className={`inline-flex items-center gap-1 min-w-[80px] justify-end ${sortBy === "change" ? "text-[var(--ax-text)]" : ""}`}>
                <span>تغيير %</span>
                <SortArrows active={sortBy === "change"} dir={sortDir} />
              </button>
            </div>

            <div className="divide-y divide-[var(--ax-border)]/35">
              {sortRows(liveStocksRows).map((row, i) => renderFuturesRow(row, i))}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 5: TradFi (METALS, INDICES, CRUDE OIL, FOREX)                    */}
        {/* ==================================================================== */}
        {primaryTab === "tradfi" && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {[
                { id: "all", label: "الكل" },
                { id: "metals", label: "المعادن الثمينة" },
                { id: "indices", label: "المؤشرات العالمية" },
                { id: "energy", label: "Crude Oil" },
                { id: "forex", label: "الفوركس" },
              ].map((chip) => {
                const active = tradfiFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setTradfiFilter(chip.id)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                      active
                        ? "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] px-1">
              <div className="flex items-center gap-1.5 flex-1">
                <button type="button" onClick={() => handleCycleSort("name")} className={`inline-flex items-center gap-1 ${sortBy === "name" ? "text-[var(--ax-text)]" : ""}`}>
                  <span>زوج</span>
                  <SortArrows active={sortBy === "name"} dir={sortDir} />
                </button>
                <span>/</span>
                <button type="button" onClick={() => handleCycleSort("volume")} className={`inline-flex items-center gap-1 ${sortBy === "volume" ? "text-[var(--ax-text)]" : ""}`}>
                  <span>الحجم</span>
                  <SortArrows active={sortBy === "volume"} dir={sortDir} />
                </button>
              </div>
              <button type="button" onClick={() => handleCycleSort("price")} className={`inline-flex items-center gap-1 min-w-[88px] justify-end ${sortBy === "price" ? "text-[var(--ax-text)]" : ""}`}>
                <span>آخر سعر</span>
                <SortArrows active={sortBy === "price"} dir={sortDir} />
              </button>
              <button type="button" onClick={() => handleCycleSort("change")} className={`inline-flex items-center gap-1 min-w-[80px] justify-end ${sortBy === "change" ? "text-[var(--ax-text)]" : ""}`}>
                <span>تغيير %</span>
                <SortArrows active={sortBy === "change"} dir={sortDir} />
              </button>
            </div>

            <div className="divide-y divide-[var(--ax-border)]/35">
              {displayedTradfiRows.map((row, i) => renderFuturesRow(row, i))}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 6: Pre-IPO (PRE-MARKET & PRIVATE EQUITY PERPETUALS)              */}
        {/* ==================================================================== */}
        {primaryTab === "preipo" && (
          <div className="space-y-3 pt-1">
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-heading text-sm font-extrabold text-[var(--ax-text)]">
                  سوق ما قبل الطرح (Pre-IPO)
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-[10.5px] font-extrabold">
                  تداول مبكر
                </span>
              </div>
              <p className="text-[11px] text-[var(--ax-text3)]">
                تداول عقود Anthropic وSpaceX وOpenAI وStripe والعملات الجديدة قبل الإدراج الرسمي.
              </p>
            </div>

            <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] px-1">
              <div className="flex items-center gap-1.5 flex-1">
                <button type="button" onClick={() => handleCycleSort("name")} className={`inline-flex items-center gap-1 ${sortBy === "name" ? "text-[var(--ax-text)]" : ""}`}>
                  <span>زوج</span>
                  <SortArrows active={sortBy === "name"} dir={sortDir} />
                </button>
                <span>/</span>
                <button type="button" onClick={() => handleCycleSort("volume")} className={`inline-flex items-center gap-1 ${sortBy === "volume" ? "text-[var(--ax-text)]" : ""}`}>
                  <span>الحجم</span>
                  <SortArrows active={sortBy === "volume"} dir={sortDir} />
                </button>
              </div>
              <button type="button" onClick={() => handleCycleSort("price")} className={`inline-flex items-center gap-1 min-w-[88px] justify-end ${sortBy === "price" ? "text-[var(--ax-text)]" : ""}`}>
                <span>آخر سعر</span>
                <SortArrows active={sortBy === "price"} dir={sortDir} />
              </button>
              <button type="button" onClick={() => handleCycleSort("change")} className={`inline-flex items-center gap-1 min-w-[80px] justify-end ${sortBy === "change" ? "text-[var(--ax-text)]" : ""}`}>
                <span>تغيير %</span>
                <SortArrows active={sortBy === "change"} dir={sortDir} />
              </button>
            </div>

            <div className="divide-y divide-[var(--ax-border)]/35">
              {sortRows(livePreIpoRows).map((row, i) => renderFuturesRow(row, i))}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 7: CFD (EXACT video_1.mp4 00:54)                                 */}
        {/* ==================================================================== */}
        {primaryTab === "cfd" && (
          <div className="space-y-2.5 pt-1" data-testid="markets-cfd-view">
            {/* CFD Category Chips */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {CFD_FILTERS.map((chip) => {
                const active = cfdFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setCfdFilter(chip.id)}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold transition ${
                      active
                        ? "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* CFD Sort Header */}
            <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] px-1">
              <button type="button" onClick={() => handleCycleSort("name")} className={`inline-flex items-center gap-1 flex-1 ${sortBy === "name" ? "text-[var(--ax-text)]" : ""}`}>
                <span>زوج</span>
                <SortArrows active={sortBy === "name"} dir={sortDir} />
              </button>
              <button type="button" onClick={() => handleCycleSort("price")} className={`inline-flex items-center gap-1 min-w-[88px] justify-end ${sortBy === "price" ? "text-[var(--ax-text)]" : ""}`}>
                <span>آخر سعر</span>
                <SortArrows active={sortBy === "price"} dir={sortDir} />
              </button>
              <button type="button" onClick={() => handleCycleSort("change")} className={`inline-flex items-center gap-1 min-w-[80px] justify-end ${sortBy === "change" ? "text-[var(--ax-text)]" : ""}`}>
                <span>تغيير %</span>
                <SortArrows active={sortBy === "change"} dir={sortDir} />
              </button>
            </div>

            {/* CFD Rows */}
            <div className="divide-y divide-[var(--ax-border)]/35">
              {displayedCfdRows.map((row) => {
                const isUp = row.change >= 0;
                return (
                  <div
                    key={row.symbol}
                    onClick={() => openTrade(row.symbol, "futures")}
                    className="w-full py-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--ax-s1)]/70 transition rounded-xl px-1"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CoinBadgeIcon symbol={row.symbol} size={34} />
                      <div className="min-w-0 flex-1">
                        <div dir="ltr" className="font-heading text-[15px] font-extrabold text-[var(--ax-text)] text-right truncate">
                          {row.displayPair}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] text-[var(--ax-text3)] truncate">{row.subLabel}</span>
                          {row.closed && (
                            <span className="px-1.5 py-[1px] rounded bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[9.5px] font-bold text-[var(--ax-text3)] shrink-0">
                              مغلق
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-left shrink-0 min-w-[88px]" dir="ltr">
                      <div className="font-heading text-[15px] font-extrabold mono text-[var(--ax-text)]">
                        {fmtMexcPrice(row.price)}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <span
                        dir="ltr"
                        style={{
                          backgroundColor: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                        }}
                        className="inline-flex items-center justify-center min-w-[80px] h-[34px] px-2.5 rounded-lg text-white font-heading font-extrabold text-[13px] mono shadow-sm"
                      >
                        {isUp ? "+" : ""}
                        {row.change.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 8: الفيات (FIAT — OTC & P2P — EXACT video_1.mp4 00:56..00:58)     */}
        {/* ==================================================================== */}
        {primaryTab === "fiat" && (
          <div className="space-y-2.5" data-testid="markets-fiat-view">
            {/* Sub-tabs: OTC | P2P */}
            <div className="flex items-center gap-6 border-b border-[var(--ax-border)]">
              {[
                { id: "otc", label: "OTC" },
                { id: "p2p", label: "P2P" },
              ].map((st) => {
                const active = fiatSubTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setFiatSubTab(st.id)}
                    className={`relative pb-2.5 text-sm font-bold transition ${
                      active ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {st.label}
                    {active && (
                      <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[var(--ax-text)]" />
                    )}
                  </button>
                );
              })}
            </div>

            {fiatSubTab === "otc" ? (
              <div className="space-y-2.5">
                {/* OTC Sub-filter Pills + Currency Dropdown (الكل ▾) */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1">
                    {[
                      { id: "all", label: "الكل" },
                      { id: "hot", label: "رائج" },
                      { id: "local", label: "محلي" },
                    ].map((chip) => {
                      const active = fiatTagFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setFiatTagFilter(chip.id)}
                          className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold transition ${
                            active
                              ? "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)]"
                              : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFiatPickerOpen(true)}
                    className="shrink-0 inline-flex items-center gap-1 text-xs font-extrabold mono text-[var(--ax-text)] py-1 px-2 border-r border-[var(--ax-border)]"
                  >
                    <span>{fiatCurrencyFilter === "ALL" ? "الكل" : fiatCurrencyFilter}</span>
                    <ChevronDown size={13} />
                  </button>
                </div>

                {/* OTC Sort Header */}
                <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--ax-text3)] px-1">
                  <div className="flex items-center gap-1.5 flex-1">
                    <button type="button" onClick={() => handleCycleSort("name")} className={`inline-flex items-center gap-1 ${sortBy === "name" ? "text-[var(--ax-text)]" : ""}`}>
                      <span>زوج</span>
                      <SortArrows active={sortBy === "name"} dir={sortDir} />
                    </button>
                    <span>/</span>
                    <button type="button" onClick={() => handleCycleSort("volume")} className={`inline-flex items-center gap-1 ${sortBy === "volume" ? "text-[var(--ax-text)]" : ""}`}>
                      <span>الحجم</span>
                      <SortArrows active={sortBy === "volume"} dir={sortDir} />
                    </button>
                  </div>
                  <button type="button" onClick={() => handleCycleSort("price")} className={`inline-flex items-center gap-1 min-w-[88px] justify-end ${sortBy === "price" ? "text-[var(--ax-text)]" : ""}`}>
                    <span>آخر سعر</span>
                    <SortArrows active={sortBy === "price"} dir={sortDir} />
                  </button>
                  <button type="button" onClick={() => handleCycleSort("change")} className={`inline-flex items-center gap-1 min-w-[80px] justify-end ${sortBy === "change" ? "text-[var(--ax-text)]" : ""}`}>
                    <span>تغيير %</span>
                    <SortArrows active={sortBy === "change"} dir={sortDir} />
                  </button>
                </div>

                {/* OTC Rows */}
                <div className="divide-y divide-[var(--ax-border)]/35">
                  {displayedFiatOtcRows.map((row, idx) => {
                    const isUp = row.change >= 0;
                    return (
                      <div
                        key={`otc_${row.displayPair}_${idx}`}
                        onClick={() => openTrade(row.symbol, "spot")}
                        className="w-full py-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--ax-s1)]/70 transition rounded-xl px-1"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <CoinBadgeIcon symbol={row.symbol} size={34} />
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-0.5" dir="ltr">
                              <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                                {row.symbol}
                              </span>
                              <span className="text-[11.5px] font-semibold text-[var(--ax-text3)]">
                                /{row.fiat}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span dir="ltr" className="text-[11px] mono text-[var(--ax-text3)]">
                                {row.volLabel}
                              </span>
                              <span className="px-1.5 py-[1px] rounded bg-[#1D4ED8]/22 text-[#60A5FA] text-[10px] font-bold">
                                {row.badge}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-left shrink-0 min-w-[88px]" dir="ltr">
                          <div className="font-heading text-[15px] font-extrabold mono text-[var(--ax-text)]">
                            {fmtMexcPrice(row.price)}{row.fiatSymbol}
                          </div>
                        </div>

                        <div className="shrink-0">
                          <span
                            dir="ltr"
                            style={{
                              backgroundColor: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                            }}
                            className="inline-flex items-center justify-center min-w-[80px] h-[34px] px-2.5 rounded-lg text-white font-heading font-extrabold text-[13px] mono shadow-sm"
                          >
                            {isUp ? "+" : ""}
                            {row.change.toFixed(2)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* P2P Offers List */
              <div className="space-y-2.5 pt-1">
                {FIAT_P2P_OFFERS.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[#2563EB]/20 text-[#60A5FA] font-extrabold text-xs flex items-center justify-center shrink-0">
                          {offer.merchant.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[var(--ax-text)] truncate">{offer.merchant}</div>
                          <div className="text-[10.5px] text-[var(--ax-text3)]">
                            {offer.orders} طلب • إتمام {offer.completion}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#16C784]/15 text-[#16C784] text-[10px] font-bold shrink-0">
                        صفر رسوم
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-1">
                      <div className="space-y-0.5">
                        <div dir="ltr" className="font-heading text-lg font-extrabold mono text-[var(--ax-text)] text-right">
                          {offer.price} <span className="text-xs font-bold text-[var(--ax-text3)]">{offer.fiat}</span>
                        </div>
                        <div className="text-[10.5px] text-[var(--ax-text3)]">
                          الحدود: {offer.min.toLocaleString()} – {offer.max.toLocaleString()} {offer.fiat} • {offer.method}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate("/wallet")}
                        className="px-4 py-1.5 rounded-full bg-[#16C784] text-white text-xs font-extrabold shrink-0"
                      >
                        شراء {offer.coin}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ====================================================================== */}
      {/* FLOATING BOTTOM PROMO BANNER + AI MARKET PULSE TICKER (ALL SCREENS)    */}
      {/* ====================================================================== */}
      <div className="fixed left-0 right-0 bottom-[calc(58px+env(safe-area-inset-bottom))] md:bottom-0 z-30 pointer-events-none">
        <div className="max-w-[580px] mx-auto px-3 space-y-1.5 pointer-events-auto">
          {/* Floating Promo Banner */}
          <div className="rounded-2xl bg-[var(--ax-s1)]/95 backdrop-blur-xl border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-2xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[#2563EB]/20 text-[#60A5FA] flex items-center justify-center shrink-0">
                <Gift size={18} />
              </span>
              <span className="text-xs font-extrabold text-[var(--ax-text)] truncate">
                عودة مهرجان القلب TradFi بقيمة $1M
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate("/futures")}
              className="shrink-0 px-4 py-1.5 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading text-xs font-extrabold hover:opacity-90 transition"
            >
              انضم الآن
            </button>
          </div>

          {/* Live AI Market Question Bar */}
          <button
            type="button"
            onClick={() => setAiSheetData(activeAiTicker)}
            className="w-full rounded-t-xl bg-[var(--ax-bg)]/95 backdrop-blur border-t border-[var(--ax-border)] px-3 py-2 flex items-center justify-between gap-2.5 text-right"
          >
            <span className="text-[11.5px] font-semibold text-[var(--ax-text2)] truncate flex-1">
              {activeAiTicker.q}
            </span>
            <span className="w-6 h-6 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] shrink-0">
              <InfinityIcon size={14} />
            </span>
          </button>
        </div>
      </div>

      {/* ====================================================================== */}
      {/* MODAL 1: FULL-SCREEN LIVE SEARCH & ADD FAVORITES                       */}
      {/* ====================================================================== */}
      {searchOpen && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1040] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="markets-search-modal"
          >
            <div className="max-w-[580px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center gap-2.5 py-2.5 shrink-0">
                <div className="flex-1 h-10 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 flex items-center gap-2">
                  <Search size={16} className="text-[var(--ax-text3)] shrink-0" />
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث عن عملة، عقد آجل، أو سهم (مثل BTC, NVDA, GOLD)..."
                    className="flex-1 bg-transparent text-sm text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
                  />
                  {searchQuery && (
                    <button type="button" onClick={() => setSearchQuery("")} className="text-[var(--ax-text3)]">
                      <X size={15} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="text-xs font-extrabold text-[var(--ax-text2)] px-1"
                >
                  إلغاء
                </button>
              </div>

              {/* Hot Search Chips */}
              {!searchQuery && (
                <div className="py-2 space-y-2 shrink-0">
                  <div className="text-xs font-bold text-[var(--ax-text3)]">الأكثر بحثاً الآن</div>
                  <div className="flex flex-wrap gap-2">
                    {HOT_SEARCH_TERMS.map((item) => (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => setSearchQuery(item.symbol)}
                        className="px-3 py-1.5 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-bold inline-flex items-center gap-1 hover:border-[var(--ax-amber)]/40"
                      >
                        <Flame size={12} className="text-[#3B82F6] fill-[#3B82F6]" />
                        <span>{item.term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Results List */}
              <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/40 pb-[calc(24px+env(safe-area-inset-bottom))]">
                {searchResults.map((item, idx) => {
                  const bucket = item._mtype;
                  const isFav = (favorites[bucket] || []).includes(item.symbol);
                  const isUp = item.change >= 0;
                  return (
                    <div
                      key={`${bucket}_${item.symbol}_${idx}`}
                      onClick={() => {
                        setSearchOpen(false);
                        openTrade(item.symbol, bucket === "spot" ? "spot" : "futures");
                      }}
                      className="py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-[var(--ax-s1)]/70 px-1 rounded-xl"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteSymbol(bucket, item.symbol);
                          }}
                          className="p-1 shrink-0"
                          aria-label="إضافة للمفضلة"
                        >
                          <Star
                            size={16}
                            className={
                              isFav
                                ? "fill-[var(--ax-amber)] text-[var(--ax-amber)]"
                                : "text-[var(--ax-text3)]"
                            }
                          />
                        </button>
                        <CoinBadgeIcon symbol={item.symbol} image={item.image} size={30} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span dir="ltr" className="font-heading text-sm font-extrabold text-[var(--ax-text)]">
                              {bucket === "spot" ? `${item.symbol}/USDT` : item.displayPair || `${item.symbol}USDT`}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold text-[var(--ax-text3)]">
                              {bucket === "spot" ? "فوري" : bucket === "cfd" ? "CFD" : "دائم"}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ax-text3)] truncate">
                            {item.subLabel || item.name || item.symbol}
                          </div>
                        </div>
                      </div>

                      <div className="text-left shrink-0 mono" dir="ltr">
                        <div className="text-sm font-extrabold text-[var(--ax-text)]">
                          {fmtMexcPrice(item.price)}
                        </div>
                        <div
                          style={{
                            color: isUp ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                          }}
                          className="text-[11px] font-bold"
                        >
                          {isUp ? "+" : ""}
                          {item.change.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 2: MARKET OVERVIEW / HEATMAP (TOP-LEFT GRID ICON)                */}
      {/* ====================================================================== */}
      {overviewOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setOverviewOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)] max-h-[82vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-lg font-extrabold">نظرة عامة على السوق</h3>
                <button type="button" onClick={() => setOverviewOpen(false)} className="text-[var(--ax-text2)]">
                  <X size={18} />
                </button>
              </div>

              {/* Sentiment Distribution */}
              <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-[#16C784] inline-flex items-center gap-1">
                    <TrendingUp size={14} /> صاعد ({overviewStats.gainers})
                  </span>
                  <span className="text-[#F6465D] inline-flex items-center gap-1">
                    هابط ({overviewStats.losers}) <TrendingDown size={14} />
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--ax-bg)] overflow-hidden flex">
                  <span
                    className="h-full bg-[#16C784]"
                    style={{
                      width: `${Math.round(
                        (overviewStats.gainers / Math.max(1, overviewStats.gainers + overviewStats.losers)) * 100
                      )}%`,
                    }}
                  />
                  <span className="h-full bg-[#F6465D] flex-1" />
                </div>
              </div>

              {/* Top Gainers & Top Losers */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[var(--ax-s2)] p-3 space-y-2">
                  <div className="text-xs font-extrabold text-[#16C784]">الأكثر ارتفاعاً</div>
                  {overviewStats.topGainers.map((g) => (
                    <button
                      key={g.symbol}
                      type="button"
                      onClick={() => {
                        setOverviewOpen(false);
                        openTrade(g.symbol, "spot");
                      }}
                      className="w-full flex items-center justify-between text-xs py-1"
                    >
                      <span className="font-bold mono">{g.symbol}</span>
                      <span dir="ltr" className="mono font-extrabold text-[#16C784]">
                        +{g.change.toFixed(2)}%
                      </span>
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl bg-[var(--ax-s2)] p-3 space-y-2">
                  <div className="text-xs font-extrabold text-[#F6465D]">الأكثر انخفاضاً</div>
                  {overviewStats.topLosers.map((l) => (
                    <button
                      key={l.symbol}
                      type="button"
                      onClick={() => {
                        setOverviewOpen(false);
                        openTrade(l.symbol, "spot");
                      }}
                      className="w-full flex items-center justify-between text-xs py-1"
                    >
                      <span className="font-bold mono">{l.symbol}</span>
                      <span dir="ltr" className="mono font-extrabold text-[#F6465D]">
                        {l.change.toFixed(2)}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 3: AI MARKET INSIGHT SHEET                                       */}
      {/* ====================================================================== */}
      {aiSheetData && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setAiSheetData(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-heading text-base font-extrabold">
                  <Sparkles size={18} className="text-[var(--ax-amber)]" />
                  <span>تحليل AuraX AI الفوري</span>
                </div>
                <button type="button" onClick={() => setAiSheetData(null)} className="text-[var(--ax-text2)]">
                  <X size={18} />
                </button>
              </div>

              <div className="text-sm font-extrabold leading-snug">{aiSheetData.q}</div>

              <div className="rounded-2xl bg-[var(--ax-s2)] p-4 space-y-2.5 text-xs leading-relaxed text-[var(--ax-text2)]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--ax-text)]">الأصل: {aiSheetData.symbol}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] font-bold">
                    {aiSheetData.bias}
                  </span>
                </div>
                <p>{aiSheetData.summary}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const sym = aiSheetData.symbol;
                  const mkt = aiSheetData.market;
                  setAiSheetData(null);
                  openTrade(sym, mkt);
                }}
                className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-sm"
              >
                تداول {aiSheetData.symbol} الآن
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 4: FUTURES LOSS COVERAGE JOIN MODAL                              */}
      {/* ====================================================================== */}
      {lossCoverageOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setLossCoverageOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-lg font-extrabold">تغطية خسائر العقود الآجلة</h3>
                <button type="button" onClick={() => setLossCoverageOpen(false)} className="text-[var(--ax-text2)]">
                  <X size={18} />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[var(--ax-text2)]">
                انضم لحملة Futures Loss Coverage على منصة AuraX واحصل على قسيمة حماية تداول وتعويض رسوم على صفقات العقود الآجلة المؤهلة.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLossCoverageJoined(true);
                  try {
                    localStorage.setItem("aurax_loss_coverage_joined", "true");
                  } catch {
                    /* ignore */
                  }
                  toast.success("تم تسجيلك بنجاح في حملة Futures Loss Coverage!");
                  setLossCoverageOpen(false);
                }}
                className="w-full h-11 rounded-full btn-gold font-extrabold text-sm"
              >
                {lossCoverageJoined ? "أنت مسجّل بالفعل ✓" : "تأكيد الانضمام الآن"}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 5: SMART MONEY TOP 10 LIST                                       */}
      {/* ====================================================================== */}
      {smartMoneyOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSmartMoneyOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 text-[var(--ax-text)] max-h-[80vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-extrabold">أبرز 10 عملات تتابعها الأموال الذكية</h3>
                <button type="button" onClick={() => setSmartMoneyOpen(false)} className="text-[var(--ax-text2)]">
                  <X size={18} />
                </button>
              </div>
              <div className="divide-y divide-[var(--ax-border)]/40">
                {allSpotRows.slice(0, 10).map((row, idx) => (
                  <div
                    key={row.symbol}
                    onClick={() => {
                      setSmartMoneyOpen(false);
                      openTrade(row.symbol, "futures");
                    }}
                    className="py-2.5 flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 text-center mono text-xs font-extrabold text-[var(--ax-text3)]">
                        {idx + 1}
                      </span>
                      <CoinBadgeIcon symbol={row.symbol} image={row.image} size={28} />
                      <span className="font-heading text-sm font-extrabold">{row.symbol}</span>
                    </div>
                    <div className="flex items-center gap-3 mono text-xs" dir="ltr">
                      <span className="font-bold">{fmtMexcPrice(row.price)}</span>
                      <span
                        style={{
                          color: row.change >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)",
                        }}
                        className="font-extrabold min-w-[54px] text-right"
                      >
                        {row.change >= 0 ? "+" : ""}
                        {row.change.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 6: EXACT MEXC QUOTE CURRENCY BOTTOM SHEET (video_1.mp4 00:30/42) */}
      {/* ====================================================================== */}
      {quoteMenuOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1060] bg-black/75 flex items-end justify-center"
            onClick={() => setQuoteMenuOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              data-testid="markets-quote-bottom-sheet"
              className="w-full max-w-[580px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] max-h-[72vh] overflow-y-auto text-white"
            >
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3" />
              <div className="divide-y divide-white/[0.05]">
                {(cryptoSubTab === "spot" ? SPOT_QUOTES : FUTURES_QUOTES).map((q) => {
                  const active = (cryptoSubTab === "spot" ? spotQuote : futuresQuote) === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        if (cryptoSubTab === "spot") setSpotQuote(q);
                        else setFuturesQuote(q);
                        setQuoteMenuOpen(false);
                      }}
                      className="w-full py-4 flex items-center justify-between text-right hover:bg-white/[0.03] px-1 rounded-xl transition"
                    >
                      <span className="font-heading text-[15px] font-extrabold mono text-white">{q}</span>
                      {active && <Check size={18} className="text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 7: FIAT CURRENCY BOTTOM SHEET (video_1.mp4 00:56)                */}
      {/* ====================================================================== */}
      {fiatPickerOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1060] bg-black/75 flex items-end justify-center"
            onClick={() => setFiatPickerOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[580px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] max-h-[72vh] overflow-y-auto text-white"
            >
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3" />
              <div className="divide-y divide-white/[0.05]">
                {FIAT_CURRENCIES.map((cur) => {
                  const active = fiatCurrencyFilter === cur;
                  return (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => {
                        setFiatCurrencyFilter(cur);
                        setFiatPickerOpen(false);
                      }}
                      className="w-full py-4 flex items-center justify-between text-right hover:bg-white/[0.03] px-1 rounded-xl transition"
                    >
                      <span className="font-heading text-[15px] font-extrabold mono text-white">
                        {cur === "ALL" ? "الكل" : cur}
                      </span>
                      {active && <Check size={18} className="text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
