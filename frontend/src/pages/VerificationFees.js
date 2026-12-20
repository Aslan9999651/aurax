import React, { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import {
  ShieldCheck,
  Copy,
  Check,
  Wallet,
  ChevronLeft,
  Clock,
  BadgeCheck,
  Landmark,
  Lock,
} from "lucide-react";
import api, { apiErr } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useCrypto, fmtPrice } from "../context/CryptoContext";

const extractSarBankAccounts = (cfg) => {
  if (!cfg || typeof cfg !== "object") return [];
  const rawList = [];

  const candidateArrays = [
    cfg.sar_bank_accounts,
    cfg.bank_accounts,
    cfg.banks,
    cfg.sar_banks,
  ];
  for (const arr of candidateArrays) {
    if (Array.isArray(arr)) {
      arr.forEach((item, idx) => {
        if (item && typeof item === "object") {
          rawList.push({
            id: item.id || item.code || `bank_${idx}`,
            bank_name: item.bank_name || item.bank || item.name || "حساب بنكي سعودي",
            account_name: item.account_name || item.beneficiary || item.holder_name || item.owner || "",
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
    cfg.bank_account,
    cfg.sar_bank_details,
    cfg.sar_bank,
    cfg.bank_info,
    cfg.bank,
    cfg.saudi_bank,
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
          id: obj.id || "sar_bank_main",
          bank_name: obj.bank_name || obj.bank || obj.name || "حساب بنكي سعودي",
          account_name: obj.account_name || obj.beneficiary || obj.holder_name || obj.owner || "",
          account_number: obj.account_number || obj.account_no || obj.account || "",
          iban: obj.iban || obj.iban_number || "",
          purpose: obj.transfer_purpose || obj.purpose || obj.note || "",
          instructions: obj.instructions || obj.message || "",
        });
      }
    }
  }

  if (cfg.sar_iban || cfg.sar_account_number || cfg.sar_bank_name) {
    rawList.push({
      id: "sar_fields_direct",
      bank_name: cfg.sar_bank_name || "حساب بنكي سعودي",
      account_name: cfg.sar_account_name || cfg.sar_beneficiary || "",
      account_number: cfg.sar_account_number || "",
      iban: cfg.sar_iban || "",
      purpose: cfg.sar_transfer_purpose || cfg.sar_purpose || "",
      instructions: cfg.sar_bank_note || "",
    });
  }

  return rawList.filter((b) => b.bank_name || b.account_number || b.iban || b.account_name);
};

export default function VerificationFees() {
  const { user } = useAuth();
  const { preferredCurrency, sarRate, isSar, convertVal } = useCrypto();

  const [cfg, setCfg] = useState(null);
  const [step, setStep] = useState(1);
  const [network, setNetwork] = useState(null);
  const [selectedBankId, setSelectedBankId] = useState(null);
  const [txid, setTxid] = useState("");
  const [copiedKey, setCopiedKey] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get("/verification/config");
      setCfg(data);
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      api
        .get("/verification/config")
        .then(({ data }) => setCfg(data))
        .catch(() => {});
    }, 6000);
    return () => clearInterval(iv);
  }, []);

  const sarBanks = useMemo(() => {
    const userBanks = extractSarBankAccounts(user);
    if (userBanks.length) return userBanks;
    return extractSarBankAccounts(cfg);
  }, [user, cfg]);

  useEffect(() => {
    if (isSar && sarBanks.length && !selectedBankId) {
      setSelectedBankId(sarBanks[0].id);
    }
  }, [isSar, sarBanks, selectedBankId]);

  const activeBank = useMemo(() => {
    if (!sarBanks.length) return null;
    return sarBanks.find((b) => b.id === selectedBankId) || sarBanks[0];
  }, [sarBanks, selectedBankId]);

  const walletMap = useMemo(() => {
    return {
      ...(cfg?.wallet_addresses || {}),
      ...(cfg?.referral_wallet_addresses || {}),
      ...(cfg?.user_wallet_addresses || {}),
      ...(user?.wallet_addresses || {}),
    };
  }, [cfg, user?.wallet_addresses]);

  const networks = useMemo(() => {
    const baseNets = cfg?.networks?.filter((n) => walletMap?.[n.id]) || [];
    if (isSar && activeBank) {
      const bankNet = {
        id: `SAR_BANK_${activeBank.id}`,
        name: activeBank.bank_name || "تحويل بنكي سعودي (SAR)",
      };
      return [bankNet, ...baseNets];
    }
    return baseNets;
  }, [cfg, isSar, activeBank, walletMap]);

  useEffect(() => {
    if (networks.length && !networks.some((n) => n.id === network)) {
      setNetwork(networks[0].id);
    }
  }, [networks, network]);

  const isBankSelection = Boolean(isSar && activeBank && network?.startsWith("SAR_BANK_"));
  const activeAddr = !isBankSelection && network ? walletMap?.[network] : null;

  const isReleaseFeeEnabled = useMemo(() => {
    if (user?.fee_verified || cfg?.submission?.status === "verified") return false;
    if (typeof user?.release_fee_enabled === "boolean") return user.release_fee_enabled;
    if (typeof user?.withdrawal_fee_enabled === "boolean") return user.withdrawal_fee_enabled;
    if (typeof cfg?.release_fee_enabled === "boolean") return cfg.release_fee_enabled;
    if (typeof cfg?.withdrawal_fee_enabled === "boolean") return cfg.withdrawal_fee_enabled;
    return true;
  }, [user, cfg]);

  const baseFeeUsdt = useMemo(() => {
    const rawFee = Number(
      isSar
        ? (user?.bank_release_fee_amount ?? cfg?.fee_amount ?? 0)
        : (cfg?.fee_amount ?? 0)
    );
    if (!Number.isFinite(rawFee) || rawFee <= 0) return 0;
    const cur = (isSar ? "SAR" : (cfg?.currency || "USDT")).toUpperCase();
    if (cur === "SAR") {
      const rate = Number(sarRate) > 0 ? Number(sarRate) : 3.75;
      return rawFee / rate;
    }
    return rawFee;
  }, [isSar, user?.bank_release_fee_amount, cfg?.fee_amount, cfg?.currency, sarRate]);

  const displayedFeeAmount = useMemo(() => {
    const converted = convertVal(baseFeeUsdt);
    return fmtPrice(converted);
  }, [baseFeeUsdt, convertVal]);

  const displayedFeeUnit = isSar ? "SAR" : (cfg?.currency || "USDT").toUpperCase();

  const displayedMessage = useMemo(() => {
    if (isSar) {
      return user?.bank_release_fee_message || cfg?.message || "";
    }
    return cfg?.message || "";
  }, [isSar, user?.bank_release_fee_message, cfg?.message]);

  const copyText = (val, key = "main") => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    toast.success("تم النسخ بنجاح");
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const submit = async () => {
    if (!network) {
      toast.error("اختر الشبكة أو وسيلة التحويل");
      return;
    }
    if (!txid.trim()) {
      toast.error(isBankSelection ? "أدخل رقم المرجع أو تأكيد التحويل البنكي" : "أدخل رقم عملية التحويل TXID");
      return;
    }
    setBusy(true);
    try {
      await api.post("/verification/submit", {
        network: isBankSelection ? `SAR_BANK:${activeBank?.bank_name || "SA"}` : network,
        txid: txid.trim(),
        currency: preferredCurrency,
        bank_id: isBankSelection ? activeBank?.id : undefined,
      });
      toast.success("تم استلام طلب رسوم التحرير، سيتم التحقق قريباً");
      setTxid("");
      await load();
    } catch (e) {
      toast.error(apiErr(e?.response?.data?.detail || e?.message));
    } finally {
      setBusy(false);
    }
  };

  if (!cfg) {
    return <div className="p-10 text-center text-[var(--ax-text3)]">جاري التحميل…</div>;
  }

  const sub = cfg.submission;

  return (
    <div className="max-w-[820px] mx-auto px-4 lg:px-6 py-8" dir="rtl">
      <div className="flex items-center justify-between gap-2 mb-6">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-amber)]">
            <ShieldCheck />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-extrabold">رسوم التحرير</h1>
            <p className="text-xs text-[var(--ax-text3)]">إتمام رسوم التحرير وتفعيل السحب الكامل</p>
          </div>
        </div>
        <span className="text-xs px-3 py-1 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] mono text-[var(--ax-amber)] font-bold">
          العملة: {preferredCurrency}
        </span>
      </div>

      {!isReleaseFeeEnabled && (
        <div className="panel p-4 mb-4 flex items-center gap-3 border border-[var(--ax-border)]" data-testid="release-fee-inactive-banner">
          <Lock size={18} className="text-green shrink-0" />
          <div className="text-xs text-[var(--ax-text2)]">
            رسوم التحرير غير مفعّلة حالياً على حسابك أو تم التحقق منها مسبقاً.
          </div>
        </div>
      )}

      {sub && (
        <div className="panel p-4 mb-4 flex items-center gap-3" data-testid="fee-status">
          {sub.status === "verified" ? (
            <BadgeCheck className="text-green" />
          ) : (
            <Clock className="text-[var(--ax-amber)]" />
          )}
          <div className="text-sm">
            <div className="font-semibold">
              {sub.status === "verified" ? "تم التحقق من رسوم التحرير بنجاح" : "طلب رسوم التحرير قيد المراجعة"}
            </div>
            <div className="text-xs text-[var(--ax-text3)] mono">
              TXID: {sub.txid} — {sub.network}
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="panel p-6 fade-up">
          <div className="rounded-xl bg-[var(--ax-s2)] p-5 mb-5">
            <div className="text-sm text-[var(--ax-text3)] mb-1">مبلغ رسوم التحرير المطلوب</div>
            <div className="font-heading text-4xl font-extrabold mono text-[var(--ax-amber)]">
              {displayedFeeAmount}{" "}
              <span className="text-xl text-[var(--ax-text2)]">{displayedFeeUnit}</span>
            </div>
            {isSar && (
              <div className="text-xs text-[var(--ax-text3)] mono mt-1">
                ≈ ${fmtPrice(baseFeeUsdt)} USDT (سعر الصرف: {sarRate} SAR)
              </div>
            )}
          </div>

          {isSar && activeBank && (
            <div className="rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4 mb-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ax-amber)] mb-2">
                <Landmark size={16} />
                <span>الحساب البنكي المعتمد للتحويل ({activeBank.bank_name})</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                {activeBank.account_name && (
                  <div className="bg-[var(--ax-s1)] rounded-lg p-2.5">
                    <span className="text-[var(--ax-text3)] block">اسم المستفيد</span>
                    <span className="font-semibold">{activeBank.account_name}</span>
                  </div>
                )}
                {activeBank.account_number && (
                  <div className="bg-[var(--ax-s1)] rounded-lg p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[var(--ax-text3)] block">رقم الحساب</span>
                      <span className="font-semibold mono">{activeBank.account_number}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(activeBank.account_number, "info_acc")}
                      className="p-1.5 rounded bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                    >
                      {copiedKey === "info_acc" ? <Check size={14} className="text-green" /> : <Copy size={14} />}
                    </button>
                  </div>
                )}
                {activeBank.iban && (
                  <div className="sm:col-span-2 bg-[var(--ax-s1)] rounded-lg p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[var(--ax-text3)] block">رقم الآيبان (IBAN)</span>
                      <span className="font-semibold mono break-all">{activeBank.iban}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(activeBank.iban, "info_iban")}
                      className="p-1.5 rounded bg-[var(--ax-s2)] text-[var(--ax-amber)] shrink-0"
                    >
                      {copiedKey === "info_iban" ? <Check size={14} className="text-green" /> : <Copy size={14} />}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <p className="text-sm text-[var(--ax-text2)] leading-relaxed mb-6 whitespace-pre-line" data-testid="fee-message">
            {displayedMessage}
          </p>
          <button
            type="button"
            onClick={() => setStep(2)}
            data-testid="pay-fees-btn"
            className="w-full py-3 rounded-xl btn-gold font-bold flex items-center justify-center gap-2"
          >
            دفع رسوم التحرير <ChevronLeft size={18} />
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="panel p-6 fade-up">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="text-xs text-[var(--ax-text3)] mb-4"
          >
            → رجوع
          </button>

          {isSar && sarBanks.length > 1 && (
            <div className="mb-4">
              <div className="text-xs text-[var(--ax-text3)] mb-2">اختر الحساب البنكي السعودي</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sarBanks.map((b) => (
                  <button
                    type="button"
                    key={b.id}
                    onClick={() => {
                      setSelectedBankId(b.id);
                      setNetwork(`SAR_BANK_${b.id}`);
                    }}
                    className={`p-3 rounded-xl border text-right text-xs ${
                      activeBank?.id === b.id
                        ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)] font-bold"
                        : "border-[var(--ax-border)] text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
                    }`}
                  >
                    <div>{b.bank_name}</div>
                    {b.iban && <div className="mono text-[11px] text-[var(--ax-text3)] mt-0.5">{b.iban}</div>}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="text-sm font-semibold mb-2 flex items-center gap-2">
            <Wallet size={16} className="text-[var(--ax-amber)]" /> اختر الشبكة أو وسيلة التحويل
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-5">
            {networks.map((n) => (
              <button
                type="button"
                key={n.id}
                onClick={() => setNetwork(n.id)}
                data-testid={`network-${n.id}`}
                className={`px-3 py-2.5 rounded-lg text-sm border ${
                  network === n.id
                    ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)] font-bold"
                    : "border-[var(--ax-border)] text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
                }`}
              >
                {n.name}
              </button>
            ))}
            {!networks.length && (
              <div className="col-span-3 text-sm text-[var(--ax-text3)]">
                لم يتم ضبط عناوين المحافظ أو الحسابات بعد.
              </div>
            )}
          </div>

          {isBankSelection && activeBank && (
            <div className="fade-up rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] p-4 mb-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[var(--ax-amber)] flex items-center gap-1.5">
                  <Landmark size={16} /> بيانات التحويل البنكي ({activeBank.bank_name})
                </span>
                <span className="text-xs mono font-bold text-[var(--ax-amber)]">
                  {displayedFeeAmount} {displayedFeeUnit}
                </span>
              </div>

              {activeBank.account_name && (
                <div className="flex items-center justify-between bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                  <span className="text-[var(--ax-text3)]">اسم المستفيد</span>
                  <span className="font-semibold">{activeBank.account_name}</span>
                </div>
              )}

              {activeBank.account_number && (
                <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                  <div>
                    <span className="text-[var(--ax-text3)] block">رقم الحساب</span>
                    <span className="font-semibold mono">{activeBank.account_number}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(activeBank.account_number, "bank_acc")}
                    className="p-2 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)]"
                  >
                    {copiedKey === "bank_acc" ? <Check size={15} className="text-green" /> : <Copy size={15} />}
                  </button>
                </div>
              )}

              {activeBank.iban && (
                <div className="flex items-center justify-between gap-2 bg-[var(--ax-s1)] rounded-lg p-2.5 text-xs">
                  <div>
                    <span className="text-[var(--ax-text3)] block">الآيبان (IBAN)</span>
                    <span className="font-semibold mono break-all">{activeBank.iban}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(activeBank.iban, "bank_iban")}
                    className="p-2 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] shrink-0"
                  >
                    {copiedKey === "bank_iban" ? <Check size={15} className="text-green" /> : <Copy size={15} />}
                  </button>
                </div>
              )}

              {activeBank.purpose && (
                <div className="text-xs text-[var(--ax-text2)] bg-[var(--ax-s1)] rounded-lg p-2.5">
                  <span className="text-[var(--ax-text3)]">غرض الحوالة: </span>
                  <span>{activeBank.purpose}</span>
                </div>
              )}

              <div className="text-[11px] text-[var(--ax-amber)]">
                حوّل مبلغ {displayedFeeAmount} {displayedFeeUnit} إلى الحساب أعلاه ثم أدخل رقم المرجع أو تأكيد التحويل.
              </div>
            </div>
          )}

          {activeAddr && (
            <div className="fade-up">
              <div className="flex flex-col items-center gap-3 mb-4">
                <img
                  alt="qr"
                  className="w-40 h-40 rounded-xl bg-white p-2"
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(activeAddr)}`}
                />
                <div className="text-xs text-[var(--ax-text3)]">امسح الرمز أو انسخ العنوان أدناه</div>
              </div>
              <div className="text-xs text-[var(--ax-text3)] mb-1">عنوان الإيداع ({network})</div>
              <div className="flex items-center gap-2 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg p-3 mb-1">
                <span className="mono text-xs break-all flex-1" data-testid="deposit-address">
                  {activeAddr}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(activeAddr, "crypto_addr")}
                  data-testid="copy-address-btn"
                  className="p-2 rounded-lg bg-[var(--ax-s3)] hover:bg-[var(--ax-border-active)]"
                >
                  {copiedKey === "crypto_addr" ? <Check size={16} className="text-green" /> : <Copy size={16} />}
                </button>
              </div>
              <div className="text-[11px] text-[var(--ax-amber)] mb-5">
                أرسل بالضبط {displayedFeeAmount} {displayedFeeUnit} إلى هذا العنوان عبر شبكة {network} فقط.
              </div>
            </div>
          )}

          {(activeAddr || isBankSelection) && (
            <div className="border-t border-[var(--ax-border)] pt-5">
              <div className="text-sm font-semibold mb-2">تأكيد الدفع</div>
              <label className="block mb-3">
                <span className="text-xs text-[var(--ax-text3)]">
                  {isBankSelection ? "رقم المرجع البنكي / تأكيد العملية" : "رقم عملية التحويل (TXID)"}
                </span>
                <input
                  data-testid="txid-input"
                  value={txid}
                  onChange={(e) => setTxid(e.target.value)}
                  placeholder={isBankSelection ? "ألصق رقم مرجع الحوالة هنا" : "ألصق رقم العملية هنا"}
                  className="w-full mt-1 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-3 py-2.5 mono text-sm outline-none focus:border-[var(--ax-amber)]"
                />
              </label>
              <button
                type="button"
                onClick={submit}
                disabled={busy}
                data-testid="submit-txid-btn"
                className="w-full py-3 rounded-xl btn-gold font-bold disabled:opacity-60"
              >
                {busy ? "جارٍ الإرسال…" : "لقد أتممت الدفع"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
