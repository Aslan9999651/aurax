import React, { createContext, useContext, useEffect, useState, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import api from "../lib/api";
import { useAuth } from "./AuthContext";

const CryptoContext = createContext(null);

/* ============================================================================
 * 1. MEXC EXACT GLOBAL CURRENCIES & CRYPTO ASSET UNITS (1000148674.mp4)
 * ============================================================================ */
export const MEXC_CRYPTO_UNITS = ["BTC", "ETH", "MX", "USDC", "USDT"];

export const MEXC_FIAT_CURRENCIES = [
  { code: "USD", symbol: "$", label: "USD $", prefix: true },
  { code: "SAR", symbol: "ر.س", label: "SAR ر.س", prefix: false },
  { code: "AED", symbol: "د.إ", label: "AED د.إ", prefix: false },
  { code: "EUR", symbol: "€", label: "EUR €", prefix: true },
  { code: "GBP", symbol: "£", label: "GBP £", prefix: true },
  { code: "JPY", symbol: "¥", label: "JPY ¥", prefix: true },
  { code: "VND", symbol: "₫", label: "VND ₫", prefix: true },
  { code: "TRY", symbol: "₺", label: "TRY ₺", prefix: true },
  { code: "HKD", symbol: "HK$", label: "HK$ HKD", prefix: true },
  { code: "IDR", symbol: "Rp", label: "Rp IDR", prefix: true },
  { code: "INR", symbol: "₹", label: "INR ₹", prefix: true },
  { code: "PHP", symbol: "₱", label: "PHP ₱", prefix: true },
  { code: "BRL", symbol: "R$", label: "R$ BRL", prefix: true },
  { code: "CNY", symbol: "¥", label: "CNY ¥", prefix: true },
  { code: "MYR", symbol: "RM", label: "RM MYR", prefix: true },
  { code: "TWD", symbol: "NT$", label: "NT$ TWD", prefix: true },
  { code: "AUD", symbol: "A$", label: "A$ AUD", prefix: true },
  { code: "CHF", symbol: "Fr", label: "Fr CHF", prefix: true },
  { code: "EGP", symbol: "EGP", label: "EGP EGP", prefix: false },
  { code: "NGN", symbol: "NGN", label: "NGN NGN", prefix: false },
  { code: "THB", symbol: "฿", label: "THB ฿", prefix: true },
];

const DEFAULT_FX_RATES = {
  USD: 1.0,
  USDT: 1.0,
  USDC: 1.0,
  SAR: 3.75,
  AED: 3.6725,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154.5,
  VND: 25450.0,
  TRY: 35.4,
  HKD: 7.78,
  IDR: 16200.0,
  INR: 85.8,
  PHP: 58.2,
  BRL: 6.05,
  CNY: 7.28,
  MYR: 4.46,
  TWD: 32.7,
  AUD: 1.58,
  CHF: 0.9,
  EGP: 50.6,
  NGN: 1540.0,
  THB: 34.4,
};

const DISPLAY_CUR_STORAGE_KEY = "aurax_mexc_display_currency_v1";
const ASSET_UNIT_STORAGE_KEY = "aurax_mexc_asset_unit_v1";
const LOCKED_ICONS_STORAGE_KEY = "aurax_locked_coin_icons_v2";

export const getFiatMeta = (code) => {
  const up = String(code || "USD").trim().toUpperCase();
  return MEXC_FIAT_CURRENCIES.find((c) => c.code === up) || MEXC_FIAT_CURRENCIES[0];
};

/* ============================================================================
 * 2. INSTANT, STABLE, PERMANENT ORIGINAL COIN ICON ENGINE
 * ============================================================================ */
export const OFFICIAL_COIN_LOGOS = {
  BTC: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
  ETH: "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
  USDT: "https://assets.coingecko.com/coins/images/325/small/Tether.png",
  USDC: "https://assets.coingecko.com/coins/images/6319/small/USD_Coin_icon.png",
  BNB: "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
  SOL: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
  XRP: "https://assets.coingecko.com/coins/images/44/small/xrp-symbol-white-128.png",
  DOGE: "https://assets.coingecko.com/coins/images/5/small/dogecoin.png",
  ADA: "https://assets.coingecko.com/coins/images/975/small/cardano.png",
  TRX: "https://assets.coingecko.com/coins/images/1094/small/tron-logo.png",
  AVAX: "https://assets.coingecko.com/coins/images/12559/small/Avalanche_Circle_RedWhite_Trans.png",
  LINK: "https://assets.coingecko.com/coins/images/877/small/chainlink-new-logo.png",
  DOT: "https://assets.coingecko.com/coins/images/12171/small/polkadot.png",
  MATIC: "https://assets.coingecko.com/coins/images/4713/small/polygon.png",
  POL: "https://assets.coingecko.com/coins/images/4713/small/polygon.png",
  SHIB: "https://assets.coingecko.com/coins/images/11939/small/shiba.png",
  LTC: "https://assets.coingecko.com/coins/images/2/small/litecoin.png",
  UNI: "https://assets.coingecko.com/coins/images/12504/small/uniswap-logo.png",
  PEPE: "https://assets.coingecko.com/coins/images/29850/small/pepe-token.jpeg",
  APT: "https://assets.coingecko.com/coins/images/26455/small/aptos_round.png",
  NEAR: "https://assets.coingecko.com/coins/images/10365/small/near.jpg",
  TON: "https://assets.coingecko.com/coins/images/17980/small/ton_symbol.png",
  SUI: "https://assets.coingecko.com/coins/images/26375/small/sui-ocean-square.png",
  ARB: "https://assets.coingecko.com/coins/images/16547/small/photo_2023-03-29_21.47.00.jpeg",
  OP: "https://assets.coingecko.com/coins/images/25244/small/Optimism.png",
  ZEC: "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png",
  KAS: "https://assets.coingecko.com/coins/images/25751/small/kaspa-icon-exchanges.png",
  INJ: "https://assets.coingecko.com/coins/images/12882/small/Secondary_Symbol.png",
  XAUT: "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png",
  GOLD: "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png",
  PAXG: "https://assets.coingecko.com/coins/images/9519/small/paxg.png",
  STRK: "https://assets.coingecko.com/coins/images/26433/small/starknet.png",
  TRB: "https://assets.coingecko.com/coins/images/9644/small/Blk_icon_current.png",
  FET: "https://assets.coingecko.com/coins/images/5681/small/Fetch.jpg",
  RENDER: "https://assets.coingecko.com/coins/images/11636/small/rndr.png",
  RNDR: "https://assets.coingecko.com/coins/images/11636/small/rndr.png",
  TAO: "https://assets.coingecko.com/coins/images/28452/small/ARUsPeNQ_400x400.jpeg",
  WLD: "https://assets.coingecko.com/coins/images/31069/small/worldcoin.jpeg",
  AAVE: "https://assets.coingecko.com/coins/images/12645/small/aave-token-round.png",
  ATOM: "https://assets.coingecko.com/coins/images/1481/small/cosmos_hub.png",
  FIL: "https://assets.coingecko.com/coins/images/12817/small/filecoin.png",
  HBAR: "https://assets.coingecko.com/coins/images/3688/small/hbar.png",
  ETC: "https://assets.coingecko.com/coins/images/453/small/ethereum-classic-logo.png",
  BCH: "https://assets.coingecko.com/coins/images/780/small/bitcoin-cash-circle.png",
  XLM: "https://assets.coingecko.com/coins/images/100/small/Stellar_symbol_black_RGB.png",
  XMR: "https://assets.coingecko.com/coins/images/69/small/monero_logo.png",
  ICP: "https://assets.coingecko.com/coins/images/14495/small/Internet_Computer_logo.png",
  VET: "https://assets.coingecko.com/coins/images/1167/small/VET_Token_Icon.png",
  ALGO: "https://assets.coingecko.com/coins/images/4380/small/download.png",
  LDO: "https://assets.coingecko.com/coins/images/13573/small/Lido_DAO.png",
  MKR: "https://assets.coingecko.com/coins/images/1364/small/Mark_Maker.png",
  CRV: "https://assets.coingecko.com/coins/images/12124/small/Curve.png",
  SNX: "https://assets.coingecko.com/coins/images/3406/small/SNX.png",
  FLOKI: "https://assets.coingecko.com/coins/images/16746/small/PNG_image.png",
  BONK: "https://assets.coingecko.com/coins/images/28600/small/bonk.jpg",
  WIF: "https://assets.coingecko.com/coins/images/33566/small/dogwifhat.jpg",
  ENA: "https://assets.coingecko.com/coins/images/36530/small/ethena.png",
  ONDO: "https://assets.coingecko.com/coins/images/26580/small/ONDO.png",
  SEI: "https://assets.coingecko.com/coins/images/28205/small/Sei_Logo_-_Transparent.png",
  TIA: "https://assets.coingecko.com/coins/images/31967/small/tia.jpg",
  JUP: "https://assets.coingecko.com/coins/images/34188/small/jup.png",
  PYTH: "https://assets.coingecko.com/coins/images/31924/small/pyth.png",
  STX: "https://assets.coingecko.com/coins/images/2069/small/Stacks_logo_full.png",
  ORDI: "https://assets.coingecko.com/coins/images/30162/small/ordi.png",
  LUNA: "https://assets.coingecko.com/coins/images/25767/small/01_Luna_color.png",
  MX: "https://assets.coingecko.com/coins/images/8545/small/MEXC_Global_logo.png",
  TRUMP: "https://assets.coingecko.com/coins/images/53746/small/trump.png",
  PI: "https://assets.coingecko.com/coins/images/54342/small/pi_network.jpg",
};

const COIN_BADGE_COLORS = {
  BTC: "#F7931A",
  ETH: "#627EEA",
  USDT: "#26A17B",
  USDC: "#2775CA",
  BNB: "#F3BA2F",
  SOL: "#14F195",
  XRP: "#38BDF8",
  DOGE: "#C2A633",
  ADA: "#2563EB",
  TRX: "#EF4444",
  AVAX: "#E84142",
  LINK: "#2A5ADA",
  DOT: "#E6007A",
  SHIB: "#F97316",
  LTC: "#345D9D",
  UNI: "#FF007A",
  PEPE: "#4CAF50",
  ZEC: "#181C26",
  KAS: "#49EACB",
  MX: "#1D4ED8",
  GOLD: "#EAB308",
  XAUT: "#EAB308",
  SILVER: "#94A3B8",
};

const cleanSymKey = (sym) =>
  String(sym || "")
    .trim()
    .toUpperCase()
    .replace(/\(.*\)/g, "")
    .replace(/\/USDT$/, "")
    .replace(/USDT$/, "")
    .trim();

const BACKEND_ORIGIN = String(
  process.env.REACT_APP_BACKEND_URL ||
    process.env.REACT_APP_API_URL ||
    (typeof window !== "undefined" ? window.location.origin : "")
).replace(/\/$/, "");

export const getCoinIconUrl = (sym) => {
  const clean = cleanSymKey(sym).replace(/[^A-Z0-9]/g, "");
  if (!clean) return "";
  return `${BACKEND_ORIGIN}/api/mexc/icon/${encodeURIComponent(clean)}`;
};

// Global in-memory + persisted permanent logo caches (prevents flickering & makes icons 0ms instant!)
const LOCKED_ICON_CACHE = new Map();
const MEXC_ICON_REGISTRY = new Map();
const FAILED_ICON_URLS = new Set();
let _persistIconsTimer = null;

try {
  if (typeof window !== "undefined") {
    const rawSaved = JSON.parse(localStorage.getItem(LOCKED_ICONS_STORAGE_KEY) || "{}");
    if (rawSaved && typeof rawSaved === "object") {
      Object.entries(rawSaved).forEach(([k, v]) => {
        if (k && typeof v === "string" && v.startsWith("http")) {
          LOCKED_ICON_CACHE.set(k.toUpperCase(), v);
        }
      });
    }
  }
} catch {
  /* ignore */
}

function _schedulePersistLockedIcons() {
  if (typeof window === "undefined") return;
  if (_persistIconsTimer) return;
  _persistIconsTimer = window.setTimeout(() => {
    _persistIconsTimer = null;
    try {
      const obj = {};
      let count = 0;
      for (const [k, v] of LOCKED_ICON_CACHE.entries()) {
        obj[k] = v;
        count += 1;
        if (count >= 400) break;
      }
      localStorage.setItem(LOCKED_ICONS_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      /* ignore quota */
    }
  }, 1500);
}

export function registerMexcCoinIcon(sym, url) {
  const clean = cleanSymKey(sym);
  if (!clean || !url || typeof url !== "string") return;
  const trimmed = url.trim();
  if (!trimmed.startsWith("http")) return;
  // Ignore broken Binance generic guesses so real MEXC / CoinGecko icons always win
  if (trimmed.includes("bin.bnbstatic.com/static/assets/logos/")) return;
  if (!MEXC_ICON_REGISTRY.has(clean) || trimmed.includes("public.mocortech.com/")) {
    MEXC_ICON_REGISTRY.set(clean, trimmed);
  }
}

export function lockResolvedCoinIcon(sym, url) {
  const clean = cleanSymKey(sym);
  if (!clean || !url) return;
  if (!LOCKED_ICON_CACHE.has(clean)) {
    LOCKED_ICON_CACHE.set(clean, url);
    _schedulePersistLockedIcons();
  }
}

export function buildStableIconCandidates(symbol, preferredUrl = "") {
  const clean = cleanSymKey(symbol);
  if (!clean) return [];
  const low = clean.toLowerCase();
  const out = [];
  const push = (u) => {
    if (!u || typeof u !== "string") return;
    const t = u.trim();
    if (!t || FAILED_ICON_URLS.has(t) || out.includes(t)) return;
    out.push(t);
  };

  // 1. Permanently locked verified icon (0ms instant, never changes!)
  const locked = LOCKED_ICON_CACHE.get(clean);
  if (locked) push(locked);

  // 2. Official static fast logo for top coins (0ms instant on first paint!)
  if (OFFICIAL_COIN_LOGOS[clean]) push(OFFICIAL_COIN_LOGOS[clean]);

  // 3. Official MEXC CDN logo (public.mocortech.com/...) from live catalog
  const regUrl = MEXC_ICON_REGISTRY.get(clean);
  if (regUrl) push(regUrl);

  // 4. Explicit prop image (skip generic bin.bnbstatic guesses if better sources exist)
  if (preferredUrl && !preferredUrl.includes("bin.bnbstatic.com/static/assets/logos/")) {
    push(preferredUrl);
  }

  // 5. Fast backend cached proxy (/api/mexc/icon/SYM — serves real MEXC icons cached 24h)
  const proxy = getCoinIconUrl(clean);
  if (proxy) push(proxy);

  // 6. Fast public crypto icon CDN mirror
  push(`https://assets.coincap.io/assets/icons/${low}@2x.png`);

  return out;
}

export const StableCoinIcon = React.memo(function StableCoinIcon({
  symbol,
  image = "",
  size = 34,
  className = "",
}) {
  const clean = cleanSymKey(symbol) || "A";
  const lockedInitial = LOCKED_ICON_CACHE.get(clean) || "";
  const [lockedSrc, setLockedSrc] = useState(lockedInitial);
  const [attemptIdx, setAttemptIdx] = useState(0);

  const candidates = useMemo(
    () => (lockedSrc ? [lockedSrc] : buildStableIconCandidates(clean, image)),
    [clean, image, lockedSrc]
  );

  // Only reset attemptIdx if the symbol itself changed (NEVER reset on live price re-renders!)
  const prevSymRef = useRef(clean);
  useEffect(() => {
    if (prevSymRef.current !== clean) {
      prevSymRef.current = clean;
      setLockedSrc(LOCKED_ICON_CACHE.get(clean) || "");
      setAttemptIdx(0);
    }
  }, [clean]);

  const activeSrc = lockedSrc || candidates[attemptIdx] || "";
  const bg = COIN_BADGE_COLORS[clean] || "#2563EB";
  const short = clean.slice(0, 2);

  if (activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={clean}
        decoding="async"
        onLoad={() => {
          if (!lockedSrc) {
            lockResolvedCoinIcon(clean, activeSrc);
            setLockedSrc(activeSrc);
          }
        }}
        onError={() => {
          FAILED_ICON_URLS.add(activeSrc);
          if (lockedSrc) {
            LOCKED_ICON_CACHE.delete(clean);
            setLockedSrc("");
            setAttemptIdx(0);
          } else {
            setAttemptIdx((i) => i + 1);
          }
        }}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 bg-white/5 border border-[var(--ax-border)] ${className}`}
      />
    );
  }

  return (
    <span
      style={{ width: size, height: size, backgroundColor: bg }}
      className={`rounded-full shrink-0 flex items-center justify-center text-white font-heading font-black text-[11px] border border-white/15 shadow-sm ${className}`}
    >
      {short}
    </span>
  );
});

/* ============================================================================
 * 3. FORMATTING HELPERS
 * ============================================================================ */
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
  { id: "bitcoin", symbol: "btc", name: "Bitcoin", current_price: 67250.0, price: 67250.0, live_price: 67250.0, price_change_percentage_24h: 1.85, high_24h: 68100, low_24h: 66200, total_volume: 28000000000, image: OFFICIAL_COIN_LOGOS.BTC },
  { id: "ethereum", symbol: "eth", name: "Ethereum", current_price: 3480.0, price: 3480.0, live_price: 3480.0, price_change_percentage_24h: 2.4, high_24h: 3550, low_24h: 3390, total_volume: 15000000000, image: OFFICIAL_COIN_LOGOS.ETH },
  { id: "tether", symbol: "usdt", name: "Tether", current_price: 1.0, price: 1.0, live_price: 1.0, price_change_percentage_24h: 0.01, high_24h: 1.001, low_24h: 0.999, total_volume: 45000000000, image: OFFICIAL_COIN_LOGOS.USDT },
  { id: "binancecoin", symbol: "bnb", name: "BNB", current_price: 605.0, price: 605.0, live_price: 605.0, price_change_percentage_24h: -0.75, high_24h: 615, low_24h: 598, total_volume: 1800000000, image: OFFICIAL_COIN_LOGOS.BNB },
  { id: "solana", symbol: "sol", name: "Solana", current_price: 168.5, price: 168.5, live_price: 168.5, price_change_percentage_24h: 4.2, high_24h: 172, low_24h: 160, total_volume: 3200000000, image: OFFICIAL_COIN_LOGOS.SOL },
  { id: "ripple", symbol: "xrp", name: "XRP", current_price: 0.612, price: 0.612, live_price: 0.612, price_change_percentage_24h: 1.1, high_24h: 0.62, low_24h: 0.6, total_volume: 1100000000, image: OFFICIAL_COIN_LOGOS.XRP },
  { id: "usd-coin", symbol: "usdc", name: "USD Coin", current_price: 1.0, price: 1.0, live_price: 1.0, price_change_percentage_24h: 0.0, high_24h: 1.001, low_24h: 0.999, total_volume: 5000000000, image: OFFICIAL_COIN_LOGOS.USDC },
  { id: "dogecoin", symbol: "doge", name: "Dogecoin", current_price: 0.158, price: 0.158, live_price: 0.158, price_change_percentage_24h: 5.6, high_24h: 0.164, low_24h: 0.149, total_volume: 1400000000, image: OFFICIAL_COIN_LOGOS.DOGE },
  { id: "cardano", symbol: "ada", name: "Cardano", current_price: 0.452, price: 0.452, live_price: 0.452, price_change_percentage_24h: -1.3, high_24h: 0.46, low_24h: 0.445, total_volume: 420000000, image: OFFICIAL_COIN_LOGOS.ADA },
  { id: "tron", symbol: "trx", name: "TRON", current_price: 0.128, price: 0.128, live_price: 0.128, price_change_percentage_24h: 0.9, high_24h: 0.13, low_24h: 0.126, total_volume: 320000000, image: OFFICIAL_COIN_LOGOS.TRX },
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

/* ============================================================================
 * 4. EXACT MEXC 2-TAB CURRENCY / CRYPTO BOTTOM SHEET (1000148674.mp4)
 * ============================================================================ */
export function MexcCurrencySheet({
  open,
  onClose,
  initialTab = "fiat", // "crypto" | "fiat"
  mode = "both", // "both" | "crypto" | "fiat"
  syncAssetUnitOnFiat = true,
}) {
  const {
    displayCurrency,
    assetUnit,
    selectGlobalUnit,
  } = useCrypto();
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    if (open) {
      if (mode === "crypto") setTab("crypto");
      else if (mode === "fiat") setTab("fiat");
      else setTab(initialTab || "fiat");
    }
  }, [open, initialTab, mode]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1150] bg-black/75 flex items-end justify-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
        data-testid="mexc-currency-sheet"
        className="w-full max-w-[580px] rounded-t-3xl bg-[#11151E] border-t border-white/10 pt-3 pb-[calc(22px+env(safe-area-inset-bottom))] text-white flex flex-col max-h-[76vh]"
      >
        <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 shrink-0" />

        {/* Exact MEXC 2-Tab Header: الكريبتو | العملة */}
        <div className="px-5 flex items-center gap-6 border-b border-white/[0.08] shrink-0">
          {(mode === "both" || mode === "crypto") && (
            <button
              type="button"
              onClick={() => setTab("crypto")}
              data-testid="currency-sheet-tab-crypto"
              className={`relative pb-3 text-[15px] font-heading font-extrabold transition ${
                tab === "crypto" ? "text-white" : "text-[#7F889B]"
              }`}
            >
              <span>الكريبتو</span>
              {tab === "crypto" && (
                <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-white" />
              )}
            </button>
          )}

          {(mode === "both" || mode === "fiat") && (
            <button
              type="button"
              onClick={() => setTab("fiat")}
              data-testid="currency-sheet-tab-fiat"
              className={`relative pb-3 text-[15px] font-heading font-extrabold transition ${
                tab === "fiat" ? "text-white" : "text-[#7F889B]"
              }`}
            >
              <span>العملة</span>
              {tab === "fiat" && (
                <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-white" />
              )}
            </button>
          )}
        </div>

        {/* Scrollable Currency List */}
        <div className="flex-1 overflow-y-auto px-5 divide-y divide-white/[0.04]">
          {tab === "crypto"
            ? MEXC_CRYPTO_UNITS.map((code) => {
                const isSelected = assetUnit === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      selectGlobalUnit(code, "crypto");
                      onClose();
                    }}
                    data-testid={`currency-opt-${code}`}
                    className="w-full py-4 flex items-center justify-between text-right hover:bg-white/[0.03] px-1 rounded-xl transition"
                  >
                    <span dir="ltr" className="font-heading text-[15px] font-extrabold mono text-white">
                      {code}
                    </span>
                    {isSelected && <Check size={18} className="text-white" />}
                  </button>
                );
              })
            : MEXC_FIAT_CURRENCIES.map((cur) => {
                const isSelected =
                  (mode === "both" && syncAssetUnitOnFiat
                    ? assetUnit === cur.code || (displayCurrency === cur.code && !MEXC_CRYPTO_UNITS.includes(assetUnit))
                    : displayCurrency === cur.code);
                return (
                  <button
                    key={cur.code}
                    type="button"
                    onClick={() => {
                      selectGlobalUnit(cur.code, "fiat", syncAssetUnitOnFiat);
                      onClose();
                    }}
                    data-testid={`currency-opt-${cur.code}`}
                    className="w-full py-4 flex items-center justify-between text-right hover:bg-white/[0.03] px-1 rounded-xl transition"
                  >
                    <span dir="ltr" className="font-heading text-[15px] font-extrabold mono text-white">
                      {cur.label}
                    </span>
                    {isSelected && <Check size={18} className="text-white" />}
                  </button>
                );
              })}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ============================================================================
 * 5. CRYPTO PROVIDER
 * ============================================================================ */
export function CryptoProvider({ children }) {
  const { user } = useAuth();
  const [markets, setMarkets] = useState(INITIAL_MARKETS);
  const [mexcSpot, setMexcSpot] = useState([]);
  const [mexcFutures, setMexcFutures] = useState([]);
  const [mexcNewListings, setMexcNewListings] = useState([]);
  const [marketOverrides, setMarketOverrides] = useState({});
  const [loading, setLoading] = useState(true);
  const [serverSarRate, setServerSarRate] = useState(3.75);
  const [fxRates, setFxRates] = useState(DEFAULT_FX_RATES);

  const [displayCurrency, setDisplayCurrencyState] = useState(() => {
    try {
      const saved = String(localStorage.getItem(DISPLAY_CUR_STORAGE_KEY) || "").trim().toUpperCase();
      if (saved && MEXC_FIAT_CURRENCIES.some((c) => c.code === saved)) return saved;
    } catch {
      /* ignore */
    }
    return "USD";
  });

  const [assetUnit, setAssetUnitState] = useState(() => {
    try {
      const saved = String(localStorage.getItem(ASSET_UNIT_STORAGE_KEY) || "").trim().toUpperCase();
      if (
        saved &&
        (MEXC_CRYPTO_UNITS.includes(saved) || MEXC_FIAT_CURRENCIES.some((c) => c.code === saved))
      ) {
        return saved;
      }
    } catch {
      /* ignore */
    }
    return "USDT";
  });

  const wsRef = useRef(null);
  const backendWsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const backendReconnectTimer = useRef(null);
  const tickerBuffer = useRef({});
  const rafId = useRef(null);
  const hasRealFeedRef = useRef(false);
  const overridesRef = useRef({});

  // Preload top 25 official coin logos immediately on boot so they appear in 0ms!
  useEffect(() => {
    if (typeof window === "undefined") return;
    const topSyms = Object.keys(OFFICIAL_COIN_LOGOS).slice(0, 28);
    topSyms.forEach((sym) => {
      const url = OFFICIAL_COIN_LOGOS[sym];
      if (!url || LOCKED_ICON_CACHE.has(sym)) return;
      const img = new window.Image();
      img.onload = () => lockResolvedCoinIcon(sym, url);
      img.src = url;
    });
  }, []);

  // Fetch live global FX rates from backend (/api/mexc/fx-rates)
  const fetchFxRates = useCallback(async () => {
    try {
      const { data } = await api.get("/mexc/fx-rates");
      if (data?.rates && typeof data.rates === "object") {
        setFxRates((prev) => ({ ...prev, ...data.rates, USD: 1.0, USDT: 1.0, USDC: 1.0 }));
      }
    } catch {
      /* keep accurate fallback FX rates */
    }
  }, []);

  const setDisplayCurrency = useCallback((code) => {
    const up = String(code || "USD").trim().toUpperCase();
    if (!MEXC_FIAT_CURRENCIES.some((c) => c.code === up)) return;
    setDisplayCurrencyState(up);
    try {
      localStorage.setItem(DISPLAY_CUR_STORAGE_KEY, up);
    } catch {
      /* ignore */
    }
  }, []);

  const setAssetUnit = useCallback((unit) => {
    const up = String(unit || "USDT").trim().toUpperCase();
    if (!MEXC_CRYPTO_UNITS.includes(up) && !MEXC_FIAT_CURRENCIES.some((c) => c.code === up)) return;
    setAssetUnitState(up);
    try {
      localStorage.setItem(ASSET_UNIT_STORAGE_KEY, up);
    } catch {
      /* ignore */
    }
  }, []);

  const selectGlobalUnit = useCallback(
    (code, kind = "fiat", alsoSetAssetUnit = true) => {
      const up = String(code || "").trim().toUpperCase();
      if (!up) return;
      if (kind === "crypto" || MEXC_CRYPTO_UNITS.includes(up)) {
        setAssetUnit(up);
      } else {
        setDisplayCurrency(up);
        if (alsoSetAssetUnit) {
          setAssetUnit(up);
        }
      }
    },
    [setAssetUnit, setDisplayCurrency]
  );

  const preferredCurrency = useMemo(
    () => (user?.preferred_currency || "USDT").toUpperCase(),
    [user?.preferred_currency]
  );

  const sarRate = useMemo(() => {
    const rate = Number(user?.sar_rate || fxRates?.SAR || serverSarRate || 3.75);
    return Number.isFinite(rate) && rate > 0 ? rate : 3.75;
  }, [user?.sar_rate, fxRates?.SAR, serverSarRate]);

  const isSar = preferredCurrency === "SAR";

  // Active global fiat currency (respects user's MEXC sheet choice across the entire platform!)
  const activeFiatCode = useMemo(() => {
    if (displayCurrency && displayCurrency !== "USD") return displayCurrency;
    if (isSar) return "SAR";
    return displayCurrency || "USD";
  }, [displayCurrency, isSar]);

  const currencyMeta = useMemo(() => {
    const meta = getFiatMeta(activeFiatCode);
    const rate =
      meta.code === "SAR"
        ? sarRate
        : Number(fxRates?.[meta.code] || DEFAULT_FX_RATES[meta.code] || 1);
    return { ...meta, rate: Number.isFinite(rate) && rate > 0 ? rate : 1 };
  }, [activeFiatCode, fxRates, sarRate]);

  // Live prices for crypto asset units (BTC, ETH, MX)
  const cryptoUnitUsdPrices = useMemo(() => {
    const map = { USDT: 1, USDC: 1, BTC: 67250, ETH: 3480, MX: 2.8 };
    for (let i = 0; i < markets.length; i += 1) {
      const s = cleanSymKey(markets[i]?.symbol);
      if (s === "BTC" || s === "ETH" || s === "MX") {
        const p = extractPrice(markets[i], 0);
        if (p > 0) map[s] = p;
      }
    }
    return map;
  }, [markets]);

  const convertFiat = useCallback(
    (usdAmount, codeOverride = null) => {
      const n = Number(usdAmount);
      if (!Number.isFinite(n)) return 0;
      const targetCode = codeOverride ? String(codeOverride).toUpperCase() : currencyMeta.code;
      const r =
        targetCode === "SAR"
          ? sarRate
          : Number(fxRates?.[targetCode] || DEFAULT_FX_RATES[targetCode] || 1);
      return n * (Number.isFinite(r) && r > 0 ? r : 1);
    },
    [currencyMeta.code, fxRates, sarRate]
  );

  const fmtFiat = useCallback(
    (usdAmount, opts = {}) => {
      const targetCode = opts.code ? String(opts.code).toUpperCase() : currencyMeta.code;
      const meta = getFiatMeta(targetCode);
      const val = convertFiat(usdAmount, targetCode);
      const abs = Math.abs(val);
      const sign = val < 0 ? "-" : "";
      let formatted;
      if (abs === 0) {
        formatted = opts.compactZero ? "0" : "0.00";
      } else if (abs >= 1000) {
        const maxDec = targetCode === "VND" || targetCode === "IDR" || targetCode === "JPY" ? 0 : 2;
        formatted = abs.toLocaleString("en-US", {
          minimumFractionDigits: maxDec,
          maximumFractionDigits: maxDec,
        });
      } else if (abs >= 1) {
        formatted = abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      } else if (abs >= 0.01) {
        formatted = abs.toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00");
      } else {
        formatted = abs.toFixed(6).replace(/0+$/, "");
      }
      if (opts.noSymbol) return `${sign}${formatted}`;
      if (opts.useCodeSuffix) return `${sign}${formatted} ${meta.code}`;
      if (meta.prefix) return `${sign}${meta.symbol}${formatted}`;
      return `${sign}${formatted} ${meta.symbol}`;
    },
    [currencyMeta.code, convertFiat]
  );

  const fmtSignedFiat = useCallback(
    (usdAmount, opts = {}) => {
      const n = Number(usdAmount || 0);
      if (!Number.isFinite(n) || Math.abs(n) < 1e-8) {
        return fmtFiat(0, opts);
      }
      const prefixSign = n > 0 ? "+" : "-";
      return `${prefixSign}${fmtFiat(Math.abs(n), opts)}`;
    },
    [fmtFiat]
  );

  const convertAssetUnit = useCallback(
    (usdAmount, unitOverride = null) => {
      const n = Number(usdAmount);
      if (!Number.isFinite(n)) return 0;
      const u = String(unitOverride || assetUnit || "USDT").toUpperCase();
      if (MEXC_CRYPTO_UNITS.includes(u)) {
        const px = Number(cryptoUnitUsdPrices[u] || 1);
        return px > 0 ? n / px : n;
      }
      return convertFiat(n, u);
    },
    [assetUnit, cryptoUnitUsdPrices, convertFiat]
  );

  const fmtAssetUnit = useCallback(
    (usdAmount, unitOverride = null) => {
      const u = String(unitOverride || assetUnit || "USDT").toUpperCase();
      const val = convertAssetUnit(usdAmount, u);
      if (!Number.isFinite(val) || Math.abs(val) < 1e-10) return "0";
      if (u === "BTC" || u === "ETH") {
        return val >= 1
          ? val.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 })
          : val.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
      }
      if (u === "MX") {
        return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
      }
      const maxDec = u === "VND" || u === "IDR" || u === "JPY" ? 0 : 2;
      return val.toLocaleString("en-US", { minimumFractionDigits: maxDec, maximumFractionDigits: maxDec });
    },
    [assetUnit, convertAssetUnit]
  );

  const convertVal = useCallback(
    (usdtAmount) => convertUsdtAmount(usdtAmount, preferredCurrency, sarRate),
    [preferredCurrency, sarRate]
  );

  const fmtVal = useCallback(
    (usdtAmount) => {
      if (activeFiatCode !== "USD") {
        return fmtFiat(usdtAmount);
      }
      return formatMoney(usdtAmount, preferredCurrency, sarRate);
    },
    [activeFiatCode, fmtFiat, preferredCurrency, sarRate]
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

      try {
        window.dispatchEvent(new CustomEvent("aurax-override-tick", { detail: safeMap }));
      } catch {
        /* ignore */
      }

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
          const mergedMap = new Map(prev.map((c) => [(c.symbol || "").toUpperCase(), c]));
          listPayload.forEach((item) => {
            const sym = (item.symbol || "").toUpperCase();
            if (!sym) return;
            if (item.image) registerMexcCoinIcon(sym, item.image);
            const existing = mergedMap.get(sym);
            const ov = overridesRef.current?.[sym];
            const keepLive = !ov && existing && existing._liveTs && Date.now() - existing._liveTs < 2500;
            const resolved = keepLive
              ? extractPrice(existing, extractPrice(item, 0))
              : extractPrice(item, extractPrice(existing, 0));
            const stableImg =
              LOCKED_ICON_CACHE.get(sym) ||
              OFFICIAL_COIN_LOGOS[sym] ||
              MEXC_ICON_REGISTRY.get(sym) ||
              item.image ||
              existing?.image ||
              getCoinIconUrl(sym);
            mergedMap.set(sym, {
              ...existing,
              ...item,
              image: stableImg,
              _rawPrice: ov?.real_price > 0 ? Number(ov.real_price) : (existing?._rawPrice || resolved),
              current_price: resolved,
              price: resolved,
              live_price: resolved,
              price_change_percentage_24h: keepLive
                ? existing.price_change_percentage_24h
                : (item.price_change_percentage_24h ?? existing?.price_change_percentage_24h ?? 0),
              override_active: Boolean(ov?.active),
              _liveTs: existing?._liveTs || 0,
            });
          });
          return Array.from(mergedMap.values());
        });
      }
    } catch {
      // Keep current live state
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMexcAllMarkets = useCallback(async () => {
    try {
      const { data } = await api.get("/mexc/all-markets");
      if (!data || typeof data !== "object") return;
      const ts = Date.now();

      const rawSpot = Array.isArray(data.spot) ? data.spot : [];
      const rawFut = Array.isArray(data.futures) ? data.futures : [];

      const normSpot = rawSpot
        .map((x) => {
          const sym = cleanSymKey(x.s);
          const p = Number(x.p || 0);
          if (!sym || p <= 0) return null;
          if (x.i) registerMexcCoinIcon(sym, x.i);
          const stableImg =
            LOCKED_ICON_CACHE.get(sym) ||
            OFFICIAL_COIN_LOGOS[sym] ||
            MEXC_ICON_REGISTRY.get(sym) ||
            x.i ||
            getCoinIconUrl(sym);
          return {
            id: sym.toLowerCase(),
            symbol: sym,
            name: x.n || sym,
            current_price: p,
            price: p,
            live_price: p,
            price_change_percentage_24h: Number(x.c || 0),
            total_volume: Number(x.v || 0),
            high_24h: Number(x.h || p),
            low_24h: Number(x.l || p),
            image: stableImg,
            openTime: Number(x.ot || 0),
            hot: Boolean(x.hot),
            zeroFee: Boolean(x.zf),
            zone: x.zn || "",
            isNew: Boolean(x.is_new),
            override_active: Boolean(x.ov),
            source: "mexc",
          };
        })
        .filter(Boolean);

      const normFut = rawFut
        .map((x) => {
          const sym = cleanSymKey(x.s);
          const p = Number(x.p || 0);
          if (!sym || p <= 0) return null;
          if (x.i) registerMexcCoinIcon(sym, x.i);
          const stableImg =
            LOCKED_ICON_CACHE.get(sym) ||
            OFFICIAL_COIN_LOGOS[sym] ||
            MEXC_ICON_REGISTRY.get(sym) ||
            x.i ||
            getCoinIconUrl(sym);
          return {
            id: sym.toLowerCase(),
            symbol: sym,
            displayPair: `${sym}USDT`,
            name: x.n || sym,
            current_price: p,
            price: p,
            live_price: p,
            price_change_percentage_24h: Number(x.c || 0),
            total_volume: Number(x.v || 0),
            high_24h: Number(x.h || p),
            low_24h: Number(x.l || p),
            image: stableImg,
            fundingRate: Number(x.fr || 0),
            maxLeverage: Number(x.ml || 100),
            openTime: Number(x.ot || 0),
            hot: Boolean(x.hot),
            zeroFee: Boolean(x.zf),
            isNew: Boolean(x.is_new),
            override_active: Boolean(x.ov),
            source: "mexc_futures",
          };
        })
        .filter(Boolean);

      if (normSpot.length) {
        hasRealFeedRef.current = true;
        setMexcSpot(normSpot);
      }
      if (normFut.length) {
        hasRealFeedRef.current = true;
        setMexcFutures(normFut);
      }
      if (Array.isArray(data.new_listings)) {
        setMexcNewListings(data.new_listings);
      }

      if (normSpot.length || normFut.length) {
        setMarkets((prev) => {
          const map = new Map(prev.map((c) => [cleanSymKey(c.symbol), c]));
          normSpot.forEach((item) => {
            const sym = item.symbol;
            const existing = map.get(sym);
            const ov = overridesRef.current?.[sym];
            map.set(sym, {
              ...(existing || {}),
              id: existing?.id || item.id,
              symbol: sym.toLowerCase(),
              name: existing?.name && existing.name !== sym ? existing.name : item.name,
              image: item.image || existing?.image || getCoinIconUrl(sym),
              _rawPrice: ov?.real_price > 0 ? Number(ov.real_price) : item.price,
              _rawChange: item.price_change_percentage_24h,
              _rawVol: item.total_volume,
              current_price: item.price,
              price: item.price,
              live_price: item.price,
              price_change_percentage_24h: item.price_change_percentage_24h,
              high_24h: item.high_24h,
              low_24h: item.low_24h,
              total_volume: item.total_volume,
              openTime: item.openTime,
              isNew: item.isNew,
              hot: item.hot,
              zeroFee: item.zeroFee,
              override_active: Boolean(ov?.active || item.override_active),
              _liveTs: ts,
            });
          });
          normFut.forEach((item) => {
            const sym = item.symbol;
            if (!map.has(sym)) {
              map.set(sym, {
                id: item.id,
                symbol: sym.toLowerCase(),
                name: item.name,
                image: item.image || getCoinIconUrl(sym),
                _rawPrice: item.price,
                _rawChange: item.price_change_percentage_24h,
                _rawVol: item.total_volume,
                current_price: item.price,
                price: item.price,
                live_price: item.price,
                price_change_percentage_24h: item.price_change_percentage_24h,
                high_24h: item.high_24h,
                low_24h: item.low_24h,
                total_volume: item.total_volume,
                openTime: item.openTime,
                isNew: item.isNew,
                hot: item.hot,
                zeroFee: item.zeroFee,
                maxLeverage: item.maxLeverage,
                override_active: Boolean(item.override_active),
                _liveTs: ts,
              });
            }
          });
          return Array.from(map.values()).sort(
            (a, b) => Number(b.total_volume || 0) - Number(a.total_volume || 0)
          );
        });
        setLoading(false);
      }
    } catch {
      /* keep current live state */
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
            } else if (msg?.type === "mexc_tickers_tick") {
              if (msg.market_overrides && typeof msg.market_overrides === "object") {
                applyOverridesMap(msg.market_overrides);
              }
              if (Array.isArray(msg.new_listings_detected) && msg.new_listings_detected.length > 0) {
                fetchMexcAllMarkets();
              }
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

    fetchFxRates();
    fetchMarketOverrides();
    fetchMexcAllMarkets();
    fetchBackendMarkets();
    fetchBinanceRest();
    connectWS();
    connectBackendWS();

    const fxTimer = setInterval(fetchFxRates, 30 * 60 * 1000);
    const ovTimer = setInterval(fetchMarketOverrides, 2000);
    const mexcAllTimer = setInterval(fetchMexcAllMarkets, 6000);
    const restTimer = setInterval(fetchBinanceRest, 3000);
    const backendTimer = setInterval(fetchBackendMarkets, 12000);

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
      clearInterval(fxTimer);
      clearInterval(ovTimer);
      clearInterval(mexcAllTimer);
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
  }, [applyOverridesMap, fetchFxRates, fetchMarketOverrides, fetchMexcAllMarkets, fetchBackendMarkets, fetchBinanceRest, queuePriceUpdate]);

  return (
    <CryptoContext.Provider
      value={{
        markets,
        mexcSpot,
        mexcFutures,
        mexcNewListings,
        mexcTotalSpot: mexcSpot.length,
        mexcTotalFutures: mexcFutures.length,
        marketOverrides,
        loading,
        refreshMarkets: fetchBackendMarkets,
        refreshMexcMarkets: fetchMexcAllMarkets,
        getCoinIconUrl,
        refreshOverrides: fetchMarketOverrides,
        getEffectivePrice,
        getEffectiveVolume,
        getOverrideInfo,
        preferredCurrency,
        sarRate,
        isSar,
        convertVal,
        fmtVal,
        // Global MEXC Display Currency & Asset Unit API
        displayCurrency: activeFiatCode,
        setDisplayCurrency,
        assetUnit,
        setAssetUnit,
        selectGlobalUnit,
        fxRates,
        currencyMeta,
        convertFiat,
        fmtFiat,
        fmtSignedFiat,
        convertAssetUnit,
        fmtAssetUnit,
      }}
    >
      {children}
    </CryptoContext.Provider>
  );
}

export function useCrypto() {
  return useContext(CryptoContext);
}
