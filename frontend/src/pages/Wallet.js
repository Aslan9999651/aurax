import React, { useEffect, useState, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  Search,
  Copy,
  Check,
  X,
  Trash2,
  Share2,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  Sun,
  Moon,
  Landmark,
  Coins,
  ArrowDown,
  ArrowUp,
  Repeat,
  Zap,
  Percent,
  Clock,
  TrendingUp,
  TrendingDown,
  Lock,
  Menu,
  PieChart,
  FileText,
  Info,
  Shield,
  Sparkles,
  Layers,
  PiggyBank,
  Headphones,
  ChevronRight,
  Link2,
  CheckCircle2,
  Loader2,
  HelpCircle,
  ScrollText,
  Wallet as WalletIcon,
  BookUser,
  ClipboardPaste,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { useCrypto, MexcCurrencySheet, StableCoinIcon } from "../context/CryptoContext";
import { useThemeMode } from "../components/Layout";

const WALLET_TABS = [
  { id: "overview", label: "نظرة عامة" },
  { id: "spot", label: "العقود الفورية" },
  { id: "futures", label: "العقود الآجلة" },
  { id: "fiat", label: "الفيات" },
  { id: "savings", label: "مدخرات" },
  { id: "cfd", label: "CFD" },
  { id: "prediction", label: "سوق التوقعات" },
];

const POPULAR_SYMBOLS = ["USDT", "BTC", "ETH", "BNB", "SOL", "TRX", "XRP", "USDC"];
const FALLBACK_NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)" },
  { id: "ERC20", name: "Ethereum (ERC20)" },
  { id: "BEP20", name: "BNB Smart Chain (BEP20)" },
  { id: "SOL", name: "Solana" },
  { id: "BTC", name: "Bitcoin" },
  { id: "POLYGON", name: "Polygon" },
];

const EXTERNAL_PLATFORMS = [
  "Binance",
  "MEXC",
  "OKX",
  "Bybit",
  "KuCoin",
  "Gate.io",
  "Trust Wallet",
  "MetaMask",
  "Phantom",
  "محفظة خارجية أخرى",
];

const KNOWN_LOGOS = {
  USDT: "https://assets.coingecko.com/coins/images/325/small/Tether.png",
  BTC: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
  ETH: "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
  SOL: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
  BNB: "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
  XRP: "https://assets.coingecko.com/coins/images/44/small/xrp-symbol-white-128.png",
  USDC: "https://assets.coingecko.com/coins/images/6319/small/USD_Coin_icon.png",
  DOGE: "https://assets.coingecko.com/coins/images/5/small/dogecoin.png",
  AAVE: "https://assets.coingecko.com/coins/images/12645/small/aave-token-round.png",
  TRX: "https://assets.coingecko.com/coins/images/1094/small/tron-logo.png",
  XAUT: "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png",
  ZEC: "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png",
  KAS: "https://assets.coingecko.com/coins/images/25751/small/kaspa-icon-exchanges.png",
  INJ: "https://assets.coingecko.com/coins/images/12882/small/Secondary_Symbol.png",
};

const SPOT_APR_BADGES = {
  USDT: "حتى 13% APR",
  BTC: "حتى 6% APR",
  ETH: "حتى 7% APR",
  SOL: "حتى 8% APR",
  USDC: "حتى 6% APR",
};

const FIAT_CATALOG = [
  {
    symbol: "SAR",
    name: "الريال السعودي",
    badge: "ر.س",
    bgClass: "bg-emerald-500/20 text-emerald-400 border-emerald-500/35",
  },
  {
    symbol: "EUR",
    name: "Euro",
    badge: "€",
    bgClass: "bg-amber-500/20 text-amber-400 border-amber-500/35",
  },
  {
    symbol: "BRL",
    name: "Brazilian Real",
    badge: "R$",
    bgClass: "bg-green-500/20 text-green-400 border-green-500/35",
  },
  {
    symbol: "MXN",
    name: "Mexican Peso",
    badge: "$",
    bgClass: "bg-sky-500/20 text-sky-400 border-sky-500/35",
  },
  {
    symbol: "COP",
    name: "Colombian Peso",
    badge: "$",
    bgClass: "bg-yellow-500/20 text-yellow-400 border-yellow-500/35",
  },
  {
    symbol: "ARS",
    name: "Argentine Peso",
    badge: "$",
    bgClass: "bg-cyan-500/20 text-cyan-400 border-cyan-500/35",
  },
];

const WALLET_TRANSFER_ACCOUNTS = [
  { id: "spot", label: "العقود الفورية" },
  { id: "futures", label: "العقود الآجلة" },
  { id: "fiat", label: "الفيات" },
  { id: "prediction", label: "سوق التوقعات" },
];

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

const SAVINGS_RECOMMENDED = [
  { symbol: "USDC", label: "مرن", apr: "6.00%" },
  { symbol: "USDT", label: "مرن", apr: "13.00%" },
  { symbol: "BTC", label: "مرن", apr: "6.00%" },
  { symbol: "ETH", label: "مرن", apr: "7.00%" },
  { symbol: "SOL", label: "مرن", apr: "8.20%" },
];

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const PROMO_SLIDES = [
  { title: "اربح مكافآت تداول حصرية مع AuraX", step: "1/5", tag: "VIP" },
  { title: "رسوم 0% على تداول BTC و ETH الفوري", step: "2/5", tag: "0%" },
  { title: "مدخرات تلقائية بعائد يصل إلى 13% APR", step: "3/5", tag: "APR" },
  { title: "حماية أصول متقدمة على مدار الساعة", step: "4/5", tag: "SAFE" },
  { title: "تداول العقود الآجلة برافعة مرنة وسيولة فورية", step: "5/5", tag: "PRO" },
];

const NETWORK_META_MAP = {
  BEP20: {
    short: "BSC",
    full: "BNB Smart Chain(BEP20)",
    explorer: "https://bscscan.com/tx/",
    logo: "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
    etaDeposit: "≈ 0 دقيقة 6 ثانية",
    confirmations: "15 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 0 دقيقة 13 ثانية",
    feeUsdt: 0.01,
    minDeposit: "0.001",
    contractTail: "97955",
    popular: true,
  },
  BSC: {
    short: "BSC",
    full: "BNB Smart Chain(BEP20)",
    explorer: "https://bscscan.com/tx/",
    logo: "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
    etaDeposit: "≈ 0 دقيقة 6 ثانية",
    confirmations: "15 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 0 دقيقة 13 ثانية",
    feeUsdt: 0.01,
    minDeposit: "0.001",
    contractTail: "97955",
    popular: true,
  },
  TRC20: {
    short: "TRX",
    full: "Tron(TRC20)",
    explorer: "https://tronscan.org/#/transaction/",
    logo: "https://assets.coingecko.com/coins/images/1094/small/tron-logo.png",
    etaDeposit: "≈ 0 دقيقة 6 ثانية",
    confirmations: "2 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 5 دقيقة 5 ثانية",
    feeUsdt: 1,
    minDeposit: "0.001",
    contractTail: "Lj6t",
    popular: false,
  },
  ERC20: {
    short: "ETH",
    full: "Ethereum(ERC20)",
    explorer: "https://etherscan.io/tx/",
    logo: "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
    etaDeposit: "≈ 3 دقيقة 22 ثانية",
    confirmations: "16 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 4 دقيقة 12 ثانية",
    feeUsdt: 1,
    minDeposit: "0.001",
    contractTail: "1ec7",
    popular: false,
  },
  SOL: {
    short: "SOL",
    full: "Solana(SOL)",
    explorer: "https://solscan.io/tx/",
    logo: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
    etaDeposit: "≈ 0 دقيقة 6 ثانية",
    confirmations: "31 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 0 دقيقة 8 ثانية",
    feeUsdt: 0.01,
    minDeposit: "0.001",
    contractTail: "k3mP",
    popular: false,
  },
  BTC: {
    short: "BTC",
    full: "Bitcoin(BTC)",
    explorer: "https://mempool.space/tx/",
    logo: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
    etaDeposit: "≈ 10 دقيقة",
    confirmations: "1 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 15 دقيقة",
    feeUsdt: 0.0001,
    minDeposit: "0.0001",
    contractTail: "bc1q",
    popular: false,
  },
  POLYGON: {
    short: "POL",
    full: "Polygon(MATIC)",
    explorer: "https://polygonscan.com/tx/",
    logo: "https://assets.coingecko.com/coins/images/4713/small/polygon.png",
    etaDeposit: "≈ 0 دقيقة 30 ثانية",
    confirmations: "64 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 1 دقيقة 5 ثانية",
    feeUsdt: 0.01,
    minDeposit: "0.001",
    contractTail: "7417",
    popular: false,
  },
  ARBITRUM: {
    short: "ARB",
    full: "Arbitrum One(ARB)",
    explorer: "https://arbiscan.io/tx/",
    logo: "https://assets.coingecko.com/coins/images/16547/small/photo_2023-03-29_21.47.00.jpeg",
    etaDeposit: "≈ 0 دقيقة 34 ثانية",
    confirmations: "120 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 0 دقيقة 4 ثانية",
    feeUsdt: 0.05,
    minDeposit: "0.001",
    contractTail: "88f2",
    popular: false,
  },
  APTOS: {
    short: "APT",
    full: "APTOS(APT)",
    explorer: "https://explorer.aptoslabs.com/txn/",
    logo: "https://assets.coingecko.com/coins/images/26455/small/aptos_round.png",
    etaDeposit: "≈ 0 دقيقة 15 ثانية",
    confirmations: "12 تأكيد (تأكيدات)",
    etaWithdraw: "≈ 1 دقيقة 1 ثانية",
    feeUsdt: 0.1,
    minDeposit: "0.001",
    contractTail: "9a21",
    popular: false,
  },
  BANK_TRANSFER: {
    short: "SAR",
    full: "التحويل البنكي المحلي (SAR)",
    explorer: "",
    logo: "",
    etaDeposit: "≈ 5 دقائق",
    confirmations: "تحقق فوري",
    etaWithdraw: "≈ 15 دقيقة",
    feeUsdt: 0,
    minDeposit: "50",
    contractTail: "SAR",
    popular: false,
  },
};

const getNetworkMeta = (netId) => {
  const key = String(netId || "BEP20").trim().toUpperCase();
  return (
    NETWORK_META_MAP[key] || {
      short: key,
      full: key,
      explorer: "",
      logo: "",
      etaDeposit: "≈ 1 دقيقة",
      confirmations: "12 تأكيد (تأكيدات)",
      etaWithdraw: "≈ 2 دقيقة",
      feeUsdt: 0.01,
      minDeposit: "0.001",
      contractTail: key,
      popular: false,
    }
  );
};

const getEstimatedWithdrawFee = (symbol, netId) => {
  const sym = String(symbol || "USDT").trim().toUpperCase();
  const net = String(netId || "BEP20").trim().toUpperCase();
  if (net === "BANK_TRANSFER") return 0;
  if (sym === "USDT" || sym === "USDC") {
    if (net === "BEP20" || net === "BSC" || net === "POLYGON" || net === "SOL") return 0.01;
    return 1;
  }
  if (sym === "BTC") return 0.0001;
  if (sym === "ETH") return 0.0005;
  return 0.01;
};

// Pure-JS ISO/IEC 18004 QR Code Generator (Error Correction Level Q, 25% recovery for centered coin logo)
const QR_Q_SPECS = [
  { ver: 2, size: 25, align: [6, 18], blocks: [[1, 22, 22]] },
  { ver: 3, size: 29, align: [6, 22], blocks: [[2, 17, 18]] },
  { ver: 4, size: 33, align: [6, 26], blocks: [[2, 24, 26]] },
  { ver: 5, size: 37, align: [6, 30], blocks: [[2, 15, 18], [2, 16, 18]] },
  { ver: 6, size: 41, align: [6, 34], blocks: [[4, 19, 24]] },
];
const QR_FORMAT_Q_MASK0 = 0x355f;

function generateQrMatrixQ(text) {
  let bytes;
  try {
    bytes = Array.from(new TextEncoder().encode(String(text || "")));
  } catch {
    bytes = String(text || "")
      .split("")
      .map((ch) => ch.charCodeAt(0) & 0xff);
  }
  let cfg = QR_Q_SPECS.find(
    (s) => bytes.length + 2 <= s.blocks.reduce((acc, [cnt, d]) => acc + cnt * d, 0)
  );
  if (!cfg) {
    cfg = QR_Q_SPECS[QR_Q_SPECS.length - 1];
    const maxCap = cfg.blocks.reduce((acc, [cnt, d]) => acc + cnt * d, 0);
    bytes = bytes.slice(0, maxCap - 2);
  }
  const totalDataCw = cfg.blocks.reduce((acc, [cnt, d]) => acc + cnt * d, 0);

  const bits = [];
  const push = (val, n) => {
    for (let i = n - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  push(4, 4);
  push(bytes.length, 8);
  for (let i = 0; i < bytes.length; i += 1) push(bytes[i], 8);
  push(0, Math.min(4, totalDataCw * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }
  const pad = [0xec, 0x11];
  let pi = 0;
  while (dataBytes.length < totalDataCw) {
    dataBytes.push(pad[pi % 2]);
    pi += 1;
  }

  const EXP = new Array(512).fill(0);
  const LOG = new Array(256).fill(0);
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  const rsEc = (chunk, ecLen) => {
    let gen = [1];
    for (let i = 0; i < ecLen; i += 1) {
      const nxt = new Array(gen.length + 1).fill(0);
      for (let j = 0; j < gen.length; j += 1) {
        nxt[j] ^= gen[j];
        nxt[j + 1] ^= gfMul(gen[j], EXP[i]);
      }
      gen = nxt;
    }
    const buf = chunk.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < chunk.length; i += 1) {
      const c = buf[i];
      if (c !== 0) {
        for (let j = 0; j < gen.length; j += 1) buf[i + j] ^= gfMul(gen[j], c);
      }
    }
    return buf.slice(chunk.length);
  };

  const dataBlocks = [];
  const ecBlocks = [];
  let off = 0;
  for (let bIdx = 0; bIdx < cfg.blocks.length; bIdx += 1) {
    const [cnt, dLen, ecLen] = cfg.blocks[bIdx];
    for (let k = 0; k < cnt; k += 1) {
      const chunk = dataBytes.slice(off, off + dLen);
      off += dLen;
      dataBlocks.push(chunk);
      ecBlocks.push(rsEc(chunk, ecLen));
    }
  }

  const allBytes = [];
  const maxD = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxD; i += 1) {
    for (let j = 0; j < dataBlocks.length; j += 1) {
      if (i < dataBlocks[j].length) allBytes.push(dataBlocks[j][i]);
    }
  }
  const maxE = Math.max(...ecBlocks.map((b) => b.length));
  for (let i = 0; i < maxE; i += 1) {
    for (let j = 0; j < ecBlocks.length; j += 1) {
      if (i < ecBlocks[j].length) allBytes.push(ecBlocks[j][i]);
    }
  }

  const size = cfg.size;
  const grid = Array.from({ length: size }, () => new Array(size).fill(0));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));
  const setF = (r, c, v) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = v ? 1 : 0;
      isFunc[r][c] = true;
    }
  };

  const placeFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r >= 0 && r < size && c >= 0 && c < size) {
          const inO = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const inB = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inC = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setF(r, c, inO && (inB || inC));
        }
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  for (let i = 0; i < cfg.align.length; i += 1) {
    for (let j = 0; j < cfg.align.length; j += 1) {
      const r0 = cfg.align[i];
      const c0 = cfg.align[j];
      if (isFunc[r0][c0]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setF(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunc[6][i]) setF(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setF(i, 6, i % 2 === 0);
  }
  setF(size - 8, 8, true);

  for (let i = 0; i < 9; i += 1) {
    if (!isFunc[8][i]) setF(8, i, false);
    if (!isFunc[i][8]) setF(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    if (!isFunc[8][size - 1 - i]) setF(8, size - 1 - i, false);
    if (!isFunc[size - 1 - i][8]) setF(size - 1 - i, 8, false);
  }

  let bitIdx = 0;
  const totalBits = allBytes.length * 8;
  let up = true;
  let col = size - 1;
  while (col > 0) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = up ? size - 1 - step : step;
      for (let dc = 0; dc >= -1; dc -= 1) {
        const c = col + dc;
        if (!isFunc[r][c]) {
          let b = 0;
          if (bitIdx < totalBits) {
            b = (allBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx += 1;
          }
          if ((r + c) % 2 === 0) b ^= 1;
          grid[r][c] = b;
        }
      }
    }
    col -= 2;
    up = !up;
  }

  const fmt = QR_FORMAT_Q_MASK0;
  for (let i = 0; i < 6; i += 1) grid[8][i] = (fmt >> (14 - i)) & 1;
  grid[8][7] = (fmt >> 8) & 1;
  grid[8][8] = (fmt >> 7) & 1;
  grid[7][8] = (fmt >> 6) & 1;
  for (let i = 0; i < 6; i += 1) grid[5 - i][8] = (fmt >> (5 - i)) & 1;
  for (let i = 0; i < 8; i += 1) grid[8][size - 1 - i] = (fmt >> i) & 1;
  for (let i = 0; i < 7; i += 1) grid[size - 7 + i][8] = (fmt >> (14 - i)) & 1;

  return grid;
}

function DepositQrCode({ address, symbol, image }) {
  const matrix = useMemo(() => (address ? generateQrMatrixQ(address) : []), [address]);
  if (!address || !matrix.length) return null;
  const sz = matrix.length;
  const quiet = 2;
  const total = sz + quiet * 2;

  return (
    <div className="relative w-[224px] h-[224px] mx-auto rounded-3xl bg-white p-3 shadow-2xl flex items-center justify-center">
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="w-full h-full block"
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width={total} height={total} fill="#FFFFFF" />
        {matrix.map((row, r) =>
          row.map((val, c) =>
            val ? (
              <rect
                key={`${r}_${c}`}
                x={c + quiet}
                y={r + quiet}
                width="1.03"
                height="1.03"
                fill="#0B0D12"
              />
            ) : null
          )
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-11 h-11 rounded-full bg-white p-1 shadow-md flex items-center justify-center">
          <CoinIcon symbol={symbol} image={image} sizeClass="w-9 h-9" />
        </div>
      </div>
    </div>
  );
}

function NetworkLogoIcon({ netId, sizeClass = "w-8 h-8" }) {
  const meta = getNetworkMeta(netId);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [netId]);

  if (!meta.logo || failed) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-[#1C212C] border border-white/10 text-[var(--ax-amber)] flex items-center justify-center font-heading font-extrabold text-[10px] mono shrink-0`}
      >
        {String(meta.short || "NT").slice(0, 3)}
      </div>
    );
  }

  return (
    <img
      src={meta.logo}
      alt={meta.short}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover bg-[#1C212C] border border-white/10 shrink-0`}
    />
  );
}

// Formats timestamp strictly in the user's mobile device local timezone & clock
const formatDeviceTimeFirst = (isoStr, addSeconds = 0) => {
  const d = isoStr ? new Date(isoStr) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : new Date(d.getTime() + addSeconds * 1000);
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, "0");
  const day = String(safe.getDate()).padStart(2, "0");
  const hh = String(safe.getHours()).padStart(2, "0");
  const mm = String(safe.getMinutes()).padStart(2, "0");
  const ss = String(safe.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss} ${y}.${m}.${day}`;
};

const formatDeviceDateFirst = (isoStr, addSeconds = 0) => {
  const d = isoStr ? new Date(isoStr) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : new Date(d.getTime() + addSeconds * 1000);
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, "0");
  const day = String(safe.getDate()).padStart(2, "0");
  const hh = String(safe.getHours()).padStart(2, "0");
  const mm = String(safe.getMinutes()).padStart(2, "0");
  const ss = String(safe.getSeconds()).padStart(2, "0");
  return `${y}.${m}.${day} ${hh}:${mm}:${ss}`;
};

const formatReceiptAmount = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 6 });
};

const formatCompactNum = (val, decimals = 2) => {
  const num = Number(val);
  if (!Number.isFinite(num) || Math.abs(num) < 1e-9) return "0";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
};

const formatFixedNum = (val, decimals = 2) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const formatSignedPct = (pct) => {
  const num = Number(pct);
  if (!Number.isFinite(num) || Math.abs(num) < 0.0001) return "0.00%";
  const sign = num > 0 ? "+" : "-";
  if (Math.abs(num) < 0.01) return `${sign}${Math.abs(num).toFixed(4)}%`;
  return `${sign}${Math.abs(num).toFixed(2)}%`;
};

const formatSignedMoney = (val, unit = "USD") => {
  const num = Number(val);
  if (!Number.isFinite(num) || Math.abs(num) < 0.005) return `0.00 ${unit}`;
  const sign = num > 0 ? "+" : "-";
  return `${sign}${formatFixedNum(Math.abs(num), 2)} ${unit}`;
};

const getPnlColors = (val) => {
  const n = Number(val);
  if (!Number.isFinite(n) || Math.abs(n) < 0.0001) {
    return {
      text: "var(--ax-text2)",
      bg: "var(--ax-s2)",
      dir: "neutral",
    };
  }
  if (n > 0) {
    return {
      text: "#0ECB81",
      bg: "rgba(14, 203, 129, 0.14)",
      dir: "up",
    };
  }
  return {
    text: "#F6465D",
    bg: "rgba(246, 70, 93, 0.14)",
    dir: "down",
  };
};

function CoinIcon({ symbol, image, sizeClass = "w-8 h-8" }) {
  const clean = String(symbol || "CO").toUpperCase();
  const pxSize = sizeClass.includes("w-10")
    ? 40
    : sizeClass.includes("w-9")
    ? 36
    : sizeClass.includes("w-7")
    ? 28
    : sizeClass.includes("w-6")
    ? 24
    : 32;
  return (
    <StableCoinIcon
      symbol={clean}
      image={image || KNOWN_LOGOS[clean] || ""}
      size={pxSize}
    />
  );
}

function itemHolder(obj) {
  return obj?.holder_name || obj?.owner || "";
}

const extractBankAccounts = (payload) => {
  if (!payload || typeof payload !== "object") return [];
  const rawList = [];

  const candidateArrays = [
    payload.bank_accounts,
    payload.sar_bank_accounts,
    payload.banks,
    payload.sar_banks,
  ];
  for (const arr of candidateArrays) {
    if (Array.isArray(arr)) {
      arr.forEach((item, idx) => {
        if (item && typeof item === "object") {
          rawList.push({
            id: item.id || item.bank_id || `bank_${idx}`,
            bank_name: item.bank_name || item.bank || item.name || "حساب بنكي",
            account_name:
              item.account_name || item.beneficiary || item.holder_name || item.owner || "",
            account_number: item.account_number || item.account_no || item.account || "",
            iban: item.iban || item.iban_number || "",
            purpose: item.transfer_purpose || item.purpose || item.note || "",
            instructions: item.instructions || item.message || "",
          });
        }
      });
    }
  }

  const candidateObjects = [
    payload.bank_account,
    payload.bank_details,
    payload.sar_bank_details,
    payload.sar_bank,
    payload.bank_info,
    payload.bank,
    payload.saudi_bank,
  ];
  for (const obj of candidateObjects) {
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      const hasDetails =
        obj.bank_name ||
        obj.bank ||
        obj.account_number ||
        obj.account_no ||
        obj.iban ||
        obj.account_name ||
        obj.beneficiary;
      if (hasDetails) {
        rawList.push({
          id: obj.id || obj.bank_id || "bank_main",
          bank_name: obj.bank_name || obj.bank || obj.name || "حساب بنكي",
          account_name: obj.account_name || obj.beneficiary || itemHolder(obj) || "",
          account_number: obj.account_number || obj.account_no || obj.account || "",
          iban: obj.iban || obj.iban_number || "",
          purpose: obj.transfer_purpose || obj.purpose || obj.note || "",
          instructions: obj.instructions || obj.message || "",
        });
      }
    }
  }

  if (
    payload.sar_iban ||
    payload.sar_account_number ||
    payload.sar_bank_name ||
    payload.iban ||
    payload.account_number
  ) {
    rawList.push({
      id: "bank_direct",
      bank_name: payload.sar_bank_name || payload.bank_name || "حساب بنكي",
      account_name:
        payload.sar_account_name || payload.sar_beneficiary || payload.account_name || "",
      account_number: payload.sar_account_number || payload.account_number || "",
      iban: payload.sar_iban || payload.iban || "",
      purpose: payload.sar_transfer_purpose || payload.sar_purpose || payload.purpose || "",
      instructions: payload.sar_bank_note || "",
    });
  }

  const seen = new Set();
  return rawList.filter((b) => {
    const key = `${b.bank_name}|${b.account_number}|${b.iban}|${b.account_name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(b.bank_name || b.account_number || b.iban || b.account_name);
  });
};

function AssetsCurrencyToggle({ user, onCurrencyChanged }) {
  const [busy, setBusy] = useState(false);

  if (!user?.currency_switch_enabled) {
    return null;
  }

  const currentCurrency = (user?.preferred_currency || "USDT").toUpperCase();
  const nextCurrency = currentCurrency === "SAR" ? "USDT" : "SAR";

  const handleToggle = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/wallet/switch-currency", { currency: nextCurrency });
      toast.success(`تم تبديل عرض المنصة والأسعار والعقود إلى ${data.preferred_currency}`);
      if (typeof onCurrencyChanged === "function") {
        onCurrencyChanged(data);
      }
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleToggle}
      data-testid="assets-currency-switch-btn"
      className="px-3 py-1.5 rounded-xl text-xs font-bold btn-gold text-[#1E2329] hover:opacity-95 flex items-center gap-1.5 disabled:opacity-60"
    >
      <ArrowLeftRight size={14} />
      {busy ? "جارٍ التبديل…" : `${currentCurrency} → ${nextCurrency}`}
    </button>
  );
}

export default function Wallet() {
  const navigate = useNavigate();
  const { user, refresh, applyCurrencySwitch } = useAuth();
  const { markets = [], mexcSpot = [], mexcFutures = [], preferredCurrency, sarRate, isSar, fmtVal, assetUnit = "USDT", setAssetUnit, fmtFiat, fmtSignedFiat, fmtAssetUnit } = useCrypto();
  const { isDark, toggleTheme } = useThemeMode();

  // Primary MEXC Wallet Tabs (strictly isolated views)
  const [walletTab, setWalletTab] = useState("overview");
  const [overviewSubView, setOverviewSubView] = useState("account"); // "account" | "crypto"
  const [promoIdx, setPromoIdx] = useState(0);
  const [nowTs, setNowTs] = useState(() => Date.now());

  // Display preferences
  const [hideBalance, setHideBalance] = useState(false);
  const displayUnit = assetUnit || "USDT";
  const setDisplayUnit = setAssetUnit;
  const [currencySheet, setCurrencySheet] = useState({ open: false, tab: "crypto", mode: "both", syncAsset: false });
  const [assetSearchOpen, setAssetSearchOpen] = useState(false);
  const [assetSearch, setAssetSearch] = useState("");
  const [compactList, setCompactList] = useState(false);
  const [hideSmallAssets, setHideSmallAssets] = useState(false);

  // Modals / Drawers
  const [menuOpen, setMenuOpen] = useState(false);
  const [allocationOpen, setAllocationOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState("deposits"); // "deposits" | "withdrawals" | "orders"
  const [protectionOpen, setProtectionOpen] = useState(false);

  // Receipts & Saved Addresses & Ratings
  const [activeDepositReceipt, setActiveDepositReceipt] = useState(null);
  const [activeWithdrawReceipt, setActiveWithdrawReceipt] = useState(null);
  const [submitOverlayVisible, setSubmitOverlayVisible] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [receiptRating, setReceiptRating] = useState(0);
  const [savedAddresses, setSavedAddresses] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("aurax_saved_wdr_addrs") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Live Backend Data
  const [data, setData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [positions, setPositions] = useState([]);
  const [futuresTrades, setFuturesTrades] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(false);

  // Transfer Modal (4 accounts: spot | futures | fiat | prediction)
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferFrom, setTransferFrom] = useState("spot");
  const [transferTo, setTransferTo] = useState("futures");
  const [transferCoin, setTransferCoin] = useState("USDT");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);

  // Quick Convert Modal (real Spot market order)
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertSide, setConvertSide] = useState("buy"); // "buy" (USDT -> Coin) | "sell" (Coin -> USDT)
  const [convertCoin, setConvertCoin] = useState("BTC");
  const [convertInput, setConvertInput] = useState("");
  const [convertBusy, setConvertBusy] = useState(false);

  // Deposit Flow (Exact MEXC: method sheet -> coin picker -> network sheet -> QR & address | bank)
  const [depositStep, setDepositStep] = useState(null); // null | "method" | "coin" | "address" | "bank"
  const [depositCfg, setDepositCfg] = useState(null);
  const [coinSearch, setCoinSearch] = useState("");
  const [recentCoins, setRecentCoins] = useState(["USDT", "SOL", "ETH", "BTC"]);
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [selectedNetwork, setSelectedNetwork] = useState("BEP20");
  const [depositNetworkSheetOpen, setDepositNetworkSheetOpen] = useState(false);
  const [depositDetailsExpanded, setDepositDetailsExpanded] = useState(false);
  const [depositAccountTarget, setDepositAccountTarget] = useState("spot");
  const [lastUsedDepositNet, setLastUsedDepositNet] = useState(() => {
    try {
      return localStorage.getItem("aurax_last_dep_net") || "BEP20";
    } catch {
      return "BEP20";
    }
  });
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedBankField, setCopiedBankField] = useState(null);

  // Withdraw Flow (Exact MEXC: coin picker -> method sheet -> on-chain form + network sheet | bank | release_fee)
  const [withdrawStep, setWithdrawStep] = useState(null); // null | "coin" | "form" | "bank" | "release_fee"
  const [withdrawMethodSheetOpen, setWithdrawMethodSheetOpen] = useState(false);
  const [withdrawNetworkSheetOpen, setWithdrawNetworkSheetOpen] = useState(false);
  const [savedAddrPickerOpen, setSavedAddrPickerOpen] = useState(false);
  const [withdrawSearch, setWithdrawSearch] = useState("");
  const [withdrawRecent, setWithdrawRecent] = useState(["USDT", "SOL", "ETH", "BTC"]);
  const [withdrawCoin, setWithdrawCoin] = useState(null);
  const [withdrawNet, setWithdrawNet] = useState("");
  const [lastUsedWithdrawNet, setLastUsedWithdrawNet] = useState(() => {
    try {
      return localStorage.getItem("aurax_last_wdr_net") || "BEP20";
    } catch {
      return "BEP20";
    }
  });
  const [withdrawPlatform, setWithdrawPlatform] = useState("Binance");
  const [withdrawAddr, setWithdrawAddr] = useState("");
  const [withdrawAmt, setWithdrawAmt] = useState("");
  const [withdrawNote, setWithdrawNote] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  // Bank Withdraw Fields
  const [bankName, setBankName] = useState("");
  const [bankHolderName, setBankHolderName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIban, setBankIban] = useState("");
  const [bankPurpose, setBankPurpose] = useState("");
  const [bankAmount, setBankAmount] = useState("");

  // Release Fee Modal
  const [feeCfg, setFeeCfg] = useState(null);
  const [feeNet, setFeeNet] = useState("TRC20");
  const [feeTxid, setFeeTxid] = useState("");
  const [feeBusy, setFeeBusy] = useState(false);
  const [copiedFeeAddr, setCopiedFeeAddr] = useState(false);
  const [feeIsBank, setFeeIsBank] = useState(false);

  useEffect(() => {
    if (isSar) setDisplayUnit("SAR");
  }, [isSar, setDisplayUnit]);

  // Rotate promo banner smoothly
  useEffect(() => {
    const id = window.setInterval(() => {
      setPromoIdx((p) => (p + 1) % PROMO_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, []);

  // Live clock tick (every 60s) for 24-hour auto-hide of deposit & completed withdrawal banners
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTs(Date.now());
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const load = useCallback(
    async (showToast = false) => {
      setLoading(true);
      try {
        if (typeof refresh === "function") {
          await refresh();
        }
        const [w, o, posRes, ftrdRes, feeRes, depRes, wdrRes, userDepsRes] = await Promise.all([
          api.get("/wallet"),
          api.get("/orders").catch(() => ({ data: [] })),
          api.get("/positions").catch(() => ({ data: [] })),
          api.get("/futures/trades").catch(() => ({ data: [] })),
          api.get("/verification/config").catch(() => null),
          api.get("/wallet/deposit-config").catch(() => null),
          api.get("/withdrawals").catch(() => ({ data: [] })),
          api.get("/deposits").catch(() => ({ data: [] })),
        ]);
        setData(w.data);
        setOrders(Array.isArray(o?.data) ? o.data : []);
        setPositions(Array.isArray(posRes?.data) ? posRes.data : []);
        setFuturesTrades(Array.isArray(ftrdRes?.data) ? ftrdRes.data : []);
        const apiWdrs = Array.isArray(wdrRes?.data) && wdrRes.data.length > 0 ? wdrRes.data : [];
        const walletWdrs = Array.isArray(w?.data?.recent_withdrawals) ? w.data.recent_withdrawals : [];
        const nextWdrs = apiWdrs.length > 0 ? apiWdrs : walletWdrs;
        setWithdrawals(nextWdrs);
        const apiDeps = Array.isArray(userDepsRes?.data) && userDepsRes.data.length > 0 ? userDepsRes.data : [];
        const walletDeps = Array.isArray(w?.data?.recent_deposits) ? w.data.recent_deposits : [];
        setDeposits(apiDeps.length > 0 ? apiDeps : walletDeps);
        setActiveWithdrawReceipt((curr) => {
          if (!curr) return curr;
          const fresh = nextWdrs.find((item) => item.id === curr.id);
          return fresh || curr;
        });
        if (feeRes?.data) {
          setFeeCfg(feeRes.data);
          if (Array.isArray(feeRes.data?.networks) && feeRes.data.networks.length) {
            setFeeNet((prev) => prev || feeRes.data.networks[0].id);
          }
        }
        if (depRes?.data) {
          setDepositCfg(depRes.data);
        }
        if (showToast) {
          toast.success("تم تحديث أرصدة المحفظة والأرباح الحية");
        }
      } catch (err) {
        if (showToast) {
          toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر جلب بيانات المحفظة"));
        }
      } finally {
        setLoading(false);
      }
    },
    [refresh]
  );

  useEffect(() => {
    load(false);
    const livePoll = window.setInterval(() => {
      load(false);
    }, 10000);
    return () => window.clearInterval(livePoll);
  }, [load]);

  useEffect(() => {
    const onPullRefresh = () => {
      load(false);
    };
    window.addEventListener("aurax-pull-refresh", onPullRefresh);
    return () => window.removeEventListener("aurax-pull-refresh", onPullRefresh);
  }, [load]);

  // Live WebSocket sync for instant deposit notifications & withdrawal completion flips
  useEffect(() => {
    if (!user?.user_id) return undefined;
    const baseUrl = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const wsUrl = baseUrl.replace(/^http/i, "ws").replace(/\/$/, "") + "/api/ws";
    let ws = null;
    let closed = false;
    let retryId = null;

    const connect = () => {
      if (closed) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg?.type === "wallet_activity" && msg.target_user_id === user.user_id && msg.record) {
              if (msg.kind === "deposit") {
                setDeposits((prev) => [msg.record, ...prev.filter((d) => d.id !== msg.record.id)]);
                setNowTs(Date.now());
                load(false);
              } else if (msg.kind === "withdrawal") {
                setWithdrawals((prev) => {
                  const exists = prev.some((w) => w.id === msg.record.id);
                  return exists
                    ? prev.map((w) => (w.id === msg.record.id ? msg.record : w))
                    : [msg.record, ...prev];
                });
                setActiveWithdrawReceipt((curr) => (curr && curr.id === msg.record.id ? msg.record : curr));
                load(false);
              }
            }
          } catch {
            /* ignore malformed WS */
          }
        };
        ws.onclose = () => {
          if (!closed) retryId = window.setTimeout(connect, 3500);
        };
      } catch {
        if (!closed) retryId = window.setTimeout(connect, 4500);
      }
    };
    connect();
    return () => {
      closed = true;
      if (retryId) window.clearTimeout(retryId);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [user?.user_id, load]);

  const handleSaveAddress = (addr) => {
    if (!addr) return;
    setSavedAddresses((prev) => {
      if (prev.includes(addr)) return prev;
      const next = [addr, ...prev].slice(0, 30);
      try {
        localStorage.setItem("aurax_saved_wdr_addrs", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
    toast.success("تم حفظ العنوان في إدارة العناوين");
  };

  const handleCancelWithdrawal = async (wRec) => {
    if (!wRec?.id || wRec.status !== "pending") return;
    setCancelBusy(true);
    try {
      const { data: res } = await api.post(`/withdrawals/${wRec.id}/cancel`);
      const updated = res?.withdrawal || { ...wRec, status: "cancelled" };
      setWithdrawals((prev) => prev.map((w) => (w.id === wRec.id ? updated : w)));
      setActiveWithdrawReceipt(null);
      if (res?.balances) {
        setData((prev) => ({
          ...(prev || {}),
          balances: res.balances,
          spot_balances: res.spot_balances ?? prev?.spot_balances,
          futures_balances: res.futures_balances ?? prev?.futures_balances,
          fiat_balances: res.fiat_balances ?? prev?.fiat_balances,
          prediction_balances: res.prediction_balances ?? prev?.prediction_balances,
          withdrawable_balances: res.withdrawable_balances ?? prev?.withdrawable_balances,
          trading_balances: res.trading_balances ?? prev?.trading_balances,
        }));
      }
      toast.success("تم إلغاء السحب وإرجاع الرصيد إلى محفظتك");
      load(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setCancelBusy(false);
    }
  };

  const handleCurrencyChanged = useCallback(
    async (switchData) => {
      applyCurrencySwitch(switchData);
      if (typeof refresh === "function") {
        await refresh();
      }
      await load(false);
    },
    [applyCurrencySwitch, refresh, load]
  );

  const rate = Number(sarRate) > 0 ? Number(sarRate) : 3.75;

  const priceBySymbol = useMemo(() => {
    const map = { USDT: 1, USDC: 1, SAR: 1 / rate };
    [mexcSpot, mexcFutures, markets].forEach((pool) => {
      (pool || []).forEach((m) => {
        if (m?.symbol) {
          const p = Number(m.live_price ?? m.current_price ?? m.price ?? 0);
          if (Number.isFinite(p) && p > 0) {
            map[String(m.symbol).toUpperCase()] = p;
          }
        }
      });
    });
    return map;
  }, [markets, mexcSpot, mexcFutures, rate]);

  const change24hBySymbol = useMemo(() => {
    const map = { USDT: 0, USDC: 0, SAR: 0 };
    [mexcSpot, mexcFutures, markets].forEach((pool) => {
      (pool || []).forEach((m) => {
        if (m?.symbol) {
          const chg = Number(m.price_change_percentage_24h ?? m.change_24h ?? m.change24h ?? 0);
          if (Number.isFinite(chg)) {
            map[String(m.symbol).toUpperCase()] = chg;
          }
        }
      });
    });
    return map;
  }, [markets, mexcSpot, mexcFutures]);

  // Wallet balance buckets (strictly separated Spot vs Futures vs Withdrawable)
  const spotBalancesMap = useMemo(() => {
    const src = data?.spot_balances ?? user?.spot_balances ?? user?.balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) out[sym] = num;
      });
    }
    return out;
  }, [data?.spot_balances, user?.spot_balances, user?.balances]);

  const futuresBalancesMap = useMemo(() => {
    const src = data?.futures_balances ?? user?.futures_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) out[sym] = num;
      });
    }
    return out;
  }, [data?.futures_balances, user?.futures_balances]);

  const fiatBalancesMap = useMemo(() => {
    const src = data?.fiat_balances ?? user?.fiat_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) out[sym] = num;
      });
    }
    return out;
  }, [data?.fiat_balances, user?.fiat_balances]);

  const predictionBalancesMap = useMemo(() => {
    const src = data?.prediction_balances ?? user?.prediction_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) out[sym] = num;
      });
    }
    return out;
  }, [data?.prediction_balances, user?.prediction_balances]);

  const withdrawableBalancesMap = useMemo(() => {
    const src = data?.withdrawable_balances ?? user?.withdrawable_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) out[sym] = num;
      });
    }
    return out;
  }, [data?.withdrawable_balances, user?.withdrawable_balances]);

  const tradingBalancesMap = useMemo(() => {
    const src = data?.trading_balances ?? user?.trading_balances;
    const out = {};
    if (src && typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (String(k).startsWith("_")) return;
        const sym = String(k || "").toUpperCase();
        const num = Number(v);
        if (sym && Number.isFinite(num) && num >= 0) out[sym] = num;
      });
    }
    return out;
  }, [data?.trading_balances, user?.trading_balances]);

  const withdrawableDisplayEnabled = useMemo(
    () => Boolean(user?.withdrawable_display_enabled ?? data?.withdrawable_display_enabled),
    [user?.withdrawable_display_enabled, data?.withdrawable_display_enabled]
  );

  const calcBucketUsdt = useCallback(
    (bucket) => {
      return Object.entries(bucket || {}).reduce((sum, [sym, amt]) => {
        const cur = String(sym || "").toUpperCase();
        const qty = Number(amt || 0);
        if (!cur || !Number.isFinite(qty) || qty <= 0) return sum;
        const unitPrice = cur === "USDT" ? 1 : Number(priceBySymbol[cur] || 0);
        return sum + qty * unitPrice;
      }, 0);
    },
    [priceBySymbol]
  );

  // ============================================================================
  // LIVE ISOLATED PNL ENGINE (SEPARATE SPOT PNL, FUTURES PNL, AND OVERVIEW PNL)
  // ============================================================================

  // 1. Live Futures Unrealized PNL + Locked Margin from open /positions
  const futuresLiveMetrics = useMemo(() => {
    let unrealizedUsdt = 0;
    let lockedMarginUsdt = 0;
    const pnlBySymbol = {};
    const marginBySymbol = {};

    (positions || []).forEach((pos) => {
      const pairStr = String(pos?.pair || "BTC/USDT");
      const baseSym = String(pos?.symbol || pairStr.split("/")[0]).toUpperCase();
      const quoteSym = pairStr.includes("/") ? pairStr.split("/")[1].toUpperCase() : "USDT";
      const isSarPair = quoteSym === "SAR";
      const entry = Number(pos?.entry_price || 0);
      const qty = Number(pos?.amount || 0);
      const lev = Math.max(1, Number(pos?.leverage || 1));
      const rawMargin = Number(pos?.margin || 0);
      const margin = rawMargin > 0 ? rawMargin : (entry * qty) / lev;
      if (entry <= 0 || qty <= 0) return;

      const liveUsd = Number(priceBySymbol[baseSym] || 0);
      const liveMark = liveUsd > 0 ? (isSarPair ? liveUsd * rate : liveUsd) : entry;
      const isShort = ["short", "sell"].includes(String(pos?.side || "").toLowerCase());
      const rawPnl = isShort ? (entry - liveMark) * qty : (liveMark - entry) * qty;
      const pnlUsd = isSarPair ? rawPnl / rate : rawPnl;
      const marginUsd = isSarPair ? margin / rate : margin;

      unrealizedUsdt += pnlUsd;
      lockedMarginUsdt += marginUsd;
      pnlBySymbol[quoteSym] = (pnlBySymbol[quoteSym] || 0) + pnlUsd;
      marginBySymbol[quoteSym] = (marginBySymbol[quoteSym] || 0) + marginUsd;
    });

    // Realized Futures PNL in the last 24 hours (strictly Futures trades only)
    const cutoff = Date.now() - 24 * 3600 * 1000;
    let realized24hUsdt = 0;
    let realized24hMarginUsdt = 0;
    (futuresTrades || []).forEach((tr) => {
      const ts = new Date(tr?.created_at || 0).getTime();
      if (ts >= cutoff) {
        const pairStr = String(tr?.pair || "BTC/USDT");
        const isSarPair = pairStr.toUpperCase().endsWith("/SAR");
        const rawPnl = Number(tr?.pnl || 0);
        const rawM = Number(tr?.margin || tr?.margin_released || 0);
        const lev = Math.max(1, Number(tr?.leverage || 1));
        const fallbackM =
          rawM > 0
            ? rawM
            : (Number(tr?.entry_price || 0) * Number(tr?.closed_qty || 0)) / lev;
        realized24hUsdt += isSarPair ? rawPnl / rate : rawPnl;
        realized24hMarginUsdt += Math.max(0, isSarPair ? fallbackM / rate : fallbackM);
      }
    });

    const walletFreeUsdt = Math.max(0, calcBucketUsdt(futuresBalancesMap));
    const totalWalletUsdt = walletFreeUsdt + lockedMarginUsdt;
    const totalEquityUsdt = Math.max(0, totalWalletUsdt + unrealizedUsdt);
    const todayPnlUsdt = realized24hUsdt + unrealizedUsdt;
    // Strictly calculate Futures trade profit % on Futures trade margin (open + closed 24h)
    const activeCapitalUsdt = Math.max(lockedMarginUsdt + realized24hMarginUsdt, 0);
    const todayPnlPct = activeCapitalUsdt > 0.0001 ? (todayPnlUsdt / activeCapitalUsdt) * 100 : 0;
    const unrealizedPct = lockedMarginUsdt > 0.0001 ? (unrealizedUsdt / lockedMarginUsdt) * 100 : 0;

    return {
      walletFreeUsdt,
      lockedMarginUsdt,
      activeCapitalUsdt,
      totalWalletUsdt,
      totalEquityUsdt,
      unrealizedUsdt,
      unrealizedPct,
      realized24hUsdt,
      todayPnlUsdt,
      todayPnlPct,
      pnlBySymbol,
      marginBySymbol,
    };
  }, [positions, futuresTrades, priceBySymbol, rate, calcBucketUsdt, futuresBalancesMap]);

  // 2. Live Spot Balances & TRUE Spot PNL (Unrealized from real buy cost basis + Realized 24h Spot profits & losses!)
  const spotUsdt = useMemo(() => Math.max(0, calcBucketUsdt(spotBalancesMap)), [calcBucketUsdt, spotBalancesMap]);

  const spotCostBasisMap = useMemo(() => {
    const raw = data?.spot_cost_basis ?? user?.spot_cost_basis;
    return raw && typeof raw === "object" ? raw : {};
  }, [data?.spot_cost_basis, user?.spot_cost_basis]);

  const spotPnlLogList = useMemo(() => {
    const raw = data?.spot_pnl_log ?? user?.spot_pnl_log;
    return Array.isArray(raw) ? raw : [];
  }, [data?.spot_pnl_log, user?.spot_pnl_log]);

  const spotLiveMetrics = useMemo(() => {
    let unrealizedUsdt = 0;
    let heldCostBase = 0;
    const pnlBySymbol = {};

    Object.entries(spotBalancesMap).forEach(([sym, amt]) => {
      const qty = Number(amt || 0);
      if (qty <= 1e-9 || sym === "USDT" || sym === "USDC" || sym === "SAR") return;
      const px = Number(priceBySymbol[sym] || 0);
      if (px <= 0) return;
      const val = qty * px;
      const basis = spotCostBasisMap[sym];
      let coinPnl = 0;
      let coinCost = val;
      if (basis && Number(basis.qty || 0) > 1e-8 && Number(basis.cost_usdt || 0) > 0) {
        const avgEntry = Number(basis.cost_usdt) / Number(basis.qty);
        coinCost = avgEntry * qty;
        coinPnl = val - coinCost;
      } else {
        const chg = Number(change24hBySymbol[sym] || 0);
        coinPnl = val - val / (1 + chg / 100);
        coinCost = Math.max(0, val - coinPnl);
      }
      unrealizedUsdt += coinPnl;
      heldCostBase += coinCost;
      pnlBySymbol[sym] = coinPnl;
    });

    // Realized Spot PNL (Profits & Losses) in the last 24 hours from closed Spot sells
    const cutoffMs = Date.now() - TWENTY_FOUR_HOURS_MS;
    let realizedTodayUsdt = 0;
    let realizedCostBase = 0;
    spotPnlLogList.forEach((entry) => {
      const ts = new Date(entry?.created_at || 0).getTime();
      if (!Number.isFinite(ts) || ts < cutoffMs) return;
      const p = Number(entry?.pnl_usdt || 0);
      if (Number.isFinite(p)) {
        realizedTodayUsdt += p;
        realizedCostBase += Math.max(0, Number(entry?.cost_usdt || 0));
      }
    });

    const pnlUsdt = unrealizedUsdt + realizedTodayUsdt;
    // Strictly calculate Spot trade profit % on Spot trades cost basis (open holdings + closed 24h)
    const activeSpotCost = heldCostBase + realizedCostBase;
    const pnlPct = activeSpotCost > 0.0001 ? (pnlUsdt / activeSpotCost) * 100 : 0;
    return { pnlUsdt, pnlPct, unrealizedUsdt, realizedTodayUsdt, activeSpotCost, pnlBySymbol };
  }, [spotBalancesMap, spotCostBasisMap, spotPnlLogList, priceBySymbol, change24hBySymbol, spotUsdt]);

  // 3. Fiat, Savings, CFD, Prediction & Overview Totals
  const fiatExtraUsdt = useMemo(
    () => Math.max(0, calcBucketUsdt(fiatBalancesMap)),
    [calcBucketUsdt, fiatBalancesMap]
  );

  const fiatUsdt = useMemo(() => {
    const sarSpotUsdt = Number(spotBalancesMap.SAR || 0) / rate;
    return Math.max(0, sarSpotUsdt + fiatExtraUsdt);
  }, [spotBalancesMap.SAR, rate, fiatExtraUsdt]);

  const savingsUsdt = 0;
  const cfdUsdt = 0;

  const predictionUsdt = useMemo(
    () => Math.max(0, calcBucketUsdt(predictionBalancesMap)),
    [calcBucketUsdt, predictionBalancesMap]
  );

  const overviewTotalUsdt = useMemo(
    () =>
      spotUsdt +
      futuresLiveMetrics.totalEquityUsdt +
      savingsUsdt +
      cfdUsdt +
      predictionUsdt +
      fiatExtraUsdt,
    [spotUsdt, futuresLiveMetrics.totalEquityUsdt, predictionUsdt, fiatExtraUsdt]
  );

  const overviewPnlUsdt = useMemo(
    () => spotLiveMetrics.pnlUsdt + futuresLiveMetrics.todayPnlUsdt,
    [spotLiveMetrics.pnlUsdt, futuresLiveMetrics.todayPnlUsdt]
  );

  const overviewPnlPct = useMemo(() => {
    const activeCapital =
      Number(spotLiveMetrics.activeSpotCost || 0) + Number(futuresLiveMetrics.activeCapitalUsdt || 0);
    if (activeCapital > 0.0001) {
      return (overviewPnlUsdt / activeCapital) * 100;
    }
    return 0;
  }, [
    overviewPnlUsdt,
    spotLiveMetrics.activeSpotCost,
    futuresLiveMetrics.activeCapitalUsdt,
  ]);

  const totalWithdrawableUsdt = useMemo(
    () => Math.max(0, calcBucketUsdt(withdrawableBalancesMap)),
    [calcBucketUsdt, withdrawableBalancesMap]
  );

  const totalTradingUsdt = useMemo(
    () => Math.max(0, overviewTotalUsdt - totalWithdrawableUsdt),
    [overviewTotalUsdt, totalWithdrawableUsdt]
  );

  // Full Coin Catalog for Spot, Deposit, Withdraw & Convert
  const availableCoins = useMemo(() => {
    const base = [
      { id: "tether", symbol: "USDT", name: "Tether", image: KNOWN_LOGOS.USDT },
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin", image: KNOWN_LOGOS.BTC },
      { id: "ethereum", symbol: "ETH", name: "Ethereum", image: KNOWN_LOGOS.ETH },
      { id: "solana", symbol: "SOL", name: "Solana", image: KNOWN_LOGOS.SOL },
      { id: "binancecoin", symbol: "BNB", name: "BNB", image: KNOWN_LOGOS.BNB },
      { id: "usd-coin", symbol: "USDC", name: "USD Coin", image: KNOWN_LOGOS.USDC },
      { id: "ripple", symbol: "XRP", name: "XRP", image: KNOWN_LOGOS.XRP },
      ...(markets || []).map((m) => ({
        id: m.id,
        symbol: String(m.symbol || "").toUpperCase(),
        name: m.name || String(m.symbol || "").toUpperCase(),
        image: m.image || "",
      })),
    ];
    const seen = new Set();
    const list = [];
    for (const c of base) {
      if (!c.symbol || seen.has(c.symbol) || c.symbol === "SAR") continue;
      seen.add(c.symbol);
      const bal = Number(spotBalancesMap[c.symbol] || 0);
      const futBal = Number(futuresBalancesMap[c.symbol] || 0);
      const fiatBal = Number(fiatBalancesMap[c.symbol] || 0);
      const predBal = Number(predictionBalancesMap[c.symbol] || 0);
      const totalCombined = bal + futBal + fiatBal + predBal;
      const wBal = Number(withdrawableBalancesMap[c.symbol] || 0);
      const tBal = Number(tradingBalancesMap[c.symbol] || 0);
      const unitPrice = Number(priceBySymbol[c.symbol] || (c.symbol === "USDT" || c.symbol === "USDC" ? 1 : 0));
      const chg24h = Number(change24hBySymbol[c.symbol] || 0);
      const usdValue = bal * unitPrice;
      const pnlUsdt =
        c.symbol === "USDT" || c.symbol === "USDC"
          ? 0
          : spotLiveMetrics.pnlBySymbol[c.symbol] !== undefined
          ? Number(spotLiveMetrics.pnlBySymbol[c.symbol])
          : usdValue - usdValue / (1 + chg24h / 100);
      list.push({
        ...c,
        balance: bal,
        futuresBalance: futBal,
        fiatBalance: fiatBal,
        predictionBalance: predBal,
        combinedBalance: totalCombined,
        withdrawable: wBal,
        trading: tBal,
        unitPrice,
        usdValue,
        combinedUsdValue: totalCombined * unitPrice,
        change24h: chg24h,
        pnlUsdt,
      });
    }
    // Sort user-held coins first, then popular coins
    list.sort((a, b) => {
      if (b.usdValue !== a.usdValue) return b.usdValue - a.usdValue;
      const ia = POPULAR_SYMBOLS.indexOf(a.symbol);
      const ib = POPULAR_SYMBOLS.indexOf(b.symbol);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.symbol.localeCompare(b.symbol);
    });
    return list;
  }, [
    markets,
    spotBalancesMap,
    futuresBalancesMap,
    fiatBalancesMap,
    predictionBalancesMap,
    withdrawableBalancesMap,
    tradingBalancesMap,
    priceBySymbol,
    change24hBySymbol,
    spotLiveMetrics.pnlBySymbol,
  ]);

  const spotListFiltered = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return availableCoins.filter((c) => {
      if (hideSmallAssets && c.usdValue < 1) return false;
      if (q && !c.symbol.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [availableCoins, hideSmallAssets, assetSearch]);

  const futuresAssetsList = useMemo(() => {
    const baseSymbols = ["USDT", "USDC", "BTC", "ETH", "SOL", "AAVE"];
    const heldSyms = Object.keys(futuresBalancesMap).filter((s) => Number(futuresBalancesMap[s] || 0) > 0);
    const allSyms = Array.from(new Set([...heldSyms, ...baseSymbols]));
    const q = assetSearch.trim().toLowerCase();

    return allSyms
      .map((sym) => {
        const walletFree = Number(futuresBalancesMap[sym] || 0);
        const lockedM = Number(futuresLiveMetrics.marginBySymbol[sym] || 0);
        const unrealPnl = Number(futuresLiveMetrics.pnlBySymbol[sym] || 0);
        const unitP = Number(priceBySymbol[sym] || (sym === "USDT" || sym === "USDC" ? 1 : 0));
        const walletTotal = walletFree + lockedM;
        const equity = Math.max(0, walletTotal + unrealPnl);
        const pnlPct = lockedM > 0.0001 ? (unrealPnl / lockedM) * 100 : 0;
        return {
          symbol: sym,
          walletTotal,
          availableMargin: walletFree,
          netInvestment: equity,
          unrealizedPnl: unrealPnl,
          pnlPct,
          bonus: 0,
          usdVal: equity * unitP,
        };
      })
      .filter((item) => {
        if (hideSmallAssets && item.usdVal < 1) return false;
        if (q && !item.symbol.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.usdVal - a.usdVal);
  }, [futuresBalancesMap, futuresLiveMetrics, priceBySymbol, hideSmallAssets, assetSearch]);

  const fiatAssetsList = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    const catalogSyms = new Set(FIAT_CATALOG.map((f) => f.symbol));
    const catalogRows = FIAT_CATALOG.map((f) => {
      const bal = Number(spotBalancesMap[f.symbol] || 0) + Number(fiatBalancesMap[f.symbol] || 0);
      const usdVal = f.symbol === "SAR" ? bal / rate : bal;
      return {
        ...f,
        total: bal,
        available: bal,
        frozen: 0,
        usdVal,
        isTransferredCoin: false,
      };
    });
    const extraRows = Object.entries(fiatBalancesMap)
      .filter(([sym, amt]) => !catalogSyms.has(sym) && Number(amt || 0) > 0)
      .map(([sym, amt]) => {
        const qty = Number(amt || 0);
        const unitPrice = sym === "USDT" || sym === "USDC" ? 1 : Number(priceBySymbol[sym] || 0);
        return {
          symbol: sym,
          name: sym,
          badge: sym === "USDT" ? "₮" : sym.slice(0, 2),
          bgClass:
            sym === "USDT"
              ? "bg-[#26A17B]/20 text-[#26A17B] border-[#26A17B]/35"
              : "bg-sky-500/20 text-sky-400 border-sky-500/35",
          total: qty,
          available: qty,
          frozen: 0,
          usdVal: qty * unitPrice,
          isTransferredCoin: true,
        };
      })
      .sort((a, b) => b.usdVal - a.usdVal);

    return [...catalogRows, ...extraRows].filter((f) => {
      if (hideSmallAssets && f.usdVal < 1) return false;
      if (q && !f.symbol.toLowerCase().includes(q) && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [spotBalancesMap, fiatBalancesMap, priceBySymbol, rate, hideSmallAssets, assetSearch]);

  const predictionAssetsList = useMemo(() => {
    return Object.entries(predictionBalancesMap)
      .filter(([, amt]) => Number(amt || 0) > 0)
      .map(([sym, amt]) => {
        const qty = Number(amt || 0);
        const unitPrice = sym === "SAR" ? 1 / rate : sym === "USDT" || sym === "USDC" ? 1 : Number(priceBySymbol[sym] || 0);
        return {
          symbol: sym,
          total: qty,
          available: qty,
          usdVal: qty * unitPrice,
        };
      })
      .sort((a, b) => b.usdVal - a.usdVal);
  }, [predictionBalancesMap, priceBySymbol, rate]);

  // Exact MEXC Overview Account Breakdown (9 rows from screenshots 1000147914 & 1000147916)
  const overviewAccounts = useMemo(
    () => [
      { id: "spot", label: "العقود الفورية", valueUsdt: spotUsdt, pnlUsdt: spotLiveMetrics.pnlUsdt, pnlPct: spotLiveMetrics.pnlPct, tab: "spot" },
      { id: "futures", label: "العقود الآجلة", valueUsdt: futuresLiveMetrics.totalEquityUsdt, pnlUsdt: futuresLiveMetrics.todayPnlUsdt, pnlPct: futuresLiveMetrics.todayPnlPct, tab: "futures" },
      { id: "fiat", label: "الفيات", valueUsdt: fiatUsdt, pnlUsdt: 0, pnlPct: 0, tab: "fiat" },
      { id: "savings", label: "مدخرات", valueUsdt: savingsUsdt, pnlUsdt: 0, pnlPct: 0, tab: "savings" },
      { id: "cfd", label: "CFD", valueUsdt: cfdUsdt, pnlUsdt: 0, pnlPct: 0, tab: "cfd" },
      { id: "prediction", label: "سوق التوقعات", valueUsdt: predictionUsdt, pnlUsdt: 0, pnlPct: 0, tab: "prediction" },
      { id: "copy", label: "نسخ التداول", valueUsdt: 0, pnlUsdt: 0, pnlPct: 0, tab: "futures" },
      { id: "bot", label: "بوت التداول", valueUsdt: 0, pnlUsdt: 0, pnlPct: 0, tab: "spot" },
      { id: "onchain", label: "على السلسلة", valueUsdt: 0, pnlUsdt: 0, pnlPct: 0, tab: "overview" },
    ],
    [
      spotUsdt,
      spotLiveMetrics.pnlUsdt,
      spotLiveMetrics.pnlPct,
      futuresLiveMetrics.totalEquityUsdt,
      futuresLiveMetrics.todayPnlUsdt,
      futuresLiveMetrics.todayPnlPct,
      fiatUsdt,
      predictionUsdt,
    ]
  );

  // Format value in active global MEXC assetUnit (BTC / ETH / MX / USDC / USDT / Fiat)
  const fmtUnitValue = useCallback(
    (usdtVal) => fmtAssetUnit(usdtVal, displayUnit),
    [fmtAssetUnit, displayUnit]
  );

  const fmtUsdApprox = useCallback(
    (usdtVal) => `≈ ${fmtFiat(usdtVal, { useCodeSuffix: true })}`,
    [fmtFiat]
  );

  // ============================================================================
  // EXISTING DEPOSIT / WITHDRAW / TRANSFER / FEE / CONVERT HANDLERS (100% INTACT)
  // ============================================================================
  const filteredDepositCoins = useMemo(() => {
    const q = coinSearch.trim().toLowerCase();
    if (!q) return availableCoins;
    return availableCoins.filter(
      (c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [availableCoins, coinSearch]);

  const filteredWithdrawCoins = useMemo(() => {
    const q = withdrawSearch.trim().toLowerCase();
    if (!q) return availableCoins;
    return availableCoins.filter(
      (c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [availableCoins, withdrawSearch]);

  const networksList = useMemo(() => {
    const nets = depositCfg?.networks || feeCfg?.networks;
    return Array.isArray(nets) && nets.length ? nets : FALLBACK_NETWORKS;
  }, [depositCfg, feeCfg]);

  const resolvedAddress = useMemo(() => {
    if (!selectedNetwork) return "";
    const netKey = String(selectedNetwork).toUpperCase();
    const sources = [
      user?.wallet_addresses,
      depositCfg?.user_wallet_addresses,
      depositCfg?.referral_wallet_addresses,
      depositCfg?.sub_admin_wallet_addresses,
      depositCfg?.wallet_addresses,
      feeCfg?.wallet_addresses,
    ];
    for (const src of sources) {
      if (src && typeof src === "object") {
        const val = src[netKey] || src[selectedNetwork];
        if (val && String(val).trim()) return String(val).trim();
      }
    }
    return "";
  }, [selectedNetwork, depositCfg, feeCfg?.wallet_addresses, user?.wallet_addresses]);

  const bankAccountsList = useMemo(() => {
    const userBanks = extractBankAccounts(user);
    if (userBanks.length) return userBanks;
    const combined = [
      ...extractBankAccounts(depositCfg),
      ...extractBankAccounts(depositCfg?.sar),
      ...extractBankAccounts(feeCfg?.sar),
      ...extractBankAccounts(feeCfg),
    ];
    const seen = new Set();
    return combined.filter((b) => {
      const key = `${b.bank_name}|${b.account_number}|${b.iban}|${b.account_name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return Boolean(b.bank_name || b.account_number || b.iban || b.account_name);
    });
  }, [user, depositCfg, feeCfg]);

  const releaseFeeEnabledForUser = useMemo(() => {
    if (user?.fee_verified) return false;
    if (typeof user?.release_fee_enabled === "boolean") return user.release_fee_enabled;
    if (typeof user?.withdrawal_fee_enabled === "boolean") return user.withdrawal_fee_enabled;
    return false;
  }, [user]);

  const bankReleaseFeeEnabledForUser = useMemo(() => {
    if (user?.fee_verified) return false;
    return Boolean(
      user?.bank_release_fee_enabled ??
        user?.bank_withdrawal_fee_enabled ??
        user?.sar_release_fee_enabled
    );
  }, [user]);

  const showReleaseFeeLink = useMemo(
    () => !user?.fee_verified && (releaseFeeEnabledForUser || bankReleaseFeeEnabledForUser),
    [user?.fee_verified, releaseFeeEnabledForUser, bankReleaseFeeEnabledForUser]
  );

  const feeWalletAddress = useMemo(() => {
    const netKey = String(feeNet || "").toUpperCase();
    const sources = [
      feeCfg?.user_wallet_addresses,
      feeCfg?.referral_wallet_addresses,
      feeCfg?.wallet_addresses,
      depositCfg?.wallet_addresses,
      user?.wallet_addresses,
    ];
    for (const src of sources) {
      if (src && typeof src === "object") {
        const val = src[netKey] || src[feeNet];
        if (val && String(val).trim()) return String(val).trim();
      }
    }
    return "";
  }, [feeCfg, feeNet, depositCfg, user?.wallet_addresses]);

  const referralLink = useMemo(() => {
    if (!user?.referral_code) return "";
    return `${window.location.origin}/register?ref=${encodeURIComponent(user.referral_code)}`;
  }, [user?.referral_code]);

  const fetchConfigs = async () => {
    try {
      const [depRes, feeRes] = await Promise.allSettled([
        api.get("/wallet/deposit-config"),
        api.get("/verification/config"),
      ]);
      if (depRes.status === "fulfilled") setDepositCfg(depRes.value.data);
      if (feeRes.status === "fulfilled") {
        setFeeCfg(feeRes.value.data);
        if (feeRes.value.data?.networks?.length) {
          setFeeNet(feeRes.value.data.networks[0].id);
        }
      }
    } catch {
      /* ignore */
    }
  };

  const getTransferBucketBal = useCallback(
    (accId, coinSym) => {
      const sym = String(coinSym || "USDT").toUpperCase();
      if (accId === "spot") return Number(spotBalancesMap[sym] || 0);
      if (accId === "futures") return Number(futuresBalancesMap[sym] || 0);
      if (accId === "fiat") return Number(fiatBalancesMap[sym] || 0);
      if (accId === "prediction") return Number(predictionBalancesMap[sym] || 0);
      return 0;
    },
    [spotBalancesMap, futuresBalancesMap, fiatBalancesMap, predictionBalancesMap]
  );

  const transferCoinList = useMemo(() => {
    const syms = new Set(["USDT", "SAR"]);
    availableCoins.forEach((c) => syms.add(c.symbol));
    [spotBalancesMap, futuresBalancesMap, fiatBalancesMap, predictionBalancesMap].forEach((m) => {
      Object.keys(m || {}).forEach((k) => {
        if (k && !String(k).startsWith("_")) syms.add(String(k).toUpperCase());
      });
    });
    return Array.from(syms);
  }, [availableCoins, spotBalancesMap, futuresBalancesMap, fiatBalancesMap, predictionBalancesMap]);

  const openTransferModal = (defaultDirection = "spot_to_futures") => {
    const dirMap = {
      spot_to_futures: ["spot", "futures"],
      futures_to_spot: ["futures", "spot"],
      spot_to_fiat: ["spot", "fiat"],
      fiat_to_spot: ["fiat", "spot"],
      spot_to_prediction: ["spot", "prediction"],
      prediction_to_spot: ["prediction", "spot"],
    };
    const [fromAcc, toAcc] = dirMap[defaultDirection] || ["spot", "futures"];
    setTransferFrom(fromAcc);
    setTransferTo(toAcc);
    setTransferCoin("USDT");
    setTransferAmount("");
    setTransferOpen(true);
  };

  const handleSetTransferMax = () => {
    const maxVal = getTransferBucketBal(transferFrom, transferCoin);
    setTransferAmount(String(Number(maxVal.toFixed(6))));
  };

  const handleExecuteTransfer = async (e) => {
    e.preventDefault();
    const amt = parseFloat(transferAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error("أدخل مبلغاً صحيحاً للنقل");
      return;
    }
    if (transferFrom === transferTo) {
      toast.error("اختر محفظتين مختلفتين للنقل");
      return;
    }

    const sym = String(transferCoin || "USDT").toUpperCase();
    const sourceCoinBal = getTransferBucketBal(transferFrom, sym);
    const fromLabel = WALLET_TRANSFER_ACCOUNTS.find((a) => a.id === transferFrom)?.label || transferFrom;
    const toLabel = WALLET_TRANSFER_ACCOUNTS.find((a) => a.id === transferTo)?.label || transferTo;

    if (amt > sourceCoinBal + 1e-9) {
      toast.error(`الرصيد المتاح من ${sym} في ${fromLabel} غير كافٍ`);
      return;
    }

    setTransferBusy(true);
    try {
      const { data: res } = await api.post("/wallet/transfer", {
        from_account: transferFrom,
        to_account: transferTo,
        currency: sym,
        amount: amt,
      });

      setData((prev) => ({
        ...(prev || {}),
        balances: res?.balances ?? prev?.balances,
        spot_balances: res?.spot_balances ?? prev?.spot_balances,
        futures_balances: res?.futures_balances ?? prev?.futures_balances,
        fiat_balances: res?.fiat_balances ?? prev?.fiat_balances,
        prediction_balances: res?.prediction_balances ?? prev?.prediction_balances,
        withdrawable_balances: res?.withdrawable_balances ?? prev?.withdrawable_balances,
        trading_balances: res?.trading_balances ?? prev?.trading_balances,
      }));
      if (typeof refresh === "function") await refresh();
      await load(false);
      setTransferOpen(false);
      setTransferAmount("");
      toast.success(`تم نقل ${formatCompactNum(amt, 4)} ${sym} إلى ${toLabel}`);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر تنفيذ النقل"));
    } finally {
      setTransferBusy(false);
    }
  };

  const handleExecuteConvert = async (e) => {
    e.preventDefault();
    const val = parseFloat(convertInput);
    const px = Number(priceBySymbol[convertCoin] || 0);
    if (Number.isNaN(val) || val <= 0 || px <= 0) {
      toast.error("أدخل مبلغاً صحيحاً للتحويل الفوري");
      return;
    }
    const qty = convertSide === "buy" ? Number((val / px).toFixed(6)) : val;
    if (qty <= 0) {
      toast.error("الكمية صغيرة جداً");
      return;
    }
    setConvertBusy(true);
    try {
      await api.post("/orders", {
        pair: `${convertCoin}/USDT`,
        symbol: convertCoin,
        market: "spot",
        side: convertSide === "buy" ? "buy" : "sell",
        order_type: "market",
        price: px,
        amount: qty,
      });
      toast.success(
        convertSide === "buy"
          ? `تم تحويل ${val} USDT إلى ${qty} ${convertCoin}`
          : `تم تحويل ${val} ${convertCoin} إلى ${(val * px).toFixed(2)} USDT`
      );
      setConvertOpen(false);
      setConvertInput("");
      await load(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setConvertBusy(false);
    }
  };

  const openDepositPicker = async (defaultTab = "method", preselectedSymbol = null) => {
    setCoinSearch("");
    setCopiedAddr(false);
    setCopiedBankField(null);
    setDepositDetailsExpanded(false);
    setDepositNetworkSheetOpen(false);
    if (preselectedSymbol) {
      const found = availableCoins.find((c) => c.symbol === preselectedSymbol) || {
        id: preselectedSymbol.toLowerCase(),
        symbol: preselectedSymbol,
        name: preselectedSymbol,
        image: "",
      };
      setSelectedCoin(found);
      setSelectedNetwork(lastUsedDepositNet || networksList[0]?.id || "BEP20");
      setDepositStep(defaultTab === "bank" ? "bank" : "address");
      if (defaultTab !== "bank") setDepositNetworkSheetOpen(true);
    } else if (defaultTab === "bank") {
      setSelectedCoin(null);
      setDepositStep("bank");
    } else {
      setSelectedCoin(null);
      setDepositStep("method");
    }
    await fetchConfigs();
  };

  const handleSelectCoin = (coin) => {
    setSelectedCoin(coin);
    setRecentCoins((prev) => [coin.symbol, ...prev.filter((s) => s !== coin.symbol)].slice(0, 6));
    const defaultNet =
      networksList.find((n) => String(n.id).toUpperCase() === String(lastUsedDepositNet).toUpperCase())?.id ||
      networksList.find((n) => String(n.id).toUpperCase() === "BEP20")?.id ||
      networksList[0]?.id ||
      "BEP20";
    setSelectedNetwork(defaultNet);
    setCopiedAddr(false);
    setDepositDetailsExpanded(false);
    setDepositStep("address");
    setDepositNetworkSheetOpen(true);
  };

  const handleChooseDepositNetwork = (netId) => {
    setSelectedNetwork(netId);
    setLastUsedDepositNet(netId);
    try {
      localStorage.setItem("aurax_last_dep_net", netId);
    } catch {
      /* ignore */
    }
    setCopiedAddr(false);
    setDepositNetworkSheetOpen(false);
  };

  const handleShareDepositAddress = async () => {
    if (!resolvedAddress || !selectedCoin) {
      toast.error("لا يوجد عنوان إيداع للمشاركة حالياً");
      return;
    }
    const nMeta = getNetworkMeta(selectedNetwork);
    const shareTxt = `عنوان إيداع ${selectedCoin.symbol} على AuraX\nالشبكة: ${nMeta.full}\nالعنوان: ${resolvedAddress}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: `إيداع ${selectedCoin.symbol}`, text: shareTxt });
        return;
      } catch {
        /* fallback to copy */
      }
    }
    await handleCopyAddress();
  };

  const handleCopyField = async (val, key, label = "تم النسخ") => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedBankField(key);
      toast.success(label);
      setTimeout(() => setCopiedBankField(null), 2000);
    } catch {
      toast.error("تعذر النسخ");
    }
  };

  const handleCopyAddress = async () => {
    if (!resolvedAddress) return;
    try {
      await navigator.clipboard.writeText(resolvedAddress);
      setCopiedAddr(true);
      toast.success("تم نسخ عنوان الإيداع");
      setTimeout(() => setCopiedAddr(false), 2000);
    } catch {
      toast.error("تعذر نسخ العنوان");
    }
  };

  const openReleaseFeeScreen = async (mode = "crypto") => {
    let latestCfg = feeCfg;
    try {
      const res = await api.get("/verification/config");
      if (res?.data && typeof res.data === "object") {
        latestCfg = res.data;
        setFeeCfg(res.data);
        if (Array.isArray(res.data?.networks) && res.data.networks.length) {
          setFeeNet(res.data.networks[0].id);
        }
      }
    } catch {
      /* ignore */
    }

    if (mode === "bank") {
      if (user?.fee_verified || !bankReleaseFeeEnabledForUser) return false;
      setFeeIsBank(true);
      setFeeCfg((prev) => ({
        ...(prev || {}),
        ...(latestCfg || {}),
        fee_amount:
          user?.bank_release_fee_amount ??
          user?.sar_fee_amount ??
          latestCfg?.sar_fee_amount ??
          0,
        currency: "SAR",
        message:
          user?.bank_release_fee_message ??
          user?.sar_message ??
          latestCfg?.sar_message ??
          "",
      }));
      setFeeTxid("");
      setCopiedFeeAddr(false);
      setWithdrawStep("release_fee");
      return true;
    }

    if (user?.fee_verified || !releaseFeeEnabledForUser) return false;
    setFeeIsBank(false);
    setFeeCfg((prev) => ({
      ...(prev || {}),
      ...(latestCfg || {}),
      fee_amount:
        user?.verification_fee_amount ??
        latestCfg?.verification_fee_amount ??
        latestCfg?.fee_amount ??
        0,
      currency: latestCfg?.verification_currency || latestCfg?.currency || "USDT",
      message:
        user?.verification_message ??
        latestCfg?.verification_message ??
        latestCfg?.message ??
        "",
    }));
    setFeeTxid("");
    setCopiedFeeAddr(false);
    setWithdrawStep("release_fee");
    return true;
  };

  const handleWithdrawClick = async (defaultTab = "crypto") => {
    setWithdrawSearch("");
    setWithdrawCoin(null);
    setWithdrawNet("");
    setWithdrawPlatform("Binance");
    setWithdrawAddr("");
    setWithdrawAmt("");
    setWithdrawNote("");
    setBankName("");
    setBankHolderName("");
    setBankAccountNumber("");
    setBankIban("");
    setBankPurpose("");
    setBankAmount("");
    setFeeIsBank(false);
    setWithdrawMethodSheetOpen(false);
    setWithdrawNetworkSheetOpen(false);
    setSavedAddrPickerOpen(false);
    setWithdrawStep(defaultTab === "bank" ? "bank" : "coin");
    await fetchConfigs();
  };

  const handleSelectWithdrawCoin = (coin) => {
    setWithdrawCoin(coin);
    setWithdrawRecent((prev) => [coin.symbol, ...prev.filter((s) => s !== coin.symbol)].slice(0, 6));
    setWithdrawNet("");
    setWithdrawAddr("");
    setWithdrawAmt("");
    setWithdrawNote("");
    setWithdrawMethodSheetOpen(true);
  };

  const handleChooseWithdrawNetwork = (netId) => {
    setWithdrawNet(netId);
    setLastUsedWithdrawNet(netId);
    try {
      localStorage.setItem("aurax_last_wdr_net", netId);
    } catch {
      /* ignore */
    }
    setWithdrawNetworkSheetOpen(false);
  };

  const handlePasteWithdrawAddr = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt && txt.trim()) {
        setWithdrawAddr(txt.trim());
        toast.success("تم لصق العنوان");
      } else {
        toast.error("الحافظة فارغة");
      }
    } catch {
      toast.error("تعذر القراءة من الحافظة");
    }
  };

  const selectedWithdrawProfit = Number(
    withdrawableBalancesMap[withdrawCoin?.symbol || "USDT"] ?? withdrawCoin?.withdrawable ?? 0
  );
  const selectedWithdrawTrading = Number(
    tradingBalancesMap[withdrawCoin?.symbol || "USDT"] ?? withdrawCoin?.trading ?? 0
  );

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    const cur = withdrawCoin?.symbol || "USDT";
    const amt = parseFloat(withdrawAmt);
    if (!withdrawAddr.trim()) {
      toast.error("الرجاء إدخال عنوان المحفظة المستلمة");
      return;
    }
    if (!withdrawNet) {
      setWithdrawNetworkSheetOpen(true);
      toast.error("يرجى اختيار شبكة السحب");
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error("الرجاء إدخال مبلغ سحب صحيح");
      return;
    }

    if (withdrawableDisplayEnabled && amt > selectedWithdrawProfit + 1e-9) {
      toast.error(
        `لا يمكن سحب رصيد التداول. أقصى مبلغ قابل للسحب (الأرباح فقط) هو ${formatCompactNum(
          selectedWithdrawProfit,
          6
        )} ${cur}`
      );
      return;
    }

    if (releaseFeeEnabledForUser) {
      const opened = await openReleaseFeeScreen("crypto");
      if (opened) return;
    }

    setWithdrawBusy(true);
    try {
      const { data: res } = await api.post("/withdraw", {
        currency: cur,
        network: withdrawNet,
        destination_platform: withdrawPlatform,
        address: withdrawAddr.trim(),
        amount: amt,
      });
      const rec = res?.withdrawal || {
        id: `wdr_${Date.now()}`,
        method: "crypto",
        currency: cur,
        network: withdrawNet,
        destination_platform: withdrawPlatform,
        address: withdrawAddr.trim(),
        amount: amt,
        fee: cur === "USDT" && withdrawNet === "BEP20" ? 0.01 : 1,
        status: res?.status || "pending",
        tx_hash: "",
        created_at: new Date().toISOString(),
      };
      setWithdrawals((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
      if (res?.balances) {
        setData((prev) => ({
          ...(prev || {}),
          balances: res.balances,
          spot_balances: res.spot_balances ?? prev?.spot_balances,
          futures_balances: res.futures_balances ?? prev?.futures_balances,
          fiat_balances: res.fiat_balances ?? prev?.fiat_balances,
          prediction_balances: res.prediction_balances ?? prev?.prediction_balances,
          withdrawable_balances: res.withdrawable_balances ?? prev?.withdrawable_balances,
          trading_balances: res.trading_balances ?? prev?.trading_balances,
        }));
      }
      setWithdrawStep(null);
      setReceiptRating(0);
      setActiveWithdrawReceipt(rec);
      setSubmitOverlayVisible(true);
      window.setTimeout(() => setSubmitOverlayVisible(false), 2200);
      load(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (
        releaseFeeEnabledForUser &&
        (err?.response?.status === 402 ||
          detail?.code === "WITHDRAWAL_FEE_REQUIRED" ||
          detail?.code === "RELEASE_FEE_REQUIRED")
      ) {
        await openReleaseFeeScreen("crypto");
        return;
      }
      toast.error(apiErr(detail || err?.message));
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleBankWithdrawSubmit = async (e) => {
    e.preventDefault();
    const amt = parseFloat(bankAmount);
    if (
      !bankName.trim() ||
      !bankHolderName.trim() ||
      (!bankAccountNumber.trim() && !bankIban.trim()) ||
      !bankPurpose.trim() ||
      Number.isNaN(amt) ||
      amt <= 0
    ) {
      toast.error("يرجى إدخال بيانات الحساب البنكي والغرض والمبلغ المطلوب سحبه");
      return;
    }

    if (bankReleaseFeeEnabledForUser) {
      const opened = await openReleaseFeeScreen("bank");
      if (opened) return;
    }

    setWithdrawBusy(true);
    try {
      const { data: res } = await api.post("/withdraw", {
        currency: preferredCurrency || "SAR",
        method: "bank_transfer",
        network: "BANK_TRANSFER",
        destination_platform: bankName.trim(),
        bank_name: bankName.trim(),
        account_name: bankHolderName.trim(),
        account_number: bankAccountNumber.trim(),
        iban: bankIban.trim(),
        purpose: bankPurpose.trim(),
        address: bankIban.trim() || bankAccountNumber.trim(),
        amount: amt,
      });
      const rec = res?.withdrawal || {
        id: `wdr_${Date.now()}`,
        method: "bank_transfer",
        currency: preferredCurrency || "SAR",
        network: "BANK_TRANSFER",
        destination_platform: bankName.trim(),
        address: bankIban.trim() || bankAccountNumber.trim(),
        amount: amt,
        fee: 0,
        status: res?.status || "pending",
        tx_hash: "",
        created_at: new Date().toISOString(),
      };
      setWithdrawals((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
      if (res?.balances) {
        setData((prev) => ({
          ...(prev || {}),
          balances: res.balances,
          spot_balances: res.spot_balances ?? prev?.spot_balances,
          futures_balances: res.futures_balances ?? prev?.futures_balances,
          fiat_balances: res.fiat_balances ?? prev?.fiat_balances,
          prediction_balances: res.prediction_balances ?? prev?.prediction_balances,
          withdrawable_balances: res.withdrawable_balances ?? prev?.withdrawable_balances,
          trading_balances: res.trading_balances ?? prev?.trading_balances,
        }));
      }
      setWithdrawStep(null);
      setReceiptRating(0);
      setActiveWithdrawReceipt(rec);
      setSubmitOverlayVisible(true);
      window.setTimeout(() => setSubmitOverlayVisible(false), 2200);
      load(false);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (
        bankReleaseFeeEnabledForUser &&
        (err?.response?.status === 402 ||
          detail?.code === "WITHDRAWAL_FEE_REQUIRED" ||
          detail?.code === "RELEASE_FEE_REQUIRED")
      ) {
        await openReleaseFeeScreen("bank");
        return;
      }
      toast.error(apiErr(detail || err?.message));
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleCopyFeeAddr = async () => {
    if (!feeWalletAddress) return;
    try {
      await navigator.clipboard.writeText(feeWalletAddress);
      setCopiedFeeAddr(true);
      toast.success("تم نسخ عنوان دفع رسوم التحرير");
      setTimeout(() => setCopiedFeeAddr(false), 2000);
    } catch {
      toast.error("تعذر نسخ العنوان");
    }
  };

  const handleSubmitReleaseFee = async (e) => {
    e.preventDefault();
    if (!feeTxid.trim()) {
      toast.error(feeIsBank ? "أدخل رقم المرجع أو إيصال التحويل" : "أدخل رقم عملية التحويل (TXID)");
      return;
    }
    setFeeBusy(true);
    try {
      await api.post("/verification/submit", {
        network: feeIsBank ? "BANK_TRANSFER" : feeNet,
        txid: feeTxid.trim(),
      });
      toast.success("تم إرسال تأكيد رسوم التحرير بنجاح");
      setFeeIsBank(false);
      setWithdrawStep(null);
      await load(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setFeeBusy(false);
    }
  };

  // Precomputed PNL styles for each tab
  const ovPnl = getPnlColors(overviewPnlUsdt);
  const spPnl = getPnlColors(spotLiveMetrics.pnlUsdt);
  const fuPnl = getPnlColors(futuresLiveMetrics.todayPnlUsdt);
  const fuUnrealPnl = getPnlColors(futuresLiveMetrics.unrealizedUsdt);

  const activePromo = PROMO_SLIDES[promoIdx % PROMO_SLIDES.length];

  const latestDeposit = useMemo(() => {
    if (!deposits.length) return null;
    const dep = deposits[0];
    const ts = new Date(dep?.created_at || 0).getTime();
    if (!Number.isFinite(ts) || ts <= 0) return dep;
    return nowTs - ts < TWENTY_FOUR_HOURS_MS ? dep : null;
  }, [deposits, nowTs]);

  const latestWithdrawal = useMemo(() => {
    const valid = withdrawals.filter((w) => w.status !== "cancelled" && w.status !== "rejected");
    if (!valid.length) return null;
    return (
      valid.find((w) => {
        if (w.status === "pending") return true;
        if (w.status === "completed") {
          const refIso = w.processed_at || w.created_at;
          const ts = new Date(refIso || 0).getTime();
          if (!Number.isFinite(ts) || ts <= 0) return false;
          return nowTs - ts < TWENTY_FOUR_HOURS_MS;
        }
        return false;
      }) || null
    );
  }, [withdrawals, nowTs]);

  const renderActivityBanners = () => {
    if (!latestDeposit && !latestWithdrawal) return null;
    const isWdrCompleted = latestWithdrawal?.status === "completed";
    return (
      <div className="space-y-2 pt-3">
        {latestDeposit && (
          <button
            type="button"
            onClick={() => {
              setHistoryTab("deposits");
              setHistoryOpen(true);
            }}
            data-testid="latest-deposit-banner"
            className="w-full rounded-2xl bg-[var(--ax-s1)] border border-[#0ECB81]/30 hover:border-[#0ECB81]/60 px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0ECB81] opacity-75" />
                <span
                  style={{ boxShadow: "0 0 10px 2px rgba(14, 203, 129, 0.85)" }}
                  className="relative inline-flex rounded-full h-3 w-3 bg-[#0ECB81]"
                />
              </span>
              <span className="text-xs font-extrabold text-[var(--ax-text)] truncate">
                تم إيداع مبلغ{" "}
                <span dir="ltr" className="mono text-[#0ECB81]">
                  {formatReceiptAmount(latestDeposit.amount)} {latestDeposit.currency}
                </span>
              </span>
            </div>
            <ChevronLeft size={15} className="text-[var(--ax-text3)] shrink-0" />
          </button>
        )}

        {latestWithdrawal && (
          <button
            type="button"
            onClick={() => {
              setHistoryTab("withdrawals");
              setHistoryOpen(true);
            }}
            data-testid="latest-withdrawal-banner"
            className={`w-full rounded-2xl bg-[var(--ax-s1)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition border ${
              isWdrCompleted
                ? "border-[#0ECB81]/30 hover:border-[#0ECB81]/60"
                : "border-[#C2410C]/45 hover:border-[#EA580C]/70"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-3 w-3 shrink-0">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    isWdrCompleted ? "bg-[#0ECB81]" : "bg-[#EA580C]"
                  }`}
                />
                <span
                  style={{
                    boxShadow: isWdrCompleted
                      ? "0 0 10px 2px rgba(14, 203, 129, 0.85)"
                      : "0 0 10px 2px rgba(234, 88, 12, 0.9)",
                  }}
                  className={`relative inline-flex rounded-full h-3 w-3 ${
                    isWdrCompleted ? "bg-[#0ECB81]" : "bg-[#C2410C]"
                  }`}
                />
              </span>
              <span className="text-xs font-extrabold text-[var(--ax-text)] truncate">
                {isWdrCompleted ? "تم سحب مبلغ " : "سحب قيد المعالجة "}
                <span
                  dir="ltr"
                  className={`mono ${isWdrCompleted ? "text-[#0ECB81]" : "text-[#F97316]"}`}
                >
                  {formatReceiptAmount(latestWithdrawal.amount)} {latestWithdrawal.currency}
                </span>
              </span>
            </div>
            <ChevronLeft size={15} className="text-[var(--ax-text3)] shrink-0" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24"
    >
      {/* 1. STICKY TOP TABS BAR + LEFT MENU ICON (EXACT MEXC WALLET HEADER) */}
      <div
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md border-b border-[var(--ax-border)]/60"
      >
        <div className="max-w-[560px] mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar whitespace-nowrap text-[13px] sm:text-[14px] font-bold flex-1">
            {WALLET_TABS.map((tab) => {
              const active = walletTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setWalletTab(tab.id);
                    setAssetSearchOpen(false);
                    setAssetSearch("");
                  }}
                  data-testid={`tab-${tab.id}`}
                  className={`py-1 transition relative ${
                    active
                      ? "text-[var(--ax-text)] font-extrabold text-[15px]"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute -bottom-2.5 inset-x-0 h-[2.5px] rounded-full bg-[var(--ax-amber)]" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="قائمة المحفظة"
            className="p-1.5 text-[var(--ax-text)] hover:text-[var(--ax-amber)] shrink-0 transition"
          >
            <Menu size={20} />
          </button>
        </div>
      </div>

      <div className="max-w-[560px] mx-auto px-3.5 pt-4 space-y-4">
        {/* ==================================================================== */}
        {/* TAB 1: نظرة عامة (OVERVIEW — EXACT MEXC 1000147914 & 1000147916)     */}
        {/* ==================================================================== */}
        {walletTab === "overview" && (
          <div className="space-y-4">
            {/* Balance Header */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                >
                  <span>إجمالي الرصيد</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryTab(withdrawals.length > 0 && deposits.length === 0 ? "withdrawals" : "deposits");
                      setHistoryOpen(true);
                    }}
                    aria-label="سجل الإيداع والسحب"
                    data-testid="overview-history-btn"
                    className="relative p-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)] transition"
                  >
                    <ScrollText size={15} />
                    {(deposits.length > 0 || withdrawals.length > 0) && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#0ECB81]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWalletTab("savings")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
                  >
                    <span className="w-5 h-5 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)]">
                      <Percent size={11} />
                    </span>
                    <span>أرباح</span>
                    <ChevronLeft size={14} className="text-[var(--ax-text3)]" />
                  </button>
                </div>
              </div>

              <div className="flex items-baseline gap-2 pt-0.5">
                <span dir="ltr" className="font-heading text-[36px] leading-none font-extrabold mono text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : fmtUnitValue(overviewTotalUsdt, 2)}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrencySheet({ open: true, tab: "crypto", mode: "both", syncAsset: false })}
                  className="inline-flex items-center gap-0.5 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <span>{displayUnit}</span>
                  <ChevronDown size={13} className="text-[var(--ax-text2)]" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs mono pt-0.5">
                <button
                  type="button"
                  onClick={() => setCurrencySheet({ open: true, tab: "fiat", mode: "both", syncAsset: false })}
                  data-testid="wallet-overview-fiat-btn"
                  dir="ltr"
                  className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] inline-flex items-center gap-1 transition"
                >
                  <span>{hideBalance ? "••••" : fmtUsdApprox(overviewTotalUsdt)}</span>
                  <ChevronDown size={11} />
                </button>

                {/* Live Combined PNL Today (Spot + Futures) */}
                <button
                  type="button"
                  onClick={() => setAllocationOpen(true)}
                  style={{ color: ovPnl.text }}
                  className="inline-flex items-center gap-1 font-bold"
                >
                  <span className="font-sans text-[11px] text-[var(--ax-text3)]">PNL اليوم</span>
                  <span dir="ltr">
                    {hideBalance
                      ? "••••"
                      : `${fmtSignedFiat(overviewPnlUsdt)} (${formatSignedPct(overviewPnlPct)})`}
                  </span>
                  {ovPnl.dir === "up" && <TrendingUp size={12} />}
                  {ovPnl.dir === "down" && <TrendingDown size={12} />}
                </button>
              </div>

              {/* Overview Dual Profit Breakdown: Spot PNL % & Futures PNL % */}
              <div className="grid grid-cols-2 gap-2 pt-1.5" data-testid="overview-spot-futures-pnl">
                <button
                  type="button"
                  onClick={() => setWalletTab("spot")}
                  className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)]/45 px-3 py-2 flex items-center justify-between gap-1.5 text-[11px] transition"
                >
                  <span className="text-[var(--ax-text3)] font-bold shrink-0">أرباح الفوري</span>
                  <span dir="ltr" style={{ color: spPnl.text }} className="mono font-extrabold truncate">
                    {hideBalance
                      ? "••••"
                      : `${fmtSignedFiat(spotLiveMetrics.pnlUsdt)} (${formatSignedPct(spotLiveMetrics.pnlPct)})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWalletTab("futures")}
                  className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)]/45 px-3 py-2 flex items-center justify-between gap-1.5 text-[11px] transition"
                >
                  <span className="text-[var(--ax-text3)] font-bold shrink-0">أرباح الفيوتشر</span>
                  <span dir="ltr" style={{ color: fuPnl.text }} className="mono font-extrabold truncate">
                    {hideBalance
                      ? "••••"
                      : `${fmtSignedFiat(futuresLiveMetrics.todayPnlUsdt)} (${formatSignedPct(futuresLiveMetrics.todayPnlPct)})`}
                  </span>
                </button>
              </div>

              {/* Admin-Enabled Withdrawable Profit Window */}
              {withdrawableDisplayEnabled && (
                <div className="grid grid-cols-2 gap-2.5 pt-2.5" data-testid="withdrawable-balance-window">
                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)]">
                      <span className="font-bold">رصيد التداول</span>
                      <Lock size={12} className="text-[var(--ax-amber)]" />
                    </div>
                    <div dir="ltr" className="font-heading text-base font-extrabold mono text-[var(--ax-text)]">
                      {hideBalance ? "••••" : `${fmtUnitValue(totalTradingUsdt, 2)} ${displayUnit}`}
                    </div>
                    <div className="text-[10px] text-[var(--ax-text3)]">للتداول فقط</div>
                  </div>

                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[#0ECB81]/35 p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#0ECB81]">
                      <span className="font-bold">رصيد قابل للسحب</span>
                      <TrendingUp size={12} />
                    </div>
                    <div dir="ltr" className="font-heading text-base font-extrabold mono text-[#0ECB81]">
                      {hideBalance ? "••••" : `${fmtUnitValue(totalWithdrawableUsdt, 2)} ${displayUnit}`}
                    </div>
                    <div className="text-[10px] text-[var(--ax-text3)]">أرباح متاحة للسحب</div>
                  </div>
                </div>
              )}

              {/* 4 Square-Rounded Action Buttons: إيداع | سحب | نقل | تحويل */}
              <div className="grid grid-cols-4 gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => openDepositPicker("crypto")}
                  data-testid="wallet-deposit-btn"
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl btn-gold flex items-center justify-center text-[#090D16] shadow-sm group-hover:opacity-95 transition">
                    <ArrowDown size={21} strokeWidth={2.5} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">إيداع</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleWithdrawClick("crypto")}
                  data-testid="wallet-withdraw-btn"
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:border-[var(--ax-amber)]/60 transition">
                    <ArrowUp size={20} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">سحب</span>
                </button>

                <button
                  type="button"
                  onClick={() => openTransferModal("spot_to_futures")}
                  data-testid="overview-transfer-btn"
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:border-[var(--ax-amber)]/60 transition">
                    <Repeat size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">نقل</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConvertOpen(true)}
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:border-[var(--ax-amber)]/60 transition">
                    <Zap size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">تحويل</span>
                </button>
              </div>

              {renderActivityBanners()}
            </section>

            {/* Promo Banner Card (1/5) */}
            <button
              type="button"
              onClick={() => setPromoIdx((p) => (p + 1) % PROMO_SLIDES.length)}
              className="w-full rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[var(--ax-amber)]/40 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[var(--ax-amber)]/15 border border-[var(--ax-amber)]/30 text-[var(--ax-amber)] flex items-center justify-center font-extrabold text-[11px] mono shrink-0">
                  {activePromo.tag}
                </span>
                <span className="text-xs sm:text-[13px] font-bold text-[var(--ax-text)] truncate">
                  {activePromo.title}
                </span>
              </div>
              <span className="text-[11px] mono text-[var(--ax-text3)] shrink-0">{activePromo.step}</span>
            </button>

            {/* Account vs Crypto Sub-Tabs + Pie Chart Button */}
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-5 text-sm font-extrabold">
                  <button
                    type="button"
                    onClick={() => setOverviewSubView("account")}
                    className={
                      overviewSubView === "account"
                        ? "text-[var(--ax-text)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }
                  >
                    الحساب
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverviewSubView("crypto")}
                    className={`inline-flex items-center gap-1 ${
                      overviewSubView === "crypto"
                        ? "text-[var(--ax-text)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    <span>الكريبتو</span>
                    <Info size={13} className="text-[var(--ax-text3)]" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setAllocationOpen(true)}
                  aria-label="توزيع الأصول"
                  className="p-1.5 rounded-xl text-[var(--ax-text3)] hover:text-[var(--ax-amber)] hover:bg-[var(--ax-s1)] transition"
                >
                  <PieChart size={18} />
                </button>
              </div>

              {/* Sub-View A: 9 Account Breakdown Rows */}
              {overviewSubView === "account" ? (
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/45">
                  {overviewAccounts.map((acc) => {
                    const accPnl = getPnlColors(acc.pnlPct);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setWalletTab(acc.tab)}
                        className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/60 transition text-right"
                      >
                        <span className="font-heading text-[13.5px] font-bold text-[var(--ax-text)]">
                          {acc.label}
                        </span>
                        <div className="text-left mono">
                          <div dir="ltr" className="text-[13.5px] font-extrabold text-[var(--ax-text)]">
                            {hideBalance ? "••••" : `${fmtUnitValue(acc.valueUsdt, 2)} ${displayUnit}`}
                          </div>
                          {(Math.abs(acc.pnlPct) >= 0.0001 || Math.abs(acc.pnlUsdt || 0) >= 0.005) && (
                            <div dir="ltr" style={{ color: accPnl.text }} className="text-[10.5px] font-bold">
                              {hideBalance ? "••" : `${fmtSignedFiat(acc.pnlUsdt || 0)} (${formatSignedPct(acc.pnlPct)})`}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* Sub-View B: Combined Crypto Holdings across Spot + Futures */
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/45">
                  {availableCoins.slice(0, 12).map((c) => {
                    const pCol = getPnlColors(c.change24h);
                    return (
                      <button
                        key={c.symbol}
                        type="button"
                        onClick={() => navigate(`/chart?symbol=${c.symbol}`)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/60 transition"
                      >
                        <div className="flex items-center gap-2.5">
                          <CoinIcon symbol={c.symbol} image={c.image} sizeClass="w-8 h-8" />
                          <div className="text-right">
                            <div className="text-sm font-extrabold mono text-[var(--ax-text)]">{c.symbol}</div>
                            <div className="text-[11px] text-[var(--ax-text3)]">{c.name}</div>
                          </div>
                        </div>

                        <div className="text-left mono">
                          <div dir="ltr" className="text-sm font-extrabold text-[var(--ax-text)]">
                            {hideBalance ? "••••" : formatCompactNum(c.combinedBalance, 4)}
                          </div>
                          <div className="flex items-center justify-end gap-1.5 text-[11px]">
                            <span dir="ltr" style={{ color: pCol.text }} className="font-bold">
                              {formatSignedPct(c.change24h)}
                            </span>
                            <span dir="ltr" className="text-[var(--ax-text3)]">
                              {hideBalance ? "••" : fmtUsdApprox(c.combinedUsdValue)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Protection Fund Footer (Exact MEXC 1000147916) */}
              <button
                type="button"
                onClick={() => setProtectionOpen(true)}
                className="w-full py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--ax-text3)] hover:text-[var(--ax-amber)] transition"
              >
                <Shield size={13} className="text-[var(--ax-amber)]" />
                <span>صندوق الحماية بقيمة 100 مليون دولار</span>
                <ChevronLeft size={13} />
              </button>
            </section>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 2: العقود الفورية (SPOT — EXACT MEXC 1000147918 & 1000147920)    */}
        {/* ==================================================================== */}
        {walletTab === "spot" && (
          <div className="space-y-4">
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)]"
                >
                  <span>قيمة الأسهم</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>

                <div className="flex items-center gap-2.5 text-[var(--ax-text2)]">
                  <button
                    type="button"
                    onClick={() => setAllocationOpen(true)}
                    aria-label="تحليل التوزيع"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)] hover:text-[var(--ax-amber)]"
                  >
                    <PieChart size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryTab(deposits.length > 0 ? "deposits" : withdrawals.length > 0 ? "withdrawals" : "orders");
                      setHistoryOpen(true);
                    }}
                    aria-label="سجل الفوري"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)] hover:text-[var(--ax-amber)]"
                  >
                    <Clock size={17} />
                  </button>
                </div>
              </div>

              <div className="flex items-baseline gap-2 pt-0.5">
                <span dir="ltr" className="font-heading text-[36px] leading-none font-extrabold mono text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : fmtUnitValue(spotUsdt, 2)}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrencySheet({ open: true, tab: "crypto", mode: "both", syncAsset: false })}
                  className="inline-flex items-center gap-0.5 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <span>{displayUnit}</span>
                  <ChevronDown size={13} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCurrencySheet({ open: true, tab: "fiat", mode: "both", syncAsset: false })}
                dir="ltr"
                className="text-xs mono text-[var(--ax-text3)] hover:text-[var(--ax-text)] inline-flex items-center gap-1 transition"
              >
                <span>{hideBalance ? "••••" : fmtUsdApprox(spotUsdt)}</span>
                <ChevronDown size={11} />
              </button>

              {/* Spot PNL Today — Green for Profit, Red for Loss */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setHistoryTab("orders");
                    setHistoryOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold"
                >
                  <span className="text-[var(--ax-text3)]">PNL اليوم</span>
                  <span dir="ltr" style={{ color: spPnl.text }} className="mono font-extrabold">
                    {hideBalance
                      ? "••••"
                      : `${fmtSignedFiat(spotLiveMetrics.pnlUsdt)} (${formatSignedPct(
                          spotLiveMetrics.pnlPct
                        )})`}
                  </span>
                  {spPnl.dir === "up" && <TrendingUp size={13} color="#0ECB81" />}
                  {spPnl.dir === "down" && <TrendingDown size={13} color="#F6465D" />}
                  <ChevronLeft size={13} className="text-[var(--ax-text3)]" />
                </button>
                {!hideBalance && (Math.abs(spotLiveMetrics.realizedTodayUsdt) >= 0.005 || Math.abs(spotLiveMetrics.unrealizedUsdt) >= 0.005) && (
                  <div className="flex items-center gap-3 mt-1 text-[10.5px] mono">
                    <span className="text-[var(--ax-text3)] font-sans">
                      غير محقق:{" "}
                      <strong dir="ltr" style={{ color: getPnlColors(spotLiveMetrics.unrealizedUsdt).text }} className="mono">
                        {fmtSignedFiat(spotLiveMetrics.unrealizedUsdt)}
                      </strong>
                    </span>
                    <span className="text-[var(--ax-text3)] font-sans">
                      محقق اليوم:{" "}
                      <strong dir="ltr" style={{ color: getPnlColors(spotLiveMetrics.realizedTodayUsdt).text }} className="mono">
                        {fmtSignedFiat(spotLiveMetrics.realizedTodayUsdt)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* 4 Action Buttons */}
              <div className="grid grid-cols-4 gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => openDepositPicker("crypto")}
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl btn-gold flex items-center justify-center text-[#090D16]">
                    <ArrowDown size={21} strokeWidth={2.5} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">إيداع</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleWithdrawClick("crypto")}
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)]">
                    <ArrowUp size={20} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">سحب</span>
                </button>

                <button
                  type="button"
                  onClick={() => openTransferModal("spot_to_futures")}
                  data-testid="spot-transfer-btn"
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)]">
                    <Repeat size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">نقل</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConvertOpen(true)}
                  className="flex flex-col items-center gap-2 group"
                >
                  <span className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)]">
                    <Zap size={19} strokeWidth={2.2} />
                  </span>
                  <span className="text-xs font-bold text-[var(--ax-text)]">تحويل</span>
                </button>
              </div>

              {renderActivityBanners()}
            </section>

            {/* Dust Convert & Auto-Savings Card */}
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/50">
              <button
                type="button"
                onClick={() => setConvertOpen(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-xs font-bold hover:bg-[var(--ax-s2)]/50 transition"
              >
                <span className="inline-flex items-center gap-2 text-[var(--ax-text)]">
                  <Sparkles size={15} className="text-[var(--ax-amber)]" />
                  <span>تحويل الأصول الصغيرة إلى USDT</span>
                </span>
                <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
              </button>

              <div className="px-4 py-3.5 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-bold text-[var(--ax-text)]">
                  <PiggyBank size={15} className="text-[var(--ax-amber)]" />
                  <span>
                    المدخرات التلقائية، حتى <strong className="mono text-[var(--ax-amber)]">13%</strong> APR
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setWalletTab("savings")}
                  className="px-3.5 py-1.5 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] font-bold text-[var(--ax-text)] hover:border-[var(--ax-amber)]/60"
                >
                  ابدأ
                </button>
              </div>
            </div>

            {/* Spot Asset List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">قائمة الأصول</h2>
                <button
                  type="button"
                  onClick={() => setAssetSearchOpen((v) => !v)}
                  aria-label="بحث في الأصول"
                  className="p-1.5 rounded-xl text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                >
                  <Search size={18} />
                </button>
              </div>

              <div className="flex items-center gap-5 text-xs font-semibold text-[var(--ax-text2)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideSmallAssets}
                    onChange={(e) => setHideSmallAssets(e.target.checked)}
                    data-testid="toggle-zero"
                    className="rounded accent-[var(--ax-amber)]"
                  />
                  <span>إخفاء الأرصدة الصغيرة</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={compactList}
                    onChange={(e) => setCompactList(e.target.checked)}
                    className="rounded accent-[var(--ax-amber)]"
                  />
                  <span>قائمة مبسطة</span>
                </label>
              </div>

              {assetSearchOpen && (
                <div className="relative">
                  <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="ابحث عن عملة..."
                    className="w-full h-9 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus:border-[var(--ax-amber)] rounded-xl pr-9 pl-3 text-xs outline-none"
                  />
                </div>
              )}

              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/45">
                {spotListFiltered.map((c) => {
                  const pCol = getPnlColors(c.change24h);
                  const aprTag = SPOT_APR_BADGES[c.symbol];
                  return (
                    <div
                      key={c.symbol}
                      onClick={() => navigate(`/spot?symbol=${c.symbol}`)}
                      data-testid={`asset-${c.symbol}`}
                      className={`${
                        compactList ? "py-2.5" : "py-3.5"
                      } px-4 flex items-center justify-between gap-3 hover:bg-[var(--ax-s2)]/50 cursor-pointer transition`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CoinIcon symbol={c.symbol} image={c.image} sizeClass="w-8 h-8" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold mono text-[var(--ax-text)]">{c.symbol}</span>
                            <span
                              dir="ltr"
                              style={{ color: pCol.text, backgroundColor: pCol.bg }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-extrabold mono"
                            >
                              {formatSignedPct(c.change24h)}
                            </span>
                          </div>
                          {!compactList && (
                            <>
                              <div className="text-[11px] text-[var(--ax-text3)] truncate">{c.name}</div>
                              {aprTag && (
                                <span className="inline-flex items-center gap-0.5 mt-1 px-2 py-0.5 rounded bg-[var(--ax-amber)]/12 text-[var(--ax-amber)] text-[10px] font-bold">
                                  <span>{aprTag}</span>
                                  <ChevronLeft size={10} />
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-left mono shrink-0">
                        <div dir="ltr" className="text-sm font-extrabold text-[var(--ax-text)]">
                          {hideBalance ? "••••" : formatCompactNum(c.balance, 4)}
                        </div>
                        <div dir="ltr" className="text-[11px] text-[var(--ax-text3)]">
                          {hideBalance ? "••••" : fmtUsdApprox(c.usdValue)}
                        </div>
                        {c.balance > 0 && Math.abs(c.pnlUsdt) >= 0.005 && (
                          <div dir="ltr" style={{ color: getPnlColors(c.pnlUsdt).text }} className="text-[10.5px] font-bold">
                            {hideBalance ? "••" : fmtSignedFiat(c.pnlUsdt)}
                          </div>
                        )}
                        {withdrawableDisplayEnabled && c.withdrawable > 0 && (
                          <div className="text-[10px] text-[#0ECB81] font-bold mt-0.5">
                            {hideBalance ? "••" : `قابل للسحب: ${formatCompactNum(c.withdrawable, 2)}`}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 3: العقود الآجلة (FUTURES — EXACT MEXC 1000147922 & 1000147924)  */}
        {/* ==================================================================== */}
        {walletTab === "futures" && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)]"
                >
                  <span>قيمة الأسهم</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>

                <div className="flex items-center gap-2.5 text-[var(--ax-text2)]">
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryTab("orders");
                      setHistoryOpen(true);
                    }}
                    aria-label="سجل العقود"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)] hover:text-[var(--ax-amber)]"
                  >
                    <FileText size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => load(true)}
                    aria-label="تحديث"
                    className="p-1.5 rounded-xl hover:bg-[var(--ax-s1)] hover:text-[var(--ax-amber)]"
                  >
                    <Clock size={17} />
                  </button>
                </div>
              </div>

              <div className="flex items-baseline gap-2 pt-0.5">
                <span dir="ltr" className="font-heading text-[36px] leading-none font-extrabold mono text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : fmtUnitValue(futuresLiveMetrics.totalEquityUsdt, 2)}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrencySheet({ open: true, tab: "crypto", mode: "both", syncAsset: false })}
                  className="inline-flex items-center gap-0.5 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <span>{displayUnit}</span>
                  <ChevronDown size={13} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCurrencySheet({ open: true, tab: "fiat", mode: "both", syncAsset: false })}
                dir="ltr"
                className="text-xs mono text-[var(--ax-text3)] hover:text-[var(--ax-text)] inline-flex items-center gap-1 transition"
              >
                <span>{hideBalance ? "••••" : fmtUsdApprox(futuresLiveMetrics.totalEquityUsdt)}</span>
                <ChevronDown size={11} />
              </button>

              {/* Live Futures PNL Today — Strictly Futures Trades Only */}
              <div>
                <button
                  type="button"
                  onClick={() => navigate("/futures")}
                  className="inline-flex items-center gap-1.5 text-xs font-bold"
                >
                  <span className="text-[var(--ax-text3)]">PNL اليوم</span>
                  <span dir="ltr" style={{ color: fuPnl.text }} className="mono font-extrabold">
                    {hideBalance
                      ? "••••"
                      : `${fmtSignedFiat(futuresLiveMetrics.todayPnlUsdt)} (${formatSignedPct(
                          futuresLiveMetrics.todayPnlPct
                        )})`}
                  </span>
                  {fuPnl.dir === "up" && <TrendingUp size={13} color="#0ECB81" />}
                  {fuPnl.dir === "down" && <TrendingDown size={13} color="#F6465D" />}
                  <ChevronLeft size={13} className="text-[var(--ax-text3)]" />
                </button>
                {!hideBalance &&
                  (Math.abs(futuresLiveMetrics.realized24hUsdt) >= 0.005 ||
                    Math.abs(futuresLiveMetrics.unrealizedUsdt) >= 0.005) && (
                    <div className="flex items-center gap-3 mt-1 text-[10.5px] mono">
                      <span className="text-[var(--ax-text3)] font-sans">
                        غير محقق:{" "}
                        <strong
                          dir="ltr"
                          style={{ color: getPnlColors(futuresLiveMetrics.unrealizedUsdt).text }}
                          className="mono"
                        >
                          {fmtSignedFiat(futuresLiveMetrics.unrealizedUsdt)}
                        </strong>
                      </span>
                      <span className="text-[var(--ax-text3)] font-sans">
                        محقق اليوم:{" "}
                        <strong
                          dir="ltr"
                          style={{ color: getPnlColors(futuresLiveMetrics.realized24hUsdt).text }}
                          className="mono"
                        >
                          {fmtSignedFiat(futuresLiveMetrics.realized24hUsdt)}
                        </strong>
                      </span>
                    </div>
                  )}
              </div>

              {/* 2x2 Futures Summary Grid (Exact MEXC 1000147922) */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 pt-2.5 text-xs">
                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--ax-text3)]">PNL الغير محقق</div>
                  <div
                    dir="ltr"
                    style={{ color: fuUnrealPnl.text }}
                    className="text-sm font-extrabold mono inline-flex items-center gap-1"
                  >
                    <span>
                      {hideBalance
                        ? "••••"
                        : `${fmtSignedFiat(futuresLiveMetrics.unrealizedUsdt)} (${formatSignedPct(
                            futuresLiveMetrics.unrealizedPct
                          )})`}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--ax-text3)]">رصيد المحفظة</div>
                  <div dir="ltr" className="text-sm font-extrabold mono text-[var(--ax-text)]">
                    {hideBalance ? "••••" : formatCompactNum(futuresLiveMetrics.totalWalletUsdt, 2)}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--ax-text3)]">ما يعادل الهامش المتاح</div>
                  <div dir="ltr" className="text-sm font-extrabold mono text-[var(--ax-text)]">
                    {hideBalance ? "••••" : formatCompactNum(futuresLiveMetrics.walletFreeUsdt, 2)}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--ax-text3)]">
                    {withdrawableDisplayEnabled ? "أرباح قابلة للسحب" : "بونص"}
                  </div>
                  <div
                    dir="ltr"
                    className={`text-sm font-extrabold mono ${
                      withdrawableDisplayEnabled ? "text-[#0ECB81]" : "text-[var(--ax-text)]"
                    }`}
                  >
                    {hideBalance
                      ? "••••"
                      : formatCompactNum(
                          withdrawableDisplayEnabled ? totalWithdrawableUsdt : Number(user?.bonus_usdt || 0),
                          2
                        )}
                  </div>
                </div>
              </div>

              {/* 3 Rounded Pill Buttons: تداول | شراء كريبتو | نقل */}
              <div className="grid grid-cols-3 gap-2.5 pt-3">
                <Link
                  to="/futures"
                  className="h-10 rounded-full btn-gold text-xs sm:text-sm font-extrabold flex items-center justify-center"
                >
                  تداول
                </Link>

                {withdrawableDisplayEnabled ? (
                  <button
                    type="button"
                    onClick={() => handleWithdrawClick("crypto")}
                    className="h-10 rounded-full bg-[#0ECB81]/15 border border-[#0ECB81]/40 text-[#0ECB81] text-xs sm:text-sm font-extrabold"
                  >
                    سحب الأرباح
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDepositPicker("crypto")}
                    className="h-10 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] text-xs sm:text-sm font-bold"
                  >
                    شراء كريبتو
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openTransferModal("futures_to_spot")}
                  data-testid="futures-transfer-btn"
                  className="h-10 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] text-xs sm:text-sm font-bold"
                >
                  نقل
                </button>
              </div>

              {renderActivityBanners()}
            </section>

            {/* Futures Earn Banner */}
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-4 py-3.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-bold text-[var(--ax-text)]">
                <PiggyBank size={15} className="text-[var(--ax-amber)] shrink-0" />
                <span>
                  مدخرات العقود الآجلة مع ما يصل إلى{" "}
                  <strong className="mono text-[var(--ax-amber)]">26.50%</strong> APR
                </span>
              </span>
              <button
                type="button"
                onClick={() => setWalletTab("savings")}
                className="px-3.5 py-1.5 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] font-bold text-[var(--ax-text)] shrink-0"
              >
                ابدأ
              </button>
            </div>

            {/* Futures Assets List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">قائمة الأصول</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toast.info("خصم رسوم العقود الآجلة مفعّل لحسابك")}
                    className="px-3 py-1 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text2)]"
                  >
                    خصم رسوم VIP
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetSearchOpen((v) => !v)}
                    aria-label="بحث في أصول العقود"
                    className="p-1.5 text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                  >
                    <Search size={18} />
                  </button>
                </div>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideSmallAssets}
                  onChange={(e) => setHideSmallAssets(e.target.checked)}
                  className="rounded accent-[var(--ax-amber)]"
                />
                <span>إخفاء الأرصدة الصغيرة</span>
              </label>

              {assetSearchOpen && (
                <div className="relative">
                  <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="ابحث في أصول العقود الآجلة..."
                    className="w-full h-9 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus:border-[var(--ax-amber)] rounded-xl pr-9 pl-3 text-xs outline-none"
                  />
                </div>
              )}

              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/50">
                {futuresAssetsList.map((fa) => {
                  const fCol = getPnlColors(fa.unrealizedPnl);
                  return (
                    <div key={fa.symbol} className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <CoinIcon symbol={fa.symbol} sizeClass="w-7 h-7" />
                          <span className="text-sm font-extrabold mono text-[var(--ax-text)]">{fa.symbol}</span>
                        </div>
                        <span
                          dir="ltr"
                          style={{ color: fCol.text, backgroundColor: fCol.bg }}
                          className="px-2 py-0.5 rounded-md text-[11px] font-extrabold mono inline-flex items-center gap-1"
                        >
                          {fCol.dir === "up" && <TrendingUp size={11} />}
                          {fCol.dir === "down" && <TrendingDown size={11} />}
                          <span>{formatSignedPct(fa.pnlPct)}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
                        <div>
                          <div className="text-[11px] text-[var(--ax-text3)]">صافي الاستثمار</div>
                          <div dir="ltr" className="font-extrabold mono text-[var(--ax-text)] mt-0.5">
                            {hideBalance ? "••" : formatCompactNum(fa.netInvestment, 4)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--ax-text3)]">بونص</div>
                          <div dir="ltr" className="font-extrabold mono text-[var(--ax-text)] mt-0.5">
                            {hideBalance ? "••" : formatCompactNum(fa.bonus, 2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--ax-text3)]">PNL غير المحققة</div>
                          <div dir="ltr" style={{ color: fCol.text }} className="font-extrabold mono mt-0.5">
                            {hideBalance ? "••" : formatSignedMoney(fa.unrealizedPnl, "")}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--ax-text3)]">رصيد المحفظة</div>
                          <div dir="ltr" className="font-extrabold mono text-[var(--ax-text)] mt-0.5">
                            {hideBalance ? "••" : formatCompactNum(fa.walletTotal, 4)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[var(--ax-text3)]">الهامش المتاح</div>
                          <div dir="ltr" className="font-extrabold mono text-[var(--ax-text)] mt-0.5">
                            {hideBalance ? "••" : formatCompactNum(fa.availableMargin, 4)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 4: الفيات (FIAT — EXACT MEXC 1000147926 & 1000147928)            */}
        {/* ==================================================================== */}
        {walletTab === "fiat" && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)]"
                >
                  <span>قيمة الأسهم</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryTab("withdrawals");
                    setHistoryOpen(true);
                  }}
                  aria-label="سجل التحويلات البنكية"
                  className="p-1.5 rounded-xl text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                >
                  <FileText size={17} />
                </button>
              </div>

              <div className="flex items-baseline gap-2 pt-0.5">
                <span dir="ltr" className="font-heading text-[36px] leading-none font-extrabold mono text-[var(--ax-text)]">
                  {hideBalance ? "••••••" : fmtUnitValue(fiatUsdt, 2)}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrencySheet({ open: true, tab: "crypto", mode: "both", syncAsset: false })}
                  className="inline-flex items-center gap-0.5 text-sm font-extrabold mono text-[var(--ax-text)]"
                >
                  <span>{displayUnit}</span>
                  <ChevronDown size={13} />
                </button>
              </div>

              <div dir="ltr" className="text-xs mono text-[var(--ax-text3)] inline-flex items-center gap-1">
                <span>{hideBalance ? "••••" : fmtUsdApprox(fiatUsdt)}</span>
                <ChevronDown size={11} />
              </div>

              {/* 3 Pill Action Buttons: شراء كريبتو | بيع | نقل */}
              <div className="grid grid-cols-3 gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => openDepositPicker("bank")}
                  className="h-10 rounded-full btn-gold text-xs sm:text-sm font-extrabold"
                >
                  شراء كريبتو
                </button>
                <button
                  type="button"
                  onClick={() => handleWithdrawClick("bank")}
                  className="h-10 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] text-xs sm:text-sm font-bold"
                >
                  بيع
                </button>
                <button
                  type="button"
                  onClick={() => openTransferModal("spot_to_fiat")}
                  className="h-10 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] text-xs sm:text-sm font-bold"
                >
                  نقل
                </button>
              </div>
            </section>

            {/* Fiat Assets List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-extrabold text-[var(--ax-text)]">قائمة الأصول</h2>
                <button
                  type="button"
                  onClick={() => setAssetSearchOpen((v) => !v)}
                  className="p-1.5 text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                >
                  <Search size={18} />
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideSmallAssets}
                  onChange={(e) => setHideSmallAssets(e.target.checked)}
                  className="rounded accent-[var(--ax-amber)]"
                />
                <span>إخفاء الأرصدة الصغيرة</span>
              </label>

              {assetSearchOpen && (
                <div className="relative">
                  <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                  <input
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder="ابحث عن عملة ورقية..."
                    className="w-full h-9 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus:border-[var(--ax-amber)] rounded-xl pr-9 pl-3 text-xs outline-none"
                  />
                </div>
              )}

              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/50">
                {fiatAssetsList.map((f) => (
                  <div key={f.symbol} className="p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-8 h-8 rounded-full border flex items-center justify-center font-extrabold text-xs ${f.bgClass}`}
                        >
                          {f.badge}
                        </span>
                        <span className="text-sm font-extrabold mono text-[var(--ax-text)]">{f.symbol}</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-bold">
                          الفيات
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          f.isTransferredCoin ? openTransferModal("fiat_to_spot") : openDepositPicker("bank")
                        }
                        className="px-4 py-1.5 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-amber)] hover:text-[#090D16] border border-[var(--ax-border)] text-xs font-bold transition"
                      >
                        {f.isTransferredCoin ? "نقل" : "إيداع"}
                      </button>
                    </div>

                    <div className="flex items-start justify-between">
                      <span className="text-[var(--ax-text3)] font-semibold">المجموع</span>
                      <div className="text-left mono">
                        <div dir="ltr" className="text-sm font-extrabold text-[var(--ax-text)]">
                          {hideBalance ? "••" : formatCompactNum(f.total, 2)}
                        </div>
                        <div dir="ltr" className="text-[10.5px] text-[var(--ax-text3)]">
                          {hideBalance ? "••" : fmtUsdApprox(f.usdVal)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ax-text3)] font-semibold">متاح</span>
                      <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                        {hideBalance ? "••" : formatCompactNum(f.available, 2)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ax-text3)] font-semibold">مجمدة</span>
                      <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                        {hideBalance ? "••" : formatCompactNum(f.frozen, 2)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TAB 5: مدخرات (SAVINGS / EARN — EXACT MEXC 1000147930)               */}
        {/* ==================================================================== */}
        {walletTab === "savings" && (
          <div className="space-y-4">
            <section className="space-y-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)]"
                >
                  <span>صافي الاستثمار</span>
                  {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>

                <div className="flex items-baseline gap-2 pt-0.5">
                  <span dir="ltr" className="font-heading text-[36px] leading-none font-extrabold mono text-[var(--ax-text)]">
                    {hideBalance ? "••••" : fmtUnitValue(savingsUsdt, 2)}
                  </span>
                  <span className="text-sm font-extrabold mono text-[var(--ax-text)]">{displayUnit}</span>
                </div>

                <div dir="ltr" className="text-xs mono text-[var(--ax-text3)]">
                  {hideBalance ? "••••" : fmtUsdApprox(savingsUsdt)}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-1 text-xs">
                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--ax-text3)]">الفائدة المستحقة</div>
                  <div className="inline-flex items-center gap-1 font-extrabold mono text-[#0ECB81]">
                    <span dir="ltr">0.00 USD</span>
                    <ChevronLeft size={12} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--ax-text3)]">فوائد الأمس</div>
                  <div dir="ltr" className="font-extrabold mono text-[var(--ax-text)]">
                    0.00 USD
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openDepositPicker("crypto")}
                className="w-full h-11 rounded-full btn-gold text-sm font-extrabold"
              >
                انتقل إلى المدخرات
              </button>

              {/* 4 Savings Shortcut Icons */}
              <div className="grid grid-cols-4 gap-2 pt-2">
                {[
                  { label: "مدخرات AuraX", icon: PiggyBank },
                  { label: "الاستثمار المزدوج", icon: Layers },
                  { label: "قروض AuraX", icon: Coins },
                  { label: "مدخرات العقود", icon: TrendingUp },
                ].map((item) => {
                  const Ic = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => toast.info(`${item.label}: أودع رصيداً لتفعيل العائد اليومي`)}
                      className="flex flex-col items-center gap-1.5 text-center"
                    >
                      <span className="w-11 h-11 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)]">
                        <Ic size={18} />
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--ax-text2)] leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Auto-Savings Promo Card */}
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold text-[var(--ax-text)]">
                  المدخرات التلقائية، حتى <span className="mono text-[var(--ax-amber)]">13% APR</span>
                </div>
                <div className="text-[11px] text-[var(--ax-text3)]">اربح من أصولك الخاملة يومياً</div>
              </div>
              <button
                type="button"
                onClick={() => openDepositPicker("crypto", "USDT")}
                className="px-4 py-1.5 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] shrink-0"
              >
                ابدأ
              </button>
            </div>

            {/* Recommended Products */}
            <section className="space-y-2.5">
              <h3 className="font-heading text-sm font-extrabold text-[var(--ax-text)]">موصى به</h3>
              <p className="text-xs text-[var(--ax-text3)]">
                لا توجد محتفظات بعد. ابدأ الاستثمار الآن واستثمر في أصولك الخاملة.
              </p>

              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3">
                <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] pb-1 border-b border-[var(--ax-border)]/50">
                  <span>الكريبتو</span>
                  <span>نسبة APR التقديري</span>
                </div>

                <div className="divide-y divide-[var(--ax-border)]/45">
                  {SAVINGS_RECOMMENDED.map((prod) => (
                    <button
                      key={prod.symbol}
                      type="button"
                      onClick={() => openDepositPicker("crypto", prod.symbol)}
                      className="w-full py-3 flex items-center justify-between hover:opacity-85 transition"
                    >
                      <div className="flex items-center gap-2.5">
                        <CoinIcon symbol={prod.symbol} sizeClass="w-8 h-8" />
                        <div className="text-right">
                          <div className="text-sm font-extrabold mono text-[var(--ax-text)]">{prod.symbol}</div>
                          <div className="text-[11px] text-[var(--ax-text3)]">{prod.label}</div>
                        </div>
                      </div>
                      <span dir="ltr" className="text-sm font-extrabold mono text-[#0ECB81]">
                        حد أقصى {prod.apr}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ==================================================================== */}
        {/* TABS 6 & 7: CFD & سوق التوقعات (ISOLATED CLEAN ACCOUNT VIEWS)        */}
        {/* ==================================================================== */}
        {(walletTab === "cfd" || walletTab === "prediction") && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="text-xs font-semibold text-[var(--ax-text2)]">
                {walletTab === "cfd" ? "إجمالي أصول حساب CFD" : "إجمالي أصول سوق التوقعات"}
              </div>
              <div className="flex items-baseline gap-2">
                <span dir="ltr" className="font-heading text-[36px] leading-none font-extrabold mono text-[var(--ax-text)]">
                  {hideBalance
                    ? "••••"
                    : walletTab === "prediction"
                    ? fmtUnitValue(predictionUsdt, 2)
                    : "0"}
                </span>
                <span className="text-sm font-extrabold mono text-[var(--ax-text)]">{displayUnit}</span>
              </div>
              <div dir="ltr" className="text-xs mono text-[var(--ax-text3)]">
                {hideBalance
                  ? "••••"
                  : walletTab === "prediction"
                  ? fmtUsdApprox(predictionUsdt)
                  : "≈ 0 USD"}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3">
                <Link
                  to={walletTab === "cfd" ? "/futures" : "/markets"}
                  className="h-10 rounded-full btn-gold text-xs font-extrabold flex items-center justify-center"
                >
                  {walletTab === "cfd" ? "فتح سوق CFD" : "استعراض الأسواق"}
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    openTransferModal(walletTab === "prediction" ? "spot_to_prediction" : "spot_to_futures")
                  }
                  className="h-10 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)]"
                >
                  نقل رصيد
                </button>
              </div>
            </section>

            {walletTab === "prediction" && predictionAssetsList.length > 0 ? (
              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/50">
                {predictionAssetsList.map((item) => (
                  <div key={item.symbol} className="p-4 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-8 h-8 rounded-full border flex items-center justify-center font-extrabold text-xs mono ${
                          item.symbol === "USDT"
                            ? "bg-[#26A17B]/20 text-[#26A17B] border-[#26A17B]/35"
                            : "bg-purple-500/20 text-purple-300 border-purple-500/35"
                        }`}
                      >
                        {item.symbol === "USDT" ? "₮" : item.symbol.slice(0, 2)}
                      </span>
                      <div>
                        <div className="text-sm font-extrabold mono text-[var(--ax-text)]">{item.symbol}</div>
                        <div className="text-[10.5px] text-[var(--ax-text3)]">سوق التوقعات</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-left mono">
                        <div dir="ltr" className="text-sm font-extrabold text-[var(--ax-text)]">
                          {hideBalance ? "••" : formatCompactNum(item.total, 4)}
                        </div>
                        <div dir="ltr" className="text-[10.5px] text-[var(--ax-text3)]">
                          {hideBalance ? "••" : fmtUsdApprox(item.usdVal)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openTransferModal("prediction_to_spot")}
                        className="px-3.5 py-1.5 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-amber)] hover:text-[#090D16] border border-[var(--ax-border)] text-xs font-bold transition"
                      >
                        نقل
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-6 text-center space-y-2">
                <div className="text-sm font-extrabold text-[var(--ax-text)]">
                  {walletTab === "cfd" ? "لا توجد مراكز CFD مفتوحة حالياً" : "لا توجد مراكز توقعات نشطة حالياً"}
                </div>
                <p className="text-xs text-[var(--ax-text3)]">
                  يمكنك نقل الأرصدة من العقود الفورية في أي وقت والبدء بالتداول الفوري أو الآجل.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ====================================================================== */}
      {/* DRAWER 1: WALLET MENU (☰ — CURRENCY SWITCH, THEME, FEES, REFERRAL)     */}
      {/* ====================================================================== */}
      {menuOpen && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-5 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))] space-y-4"
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-extrabold">إعدادات وأدوات المحفظة</h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <AssetsCurrencyToggle user={user} onCurrencyChanged={handleCurrencyChanged} />

              <button
                type="button"
                onClick={toggleTheme}
                className="px-3 py-1.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold inline-flex items-center gap-1.5"
              >
                {isDark ? <Sun size={14} className="text-[var(--ax-amber)]" /> : <Moon size={14} className="text-[var(--ax-amber)]" />}
                <span>{isDark ? "الوضع النهاري" : "الوضع الليلي"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  load(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                <span>تحديث الأرصدة</span>
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setHistoryTab("orders");
                  setHistoryOpen(true);
                }}
                className="w-full p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-between text-xs font-bold"
              >
                <span className="inline-flex items-center gap-2">
                  <Clock size={15} className="text-[var(--ax-amber)]" />
                  <span>سجل الإيداع والسحب والأوامر ({deposits.length + withdrawals.length + orders.length})</span>
                </span>
                <ChevronLeft size={14} />
              </button>

              {showReleaseFeeLink && (
                <Link
                  to="/verification-fees"
                  onClick={() => setMenuOpen(false)}
                  data-testid="wallet-verify-link"
                  className="w-full p-3 rounded-xl bg-[var(--ax-amber)]/12 border border-[var(--ax-amber)]/35 flex items-center justify-between text-xs font-extrabold text-[var(--ax-amber)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck size={15} />
                    <span>صفحة رسوم التحرير والتحقق</span>
                  </span>
                  <ChevronLeft size={14} />
                </Link>
              )}

              {referralLink && (
                <div className="p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-[var(--ax-text2)]">
                      <Share2 size={13} className="text-[var(--ax-amber)]" />
                      <span>رابط إحالتك</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyField(referralLink, "ref_link", "تم نسخ رابط الإحالة")}
                      className="text-[var(--ax-amber)] inline-flex items-center gap-1"
                    >
                      <Copy size={12} /> نسخ
                    </button>
                  </div>
                  <div dir="ltr" className="mono text-[10.5px] text-[var(--ax-text3)] break-all">
                    {referralLink}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 2: ASSET ALLOCATION PIE CHART + PNL BREAKDOWN                    */}
      {/* ====================================================================== */}
      {allocationOpen && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setAllocationOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-5 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))] space-y-4"
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-extrabold">توزيع الأصول وتحليل PNL</h3>
              <button
                type="button"
                onClick={() => setAllocationOpen(false)}
                className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] space-y-1">
                <div className="text-[var(--ax-text3)]">PNL العقود الفورية</div>
                <div dir="ltr" style={{ color: spPnl.text }} className="font-extrabold mono text-sm">
                  {fmtSignedFiat(spotLiveMetrics.pnlUsdt)} ({formatSignedPct(spotLiveMetrics.pnlPct)})
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] space-y-1">
                <div className="text-[var(--ax-text3)]">PNL العقود الآجلة</div>
                <div dir="ltr" style={{ color: fuPnl.text }} className="font-extrabold mono text-sm">
                  {fmtSignedFiat(futuresLiveMetrics.todayPnlUsdt)} ({formatSignedPct(futuresLiveMetrics.todayPnlPct)})
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { label: "العقود الفورية", val: spotUsdt, color: "#F5B900" },
                { label: "العقود الآجلة", val: futuresLiveMetrics.totalEquityUsdt, color: "#0ECB81" },
                { label: "الفيات", val: fiatExtraUsdt, color: "#38BDF8" },
                { label: "سوق التوقعات", val: predictionUsdt, color: "#A855F7" },
              ].map((item) => {
                const pct = overviewTotalUsdt > 0 ? Math.min(100, (item.val / overviewTotalUsdt) * 100) : 0;
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--ax-text)]">{item.label}</span>
                      <span dir="ltr" className="mono text-[var(--ax-text2)]">
                        {fmtUnitValue(item.val, 2)} {displayUnit} ({pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--ax-s2)] overflow-hidden">
                      <div style={{ width: `${pct}%`, backgroundColor: item.color }} className="h-full rounded-full" />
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
      {/* MODAL 3: EXACT MEXC DEPOSIT & WITHDRAWAL HISTORY PAGE                  */}
      {/* ====================================================================== */}
      {historyOpen && !activeDepositReceipt && !activeWithdrawReceipt && (
        <ModalPortal>
        <div
          style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
          className="fixed inset-0 z-[1000] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col overscroll-contain"
          dir="rtl"
        >
          <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
            {/* Header */}
            <div className="flex items-center justify-between py-3">
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-1.5 text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                aria-label="رجوع"
              >
                <ChevronRight size={22} />
              </button>
              <h3 className="font-heading text-base font-extrabold">السجل</h3>
              <button
                type="button"
                onClick={() => load(true)}
                className="p-1.5 text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                aria-label="تحديث"
              >
                <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              </button>
            </div>

            {/* MEXC History Tabs: إيداع | سحب | الأوامر */}
            <div className="flex items-center gap-6 border-b border-[var(--ax-border)] text-sm font-bold pt-1">
              {[
                { id: "deposits", label: `إيداع (${deposits.length})` },
                { id: "withdrawals", label: `سحب (${withdrawals.length})` },
                { id: "orders", label: `الأوامر (${orders.length})` },
              ].map((ht) => {
                const active = historyTab === ht.id;
                return (
                  <button
                    key={ht.id}
                    type="button"
                    onClick={() => setHistoryTab(ht.id)}
                    className={`pb-2.5 relative transition ${
                      active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {ht.label}
                    {active && (
                      <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[var(--ax-amber)]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* List Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/50 pt-2 pb-[calc(24px+env(safe-area-inset-bottom))]">
              {historyTab === "deposits" && (
                deposits.length ? (
                  deposits.map((dep) => {
                    const nMeta = getNetworkMeta(dep.network);
                    return (
                      <button
                        key={dep.id}
                        type="button"
                        onClick={() => {
                          setReceiptRating(0);
                          setActiveDepositReceipt(dep);
                        }}
                        className="w-full py-3.5 px-1 flex items-center justify-between gap-3 hover:bg-[var(--ax-s1)] rounded-xl transition text-right"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CoinIcon symbol={dep.currency} sizeClass="w-8 h-8" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-extrabold mono text-[var(--ax-text)]">
                                {dep.currency}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold mono text-[var(--ax-text3)]">
                                {nMeta.short}
                              </span>
                            </div>
                            <div dir="ltr" className="text-[11px] mono text-[var(--ax-text3)] mt-0.5 text-right">
                              {formatDeviceDateFirst(dep.created_at)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-left">
                            <div dir="ltr" className="text-sm font-extrabold mono text-[var(--ax-text)]">
                              +{formatReceiptAmount(dep.amount)}
                            </div>
                            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0ECB81] mt-0.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#0ECB81]" />
                              <span>تم الإيداع بنجاح</span>
                            </div>
                          </div>
                          <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="py-16 text-center text-xs text-[var(--ax-text3)]">
                    لا توجد عمليات إيداع مسجّلة بعد
                  </div>
                )
              )}

              {historyTab === "withdrawals" && (
                withdrawals.length ? (
                  withdrawals.map((w) => {
                    const nMeta = getNetworkMeta(w.network);
                    const isDone = w.status === "completed";
                    const isPend = w.status === "pending";
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setReceiptRating(0);
                          setActiveWithdrawReceipt(w);
                        }}
                        className="w-full py-3.5 px-1 flex items-center justify-between gap-3 hover:bg-[var(--ax-s1)] rounded-xl transition text-right"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CoinIcon symbol={w.currency} sizeClass="w-8 h-8" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-extrabold mono text-[var(--ax-text)]">
                                {w.currency}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold mono text-[var(--ax-text3)]">
                                {nMeta.short}
                              </span>
                            </div>
                            <div dir="ltr" className="text-[11px] mono text-[var(--ax-text3)] mt-0.5 text-right">
                              {formatDeviceDateFirst(w.created_at)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-left">
                            <div dir="ltr" className="text-sm font-extrabold mono text-[var(--ax-text)]">
                              -{formatReceiptAmount(w.amount)}
                            </div>
                            <div
                              className={`inline-flex items-center gap-1 text-[11px] font-bold mt-0.5 ${
                                isDone
                                  ? "text-[#0ECB81]"
                                  : isPend
                                  ? "text-[#F97316]"
                                  : "text-[#F6465D]"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isDone
                                    ? "bg-[#0ECB81]"
                                    : isPend
                                    ? "bg-[#EA580C]"
                                    : "bg-[#F6465D]"
                                }`}
                              />
                              <span>
                                {{
                                  pending: "قيد المعالجة",
                                  completed: "مكتمل",
                                  rejected: "مرفوض",
                                  cancelled: "ملغي",
                                }[w.status] || w.status}
                              </span>
                            </div>
                          </div>
                          <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="py-16 text-center text-xs text-[var(--ax-text3)]">
                    لا توجد عمليات سحب مسجّلة بعد
                  </div>
                )
              )}

              {historyTab === "orders" && (
                orders.length ? (
                  orders.map((o) => {
                    const baseSym = String(o.pair || "").split(/[/_-]/)[0].toUpperCase();
                    const livePx = Number(priceBySymbol[baseSym] || 0);
                    const orderPx = Number(o.price || 0);
                    const isShort = ["sell", "short"].includes(String(o.side || "").toLowerCase());
                    const calcPct =
                      orderPx > 0 && livePx > 0
                        ? isShort
                          ? ((orderPx - livePx) / orderPx) * 100
                          : ((livePx - orderPx) / orderPx) * 100
                        : 0;
                    const pCol = getPnlColors(calcPct);
                    return (
                      <div key={o.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-extrabold mono text-[var(--ax-text)]">
                            {o.pair}{" "}
                            <span style={{ color: isShort ? "#F6465D" : "#0ECB81" }}>
                              ({{ buy: "شراء", sell: "بيع", long: "Long", short: "Short" }[o.side] || o.side})
                            </span>
                          </div>
                          <div className="text-[10.5px] text-[var(--ax-text3)] mono mt-0.5">
                            {o.market === "spot" ? "فوري" : `آجل ${o.leverage}x`} • {formatDeviceDateFirst(o.created_at)}
                          </div>
                        </div>
                        <div className="text-left mono">
                          <div className="font-bold text-[var(--ax-text)]">
                            {o.amount} @ {fmtVal(o.price)}
                          </div>
                          <span
                            dir="ltr"
                            style={{ color: pCol.text, backgroundColor: pCol.bg }}
                            className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-extrabold"
                          >
                            {formatSignedPct(calcPct)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-16 text-center text-xs text-[var(--ax-text3)]">لا توجد أوامر بعد</div>
                )
              )}
            </div>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* FULL-SCREEN RECEIPT A: تفاصيل الإيداع (EXACT MEXC 1000146102.jpg)      */}
      {/* ====================================================================== */}
      {activeDepositReceipt && (() => {
        const dep = activeDepositReceipt;
        const nMeta = getNetworkMeta(dep.network);
        const explorerUrl = nMeta.explorer && dep.tx_hash ? `${nMeta.explorer}${dep.tx_hash}` : "";

        return (
          <ModalPortal>
          <div
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1050] bg-[var(--ax-bg)] text-[var(--ax-text)] overflow-y-auto pb-[calc(40px+env(safe-area-inset-bottom))]"
            dir="rtl"
          >
            <div className="max-w-[560px] mx-auto px-4 space-y-5">
              {/* Top Bar */}
              <div className="flex items-center justify-between py-2">
                <button
                  type="button"
                  onClick={() => setActiveDepositReceipt(null)}
                  className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                  aria-label="رجوع"
                >
                  <ChevronRight size={22} />
                </button>
                <h2 className="font-heading text-base font-extrabold">تفاصيل الإيداع</h2>
                <button
                  type="button"
                  onClick={() => navigate("/account")}
                  className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                  aria-label="الدعم"
                >
                  <Headphones size={20} />
                </button>
              </div>

              {/* Hero Amount + Green Check */}
              <div className="text-center space-y-2.5 pt-2">
                <div dir="ltr" className="font-heading text-[34px] font-extrabold mono tracking-tight text-[var(--ax-text)]">
                  {dep.currency} {formatReceiptAmount(dep.amount)}
                </div>
                <div className="inline-flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#0ECB81]">
                  <CheckCircle2 size={18} className="fill-[#0ECB81] text-[var(--ax-bg)]" />
                  <span>تم الإيداع بنجاح</span>
                </div>
              </div>

              {/* AuraX Subtitle */}
              <p className="text-xs text-[var(--ax-text3)] text-right leading-relaxed px-1">
                تم إيداع المبلغ في حساب <strong className="text-[var(--ax-text2)]">AuraX</strong> الخاص بك. اعرض التفاصيل في المحافظ.
              </p>

              {/* Details Card */}
              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-4 text-xs">
                {/* الشبكة */}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">الشبكة</span>
                  <div className="text-left">
                    <div dir="ltr" className="font-extrabold mono text-sm text-[var(--ax-text)]">
                      {nMeta.short}
                    </div>
                    <div dir="ltr" className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                      {nMeta.full}
                    </div>
                  </div>
                </div>

                {/* رقم المعاملة TxID */}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">رقم المعاملة TxID</span>
                  <button
                    type="button"
                    onClick={() => handleCopyField(dep.tx_hash, `dep_tx_${dep.id}`, "تم نسخ رقم المعاملة TxID")}
                    className="flex items-start gap-1.5 text-left min-w-0 hover:opacity-80"
                  >
                    <span dir="ltr" className="mono font-semibold text-[var(--ax-text)] break-all leading-relaxed">
                      {dep.tx_hash || "—"}
                    </span>
                    <Copy size={13} className="text-[var(--ax-text3)] shrink-0 mt-1" />
                  </button>
                </div>

                {/* العنوان */}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">العنوان</span>
                  <button
                    type="button"
                    onClick={() => handleCopyField(dep.address, `dep_addr_${dep.id}`, "تم نسخ عنوان الإيداع")}
                    className="flex items-start gap-1.5 text-left min-w-0 hover:opacity-80"
                  >
                    <span dir="ltr" className="mono font-semibold text-[#3B82F6] break-all leading-relaxed">
                      {dep.address || "—"}
                    </span>
                    <Copy size={13} className="text-[var(--ax-text3)] shrink-0 mt-1" />
                  </button>
                </div>

                {/* الوقت (Device Local Time) */}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">الوقت</span>
                  <span dir="ltr" className="mono font-semibold text-[var(--ax-text)]">
                    {formatDeviceTimeFirst(dep.created_at)}
                  </span>
                </div>

                {/* الاستعلام عن البلوكتشين */}
                <div className="flex items-center justify-between gap-4 pt-1 border-t border-[var(--ax-border)]/40">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">الاستعلام عن البلوكتشين</span>
                  {explorerUrl ? (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                    >
                      <span>مستكشف البلوكتشين</span>
                      <Link2 size={14} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCopyField(dep.tx_hash, `dep_exp_${dep.id}`, "تم نسخ رقم المعاملة للاستعلام")}
                      className="inline-flex items-center gap-1.5 font-bold text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                    >
                      <span>مستكشف البلوكتشين</span>
                      <Link2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Ease of Deposit Rating (1..7) */}
              <div className="space-y-3 pt-2">
                <div className="text-sm font-bold text-[var(--ax-text)]">
                  ما مدى سهولة عملية الإيداع بالنسبة لك؟
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)]">
                  <span>صعبة</span>
                  <span>سهلة</span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setReceiptRating(n);
                        toast.success("شكراً لتقييمك تجربة AuraX");
                      }}
                      className={`h-10 rounded-xl text-sm font-extrabold mono transition ${
                        receiptRating === n
                          ? "btn-gold text-[#090D16]"
                          : "bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text)] hover:border-[var(--ax-amber)]/60"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </ModalPortal>
        );
      })()}

      {/* ====================================================================== */}
      {/* FULL-SCREEN RECEIPT B: تفاصيل السحب (PENDING 1000145943 & DONE 1000146104) */}
      {/* ====================================================================== */}
      {activeWithdrawReceipt && (() => {
        const w = activeWithdrawReceipt;
        const nMeta = getNetworkMeta(w.network);
        const isPending = w.status === "pending";
        const isCompleted = w.status === "completed";
        const wFee = Number(w.fee ?? (w.method === "bank_transfer" ? 0 : 0.01));
        const isAddrSaved = savedAddresses.includes(w.address);
        const explorerUrl = nMeta.explorer && w.tx_hash ? `${nMeta.explorer}${w.tx_hash}` : "";

        return (
          <ModalPortal>
          <div
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1050] bg-[var(--ax-bg)] text-[var(--ax-text)] overflow-y-auto pb-[calc(40px+env(safe-area-inset-bottom))]"
            dir="rtl"
          >
            {/* Transient Centered Dark Toast Overlay: ✓ تم تقديم طلب السحب */}
            {submitOverlayVisible && (
              <div className="fixed inset-0 z-[1100] pointer-events-none flex items-center justify-center p-4">
                <div className="bg-[#1C212D]/95 border border-white/10 rounded-2xl px-6 py-5 shadow-2xl flex flex-col items-center gap-2.5 text-center">
                  <span className="w-10 h-10 rounded-full bg-white text-[#11151E] flex items-center justify-center">
                    <Check size={22} strokeWidth={3} />
                  </span>
                  <span className="text-sm font-extrabold text-white">تم تقديم طلب السحب</span>
                </div>
              </div>
            )}

            <div className="max-w-[560px] mx-auto px-4 space-y-5">
              {/* Top Bar */}
              <div className="flex items-center justify-between py-2">
                <button
                  type="button"
                  onClick={() => setActiveWithdrawReceipt(null)}
                  className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                  aria-label="رجوع"
                >
                  <ChevronRight size={22} />
                </button>
                <h2 className="font-heading text-base font-extrabold">تفاصيل السحب</h2>
                <button
                  type="button"
                  onClick={() => navigate("/account")}
                  className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                  aria-label="الدعم"
                >
                  <Headphones size={20} />
                </button>
              </div>

              {/* Hero Amount + Status Badge */}
              <div className="text-center space-y-2.5 pt-2">
                <div dir="ltr" className="font-heading text-[34px] font-extrabold mono tracking-tight text-[var(--ax-text)]">
                  {formatReceiptAmount(w.amount)} {w.currency}
                </div>

                {isCompleted ? (
                  <div className="inline-flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#0ECB81]">
                    <CheckCircle2 size={18} className="fill-[#0ECB81] text-[var(--ax-bg)]" />
                    <span>مكتمل</span>
                  </div>
                ) : isPending ? (
                  <div className="inline-flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#60A5FA]">
                    <Clock size={17} />
                    <span>قيد المعالجة</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center justify-center gap-1.5 text-sm font-extrabold text-[#F6465D]">
                    <X size={17} />
                    <span>{w.status === "cancelled" ? "تم الإلغاء" : "مرفوض"}</span>
                  </div>
                )}
              </div>

              {/* PENDING 3-Step Vertical Timeline + Cancel Button (Exact 1000145943.jpg) */}
              {isPending && (
                <div className="flex items-start justify-between gap-3 pt-1">
                  <div className="space-y-0 text-xs flex-1">
                    {/* Step 1 */}
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center pt-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--ax-text)]" />
                        <span className="w-[1.5px] h-9 bg-[var(--ax-text)]/50 my-1" />
                      </div>
                      <div className="pb-2">
                        <div className="font-extrabold text-[var(--ax-text)]">تم تقديم طلب السحب</div>
                        <div dir="ltr" className="mono text-[11px] text-[var(--ax-text3)] mt-0.5 text-right">
                          {formatDeviceTimeFirst(w.created_at)}
                        </div>
                      </div>
                    </div>

                    {/* Step 2 */}
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center pt-1">
                        <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--ax-text)] bg-transparent" />
                        <span className="w-[1.5px] h-9 bg-[var(--ax-border)] my-1" />
                      </div>
                      <div className="pb-2">
                        <div className="font-extrabold text-[var(--ax-text)]">قيد المعالجة</div>
                        <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                          الوقت المقدر:{" "}
                          <span dir="ltr" className="mono">
                            {formatDeviceTimeFirst(w.created_at, 14)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Step 3 */}
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center pt-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--ax-border)]" />
                      </div>
                      <div className="font-bold text-[var(--ax-text3)]">اكتمل السحب</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={cancelBusy}
                    onClick={() => handleCancelWithdrawal(w)}
                    className="px-4 py-2 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] shrink-0 disabled:opacity-50"
                  >
                    {cancelBusy ? "جارٍ الإلغاء…" : "إلغاء السحب"}
                  </button>
                </div>
              )}

              {/* COMPLETED Notice + Help Links (Exact 1000146104.jpg) */}
              {isCompleted && (
                <div className="space-y-2 text-xs text-right px-1">
                  <p className="text-[var(--ax-text3)] leading-relaxed">
                    تم إرسال أصولك بنجاح من <strong className="text-[var(--ax-text2)]">AuraX</strong> إلى عنوان السحب الخاص بك. يرجى التحقق من المنصة المستلمة.
                  </p>
                  <div className="flex flex-col items-start gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        toast.info("قد تستغرق تأكيدات الشبكة بضع دقائق حتى تظهر في المنصة المستلمة.")
                      }
                      className="text-[#3B82F6] font-bold hover:underline"
                    >
                      لماذا لم تصل معاملتي؟
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/account")}
                      className="text-[#3B82F6] font-bold hover:underline"
                    >
                      الإبلاغ عن الاحتيال
                    </button>
                  </div>
                </div>
              )}

              {/* Withdrawal Details Card */}
              <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-4 text-xs">
                {/* الشبكة */}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">الشبكة</span>
                  <div className="text-left">
                    <div dir="ltr" className="font-extrabold mono text-sm text-[var(--ax-text)]">
                      {nMeta.short}
                    </div>
                    <div dir="ltr" className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                      {nMeta.full}
                    </div>
                  </div>
                </div>

                {/* العنوان + حفظ */}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">العنوان</span>
                  <div className="text-left space-y-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleCopyField(w.address, `wdr_addr_${w.id}`, "تم نسخ عنوان السحب")}
                      className="flex items-start justify-end gap-1.5 hover:opacity-80"
                    >
                      <span dir="ltr" className="mono font-semibold text-[#3B82F6] break-all leading-relaxed">
                        {w.address || "—"}
                      </span>
                      <Copy size={13} className="text-[var(--ax-text3)] shrink-0 mt-1" />
                    </button>

                    {!isAddrSaved ? (
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-[11px] text-[#D97706]">
                          لم يتم حفظ هذا العنوان في إدارة العناوين
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSaveAddress(w.address)}
                          className="px-4 py-1 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text)]"
                        >
                          حفظ
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#0ECB81] font-bold">✓ تم حفظ العنوان</div>
                    )}
                  </div>
                </div>

                {/* رقم المعاملة TxID (Only when Completed) */}
                {isCompleted && w.tx_hash && (
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-[var(--ax-text3)] font-semibold shrink-0">رقم المعاملة TxID</span>
                    <button
                      type="button"
                      onClick={() => handleCopyField(w.tx_hash, `wdr_tx_${w.id}`, "تم نسخ رقم المعاملة TxID")}
                      className="flex items-start gap-1.5 text-left min-w-0 hover:opacity-80"
                    >
                      <span dir="ltr" className="mono font-semibold text-[var(--ax-text)] break-all leading-relaxed">
                        {w.tx_hash}
                      </span>
                      <Copy size={13} className="text-[var(--ax-text3)] shrink-0 mt-1" />
                    </button>
                  </div>
                )}

                {/* الرسوم */}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">الرسوم</span>
                  <span dir="ltr" className="mono font-semibold text-[var(--ax-text)]">
                    {wFee} {w.currency}
                  </span>
                </div>

                {/* الوقت (Device Local Time) */}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--ax-text3)] font-semibold shrink-0">الوقت</span>
                  <span dir="ltr" className="mono font-semibold text-[var(--ax-text)]">
                    {formatDeviceDateFirst(w.created_at)}
                  </span>
                </div>

                {/* الاستعلام عن البلوكتشين (When Completed) */}
                {isCompleted && (
                  <div className="flex items-center justify-between gap-4 pt-1 border-t border-[var(--ax-border)]/40">
                    <span className="text-[var(--ax-text3)] font-semibold shrink-0">الاستعلام عن البلوكتشين</span>
                    {explorerUrl ? (
                      <a
                        href={explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-bold text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                      >
                        <span>مستكشف البلوكتشين</span>
                        <Link2 size={14} />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleCopyField(w.tx_hash, `wdr_exp_${w.id}`, "تم نسخ رقم المعاملة")}
                        className="inline-flex items-center gap-1.5 font-bold text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                      >
                        <span>مستكشف البلوكتشين</span>
                        <Link2 size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Ease of Withdrawal Rating (1..7) */}
              <div className="space-y-3 pt-1">
                <div className="text-sm font-bold text-[var(--ax-text)]">
                  يُرجى تقييم سهولة عملية السحب من AuraX
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)]">
                  <span>صعبة</span>
                  <span>سهلة</span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setReceiptRating(n);
                        toast.success("شكراً لتقييمك تجربة AuraX");
                      }}
                      className={`h-10 rounded-xl text-sm font-extrabold mono transition ${
                        receiptRating === n
                          ? "btn-gold text-[#090D16]"
                          : "bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text)] hover:border-[var(--ax-amber)]/60"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Withdraw Again Button */}
              <button
                type="button"
                onClick={() => {
                  setActiveWithdrawReceipt(null);
                  setHistoryOpen(false);
                  handleWithdrawClick(w.method === "bank_transfer" ? "bank" : "crypto");
                }}
                className="w-full h-12 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-sm font-extrabold text-[var(--ax-text)] transition"
              >
                قم بالسحب مرة أخرى
              </button>
            </div>
          </div>
          </ModalPortal>
        );
      })()}

      {/* ====================================================================== */}
      {/* MODAL 4: PROTECTION FUND INFO                                          */}
      {/* ====================================================================== */}
      {protectionOpen && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setProtectionOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-3 text-center"
            dir="rtl"
          >
            <div className="w-12 h-12 rounded-2xl bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] flex items-center justify-center mx-auto">
              <Shield size={24} />
            </div>
            <h3 className="font-heading text-base font-extrabold">صندوق الحماية بقيمة 100 مليون دولار</h3>
            <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
              تُحفظ أصول المستخدمين باحتياطيات مفصولة ومراقبة أمنية فورية لحماية العقود الفورية والآجلة والسحوبات على مدار الساعة.
            </p>
            <button
              type="button"
              onClick={() => setProtectionOpen(false)}
              className="w-full h-10 rounded-xl btn-gold text-xs font-extrabold"
            >
              حسناً
            </button>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 5: INSTANT CONVERT MODAL (تحويل فوري)                            */}
      {/* ====================================================================== */}
      {convertOpen && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center p-4"
          onClick={() => setConvertOpen(false)}
        >
          <div className="absolute inset-0 bg-black/70" />
          <form
            onSubmit={handleExecuteConvert}
            className="relative w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold">تحويل فوري بدون رسوم</h2>
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-extrabold">
              <button
                type="button"
                onClick={() => {
                  setConvertSide("buy");
                  setConvertInput("");
                }}
                className={`py-2 rounded-lg ${convertSide === "buy" ? "btn-gold text-[#090D16]" : "text-[var(--ax-text2)]"}`}
              >
                من USDT إلى عملة
              </button>
              <button
                type="button"
                onClick={() => {
                  setConvertSide("sell");
                  setConvertInput("");
                }}
                className={`py-2 rounded-lg ${convertSide === "sell" ? "btn-gold text-[#090D16]" : "text-[var(--ax-text2)]"}`}
              >
                من عملة إلى USDT
              </button>
            </div>

            <label className="block">
              <span className="text-xs text-[var(--ax-text3)]">العملة</span>
              <select
                value={convertCoin}
                onChange={(e) => setConvertCoin(e.target.value)}
                className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
              >
                {availableCoins
                  .filter((c) => c.symbol !== "USDT")
                  .slice(0, 25)
                  .map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.symbol} — {c.name}
                    </option>
                  ))}
              </select>
            </label>

            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[var(--ax-text3)]">الرصيد المتاح (فوري)</span>
              <span dir="ltr" className="mono font-bold text-[var(--ax-amber)]">
                {convertSide === "buy"
                  ? `${formatCompactNum(spotBalancesMap.USDT || 0, 4)} USDT`
                  : `${formatCompactNum(spotBalancesMap[convertCoin] || 0, 6)} ${convertCoin}`}
              </span>
            </div>

            <label className="block">
              <span className="text-xs text-[var(--ax-text3)]">
                {convertSide === "buy" ? "المبلغ بـ USDT" : `الكمية بـ ${convertCoin}`}
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={convertInput}
                onChange={(e) => setConvertInput(e.target.value)}
                placeholder="0.00"
                className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
              />
            </label>

            {Number(convertInput) > 0 && Number(priceBySymbol[convertCoin] || 0) > 0 && (
              <div className="rounded-xl bg-[var(--ax-s2)] px-3.5 py-2 flex items-center justify-between text-xs mono">
                <span className="text-[var(--ax-text3)]">ستحصل على (تقريباً)</span>
                <span dir="ltr" className="font-extrabold text-[#0ECB81]">
                  {convertSide === "buy"
                    ? `${(Number(convertInput) / Number(priceBySymbol[convertCoin])).toFixed(6)} ${convertCoin}`
                    : `${(Number(convertInput) * Number(priceBySymbol[convertCoin])).toFixed(2)} USDT`}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={convertBusy}
              className="w-full py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
            >
              {convertBusy ? "جارٍ التحويل…" : "تأكيد التحويل"}
            </button>
          </form>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 6: TRANSFER BETWEEN SPOT & FUTURES                               */}
      {/* ====================================================================== */}
      {transferOpen && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center p-4"
          onClick={() => setTransferOpen(false)}
        >
          <div className="absolute inset-0 bg-black/70" />
          <form
            onSubmit={handleExecuteTransfer}
            data-testid="wallet-transfer-modal"
            className="relative w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-extrabold">نقل بين المحافظ</h2>
              <button
                type="button"
                onClick={() => setTransferOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)] text-[var(--ax-text2)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--ax-text3)] shrink-0">من</span>
                <select
                  value={transferFrom}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    if (nextFrom === transferTo) {
                      setTransferTo(transferFrom);
                    }
                    setTransferFrom(nextFrom);
                    setTransferAmount("");
                  }}
                  className="flex-1 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg px-2.5 py-1.5 font-extrabold text-[var(--ax-text)] outline-none focus:border-[var(--ax-amber)]"
                >
                  {WALLET_TRANSFER_ACCOUNTS.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const prevFrom = transferFrom;
                    setTransferFrom(transferTo);
                    setTransferTo(prevFrom);
                    setTransferAmount("");
                  }}
                  className="p-2 rounded-xl bg-[var(--ax-s3)] hover:bg-[var(--ax-amber)] hover:text-[#1E2329] text-[var(--ax-amber)] transition"
                  title="عكس الاتجاه"
                >
                  <ArrowLeftRight size={16} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--ax-text3)] shrink-0">إلى</span>
                <select
                  value={transferTo}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    if (nextTo === transferFrom) {
                      setTransferFrom(transferTo);
                    }
                    setTransferTo(nextTo);
                    setTransferAmount("");
                  }}
                  className="flex-1 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg px-2.5 py-1.5 font-extrabold text-[var(--ax-amber)] outline-none focus:border-[var(--ax-amber)]"
                >
                  {WALLET_TRANSFER_ACCOUNTS.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[var(--ax-text3)]">الرصيد المتاح للنقل</span>
              <span dir="ltr" className="mono font-bold text-[var(--ax-amber)]">
                {formatCompactNum(getTransferBucketBal(transferFrom, transferCoin), 4)} {transferCoin}
              </span>
            </div>

            <label className="block">
              <span className="text-xs text-[var(--ax-text3)]">العملة</span>
              <select
                value={transferCoin}
                onChange={(e) => {
                  setTransferCoin(e.target.value);
                  setTransferAmount("");
                }}
                className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[var(--ax-amber)]"
              >
                {transferCoinList.map((sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <div className="flex items-center justify-between text-xs text-[var(--ax-text3)] mb-1">
                <span>المبلغ</span>
                <button
                  type="button"
                  onClick={handleSetTransferMax}
                  className="text-[var(--ax-amber)] font-bold"
                >
                  الحد الأقصى
                </button>
              </div>
              <input
                type="number"
                step="any"
                min="0"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 py-2 text-sm mono outline-none focus:border-[var(--ax-amber)]"
              />
            </label>

            <button
              type="submit"
              disabled={transferBusy}
              className="w-full py-2.5 rounded-xl btn-gold font-bold text-sm disabled:opacity-60"
            >
              {transferBusy ? "جارٍ النقل…" : "تأكيد النقل"}
            </button>
          </form>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 7: EXACT MEXC DEPOSIT FLOW (1000148230 / 232 / 234 / 236 + BANK) */}
      {/* ====================================================================== */}
      {depositStep === "method" && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1000] bg-black/75 flex items-end justify-center"
            onClick={() => setDepositStep(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              data-testid="mexc-deposit-method-sheet"
              className="w-full max-w-[560px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-4 pt-3 pb-[calc(22px+env(safe-area-inset-bottom))] space-y-3.5 text-white"
            >
              <div className="w-10 h-1 rounded-full bg-white/20 mx-auto" />

              {/* Header: إيداع (Right) | $ USD ▼ + ? (Left) */}
              <div className="flex items-center justify-between pt-1 pb-1">
                <h2 className="font-heading text-xl font-extrabold text-white">إيداع</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrencySheet({ open: true, tab: "crypto", mode: "both", syncAsset: false })}
                    className="h-8 px-2.5 rounded-full bg-[#1C212C] border border-white/10 text-xs font-extrabold mono inline-flex items-center gap-1.5 text-white"
                  >
                    <span className="w-4 h-4 rounded-full bg-[#F5B900] text-[#0B0D12] text-[10px] font-black flex items-center justify-center">
                      {displayUnit === "SAR" ? "ر" : "$"}
                    </span>
                    <span>{displayUnit === "SAR" ? "SAR" : "USD"}</span>
                    <ChevronDown size={12} className="text-[#9AA4B8]" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toast.info("اختر الإيداع على السلسلة للكريبتو أو التحويل البنكي للحساب البنكي المخصص لحسابك.")
                    }
                    className="w-8 h-8 rounded-lg bg-[#1C212C] border border-white/10 flex items-center justify-center text-white/85"
                    aria-label="مساعدة"
                  >
                    <HelpCircle size={15} />
                  </button>
                </div>
              </div>

              {/* Card 1: الإيداع على السلسلة */}
              <button
                type="button"
                onClick={() => setDepositStep("coin")}
                data-testid="deposit-method-onchain"
                className="w-full rounded-2xl bg-[#1A1F2B] hover:bg-[#202636] border border-white/[0.06] p-4 flex items-center gap-3.5 text-right transition"
              >
                <span className="w-10 h-10 rounded-full bg-white text-[#0B0D12] flex items-center justify-center shrink-0">
                  <ArrowDown size={20} strokeWidth={2.7} />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[15px] font-extrabold text-white">الإيداع على السلسلة</div>
                  <div className="text-xs text-[#8D97AB]">قم بتحويل كريبتو من محافظ أو منصات أخرى</div>
                </div>
              </button>

              {/* Card 2: التحويل البنكي (حساب الأدمن الرئيسي أو الأدمن الفرعي للمستخدم) */}
              <button
                type="button"
                onClick={async () => {
                  setDepositStep("bank");
                  await fetchConfigs();
                }}
                data-testid="deposit-method-bank"
                className="w-full rounded-2xl bg-[#1A1F2B] hover:bg-[#202636] border border-white/[0.06] p-4 flex items-center gap-3.5 text-right transition"
              >
                <span className="w-10 h-10 rounded-xl bg-[#0ECB81]/15 border border-[#0ECB81]/35 text-[#0ECB81] flex items-center justify-center shrink-0">
                  <Landmark size={20} />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-extrabold text-white">التحويل البنكي</span>
                    <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                      تحويل محلي
                    </span>
                  </div>
                  <div className="text-xs text-[#8D97AB]">
                    الإيداع مباشرةً عبر بيانات الحساب البنكي المعتمد لحسابك
                  </div>
                </div>
              </button>

              {/* Card 3: إيداع عبر المحفظة Web3 */}
              <button
                type="button"
                onClick={() => setDepositStep("coin")}
                className="w-full rounded-2xl bg-[#1A1F2B] hover:bg-[#202636] border border-white/[0.06] p-4 flex items-center gap-3.5 text-right transition"
              >
                <span className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0">
                  <WalletIcon size={20} />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-extrabold text-white">إيداع عبر المحفظة</span>
                    <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                      جديد
                    </span>
                  </div>
                  <div className="text-xs text-[#8D97AB]">
                    إيداع الكريبتو مباشرةً من محفظة Web3 الخاصة بك
                  </div>
                </div>
              </button>

              {/* Card 4: بطاقة الائتمان/الخصم */}
              <button
                type="button"
                onClick={async () => {
                  setDepositStep("bank");
                  await fetchConfigs();
                }}
                className="w-full rounded-2xl bg-[#1A1F2B] hover:bg-[#202636] border border-white/[0.06] p-4 flex items-center gap-3.5 text-right transition"
              >
                <div className="w-10 h-10 rounded-xl bg-[#0B0D12] border border-white/10 flex flex-col items-center justify-center shrink-0 leading-none">
                  <div className="flex items-center -space-x-1">
                    <span className="w-3 h-3 rounded-full bg-[#EB001B]" />
                    <span className="w-3 h-3 rounded-full bg-[#F79E1B]/90" />
                  </div>
                  <span className="text-[8px] font-black text-[#3B82F6] mt-0.5 mono">VISA</span>
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-extrabold text-white">بطاقة الائتمان/الخصم</span>
                    <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                      صفر رسوم
                    </span>
                  </div>
                  <div className="text-xs text-[#8D97AB]">
                    اشترِ الكريبتو فورياً بأفضل سعر عبر Visa/Mastercard
                  </div>
                </div>
              </button>

              {/* Protection Footer */}
              <button
                type="button"
                onClick={() => {
                  setDepositStep(null);
                  setProtectionOpen(true);
                }}
                className="w-full pt-1 flex items-center justify-center gap-1.5 text-[11.5px] font-semibold text-[#7F889B] hover:text-white transition"
              >
                <Shield size={13} className="text-[#9AA4B8]" />
                <span>محمي بصندوق الحماية بقيمة 100 مليون دولار</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* DEPOSIT STEP 2: FULL-SCREEN اختيار الكريبتو (EXACT MEXC 1000148232.jpg) */}
      {depositStep === "coin" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col"
            data-testid="mexc-deposit-coin-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              {/* Top Bar */}
              <div className="flex items-center justify-between py-3">
                <button
                  type="button"
                  onClick={() => setDepositStep("method")}
                  className="p-1 text-white hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <h2 className="font-heading text-[17px] font-extrabold text-white">اختيار الكريبتو</h2>
                <button
                  type="button"
                  onClick={() => toast.info("اختر العملة الرقمية التي تريد إيداعها ثم اختر الشبكة المطابقة.")}
                  className="w-7 h-7 rounded-md bg-white/10 text-white flex items-center justify-center"
                  aria-label="مساعدة"
                >
                  <HelpCircle size={15} />
                </button>
              </div>

              {/* Rounded Search Pill */}
              <div className="relative mb-4">
                <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
                <input
                  value={coinSearch}
                  onChange={(e) => setCoinSearch(e.target.value)}
                  placeholder="بحث"
                  className="w-full h-11 rounded-full bg-[#161A24] border border-white/[0.06] focus:border-white/25 pr-10 pl-4 text-sm text-white placeholder:text-[#6E7A91] outline-none"
                />
              </div>

              {/* Recent History Chips */}
              {recentCoins.length > 0 && !coinSearch.trim() && (
                <div className="mb-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#7F889B] font-semibold">
                    <span>السجل</span>
                    <button
                      type="button"
                      onClick={() => setRecentCoins([])}
                      className="p-1 text-[#7F889B] hover:text-white"
                      aria-label="مسح السجل"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentCoins.map((sym) => {
                      const found = availableCoins.find((c) => c.symbol === sym) || {
                        id: sym.toLowerCase(),
                        symbol: sym,
                        name: sym,
                        image: KNOWN_LOGOS[sym] || "",
                      };
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => handleSelectCoin(found)}
                          className="px-4 py-1.5 rounded-full bg-[#161A24] hover:bg-[#1F2533] border border-white/[0.06] text-xs font-extrabold mono text-white transition"
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Popular / All Coins List */}
              <div className="text-xs text-[#7F889B] font-semibold mb-2">الشائع</div>
              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04] pb-[calc(24px+env(safe-area-inset-bottom))]">
                {filteredDepositCoins.map((coin) => {
                  const aprTag = SPOT_APR_BADGES[coin.symbol];
                  return (
                    <button
                      key={coin.symbol}
                      type="button"
                      onClick={() => handleSelectCoin(coin)}
                      className="w-full py-3.5 px-1 flex items-center justify-between hover:bg-white/[0.03] rounded-xl transition text-right"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CoinIcon symbol={coin.symbol} image={coin.image} sizeClass="w-9 h-9" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-heading font-extrabold text-[15px] mono text-white">
                              {coin.symbol}
                            </span>
                            {aprTag && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                                <span>{aprTag}</span>
                                <ChevronLeft size={10} />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#7F889B] truncate mt-0.5">{coin.name}</div>
                        </div>
                      </div>
                      <ChevronLeft size={15} className="text-[#5B6475] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* DEPOSIT STEP 3: FULL-SCREEN إيداع {COIN} + QR + NETWORK SHEET (1000148236 & 1000148234) */}
      {depositStep === "address" && selectedCoin && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col"
            data-testid="mexc-deposit-address-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              {/* Header Bar */}
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDepositNetworkSheetOpen(false);
                    setDepositStep("coin");
                  }}
                  className="p-1 text-white hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <h2 className="font-heading text-[17px] font-extrabold text-white">
                  إيداع <span dir="ltr" className="mono">{selectedCoin.symbol}</span>
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      toast.info("أرسل العملة عبر نفس الشبكة المحددة فقط لضمان وصول الإيداع فورياً.")
                    }
                    className="w-7 h-7 rounded-md bg-white/10 text-white flex items-center justify-center"
                    aria-label="مساعدة"
                  >
                    <HelpCircle size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDepositStep(null);
                      setHistoryTab("deposits");
                      setHistoryOpen(true);
                    }}
                    className="p-1 text-white/90 hover:text-white"
                    aria-label="سجل الإيداعات"
                  >
                    <ScrollText size={19} />
                  </button>
                </div>
              </div>

              {/* Scrollable Main Content */}
              <div className="flex-1 overflow-y-auto pt-3 pb-6 space-y-5">
                {/* Live Scannable QR Code with Centered Coin Logo */}
                {resolvedAddress ? (
                  <DepositQrCode
                    address={resolvedAddress}
                    symbol={selectedCoin.symbol}
                    image={selectedCoin.image}
                  />
                ) : (
                  <div className="w-[224px] h-[224px] mx-auto rounded-3xl bg-[#141820] border border-white/10 flex flex-col items-center justify-center p-5 text-center gap-2">
                    <Info size={28} className="text-[var(--ax-amber)]" />
                    <div className="text-xs font-bold text-[#CBD5E1]">
                      لم يتم تعيين عنوان إيداع لشبكة {selectedNetwork} بعد من لوحة الإدارة.
                    </div>
                  </div>
                )}

                {/* Network Selector Trigger below QR (▼ BNB Smart Chain(BEP20)) */}
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setDepositNetworkSheetOpen(true)}
                    data-testid="deposit-network-trigger"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#141820] hover:bg-[#1C212C] border border-white/[0.08] text-sm font-extrabold text-white transition"
                  >
                    <NetworkLogoIcon netId={selectedNetwork} sizeClass="w-5 h-5" />
                    <span dir="ltr" className="mono">{getNetworkMeta(selectedNetwork).full}</span>
                    <ChevronDown size={15} className="text-[#9AA4B8]" />
                  </button>
                </div>

                {/* Address Box with White Copy Pill + Blue-Highlighted Prefix/Suffix */}
                {(() => {
                  const addr = resolvedAddress || "";
                  const hasHighlight = addr.length > 14;
                  const head = hasHighlight ? addr.slice(0, 6) : addr;
                  const mid = hasHighlight ? addr.slice(6, -6) : "";
                  const tail = hasHighlight ? addr.slice(-6) : "";
                  return (
                    <div className="rounded-2xl bg-[#161A24] border border-white/[0.06] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-2 text-right">
                        <button
                          type="button"
                          onClick={() => setDepositNetworkSheetOpen(true)}
                          className="inline-flex items-center gap-1 text-xs text-[#7F889B] font-semibold hover:text-white"
                        >
                          <span>إدارة العناوين</span>
                          <ChevronLeft size={13} />
                        </button>
                        {addr ? (
                          <div
                            dir="ltr"
                            className="mono text-[15px] leading-relaxed font-extrabold break-all select-all text-right"
                          >
                            <span className="text-[#3B82F6]">{head}</span>
                            <span className="text-white">{mid}</span>
                            <span className="text-[#3B82F6]">{tail}</span>
                          </div>
                        ) : (
                          <div className="text-xs text-[var(--ax-amber)] font-semibold">
                            اختر شبكة أخرى أو تواصل مع الدعم لضبط عنوان الإيداع
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!addr}
                        onClick={handleCopyAddress}
                        data-testid="deposit-copy-address-btn"
                        className="shrink-0 h-10 px-5 rounded-full bg-white text-[#0B0D12] font-heading font-extrabold text-xs hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-1.5 transition"
                      >
                        {copiedAddr && <Check size={14} strokeWidth={3} />}
                        <span>{copiedAddr ? "تم النسخ" : "نسخ"}</span>
                      </button>
                    </div>
                  );
                })()}

                {/* Info Metadata Rows (Exact MEXC 1000148236.jpg) */}
                {(() => {
                  const nMeta = getNetworkMeta(selectedNetwork);
                  return (
                    <div className="space-y-3.5 px-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#7F889B] font-semibold">عنوان العقد</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyField(
                              resolvedAddress || nMeta.contractTail,
                              "contract_tail",
                              "تم نسخ معرف العقد"
                            )
                          }
                          className="inline-flex items-center gap-1 font-bold text-white hover:text-[var(--ax-amber)]"
                        >
                          <span>وتنتهي بـ {nMeta.contractTail}</span>
                          <ChevronLeft size={13} className="text-[#7F889B]" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#7F889B] font-semibold">التحقق من أمان عنوان الإيداع</span>
                        <button
                          type="button"
                          onClick={() =>
                            resolvedAddress
                              ? toast.success("عنوان الإيداع موثّق وآمن تماماً على شبكة " + nMeta.full)
                              : toast.error("لا يوجد عنوان للتحقق منه حالياً")
                          }
                          className="inline-flex items-center gap-1 font-bold text-white hover:text-[#0ECB81]"
                        >
                          <span>التحقق الآن</span>
                          <ChevronLeft size={13} className="text-[#7F889B]" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[#7F889B] font-semibold">
                          <span>الحد الأدنى للإيداع</span>
                          <Info size={12} />
                        </span>
                        <span dir="ltr" className="mono font-bold text-white">
                          {nMeta.minDeposit} {selectedCoin.symbol}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[#7F889B] font-semibold">
                          <span>الرجاء اختيار حساب الإيداع</span>
                          <Info size={12} />
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDepositAccountTarget((t) => (t === "spot" ? "futures" : "spot"))
                          }
                          className="inline-flex items-center gap-1.5 font-bold text-white"
                        >
                          <span>
                            {depositAccountTarget === "spot"
                              ? "حساب العقود الفورية"
                              : "حساب العقود الآجلة"}
                          </span>
                          <ArrowLeftRight size={13} className="text-[#9AA4B8]" />
                        </button>
                      </div>

                      {/* Expandable Details */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setDepositDetailsExpanded((v) => !v)}
                          className="w-full py-1 flex items-center justify-center gap-1 text-xs font-bold text-[#7F889B] hover:text-white"
                        >
                          <span>التفاصيل</span>
                          <ChevronDown
                            size={14}
                            className={`transition-transform ${depositDetailsExpanded ? "rotate-180" : ""}`}
                          />
                        </button>

                        {depositDetailsExpanded && (
                          <div className="mt-2 rounded-xl bg-[#141820] border border-white/[0.06] p-3.5 space-y-2 text-[11.5px] text-[#9AA4B8]">
                            <div className="flex justify-between">
                              <span>الوصول المتوقع</span>
                              <span className="text-white font-bold">{nMeta.etaDeposit}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>اعتماد الإيداع</span>
                              <span className="text-white font-bold">{nMeta.confirmations}</span>
                            </div>
                            <p className="text-[11px] leading-relaxed pt-1 border-t border-white/[0.06]">
                              يرجى إرسال {selectedCoin.symbol} فقط عبر شبكة {nMeta.full}. إرسال أي عملة أو شبكة مختلفة قد يؤدي إلى فقدان الأصول.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Pinned Bottom Action Area */}
              <div className="pt-2 pb-[calc(18px+env(safe-area-inset-bottom))] space-y-3 shrink-0 bg-[#0B0D12]">
                <div className="text-center text-[11.5px] text-[#7F889B]">
                  هل لديك إيداع غير معتمد؟{" "}
                  <button
                    type="button"
                    onClick={() => navigate("/account")}
                    className="text-white font-bold hover:underline"
                  >
                    التقديم بطلب الإرجاع
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleShareDepositAddress}
                  className="w-full h-12 rounded-full bg-[#1C212C] hover:bg-[#252C3B] border border-white/[0.08] font-heading font-extrabold text-sm text-white transition"
                >
                  حفظ أو مشاركة العنوان
                </button>
              </div>
            </div>
          </div>

          {/* DEPOSIT NETWORK SELECTION BOTTOM SHEET (EXACT MEXC 1000148234.jpg) */}
          {depositNetworkSheetOpen && (
            <div
              className="fixed inset-0 z-[1060] bg-black/75 flex items-end justify-center"
              onClick={() => setDepositNetworkSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                dir="rtl"
                data-testid="mexc-deposit-network-sheet"
                className="w-full max-w-[560px] max-h-[82vh] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] flex flex-col gap-3.5 text-white"
              >
                <div className="w-10 h-1 rounded-full bg-white/25 mx-auto shrink-0" />
                <h3 className="font-heading text-lg font-extrabold text-white shrink-0">اختيار الشبكة</h3>

                <div className="rounded-2xl bg-[#1A1F2B] border border-white/[0.05] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#CBD5E1] shrink-0">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-white text-[#0B0D12] flex items-center justify-center text-[10px] font-black shrink-0">
                    i
                  </span>
                  <span className="leading-relaxed">
                    يرجى اختيار نفس الشبكة التي تستخدمها لمنصة السحب لتجنب خسارة الأصول.
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
                  {networksList.map((net) => {
                    const nMeta = getNetworkMeta(net.id);
                    const isSelected = String(selectedNetwork).toUpperCase() === String(net.id).toUpperCase();
                    const isLast = String(lastUsedDepositNet).toUpperCase() === String(net.id).toUpperCase();
                    return (
                      <button
                        key={net.id}
                        type="button"
                        onClick={() => handleChooseDepositNetwork(net.id)}
                        className="w-full py-4 px-1 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-xl transition text-right"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <NetworkLogoIcon netId={net.id} sizeClass="w-9 h-9 mt-0.5" />
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span dir="ltr" className="font-heading font-extrabold text-[15px] text-white">
                                {nMeta.full || net.name}
                              </span>
                              {nMeta.popular && (
                                <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                                  الأكثر استخداماً
                                </span>
                              )}
                              {isLast && (
                                <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                                  آخر استخدام
                                </span>
                              )}
                            </div>
                            <div className="text-[11.5px] text-[#7F889B]">
                              الوصول المتوقع {nMeta.etaDeposit}
                            </div>
                            <div className="text-[11.5px] text-[#7F889B]">
                              اعتماد الإيداع: {nMeta.confirmations}
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check size={18} className="text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </ModalPortal>
      )}

      {/* DEPOSIT STEP 4: FULL-SCREEN الإيداع البنكي (حساب الأدمن الرئيسي / الفرعي) */}
      {depositStep === "bank" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col"
            data-testid="mexc-deposit-bank-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setDepositStep("method")}
                  className="p-1 text-white hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <h2 className="font-heading text-[17px] font-extrabold text-white">الإيداع البنكي</h2>
                <button
                  type="button"
                  onClick={() => {
                    setDepositStep(null);
                    setHistoryTab("deposits");
                    setHistoryOpen(true);
                  }}
                  className="p-1 text-white/90 hover:text-white"
                  aria-label="سجل الإيداعات"
                >
                  <ScrollText size={19} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pt-2 pb-6 space-y-3.5">
                <div className="rounded-2xl bg-[#161A24] border border-white/[0.06] px-4 py-3 flex items-start gap-2.5 text-xs text-[#CBD5E1]">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-white text-[#0B0D12] flex items-center justify-center text-[10px] font-black shrink-0">
                    i
                  </span>
                  <span className="leading-relaxed">
                    قم بالتحويل إلى بيانات الحساب البنكي المعتمد أدناه، وسيتم اعتماد المبلغ وإضافته إلى محفظتك في AuraX فور التأكيد.
                  </span>
                </div>

                {bankAccountsList.length ? (
                  bankAccountsList.map((bank) => (
                    <div
                      key={bank.id}
                      className="rounded-2xl bg-[#141820] border border-white/[0.07] p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2.5 pb-2 border-b border-white/[0.06]">
                        <span className="w-9 h-9 rounded-xl bg-[#0ECB81]/15 border border-[#0ECB81]/35 text-[#0ECB81] flex items-center justify-center shrink-0">
                          <Landmark size={18} />
                        </span>
                        <div>
                          <div className="font-heading font-extrabold text-[15px] text-white">
                            {bank.bank_name}
                          </div>
                          <div className="text-[11px] text-[#7F889B]">حساب بنكي معتمد للإيداع</div>
                        </div>
                      </div>

                      {bank.account_name && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0D12] border border-white/[0.05] px-3.5 py-3 text-xs">
                          <div className="space-y-0.5">
                            <span className="text-[#7F889B] block">اسم المستفيد</span>
                            <span className="font-extrabold text-sm text-white">{bank.account_name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyField(bank.account_name, `${bank.id}_name`, "تم نسخ اسم المستفيد")
                            }
                            className="px-3.5 py-1.5 rounded-full bg-white text-[#0B0D12] font-extrabold text-[11px] flex items-center gap-1 shrink-0"
                          >
                            {copiedBankField === `${bank.id}_name` ? <Check size={12} /> : <Copy size={12} />}
                            نسخ
                          </button>
                        </div>
                      )}

                      {bank.account_number && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0D12] border border-white/[0.05] px-3.5 py-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <span className="text-[#7F889B] block">رقم الحساب</span>
                            <span dir="ltr" className="font-extrabold mono text-sm text-white break-all block text-right">
                              {bank.account_number}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyField(bank.account_number, `${bank.id}_acc`, "تم نسخ رقم الحساب")
                            }
                            className="px-3.5 py-1.5 rounded-full bg-white text-[#0B0D12] font-extrabold text-[11px] flex items-center gap-1 shrink-0"
                          >
                            {copiedBankField === `${bank.id}_acc` ? <Check size={12} /> : <Copy size={12} />}
                            نسخ
                          </button>
                        </div>
                      )}

                      {bank.iban && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0D12] border border-white/[0.05] px-3.5 py-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <span className="text-[#7F889B] block">رقم الآيبان (IBAN)</span>
                            <span dir="ltr" className="font-extrabold mono text-sm text-[#3B82F6] break-all block text-right">
                              {bank.iban}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyField(bank.iban, `${bank.id}_iban`, "تم نسخ الآيبان")}
                            className="px-3.5 py-1.5 rounded-full bg-white text-[#0B0D12] font-extrabold text-[11px] flex items-center gap-1 shrink-0"
                          >
                            {copiedBankField === `${bank.id}_iban` ? <Check size={12} /> : <Copy size={12} />}
                            نسخ
                          </button>
                        </div>
                      )}

                      {bank.purpose && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0D12] border border-white/[0.05] px-3.5 py-3 text-xs">
                          <div className="space-y-0.5">
                            <span className="text-[#7F889B] block">الغرض من التحويل</span>
                            <span className="font-bold text-white">{bank.purpose}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyField(bank.purpose, `${bank.id}_purp`, "تم نسخ الغرض")
                            }
                            className="px-3.5 py-1.5 rounded-full bg-[#1C212C] text-white font-bold text-[11px] flex items-center gap-1 shrink-0"
                          >
                            {copiedBankField === `${bank.id}_purp` ? <Check size={12} /> : <Copy size={12} />}
                            نسخ
                          </button>
                        </div>
                      )}

                      {bank.instructions && (
                        <p className="text-xs text-[#9AA4B8] leading-relaxed pt-1">{bank.instructions}</p>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl bg-[#141820] border border-white/[0.06] p-6 text-center space-y-2">
                    <Landmark size={28} className="text-[var(--ax-amber)] mx-auto" />
                    <div className="text-sm font-bold text-white">لم يتم إضافة حساب بنكي بعد</div>
                    <p className="text-xs text-[#7F889B]">
                      تواصل مع الإدارة لإضافة بيانات الحساب البنكي المخصص لحسابك.
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 pb-[calc(18px+env(safe-area-inset-bottom))] shrink-0 bg-[#0B0D12]">
                <button
                  type="button"
                  onClick={() => setDepositStep(null)}
                  className="w-full h-12 rounded-full bg-[#1C212C] hover:bg-[#252C3B] border border-white/[0.08] font-heading font-extrabold text-sm text-white transition"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL 8: EXACT MEXC WITHDRAW FLOW (1000148238 / 240 / 242 / 244 + BANK)*/}
      {/* ====================================================================== */}
      {withdrawStep === "coin" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col"
            data-testid="mexc-withdraw-coin-page"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              {/* Top Search Header (Exact 1000148238.jpg) */}
              <div className="flex items-center gap-2.5 py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawMethodSheetOpen(false);
                    setWithdrawStep(null);
                  }}
                  className="p-1 text-white hover:opacity-80 shrink-0"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>

                <div className="relative flex-1">
                  <Search size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
                  <input
                    value={withdrawSearch}
                    onChange={(e) => setWithdrawSearch(e.target.value)}
                    placeholder="البحث عن التوكن/عنوان العقد"
                    className="w-full h-10 rounded-full bg-[#161A24] border border-white/[0.06] focus:border-white/25 pr-10 pl-3 text-xs text-white placeholder:text-[#6E7A91] outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setWithdrawMethodSheetOpen(false);
                    setWithdrawStep(null);
                  }}
                  className="text-xs font-bold text-[#9AA4B8] hover:text-white shrink-0 px-1"
                >
                  إلغاء
                </button>
              </div>

              {/* Search History Pills */}
              {withdrawRecent.length > 0 && !withdrawSearch.trim() && (
                <div className="mb-4 space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between text-xs text-[#7F889B] font-semibold">
                    <span>سجل البحث</span>
                    <button
                      type="button"
                      onClick={() => setWithdrawRecent([])}
                      className="p-1 text-[#7F889B] hover:text-white"
                      aria-label="مسح السجل"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {withdrawRecent.map((sym) => {
                      const found = availableCoins.find((c) => c.symbol === sym) || {
                        id: sym.toLowerCase(),
                        symbol: sym,
                        name: sym,
                        image: KNOWN_LOGOS[sym] || "",
                        balance: Number(spotBalancesMap[sym] || 0),
                        withdrawable: Number(withdrawableBalancesMap[sym] || 0),
                        trading: Number(tradingBalancesMap[sym] || 0),
                        usdValue: Number(spotBalancesMap[sym] || 0),
                      };
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => handleSelectWithdrawCoin(found)}
                          className="px-4 py-1.5 rounded-full bg-[#161A24] hover:bg-[#1F2533] border border-white/[0.06] text-xs font-extrabold mono text-white transition"
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Crypto List with Live Balances */}
              <div className="text-xs text-[#7F889B] font-semibold mb-2 shrink-0">الكريبتو</div>
              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04] pb-[calc(24px+env(safe-area-inset-bottom))]">
                {filteredWithdrawCoins.map((coin) => {
                  const aprTag =
                    coin.symbol === "USDT" ? "حتى 26.5% APR" : SPOT_APR_BADGES[coin.symbol];
                  return (
                    <button
                      key={coin.symbol}
                      type="button"
                      onClick={() => handleSelectWithdrawCoin(coin)}
                      className="w-full py-3.5 px-1 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-xl transition"
                    >
                      <div className="flex items-center gap-3 text-right min-w-0">
                        <CoinIcon symbol={coin.symbol} image={coin.image} sizeClass="w-9 h-9" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-heading font-extrabold text-[15px] mono text-white">
                              {coin.symbol}
                            </span>
                            {aprTag && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                                <span>{aprTag}</span>
                                <ChevronLeft size={10} />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#7F889B] truncate mt-0.5">{coin.name}</div>
                        </div>
                      </div>

                      {withdrawableDisplayEnabled ? (
                        <div className="text-left mono shrink-0">
                          <div dir="ltr" className="text-sm font-extrabold text-[#0ECB81]">
                            {formatCompactNum(coin.withdrawable, 4)}
                          </div>
                          <div className="text-[11px] text-[#7F889B]">
                            الإجمالي: {formatCompactNum(coin.balance, 4)}
                          </div>
                        </div>
                      ) : (
                        <div className="text-left mono shrink-0">
                          <div dir="ltr" className="text-sm font-extrabold text-white">
                            {formatCompactNum(coin.balance, 4)}
                          </div>
                          <div dir="ltr" className="text-[11px] text-[#7F889B]">
                            {fmtUsdApprox(coin.usdValue)}
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* WITHDRAW METHOD BOTTOM SHEET (EXACT MEXC 1000148240.jpg) */}
          {withdrawMethodSheetOpen && (
            <div
              className="fixed inset-0 z-[1060] bg-black/75 flex items-end justify-center"
              onClick={() => setWithdrawMethodSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                dir="rtl"
                data-testid="mexc-withdraw-method-sheet"
                className="w-full max-w-[560px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-4 pt-3 pb-[calc(26px+env(safe-area-inset-bottom))] space-y-3.5 text-white"
              >
                <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
                <h3 className="font-heading text-xl font-extrabold text-white pt-1">
                  {withdrawableDisplayEnabled ? "سحب الأرباح" : "سحب"}
                </h3>

                {/* Card 1: السحب على السلسلة */}
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawMethodSheetOpen(false);
                    setWithdrawStep("form");
                  }}
                  data-testid="withdraw-tab-crypto"
                  className="w-full rounded-2xl bg-[#1A1F2B] hover:bg-[#202636] border border-white/[0.06] p-4 flex items-center gap-3.5 text-right transition"
                >
                  <span className="w-10 h-10 rounded-full bg-white text-[#0B0D12] flex items-center justify-center shrink-0">
                    <ArrowUp size={20} strokeWidth={2.7} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[15px] font-extrabold text-white">السحب على السلسلة</span>
                      <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                        أقل الرسوم على مستوى العالم
                      </span>
                    </div>
                    <div className="text-xs text-[#8D97AB]">
                      انقل الكريبتو إلى المحافظ أو منصات التبادل الأخرى
                    </div>
                  </div>
                </button>

                {/* Card 2: السحب عبر التحويل البنكي */}
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawMethodSheetOpen(false);
                    setWithdrawStep("bank");
                  }}
                  data-testid="withdraw-tab-bank"
                  className="w-full rounded-2xl bg-[#1A1F2B] hover:bg-[#202636] border border-white/[0.06] p-4 flex items-center gap-3.5 text-right transition"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#0ECB81]/15 border border-[#0ECB81]/35 text-[#0ECB81] flex items-center justify-center shrink-0">
                    <Landmark size={20} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[15px] font-extrabold text-white">التحويل البنكي</span>
                      <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                        سحب محلي
                      </span>
                    </div>
                    <div className="text-xs text-[#8D97AB] leading-relaxed">
                      اسحب أرباحك مباشرةً إلى حسابك البنكي عبر رقم الحساب أو الآيبان (IBAN)
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </ModalPortal>
      )}

      {/* WITHDRAW STEP 2A: FULL-SCREEN السحب على السلسلة (EXACT MEXC 1000148242 & 1000148244) */}
      {withdrawStep === "form" && withdrawCoin && (() => {
        const wSym = withdrawCoin.symbol || "USDT";
        const maxAvailWdr = withdrawableDisplayEnabled
          ? selectedWithdrawProfit
          : Number(withdrawCoin.balance || 0);
        const netFee = withdrawNet ? getEstimatedWithdrawFee(wSym, withdrawNet) : 0;
        const parsedAmt = parseFloat(withdrawAmt) || 0;
        const netReceived = Math.max(0, parsedAmt - netFee);
        const canConfirmWdr =
          !withdrawBusy &&
          Boolean(withdrawAddr.trim()) &&
          Boolean(withdrawNet) &&
          parsedAmt > 0 &&
          (!withdrawableDisplayEnabled || selectedWithdrawProfit > 0);

        return (
          <ModalPortal>
            <div
              dir="rtl"
              style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
              className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col"
              data-testid="mexc-withdraw-form-page"
            >
              <form
                onSubmit={handleWithdrawSubmit}
                className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full"
              >
                {/* Header Bar */}
                <div className="flex items-center justify-between py-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawNetworkSheetOpen(false);
                      setWithdrawStep("coin");
                    }}
                    className="p-1 text-white hover:opacity-80"
                    aria-label="رجوع"
                  >
                    <ChevronRight size={24} />
                  </button>
                  <h2 className="font-heading text-[17px] font-extrabold text-white">
                    {withdrawableDisplayEnabled ? "سحب الأرباح" : "سحب"}
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        toast.info("تأكد من تطابق العنوان والشبكة تماماً قبل تأكيد السحب.")
                      }
                      className="w-7 h-7 rounded-md bg-white/10 text-white flex items-center justify-center"
                      aria-label="مساعدة"
                    >
                      <HelpCircle size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawStep(null);
                        setHistoryTab("withdrawals");
                        setHistoryOpen(true);
                      }}
                      className="p-1 text-white/90 hover:text-white"
                      aria-label="سجل السحوبات"
                    >
                      <ScrollText size={19} />
                    </button>
                  </div>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto pt-2 pb-4 space-y-4">
                  {/* Coin Selector Pill */}
                  <button
                    type="button"
                    onClick={() => setWithdrawStep("coin")}
                    className="w-full h-[52px] rounded-xl bg-[#141820] border border-white/[0.06] px-4 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <CoinIcon symbol={wSym} image={withdrawCoin.image} sizeClass="w-7 h-7" />
                      <span className="font-heading text-[15px] font-extrabold mono text-white">{wSym}</span>
                    </div>
                    <ChevronLeft size={16} className="text-[#7F889B]" />
                  </button>

                  {/* Profit-Lock Banner when enabled by admin */}
                  {withdrawableDisplayEnabled && (
                    <div className="rounded-xl bg-[#141820] border border-[#0ECB81]/30 p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#0ECB81] font-bold">الرصيد القابل للسحب (الأرباح)</span>
                        <span dir="ltr" className="mono font-extrabold text-[#0ECB81]">
                          {formatCompactNum(selectedWithdrawProfit, 6)} {wSym}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#7F889B]">
                        <span className="flex items-center gap-1">
                          <Lock size={11} /> رصيد التداول (غير قابل للسحب)
                        </span>
                        <span dir="ltr" className="mono">
                          {formatCompactNum(selectedWithdrawTrading, 4)} {wSym}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Field 1: العنوان */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-white">العنوان</div>
                    <div className="h-[52px] rounded-xl bg-[#141820] border border-white/[0.06] focus-within:border-white/25 px-3.5 flex items-center justify-between gap-2">
                      <input
                        value={withdrawAddr}
                        onChange={(e) => setWithdrawAddr(e.target.value)}
                        placeholder="الرجاء إدخال العنوان"
                        className="flex-1 bg-transparent text-xs sm:text-sm mono text-white placeholder:text-[#5B6475] placeholder:font-sans outline-none"
                      />
                      <div className="flex items-center gap-2 shrink-0 text-[#9AA4B8]">
                        <button
                          type="button"
                          onClick={() => setSavedAddrPickerOpen(true)}
                          className="p-1.5 hover:text-white transition"
                          title="العناوين المحفوظة"
                        >
                          <BookUser size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={handlePasteWithdrawAddr}
                          className="p-1.5 hover:text-white transition"
                          title="لصق العنوان"
                        >
                          <ClipboardPaste size={17} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Field 2: الشبكة */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-white">الشبكة</div>
                    <button
                      type="button"
                      onClick={() => setWithdrawNetworkSheetOpen(true)}
                      data-testid="withdraw-network-trigger"
                      className="w-full h-[52px] rounded-xl bg-[#141820] border border-white/[0.06] hover:border-white/20 px-4 flex items-center justify-between text-right transition"
                    >
                      {withdrawNet ? (
                        <div className="flex items-center gap-2.5">
                          <NetworkLogoIcon netId={withdrawNet} sizeClass="w-6 h-6" />
                          <span dir="ltr" className="text-sm font-extrabold mono text-white">
                            {getNetworkMeta(withdrawNet).full}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm text-[#5B6475]">يرجى اختيار شبكة السحب</span>
                      )}
                      <ChevronLeft size={16} className="text-[#7F889B]" />
                    </button>
                  </div>

                  {/* Field 3: المبلغ */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-white">
                      {withdrawableDisplayEnabled ? "المبلغ (من الأرباح فقط)" : "المبلغ"}
                    </div>
                    <div className="h-[52px] rounded-xl bg-[#141820] border border-white/[0.06] focus-within:border-white/25 px-4 flex items-center justify-between gap-2">
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={withdrawAmt}
                        onChange={(e) => setWithdrawAmt(e.target.value)}
                        placeholder="الرجاء إدخال مبلغ السحب"
                        className="flex-1 bg-transparent text-sm font-bold mono text-white placeholder:text-[#5B6475] placeholder:font-sans outline-none"
                      />
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setWithdrawAmt(
                              maxAvailWdr > 0 ? String(Number(maxAvailWdr.toFixed(6))) : "0"
                            )
                          }
                          className="text-xs font-extrabold text-white hover:opacity-80"
                        >
                          الكل
                        </button>
                        <span className="text-xs font-bold mono text-[#B6BECD]">{wSym}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#7F889B] font-semibold px-0.5">
                      <span>متاح</span>
                      <span dir="ltr" className="mono text-[#CBD5E1] font-bold">
                        {formatCompactNum(maxAvailWdr, 6)} {wSym}
                      </span>
                    </div>
                  </div>

                  {/* Field 4: المنصة المستلمة & ملاحظات (اختياري) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>ملاحظات (اختياري)</span>
                      <select
                        value={withdrawPlatform}
                        onChange={(e) => setWithdrawPlatform(e.target.value)}
                        className="bg-[#141820] border border-white/10 rounded-lg px-2 py-1 text-[11px] font-bold text-[#9AA4B8] outline-none"
                      >
                        {EXTERNAL_PLATFORMS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      value={withdrawNote}
                      onChange={(e) => setWithdrawNote(e.target.value)}
                      placeholder="يرجى إدخال تعليمات السحب"
                      className="w-full h-[50px] rounded-xl bg-[#141820] border border-white/[0.06] focus:border-white/25 px-4 text-xs text-white placeholder:text-[#5B6475] outline-none"
                    />
                  </div>

                  {/* Withdraw Notices (Exact MEXC 1000148242.jpg adapted to AuraX) */}
                  <div className="space-y-1.5 pt-1 text-[11.5px] text-[#7F889B] leading-relaxed">
                    <div className="text-xs font-bold text-[#CBD5E1] mb-1">إشعارات السحب</div>
                    <p>
                      1. الحد الأدنى لمبلغ السحب الفردي:{" "}
                      <span dir="ltr" className="mono text-white font-semibold">0.2 {wSym}</span>، الحد الأقصى لمبلغ السحب الفردي:{" "}
                      <span dir="ltr" className="mono text-white font-semibold">200,000 {wSym}</span>
                    </p>
                    <p>
                      2. حد سحب 24 ساعة:{" "}
                      <span dir="ltr" className="mono text-white font-semibold">0/20,000,000 {wSym}</span>
                    </p>
                    <p>
                      3. لا تتحمل السحوبات إلى عناوين المستخدمين في منصة AuraX أي رسوم ويتم اعتمادها بسرعة.
                    </p>
                    <p>
                      4. يرجى عدم السحب مباشرةً إلى عناوين التمويل الجماعي أو ICO، حيث لن تتعامل المنصة مع توزيع توكن العقود الآجلة.
                    </p>
                  </div>
                </div>

                {/* Pinned Bottom Summary + Confirm Pill Button (Exact 1000148242.jpg) */}
                <div className="border-t border-white/[0.07] pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] bg-[#0B0D12] shrink-0">
                  <div className="text-[11px] text-[#7F889B] text-left mb-1">
                    أقل رسوم سحب على مستوى العالم
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5 text-right">
                      <div className="inline-flex items-center gap-1.5 text-xs text-[#9AA4B8] font-semibold">
                        <span>المستلمة</span>
                        <ArrowLeftRight size={12} />
                      </div>
                      <div dir="ltr" className="font-heading text-xl font-extrabold mono text-white text-right">
                        {formatCompactNum(netReceived, 6)} {wSym}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] text-[#7F889B]">
                        <span>رسوم الشبكة</span>
                        <span dir="ltr" className="mono text-[#CBD5E1] font-semibold">
                          {netFee} {wSym}
                        </span>
                        <Info size={11} />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!canConfirmWdr}
                      data-testid="crypto-withdraw-submit-btn"
                      className={`h-12 px-9 rounded-full font-heading font-extrabold text-sm inline-flex items-center justify-center gap-2 shrink-0 transition ${
                        canConfirmWdr
                          ? "bg-white text-[#0B0D12] hover:opacity-95"
                          : "bg-[#1B1F29] text-[#565E70] cursor-not-allowed"
                      }`}
                    >
                      {withdrawBusy && <Loader2 size={15} className="animate-spin" />}
                      <span>{withdrawBusy ? "جارٍ التنفيذ..." : "تأكيد"}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* WITHDRAW NETWORK SELECTION BOTTOM SHEET (EXACT MEXC 1000148244.jpg) */}
            {withdrawNetworkSheetOpen && (
              <div
                className="fixed inset-0 z-[1060] bg-black/75 flex items-end justify-center"
                onClick={() => setWithdrawNetworkSheetOpen(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                  data-testid="mexc-withdraw-network-sheet"
                  className="w-full max-w-[560px] max-h-[82vh] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] flex flex-col gap-3.5 text-white"
                >
                  <div className="w-10 h-1 rounded-full bg-white/25 mx-auto shrink-0" />
                  <h3 className="font-heading text-lg font-extrabold text-white shrink-0">اختيار الشبكة</h3>

                  <div className="rounded-2xl bg-[#1A1F2B] border border-white/[0.05] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#CBD5E1] shrink-0">
                    <span className="mt-0.5 w-4 h-4 rounded-full bg-white text-[#0B0D12] flex items-center justify-center text-[10px] font-black shrink-0">
                      i
                    </span>
                    <span className="leading-relaxed">
                      يرجى التأكد من تطابق عنوان السحب والشبكة مع بعضهما البعض، وإلا فقد تفقد أصولك!
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
                    {networksList.map((net) => {
                      const nMeta = getNetworkMeta(net.id);
                      const feeVal = getEstimatedWithdrawFee(wSym, net.id);
                      const feeUsd = feeVal * Number(priceBySymbol[wSym] || 1);
                      const isSelected = String(withdrawNet).toUpperCase() === String(net.id).toUpperCase();
                      const isLast = String(lastUsedWithdrawNet).toUpperCase() === String(net.id).toUpperCase();
                      return (
                        <button
                          key={net.id}
                          type="button"
                          onClick={() => handleChooseWithdrawNetwork(net.id)}
                          className="w-full py-4 px-1 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-xl transition text-right"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <NetworkLogoIcon netId={net.id} sizeClass="w-9 h-9 mt-0.5" />
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span dir="ltr" className="font-heading font-extrabold text-[15px] text-white">
                                  {nMeta.full || net.name}
                                </span>
                                {isLast && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8]/25 text-[#60A5FA] text-[10px] font-bold">
                                    آخر استخدام
                                  </span>
                                )}
                              </div>
                              <div className="text-[11.5px] text-[#7F889B]">
                                الوصول المتوقع {nMeta.etaWithdraw}
                              </div>
                              <div className="text-[11.5px] text-[#7F889B]">
                                رسوم:{" "}
                                <span dir="ltr" className="mono text-[#CBD5E1] font-semibold">
                                  {feeVal} {wSym} (≈ ${feeUsd.toFixed(feeUsd < 0.1 ? 4 : 2)})
                                </span>
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check size={18} className="text-white shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SAVED ADDRESSES PICKER BOTTOM SHEET */}
            {savedAddrPickerOpen && (
              <div
                className="fixed inset-0 z-[1070] bg-black/75 flex items-end justify-center"
                onClick={() => setSavedAddrPickerOpen(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                  className="w-full max-w-[560px] max-h-[60vh] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] flex flex-col gap-3 text-white"
                >
                  <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-base font-extrabold">العناوين المحفوظة</h3>
                    <button type="button" onClick={() => setSavedAddrPickerOpen(false)} className="text-[#9AA4B8]">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
                    {savedAddresses.length ? (
                      savedAddresses.map((addr) => (
                        <button
                          key={addr}
                          type="button"
                          onClick={() => {
                            setWithdrawAddr(addr);
                            setSavedAddrPickerOpen(false);
                          }}
                          className="w-full py-3 text-right hover:bg-white/[0.03] px-2 rounded-xl"
                        >
                          <div dir="ltr" className="mono text-xs text-[#3B82F6] break-all text-right">
                            {addr}
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="py-10 text-center text-xs text-[#7F889B]">
                        لا توجد عناوين محفوظة بعد
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </ModalPortal>
        );
      })()}

      {/* WITHDRAW STEP 2B: FULL-SCREEN السحب عبر التحويل البنكي */}
      {withdrawStep === "bank" && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col"
            data-testid="mexc-withdraw-bank-page"
          >
            <form
              onSubmit={handleBankWithdrawSubmit}
              className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full"
            >
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setWithdrawStep("coin")}
                  className="p-1 text-white hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <h2 className="font-heading text-[17px] font-extrabold text-white">
                  {withdrawableDisplayEnabled ? "سحب الأرباح (بنكي)" : "السحب البنكي"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawStep(null);
                    setHistoryTab("withdrawals");
                    setHistoryOpen(true);
                  }}
                  className="p-1 text-white/90 hover:text-white"
                  aria-label="سجل السحوبات"
                >
                  <ScrollText size={19} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pt-2 pb-4 space-y-3.5">
                {withdrawableDisplayEnabled && (
                  <div className="rounded-xl bg-[#141820] border border-[#0ECB81]/35 px-4 py-3 flex items-center justify-between text-xs">
                    <span className="text-[#9AA4B8] font-bold">الرصيد القابل للسحب</span>
                    <span dir="ltr" className="mono font-extrabold text-[#0ECB81]">
                      {fmtUnitValue(totalWithdrawableUsdt, 2)} {displayUnit}
                    </span>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-white">اسم البنك</span>
                  <input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="مثال: مصرف الراجحي / البنك الأهلي"
                    className="w-full h-[50px] bg-[#141820] border border-white/[0.06] focus:border-white/25 rounded-xl px-4 text-sm text-white placeholder:text-[#5B6475] outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-white">اسم صاحب الحساب البنكي</span>
                  <input
                    value={bankHolderName}
                    onChange={(e) => setBankHolderName(e.target.value)}
                    placeholder="الاسم الكامل كما في الحساب البنكي"
                    className="w-full h-[50px] bg-[#141820] border border-white/[0.06] focus:border-white/25 rounded-xl px-4 text-sm text-white placeholder:text-[#5B6475] outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-white">رقم الحساب</span>
                  <input
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    placeholder="أدخل رقم الحساب البنكي"
                    className="w-full h-[50px] bg-[#141820] border border-white/[0.06] focus:border-white/25 rounded-xl px-4 text-sm mono text-white placeholder:text-[#5B6475] placeholder:font-sans outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-white">رقم الآيبان (IBAN)</span>
                  <input
                    value={bankIban}
                    onChange={(e) => setBankIban(e.target.value)}
                    placeholder="SA0000000000000000000000"
                    className="w-full h-[50px] bg-[#141820] border border-white/[0.06] focus:border-white/25 rounded-xl px-4 text-sm mono text-white placeholder:text-[#5B6475] outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-white">الغرض من السحب</span>
                  <input
                    value={bankPurpose}
                    onChange={(e) => setBankPurpose(e.target.value)}
                    placeholder="مثال: سحب أرباح / تحويل شخصي"
                    className="w-full h-[50px] bg-[#141820] border border-white/[0.06] focus:border-white/25 rounded-xl px-4 text-sm text-white placeholder:text-[#5B6475] outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-white">المبلغ المطلوب سحبه</span>
                  <input
                    type="number"
                    step="any"
                    value={bankAmount}
                    onChange={(e) => setBankAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-[50px] bg-[#141820] border border-white/[0.06] focus:border-white/25 rounded-xl px-4 text-sm mono text-white placeholder:text-[#5B6475] outline-none"
                  />
                </label>
              </div>

              <div className="pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] shrink-0 bg-[#0B0D12]">
                <button
                  type="submit"
                  disabled={withdrawBusy}
                  data-testid="bank-withdraw-submit-btn"
                  className="w-full h-12 rounded-full bg-white text-[#0B0D12] font-heading font-extrabold text-sm hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-2 transition"
                >
                  {withdrawBusy && <Loader2 size={16} className="animate-spin" />}
                  <span>
                    {withdrawBusy
                      ? "جارٍ تنفيذ العملية..."
                      : withdrawableDisplayEnabled
                      ? "تأكيد سحب الأرباح"
                      : "تأكيد السحب"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* WITHDRAW STEP 3: RELEASE FEE MODAL (CRYPTO + BANK — 100% PRESERVED) */}
      {withdrawStep === "release_fee" && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] flex items-center justify-center p-4"
            onClick={() => {
              setFeeIsBank(false);
              setWithdrawStep(null);
            }}
          >
            <div className="absolute inset-0 bg-black/75" />
            <form
              onSubmit={handleSubmitReleaseFee}
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              data-testid="release-fee-modal"
              className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[#11151E] border border-white/10 p-5 space-y-3 text-white"
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="text-[var(--ax-amber)]" size={20} />
                  <h2 className="font-heading text-lg font-extrabold">رسوم التحرير</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFeeIsBank(false);
                    setWithdrawStep(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-[#9AA4B8]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="rounded-xl bg-[#1A1F2B] border border-white/[0.06] p-4">
                <div className="text-xs text-[#9AA4B8]">مبلغ رسوم التحرير المطلوب</div>
                <div dir="ltr" className="font-heading text-2xl font-extrabold mono text-[var(--ax-amber)] mt-1">
                  {feeCfg?.currency || (feeIsBank ? "SAR" : "USDT")} {feeCfg?.fee_amount ?? 0}
                </div>
                {feeCfg?.message && (
                  <p className="text-xs text-[#CBD5E1] leading-relaxed mt-2">{feeCfg.message}</p>
                )}
              </div>

              {feeIsBank ? (
                <div className="space-y-2.5">
                  {bankAccountsList.length ? (
                    bankAccountsList.map((bank) => (
                      <div
                        key={bank.id}
                        className="rounded-xl bg-[#1A1F2B] border border-white/[0.06] p-3.5 space-y-2"
                      >
                        <div className="font-heading font-extrabold text-sm text-[var(--ax-amber)] flex items-center gap-1.5">
                          <Landmark size={15} /> {bank.bank_name}
                        </div>
                        {bank.account_name && (
                          <div className="flex items-center justify-between bg-[#0B0D12] rounded-lg p-2 text-xs">
                            <span className="text-[#7F889B]">اسم المستفيد</span>
                            <span className="font-bold">{bank.account_name}</span>
                          </div>
                        )}
                        {bank.account_number && (
                          <div className="flex items-center justify-between gap-2 bg-[#0B0D12] rounded-lg p-2 text-xs">
                            <div>
                              <span className="text-[#7F889B] block">رقم الحساب</span>
                              <span className="font-bold mono">{bank.account_number}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyField(bank.account_number, `fee_${bank.id}_acc`, "تم نسخ رقم الحساب")
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#1A1F2B] text-[var(--ax-amber)] flex items-center gap-1"
                            >
                              {copiedBankField === `fee_${bank.id}_acc` ? <Check size={13} /> : <Copy size={13} />}
                              نسخ
                            </button>
                          </div>
                        )}
                        {bank.iban && (
                          <div className="flex items-center justify-between gap-2 bg-[#0B0D12] rounded-lg p-2 text-xs">
                            <div>
                              <span className="text-[#7F889B] block">رقم الآيبان (IBAN)</span>
                              <span className="font-bold mono break-all">{bank.iban}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyField(bank.iban, `fee_${bank.id}_iban`, "تم نسخ الآيبان")}
                              className="px-2.5 py-1 rounded-lg bg-[#1A1F2B] text-[var(--ax-amber)] flex items-center gap-1 shrink-0"
                            >
                              {copiedBankField === `fee_${bank.id}_iban` ? <Check size={13} /> : <Copy size={13} />}
                              نسخ
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl bg-[#1A1F2B] border border-white/[0.06] p-3 text-xs text-[var(--ax-amber)]">
                      لم يتم إضافة حساب بنكي لهذا المستخدم بعد من لوحة الإدارة.
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <label className="block">
                    <span className="text-xs text-[#9AA4B8]">اختر الشبكة</span>
                    <select
                      value={feeNet}
                      onChange={(e) => {
                        setFeeNet(e.target.value);
                        setCopiedFeeAddr(false);
                      }}
                      className="w-full mt-1 bg-[#1A1F2B] border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[var(--ax-amber)]"
                    >
                      {networksList.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="rounded-xl bg-[#1A1F2B] border border-white/[0.06] p-3">
                    <div className="text-xs text-[#9AA4B8] mb-1">عنوان تحويل رسوم التحرير</div>
                    {feeWalletAddress ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="mono text-xs break-all select-all">{feeWalletAddress}</span>
                        <button
                          type="button"
                          onClick={handleCopyFeeAddr}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-white text-[#0B0D12] text-xs font-bold flex items-center gap-1"
                        >
                          {copiedFeeAddr ? <Check size={13} /> : <Copy size={13} />}
                          {copiedFeeAddr ? "تم النسخ" : "نسخ"}
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--ax-amber)]">لم يتم ضبط عنوان لهذه الشبكة</div>
                    )}
                  </div>
                </>
              )}

              <label className="block">
                <span className="text-xs text-[#9AA4B8]">رقم عملية التحويل / المرجع (TXID)</span>
                <input
                  value={feeTxid}
                  onChange={(e) => setFeeTxid(e.target.value)}
                  placeholder={feeIsBank ? "أدخل رقم المرجع أو إيصال التحويل" : "أدخل TXID بعد التحويل"}
                  className="w-full mt-1 bg-[#1A1F2B] border border-white/10 rounded-xl px-3 py-2 text-sm mono text-white outline-none focus:border-[var(--ax-amber)]"
                />
              </label>

              <button
                type="submit"
                disabled={feeBusy}
                className="w-full py-2.5 rounded-full btn-gold font-bold text-sm disabled:opacity-60"
              >
                {feeBusy ? "جارٍ الإرسال…" : "إرسال تأكيد رسوم التحرير"}
              </button>

              <div className="text-center">
                <Link
                  to="/verification-fees"
                  onClick={() => {
                    setFeeIsBank(false);
                    setWithdrawStep(null);
                  }}
                  className="text-xs text-[var(--ax-amber)] font-semibold"
                >
                  فتح صفحة رسوم التحرير الكاملة ←
                </Link>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      <MexcCurrencySheet
        open={currencySheet.open}
        onClose={() => setCurrencySheet((s) => ({ ...s, open: false }))}
        initialTab={currencySheet.tab}
        mode={currencySheet.mode}
        syncAssetUnitOnFiat={currencySheet.syncAsset}
      />
    </div>
  );
}
