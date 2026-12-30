import React, { useEffect, useRef, useState } from "react";
import { Download, Copy, Check, X, Share2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";

const PROFIT_BG_CANDIDATES = [
  "/aurax-pnl-profit.png",
  "/aurax-pnl-profit.jpg",
  "/aurax-pnl-profit.jpeg",
  "/aurax-pnl-profit.webp",
  "/images/aurax-pnl-profit.png",
  "/images/aurax-pnl-profit.jpg",
];

const LOSS_BG_CANDIDATES = [
  "/aurax-pnl-loss.png",
  "/aurax-pnl-loss.jpg",
  "/aurax-pnl-loss.jpeg",
  "/aurax-pnl-loss.webp",
  "/images/aurax-pnl-loss.png",
  "/images/aurax-pnl-loss.jpg",
];

const QR_VERSIONS = [
  { ver: 1, size: 21, dataCW: 19, ecCW: 7, align: [] },
  { ver: 2, size: 25, dataCW: 34, ecCW: 10, align: [6, 18] },
  { ver: 3, size: 29, dataCW: 55, ecCW: 15, align: [6, 22] },
  { ver: 4, size: 33, dataCW: 80, ecCW: 20, align: [6, 26] },
  { ver: 5, size: 37, dataCW: 108, ecCW: 26, align: [6, 30] },
];

// ISO/IEC 18004 Format Info for Error Correction Level L + Mask 0
const QR_FORMAT_L_MASK0 = 0x77c4;

function generateQrMatrix(text) {
  let bytes;
  try {
    bytes = Array.from(new TextEncoder().encode(String(text || "https://aurax.trade")));
  } catch {
    bytes = String(text || "https://aurax.trade")
      .split("")
      .map((ch) => ch.charCodeAt(0) & 0xff);
  }

  let cfg = QR_VERSIONS.find((v) => bytes.length + 2 <= v.dataCW);
  if (!cfg) {
    bytes = bytes.slice(0, 106);
    cfg = QR_VERSIONS[QR_VERSIONS.length - 1];
  }

  const bits = [];
  const pushBits = (val, n) => {
    for (let i = n - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i], 8);
  }

  const capBits = cfg.dataCW * 8;
  pushBits(0, Math.min(4, capBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i + j];
    }
    dataBytes.push(b);
  }

  const padVals = [0xec, 0x11];
  let pi = 0;
  while (dataBytes.length < cfg.dataCW) {
    dataBytes.push(padVals[pi % 2]);
    pi += 1;
  }

  // GF(256) Reed-Solomon tables
  const EXP = new Array(512).fill(0);
  const LOG = new Array(256).fill(0);
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    EXP[i] = EXP[i - 255];
  }
  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  let gen = [1];
  for (let i = 0; i < cfg.ecCW; i += 1) {
    const nxt = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j += 1) {
      nxt[j] ^= gen[j];
      nxt[j + 1] ^= gfMul(gen[j], EXP[i]);
    }
    gen = nxt;
  }

  const buf = dataBytes.concat(new Array(cfg.ecCW).fill(0));
  for (let i = 0; i < dataBytes.length; i += 1) {
    const coef = buf[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        buf[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  const allBytes = dataBytes.concat(buf.slice(dataBytes.length));

  const size = cfg.size;
  const grid = Array.from({ length: size }, () => new Array(size).fill(0));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = val ? 1 : 0;
      isFunc[r][c] = true;
    }
  };

  const placeFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r >= 0 && r < size && c >= 0 && c < size) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(r, c, inOuter && (inBorder || inCore));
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
          setFunc(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  setFunc(size - 8, 8, true);

  for (let i = 0; i < 9; i += 1) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
    if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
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

  const fmt = QR_FORMAT_L_MASK0;
  for (let i = 0; i < 6; i += 1) {
    grid[8][i] = (fmt >> (14 - i)) & 1;
  }
  grid[8][7] = (fmt >> 8) & 1;
  grid[8][8] = (fmt >> 7) & 1;
  grid[7][8] = (fmt >> 6) & 1;
  for (let i = 0; i < 6; i += 1) {
    grid[5 - i][8] = (fmt >> (5 - i)) & 1;
  }
  for (let i = 0; i < 8; i += 1) {
    grid[8][size - 1 - i] = (fmt >> i) & 1;
  }
  for (let i = 0; i < 7; i += 1) {
    grid[size - 7 + i][8] = (fmt >> (14 - i)) & 1;
  }

  return grid;
}

function drawQrCode(ctx, text, boxX, boxY, boxSize) {
  const matrix = generateQrMatrix(text);
  const count = matrix.length;
  const quiet = 12;
  const inner = boxSize - quiet * 2;
  const cell = inner / count;

  ctx.save();
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  ctx.fillStyle = "#0A0E1A";
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (matrix[r][c]) {
        const x = boxX + quiet + c * cell;
        const y = boxY + quiet + r * cell;
        ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  ctx.restore();
}

function formatShareDateTime() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function formatPriceClean(val, decimals) {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return "0";
  const dec = Number.isInteger(decimals)
    ? decimals
    : num >= 1000
    ? 2
    : num >= 10
    ? 3
    : num >= 0.1
    ? 4
    : 5;
  return num.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(2, dec),
    maximumFractionDigits: dec,
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadFirstAvailableBg(candidates) {
  for (let i = 0; i < candidates.length; i += 1) {
    const img = await loadImageSafe(candidates[i]);
    if (img && img.naturalWidth > 0) return img;
  }
  return null;
}

function drawCoverImage(ctx, img, width, height) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = width / height;
  let drawW = width;
  let drawH = height;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > targetRatio) {
    drawW = height * imgRatio;
    offsetX = (width - drawW) / 2;
  } else {
    drawH = width / imgRatio;
    offsetY = (height - drawH) / 2;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

function drawFallbackBackdrop(ctx, width, height, isProfit) {
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  if (isProfit) {
    bgGrad.addColorStop(0, "#0A0920");
    bgGrad.addColorStop(0.5, "#111433");
    bgGrad.addColorStop(1, "#070B1A");
  } else {
    bgGrad.addColorStop(0, "#08081C");
    bgGrad.addColorStop(0.5, "#130D2E");
    bgGrad.addColorStop(1, "#060816");
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.24,
    height * 0.56,
    30,
    width * 0.24,
    height * 0.56,
    520
  );
  glow.addColorStop(
    0,
    isProfit ? "rgba(24, 216, 140, 0.24)" : "rgba(168, 85, 247, 0.24)"
  );
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawAuraXBrandHeader(ctx, rightX, centerY, isProfit) {
  ctx.save();
  ctx.direction = "ltr";

  // Wordmark: "Aura" in crisp white + "X" in metallic luxury gold
  ctx.font = "900 54px 'Segoe UI', 'Cairo', system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const auraW = ctx.measureText("Aura").width;
  const xW = ctx.measureText("X").width;
  const totalTextW = auraW + xW;
  const textStartX = rightX - totalTextW;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillText("Aura", textStartX, centerY);

  const goldGrad = ctx.createLinearGradient(textStartX + auraW, centerY - 26, rightX, centerY + 26);
  goldGrad.addColorStop(0, "#FDE68A");
  goldGrad.addColorStop(0.5, "#F5C451");
  goldGrad.addColorStop(1, "#D97706");
  ctx.fillStyle = goldGrad;
  ctx.fillText("X", textStartX + auraW, centerY);

  // Luxury twin-peak geometric AuraX mark to the left of the wordmark
  const iconSize = 52;
  const iconRight = textStartX - 18;
  const iconLeft = iconRight - iconSize;
  const iconTop = centerY - iconSize / 2;

  // Back peak (emerald for profit / violet-gold for loss)
  const peak1Grad = ctx.createLinearGradient(iconLeft, iconTop, iconRight, iconTop + iconSize);
  if (isProfit) {
    peak1Grad.addColorStop(0, "#34D399");
    peak1Grad.addColorStop(1, "#059669");
  } else {
    peak1Grad.addColorStop(0, "#C084FC");
    peak1Grad.addColorStop(1, "#7C3AED");
  }
  ctx.fillStyle = peak1Grad;
  ctx.beginPath();
  ctx.moveTo(iconLeft + 4, iconTop + iconSize - 6);
  ctx.lineTo(iconLeft + 21, iconTop + 6);
  ctx.lineTo(iconLeft + 38, iconTop + iconSize - 6);
  ctx.closePath();
  ctx.fill();

  // Front luxury gold peak
  const peak2Grad = ctx.createLinearGradient(iconLeft + 16, iconTop + 8, iconRight, iconTop + iconSize);
  peak2Grad.addColorStop(0, "#FEF08A");
  peak2Grad.addColorStop(0.55, "#F5B942");
  peak2Grad.addColorStop(1, "#B45309");
  ctx.fillStyle = peak2Grad;
  ctx.beginPath();
  ctx.moveTo(iconLeft + 19, iconTop + iconSize - 6);
  ctx.lineTo(iconLeft + 36, iconTop + 12);
  ctx.lineTo(iconRight, iconTop + iconSize - 6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export default function FuturesShareCardModal({
  position,
  card,
  quoteLabel = "USDT",
  onClose,
  isEn = false,
}) {
  const { user } = useAuth() || {};
  const activePos = position || card || null;
  const canvasRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const initialProfit =
    activePos ? Number(activePos.pnlPct ?? 0) >= 0 && Number(activePos.pnlUsdt ?? 0) >= 0 : true;
  const [showAmount, setShowAmount] = useState(!initialProfit);

  useEffect(() => {
    if (!activePos) return;
    const prof = Number(activePos.pnlPct ?? 0) >= 0 && Number(activePos.pnlUsdt ?? 0) >= 0;
    setShowAmount(!prof);
  }, [activePos]);

  const referralCode = String(
    activePos?.referralCode || user?.referral_code || "AURAX"
  ).trim();

  useEffect(() => {
    if (!activePos) {
      setPreviewUrl("");
      return;
    }

    let cancelled = false;

    const renderCard = async () => {
      if (typeof document !== "undefined" && document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // ignore
        }
      }

      const pnlPct = Number(activePos.pnlPct ?? 0);
      const pnlUsdt = Number(activePos.pnlUsdt ?? 0);
      const isProfit = pnlPct >= 0 && pnlUsdt >= 0;

      const bgImg = await loadFirstAvailableBg(
        isProfit ? PROFIT_BG_CANDIDATES : LOSS_BG_CANDIDATES
      );
      if (cancelled) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const width = 1080;
      const height = 1350;
      canvas.width = width;
      canvas.height = height;

      const quote = String(activePos.quoteLabel || quoteLabel || "USDT").toUpperCase();
      const rawSymbol = String(activePos.symbol || "")
        .toUpperCase()
        .replace(/(USDT|SAR)$/i, "");
      const rawPair = String(activePos.pair || `${rawSymbol || "BTC"}${quote}`).toUpperCase();
      const baseSym = rawSymbol || rawPair.replace(/(USDT|SAR)$/i, "") || "BTC";

      const isLong = ["long", "buy"].includes(String(activePos.side || "long").toLowerCase());
      const levVal = Math.max(1, parseInt(activePos.leverage, 10) || 20);
      const accentGreen = "#18D88C";
      const accentRed = "#F24455";
      const accentMain = isProfit ? accentGreen : accentRed;
      const rightEdge = 1012;

      // 1. Luxury Background Image (or Fallback)
      if (bgImg) {
        drawCoverImage(ctx, bgImg, width, height);
        // Subtle right-side dark wash for razor-sharp typography without dimming rocket/astronaut
        const wash = ctx.createLinearGradient(width * 0.36, 0, width, 0);
        wash.addColorStop(0, "rgba(7, 10, 24, 0)");
        wash.addColorStop(0.35, "rgba(7, 10, 24, 0.32)");
        wash.addColorStop(1, "rgba(7, 10, 24, 0.56)");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, width, height);
      } else {
        drawFallbackBackdrop(ctx, width, height, isProfit);
      }

      // 2. Top-Right AuraX Logo & Wordmark
      drawAuraXBrandHeader(ctx, rightEdge, 94, isProfit);

      // 3. Subtitle for Loss Card (matching reference 1000019424.jpg)
      if (!isProfit) {
        ctx.save();
        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "right";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "700 34px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(
          isEn ? "Check out my PNL on AuraX" : "تحقق من PNL الخاصة بي على AuraX",
          rightEdge,
          178
        );
        ctx.restore();
      }

      // 4. Pair + Perpetual + Side / Leverage (Exact MEXC right-aligned stack)
      const pairDisplay = `${baseSym} ${quote}`;
      const perpWord = isEn ? "Perp" : "دائم";

      ctx.save();
      ctx.textBaseline = "alphabetic";
      if (isProfit) {
        // Line 1: "ACT USDT دائم" (measured cleanly without RTL/LTR scrambling)
        ctx.font = "800 46px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        const perpW = ctx.measureText(perpWord).width;
        const pairW = ctx.measureText(pairDisplay).width;
        const gap = 14;

        ctx.fillStyle = "#FFFFFF";
        if (isEn) {
          ctx.direction = "ltr";
          ctx.textAlign = "right";
          ctx.fillText(`${pairDisplay} ${perpWord}`, rightEdge, 336);
        } else {
          // Visual right-to-left: "دائم" on right, "ACT USDT" immediately to its left (matching 1000019871.jpg)
          ctx.direction = "rtl";
          ctx.textAlign = "right";
          ctx.fillText(perpWord, rightEdge, 336);

          ctx.direction = "ltr";
          ctx.textAlign = "right";
          ctx.fillText(pairDisplay, rightEdge - perpW - gap, 336);
        }

        // Line 2: "طويل/50X" (green/red side + crisp white "/50X")
        const sideWord = isLong ? (isEn ? "Long" : "طويل") : isEn ? "Short" : "قصير";
        const levStr = `${levVal}X`;
        ctx.font = "800 38px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        const sideColor = isLong ? accentGreen : accentRed;

        if (isEn) {
          ctx.direction = "ltr";
          ctx.textAlign = "right";
          const levPart = ` / ${levStr}`;
          const levPartW = ctx.measureText(levPart).width;
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText(levPart, rightEdge, 404);
          ctx.fillStyle = sideColor;
          ctx.fillText(sideWord, rightEdge - levPartW, 404);
        } else {
          const sideW = ctx.measureText(sideWord).width;
          const slashW = ctx.measureText("/").width;
          ctx.direction = "rtl";
          ctx.textAlign = "right";
          ctx.fillStyle = sideColor;
          ctx.fillText(sideWord, rightEdge, 404);

          ctx.direction = "ltr";
          ctx.textAlign = "right";
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText("/", rightEdge - sideW - 3, 404);
          ctx.fillText(levStr, rightEdge - sideW - slashW - 6, 404);
        }

        // Keep reference variable used cleanly
        void pairW;
      } else {
        // Loss Card Header Stack (matching 1000019424.jpg + showing contract & leverage cleanly)
        const sideWord = isLong ? (isEn ? "Long" : "طويل") : isEn ? "Short" : "قصير";
        ctx.font = "700 30px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#CBD5E1";
        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "right";
        ctx.fillText(
          isEn
            ? `${pairDisplay} ${perpWord} • ${sideWord} ${levVal}X`
            : `${pairDisplay} ${perpWord}  •  ${sideWord}/${levVal}X`,
          rightEdge,
          324
        );

        ctx.font = "700 36px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "right";
        ctx.fillText(
          isEn ? "PNL Percentage (%)" : "نسبة PNL (%)",
          rightEdge,
          398
        );
      }
      ctx.restore();

      // 5. Giant Hero PNL Percentage (+1,088.96% or -67.51%)
      const pctSign = pnlPct > 0 ? "+" : pnlPct < 0 ? "-" : "";
      const absPctStr = Math.abs(pnlPct).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const pctDisplay = `${pctSign}${absPctStr}%`;

      ctx.save();
      ctx.direction = "ltr";
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";

      let pctFontSize = 112;
      const maxPctWidth = 585;
      while (pctFontSize > 62) {
        ctx.font = `900 ${pctFontSize}px 'Segoe UI', 'Inter', system-ui, sans-serif`;
        if (ctx.measureText(pctDisplay).width <= maxPctWidth) break;
        pctFontSize -= 4;
      }

      ctx.shadowColor = isProfit
        ? "rgba(24, 216, 140, 0.34)"
        : "rgba(242, 68, 85, 0.34)";
      ctx.shadowBlur = 24;
      ctx.fillStyle = accentMain;
      ctx.fillText(pctDisplay, rightEdge, isProfit ? 544 : 526);
      ctx.restore();

      // 6. PNL Amount in USDT/SAR (shown by default on Loss card matching 1000019424.jpg, toggleable for both)
      if (showAmount) {
        const amtSign = pnlUsdt > 0 ? "+" : pnlUsdt < 0 ? "-" : "";
        const amtFormatted = Math.abs(pnlUsdt).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        const amtDisplay = `${amtSign}${amtFormatted} ${quote}`;

        ctx.save();
        ctx.direction = "ltr";
        ctx.textAlign = "right";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = accentMain;
        ctx.font = "800 44px 'Segoe UI', 'Inter', system-ui, sans-serif";
        ctx.fillText(amtDisplay, rightEdge, isProfit ? 616 : 602);
        ctx.restore();
      }

      // 7. Prices & Timestamp Table (Exact MEXC lower-right alignment)
      const dec = Number.isInteger(activePos.decimals) ? activePos.decimals : undefined;
      const pricePrefix = quote === "USDT" || quote === "USDC" ? "$" : "";
      const priceSuffix = quote === "USDT" || quote === "USDC" ? "" : ` ${quote}`;
      const entryText = `${pricePrefix}${formatPriceClean(activePos.entryPrice, dec)}${priceSuffix}`;
      const markText = `${pricePrefix}${formatPriceClean(activePos.markPrice, dec)}${priceSuffix}`;
      const dateTimeStr = activePos.timestamp || formatShareDateTime();

      const rows = [
        {
          label: isEn ? "Entry Price" : "سعر الدخول",
          value: entryText,
          y: 954,
          isDate: false,
        },
        {
          label: isEn ? "Last Price" : "آخر سعر",
          value: markText,
          y: 1020,
          isDate: false,
        },
        {
          label: isEn ? "Date" : "التاريخ",
          value: dateTimeStr,
          y: 1086,
          isDate: true,
        },
      ];

      ctx.save();
      ctx.textBaseline = "alphabetic";
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        // Label on far right
        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = "#B8C4D8";
        ctx.font = "600 31px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(row.label, rightEdge, row.y);

        // Value neatly aligned to the left of labels (matching 1000019871.jpg)
        ctx.direction = "ltr";
        ctx.textAlign = "right";
        ctx.fillStyle = row.isDate ? "#E2E8F0" : "#FFFFFF";
        ctx.font = row.isDate
          ? "600 29px 'Segoe UI', 'Inter', system-ui, sans-serif"
          : "800 34px 'Segoe UI', 'Inter', system-ui, sans-serif";
        ctx.fillText(row.value, 804, row.y);
      }
      ctx.restore();

      // 8. Bottom Luxury Footer Bar (QR Code + Referral Code + Tagline)
      const footerTop = 1134;
      const footerGrad = ctx.createLinearGradient(0, footerTop, 0, height);
      footerGrad.addColorStop(0, "rgba(7, 10, 24, 0.84)");
      footerGrad.addColorStop(1, "rgba(5, 7, 18, 0.96)");
      ctx.fillStyle = footerGrad;
      ctx.fillRect(0, footerTop, width, height - footerTop);

      // Subtle gold-tinted top separator line
      const sepGrad = ctx.createLinearGradient(0, footerTop, width, footerTop);
      sepGrad.addColorStop(0, "rgba(245, 196, 81, 0.05)");
      sepGrad.addColorStop(0.5, "rgba(245, 196, 81, 0.25)");
      sepGrad.addColorStop(1, "rgba(245, 196, 81, 0.08)");
      ctx.strokeStyle = sepGrad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, footerTop);
      ctx.lineTo(width, footerTop);
      ctx.stroke();

      // Real Scannable QR Code (far right)
      const origin =
        typeof window !== "undefined" && window.location?.origin
          ? window.location.origin
          : "https://aurax.trade";
      let referralUrl = `${origin}/register?ref=${encodeURIComponent(referralCode)}`;
      if (referralUrl.length > 104) {
        referralUrl = `https://aurax.trade/register?ref=${encodeURIComponent(referralCode)}`;
      }
      const qrSize = 160;
      const qrX = rightEdge - qrSize;
      const qrY = 1162;
      drawQrCode(ctx, referralUrl, qrX, qrY, qrSize);

      // Referral Code & Tagline to the left of QR code
      const footerTextRight = qrX - 28;
      ctx.save();
      ctx.textBaseline = "alphabetic";

      if (isEn) {
        ctx.direction = "ltr";
        ctx.textAlign = "right";
        ctx.font = "900 40px 'Segoe UI', system-ui, sans-serif";
        const codeW = ctx.measureText(referralCode).width;
        ctx.fillStyle = "#F5C451";
        ctx.fillText(referralCode, footerTextRight, 1226);

        ctx.font = "700 34px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("Referral Code ", footerTextRight - codeW, 1226);

        ctx.font = "600 28px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#CBD5E1";
        ctx.fillText("Enjoy the lowest trading fees. Open an account now!", footerTextRight, 1292);
      } else {
        const refLabel = "رمز الإحالة";
        ctx.font = "700 36px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        const labelW = ctx.measureText(refLabel).width;

        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(refLabel, footerTextRight, 1226);

        ctx.direction = "ltr";
        ctx.textAlign = "right";
        ctx.font = "900 42px 'Segoe UI', 'Inter', system-ui, sans-serif";
        ctx.fillStyle = "#F5C451";
        ctx.fillText(referralCode, footerTextRight - labelW - 14, 1226);

        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.font = "600 30px 'Cairo', 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#E2E8F0";
        ctx.fillText("تمتع بأقل رسوم تداول. افتح حساب الآن!", footerTextRight, 1294);
      }
      ctx.restore();

      try {
        const url = canvas.toDataURL("image/png");
        if (!cancelled) setPreviewUrl(url);
      } catch {
        if (!cancelled) setPreviewUrl("");
      }
    };

    renderCard();
    return () => {
      cancelled = true;
    };
  }, [activePos, quoteLabel, isEn, referralCode, showAmount]);

  if (!activePos) return null;

  const handleDownload = () => {
    const url = previewUrl || canvasRef.current?.toDataURL("image/png");
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = `AuraX-${activePos.pair || activePos.symbol || "TRADE"}-PNL.png`;
    link.click();
    toast.success(isEn ? "Card image downloaded" : "تم تحميل صورة الصفقة");
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.clipboard || !window.ClipboardItem) {
      handleDownload();
      return;
    }
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        setCopied(true);
        toast.success(isEn ? "Image copied to clipboard" : "تم نسخ صورة الصفقة");
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      handleDownload();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        dir={isEn ? "ltr" : "rtl"}
        className="w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3.5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--ax-text)]">
            <Share2 size={16} className="text-[var(--ax-amber)]" />
            <span>{isEn ? "Share Position Card" : "بطاقة مشاركة الصفقة"}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAmount((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] inline-flex items-center gap-1 transition"
            >
              {showAmount ? <Eye size={13} /> : <EyeOff size={13} />}
              <span>{isEn ? "PNL Amt" : "مبلغ الربح"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <canvas ref={canvasRef} className="hidden" />

        {previewUrl ? (
          <div className="rounded-xl overflow-hidden border border-[var(--ax-border)] bg-[#070A18] shadow-xl">
            <img
              src={previewUrl}
              alt="AuraX Position Card"
              className="w-full h-auto object-contain block"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--ax-border)] bg-[#070A18] py-16 text-center text-xs text-slate-400">
            {isEn ? "Generating card..." : "جارٍ توليد بطاقة الصفقة..."}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            onClick={handleCopyImage}
            className="py-2.5 px-3 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-extrabold text-[var(--ax-text)] flex items-center justify-center gap-2 transition"
          >
            {copied ? <Check size={15} className="text-green" /> : <Copy size={15} />}
            <span>
              {copied ? (isEn ? "Copied" : "تم النسخ") : isEn ? "Copy Image" : "نسخ الصورة"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="py-2.5 px-3 rounded-xl btn-gold text-xs font-extrabold flex items-center justify-center gap-2 transition"
          >
            <Download size={15} />
            <span>{isEn ? "Download PNG" : "تحميل الصورة"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
