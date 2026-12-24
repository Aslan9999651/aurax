import React, { useEffect, useRef, useState } from "react";
import { Download, Copy, Check, X, Share2 } from "lucide-react";
import { toast } from "sonner";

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

export default function FuturesShareCardModal({
  position,
  card,
  quoteLabel = "USDT",
  onClose,
  isEn = false,
}) {
  const activePos = position || card || null;
  const canvasRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!activePos) {
      setPreviewUrl("");
      return;
    }

    let cancelled = false;
    let rafId = null;

    const renderCard = async () => {
      if (typeof document !== "undefined" && document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // ignore
        }
      }

      rafId = window.requestAnimationFrame(() => {
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const width = 1080;
        const height = 1350;
        canvas.width = width;
        canvas.height = height;

        const pnlPct = Number(activePos.pnlPct ?? 0);
        const pnlUsdt = Number(activePos.pnlUsdt ?? 0);
        const isProfit = pnlPct >= 0 && pnlUsdt >= 0;
        const quote = String(activePos.quoteLabel || quoteLabel || "USDT").toUpperCase();

        const accentMain = isProfit ? "#16C784" : "#F6465D";
        const accentGlow = isProfit ? "rgba(22, 199, 132, 0.22)" : "rgba(246, 70, 93, 0.24)";
        const gold = "#F5B942";

        ctx.direction = isEn ? "ltr" : "rtl";

        // 1. خلفية فخمة داكنة
        const bgGrad = ctx.createLinearGradient(0, 0, width, height);
        bgGrad.addColorStop(0, "#090D16");
        bgGrad.addColorStop(0.55, "#0F172A");
        bgGrad.addColorStop(1, "#070A10");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // 2. هالة لونية خلف نسبة الربح أو الخسارة
        const glowGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.46,
          40,
          width * 0.5,
          height * 0.46,
          520
        );
        glowGrad.addColorStop(0, accentGlow);
        glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, width, height);

        // 3. شبكة خفيفة
        ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
        ctx.lineWidth = 1;
        for (let x = 0; x <= width; x += 60) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
        for (let y = 0; y <= height; y += 60) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }

        // 4. إطار ذهبي خارجي
        ctx.strokeStyle = "rgba(245, 185, 66, 0.35)";
        ctx.lineWidth = 3;
        ctx.strokeRect(36, 36, width - 72, height - 72);

        // 5. شعار واسم المنصة
        ctx.fillStyle = "rgba(245, 185, 66, 0.14)";
        drawRoundedRect(ctx, 84, 84, 96, 96, 24);
        ctx.fill();
        ctx.strokeStyle = gold;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.moveTo(106, 152);
        ctx.lineTo(116, 114);
        ctx.lineTo(132, 134);
        ctx.lineTo(148, 108);
        ctx.lineTo(164, 134);
        ctx.lineTo(180, 114);
        ctx.lineTo(190, 152);
        ctx.closePath();
        ctx.fill();

        ctx.direction = "ltr";
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 44px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("AURAX", 202, 133);

        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.fillStyle = gold;
        ctx.font = "700 22px sans-serif";
        ctx.fillText(isEn ? "FUTURES ELITE ENGINE" : "منصة العقود الآجلة الفورية", 202, 166);

        // 6. التاريخ والوقت
        const dateTimeStr = activePos.timestamp || formatShareDateTime();
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        drawRoundedRect(ctx, width - 430, 92, 346, 68, 16);
        ctx.fill();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = "#94A3B8";
        ctx.font = "600 18px sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(isEn ? "TIMESTAMP" : "التاريخ والوقت", width - 106, 118);

        ctx.direction = "ltr";
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "700 22px monospace";
        ctx.fillText(dateTimeStr, width - 106, 146);

        // 7. خط فاصل
        ctx.strokeStyle = "rgba(245, 185, 66, 0.2)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(84, 220);
        ctx.lineTo(width - 84, 220);
        ctx.stroke();

        // 8. الزوج والاتجاه والرافعة المالية
        const pairLabel = String(
          activePos.pair || `${activePos.symbol || "BTC"}${quote}`
        ).toUpperCase();
        const sideLabel =
          activePos.side === "long"
            ? isEn
              ? "LONG"
              : "شراء / لونغ"
            : isEn
            ? "SHORT"
            : "بيع / شورت";

        ctx.direction = "ltr";
        ctx.textAlign = "left";
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "900 58px monospace";
        ctx.fillText(pairLabel, 84, 305);

        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.font = "800 25px sans-serif";
        const sideTextWidth = Math.max(150, ctx.measureText(sideLabel).width + 44);
        ctx.fillStyle =
          activePos.side === "long" ? "rgba(22, 199, 132, 0.18)" : "rgba(246, 70, 93, 0.18)";
        drawRoundedRect(ctx, 84, 332, sideTextWidth, 52, 12);
        ctx.fill();

        ctx.fillStyle = activePos.side === "long" ? "#16C784" : "#F6465D";
        ctx.textAlign = "center";
        ctx.fillText(sideLabel, 84 + sideTextWidth / 2, 367);

        const marginText = `${activePos.marginMode || (isEn ? "Cross" : "متبادل")} ${
          activePos.leverage || 20
        }X`;
        ctx.font = "800 24px sans-serif";
        const marginBoxX = 84 + sideTextWidth + 16;
        const marginBoxWidth = Math.max(190, ctx.measureText(marginText).width + 44);
        ctx.fillStyle = "rgba(245, 185, 66, 0.14)";
        drawRoundedRect(ctx, marginBoxX, 332, marginBoxWidth, 52, 12);
        ctx.fill();

        ctx.fillStyle = gold;
        ctx.fillText(marginText, marginBoxX + marginBoxWidth / 2, 367);

        // 9. نسبة الربح أو الخسارة الكبيرة
        const signStr = pnlPct >= 0 ? "+" : "";
        const pctDisplay = `${signStr}${pnlPct.toFixed(2)}%`;
        const usdtSign = pnlUsdt >= 0 ? "+" : "";
        const usdtDisplay = `${usdtSign}${pnlUsdt.toFixed(4)} ${quote}`;

        ctx.direction = "ltr";
        ctx.textAlign = "center";
        ctx.fillStyle = accentMain;
        ctx.font = "900 124px monospace";
        ctx.fillText(pctDisplay, width / 2, 565);

        ctx.fillStyle = accentMain;
        ctx.font = "800 42px monospace";
        ctx.fillText(usdtDisplay, width / 2, 635);

        // 10. صندوق سعر الدخول والسعر الحالي
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        drawRoundedRect(ctx, 84, 710, width - 168, 250, 28);
        ctx.fill();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
        ctx.lineWidth = 2;
        ctx.stroke();

        const dec = Number.isInteger(activePos.decimals) ? activePos.decimals : 4;

        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "left";
        ctx.fillStyle = "#94A3B8";
        ctx.font = "700 28px sans-serif";
        ctx.fillText(isEn ? "Entry Price" : "سعر الدخول", 136, 785);

        ctx.direction = "ltr";
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 48px monospace";
        ctx.fillText(Number(activePos.entryPrice || 0).toFixed(dec), 136, 865);

        ctx.fillStyle = "#64748B";
        ctx.font = "600 22px monospace";
        ctx.fillText(quote, 136, 912);

        ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(width / 2, 745);
        ctx.lineTo(width / 2, 925);
        ctx.stroke();

        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = "#94A3B8";
        ctx.font = "700 28px sans-serif";
        ctx.fillText(isEn ? "Mark / Current Price" : "السعر الحالي", width - 136, 785);

        ctx.direction = "ltr";
        ctx.fillStyle = accentMain;
        ctx.font = "800 48px monospace";
        ctx.fillText(Number(activePos.markPrice || 0).toFixed(dec), width - 136, 865);

        ctx.fillStyle = "#64748B";
        ctx.font = "600 22px monospace";
        ctx.fillText(quote, width - 136, 912);

        // 11. شريط سفلي بتفاصيل الصفقة وشعار AURAX
        ctx.fillStyle = "rgba(245, 185, 66, 0.08)";
        drawRoundedRect(ctx, 84, 1010, width - 168, 190, 24);
        ctx.fill();

        ctx.direction = isEn ? "ltr" : "rtl";
        ctx.textAlign = "left";
        ctx.fillStyle = "#CBD5E1";
        ctx.font = "700 24px sans-serif";
        ctx.fillText(
          isEn
            ? `Margin: ${Number(activePos.margin || 0).toFixed(4)} ${quote}  •  Size: ${Number(
                activePos.size || 0
              ).toFixed(2)}`
            : `الهامش: ${Number(activePos.margin || 0).toFixed(4)} ${quote}  •  الحجم: ${Number(
                activePos.size || 0
              ).toFixed(2)}`,
          128,
          1075
        );

        ctx.fillStyle = gold;
        ctx.font = "800 30px sans-serif";
        ctx.fillText(
          isEn ? "AURAX • Verified Futures Position Card" : "AURAX • بطاقة صفقة العقود الآجلة",
          128,
          1145
        );

        try {
          const url = canvas.toDataURL("image/png");
          if (!cancelled) setPreviewUrl(url);
        } catch {
          if (!cancelled) setPreviewUrl("");
        }
      });
    };

    renderCard();
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activePos, quoteLabel, isEn]);

  if (!activePos) return null;

  const handleDownload = () => {
    const url = previewUrl || canvasRef.current?.toDataURL("image/png");
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = `AURAX-${activePos.pair || activePos.symbol || "TRADE"}-PNL.png`;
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
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        dir={isEn ? "ltr" : "rtl"}
        className="w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3.5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--ax-text)]">
            <Share2 size={16} className="text-[var(--ax-amber)]" />
            <span>{isEn ? "Share Position Card" : "بطاقة مشاركة الصفقة"}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
          >
            <X size={16} />
          </button>
        </div>

        <canvas ref={canvasRef} className="hidden" />

        {previewUrl ? (
          <div className="rounded-xl overflow-hidden border border-[var(--ax-border)] bg-[#090D16]">
            <img
              src={previewUrl}
              alt="AURAX Position Card"
              className="w-full h-auto object-contain block"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--ax-border)] bg-[#090D16] py-16 text-center text-xs text-slate-400">
            {isEn ? "Generating card..." : "جارٍ توليد بطاقة الصفقة..."}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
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
