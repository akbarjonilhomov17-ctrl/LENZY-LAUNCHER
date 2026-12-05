import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  History,
  ImagePlus,
  ShoppingBag,
  Wallet,
  XCircle,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n';
import type { AppLanguage, LauncherUser, ServiceOffer, UserRank, WalletTransaction } from '../types';

interface WalletSectionProps {
  user: LauncherUser | null;
  token: string | null;
  language: AppLanguage;
  refreshTick?: number;
  onRequireAuth: () => void;
  onUserUpdated: (user: LauncherUser) => void;
}

const RANK_LABELS: Record<UserRank, string> = {
  none: 'Oddiy',
  vip: 'VIP',
  legend: 'Legend',
  duke: 'Duke',
};

const RANK_STYLES: Record<UserRank, string> = {
  none: 'text-zinc-500',
  vip: 'text-emerald-400',
  legend: 'text-amber-400',
  duke: 'text-sky-400',
};

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Faylni o‘qib bo‘lmadi.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Yaroqsiz rasm fayli.'));
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas xatosi.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function WalletSection({
  user,
  token,
  language,
  refreshTick = 0,
  onRequireAuth,
  onUserUpdated,
}: WalletSectionProps) {
  const t = TRANSLATIONS[language].wallet;

  const [step, setStep] = useState<'amount' | 'receipt' | 'submitted'>('amount');
  const [amountUzs, setAmountUzs] = useState(50000);
  const [comment, setComment] = useState('');
  const [receiptImageDataUrl, setReceiptImageDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const [cardInfo, setCardInfo] = useState({
    cardNumber: '4023 0610 6422 6316',
    cardNumberRaw: '4023061064226316',
    holderName: 'AKMALJON RAXMANOV',
    bankName: 'Ipak Yo‘li Banki · VISA',
  });
  const [services, setServices] = useState<ServiceOffer[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadWallet() {
    if (!token) return;
    const res = await fetch('/api/wallet', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      if (data.cardPayment) setCardInfo(data.cardPayment);
      setServices(data.services || []);
      setTransactions(data.transactions || []);
      if (user && (typeof data.balanceUzs === 'number' || data.rank)) {
        onUserUpdated({
          ...user,
          balanceUzs: data.balanceUzs ?? user.balanceUzs,
          rank: data.rank ?? user.rank,
          rankExpiresAt: data.rankExpiresAt ?? user.rankExpiresAt,
          ownedItems: data.ownedItems ?? user.ownedItems,
        });
      }
    }
  }

  useEffect(() => {
    void loadWallet();
  }, [token, refreshTick]);

  if (!user || !token) {
    return (
      <div className="rounded-2xl border glass-panel p-10 text-center space-y-4">
        <Wallet className="w-10 h-10 text-emerald-500 mx-auto" />
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{t.title}</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">{t.subtitle}</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
        >
          Hisobga kirish
        </button>
      </div>
    );
  }

  function handleCopyCard() {
    void navigator.clipboard?.writeText(cardInfo.cardNumberRaw);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleReceiptFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setError('Faqat PNG, JPG yoki WEBP formatdagi chek rasmini yuklang.');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setReceiptImageDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chek rasmini yuklashda xatolik.');
    }
  }

  async function handleSubmitCardReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (!receiptImageDataUrl) {
      setError('Iltimos, to‘lov cheki rasmini yuklang.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/wallet/topup/card', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountUzs,
          comment,
          receiptImageDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chek yuborilmadi.');
      setStep('submitted');
      setReceiptImageDataUrl('');
      setComment('');
      setFeedback(t.awaitingAdmin);
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePurchase(service: ServiceOffer) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/wallet/purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ serviceId: service.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Xarid amalga oshmadi.');
      onUserUpdated(data.user);
      setFeedback(`"${service.titleUz}" muvaffaqiyatli faollashtirildi!`);
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  const topupHistory = transactions.filter((tx) => tx.txType === 'topup_card');
  const activeRank = user.rank || 'none';

  return (
    <div className="space-y-8">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border glass-panel p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.currentBalance}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
            {user.balanceUzs.toLocaleString('uz-UZ')} so‘m
          </div>
          <div className="text-xs text-emerald-500 mt-1">{t.cardPaymentOnly}</div>
        </div>

        <div className="rounded-2xl border glass-panel p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.activeRank}</div>
          <div className={`text-2xl font-bold mt-1 flex items-center gap-2 ${RANK_STYLES[activeRank]}`}>
            <Crown className="w-5 h-5" />
            <span>{activeRank === 'none' ? t.noRank : RANK_LABELS[activeRank]}</span>
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {user.rankExpiresAt
              ? `Amal qilish muddati: ${new Date(user.rankExpiresAt).toLocaleDateString('uz-UZ')}`
              : 'VIP (25k) · Legend (50k) · Duke (100k)'}
          </div>
        </div>

        <div className="rounded-2xl border glass-panel p-5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.cardHolder}</div>
          <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 mt-1">{cardInfo.holderName}</div>
          <div className="text-xs font-mono text-emerald-500 mt-1">{cardInfo.cardNumber}</div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-500">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-600 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Card Top-Up + Side-by-Side History */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Card Top-Up Panel */}
        <div className="xl:col-span-3 rounded-2xl border glass-panel p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-500" />
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{t.topupTitle}</h2>
            </div>
            <span className="text-xs font-semibold text-emerald-500">{t.cardPaymentOnly}</span>
          </div>

          {/* Visual Visa Card styled after user's Ipak Yo'li Visa reference */}
          <div className="relative rounded-2xl overflow-hidden border border-white/20 shadow-xl max-w-md mx-auto">
            <img
              src="/assets/aistudio/image_74a09185.png"
              alt="VISA Karta"
              className="w-full h-56 object-cover brightness-[0.62]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/30 p-5 flex flex-col justify-between text-white">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold tracking-wide opacity-90">{cardInfo.bankName}</span>
                <span className="font-bold tracking-widest">VISA</span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-lg sm:text-xl font-bold tracking-wider tabular-nums">
                    {cardInfo.cardNumber}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? t.copied : t.copyCard}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">{t.cardHolder}</span>
                  <span className="font-bold tracking-wide uppercase">{cardInfo.holderName}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Step 1: Enter Amount -> Step 2: Receipt + Comment -> Step 3: Admin javobini kuting */}
          {step === 'amount' && (
            <div className="space-y-4 pt-2">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{t.step1Title}</h3>
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  {t.amountLabel}
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {[25000, 50000, 100000, 250000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountUzs(preset)}
                      className={`py-2 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                        amountUzs === preset
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500 font-bold'
                          : 'border-zinc-300 dark:border-white/15 glass-subtle text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {(preset / 1000).toFixed(0)}k
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={5000}
                  max={50000000}
                  step={1000}
                  value={amountUzs}
                  onChange={(e) => setAmountUzs(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border glass-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="button"
                disabled={amountUzs < 5000}
                onClick={() => {
                  setError(null);
                  setStep('receipt');
                }}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors disabled:opacity-50"
              >
                {t.proceedToTopup} ({amountUzs.toLocaleString('uz-UZ')} so‘m)
              </button>
            </div>
          )}

          {step === 'receipt' && (
            <form onSubmit={handleSubmitCardReceipt} className="space-y-4 pt-2 border-t border-zinc-200/70 dark:border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{t.step2Title}</h3>
                <button
                  type="button"
                  onClick={() => setStep('amount')}
                  className="text-xs text-emerald-500 font-semibold"
                >
                  Summa: {amountUzs.toLocaleString('uz-UZ')} so‘m (o‘zgartirish)
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  {t.uploadReceipt}
                </label>
                <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-zinc-300 dark:border-white/20 glass-subtle cursor-pointer hover:border-emerald-500 transition-colors">
                  <ImagePlus className="w-6 h-6 text-emerald-500" />
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {receiptImageDataUrl ? 'Chek rasmi yuklandi (almashtirish uchun bosing)' : 'Chek skrinshotini tanlang'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleReceiptFileChange}
                    className="sr-only"
                  />
                </label>
                {receiptImageDataUrl && (
                  <img
                    src={receiptImageDataUrl}
                    alt="Yuklangan chek"
                    className="mt-2.5 max-h-40 rounded-xl border border-white/15 object-contain mx-auto"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  {t.commentLabel}
                </label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={t.commentPlaceholder}
                  className="w-full px-3 py-2 text-sm rounded-xl border glass-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !receiptImageDataUrl}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors disabled:opacity-50"
              >
                {busy ? 'Yuborilmoqda...' : t.submitReceipt}
              </button>
            </form>
          )}

          {step === 'submitted' && (
            <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3 text-center">
              <Clock className="w-8 h-8 text-amber-400 mx-auto" />
              <div className="text-sm font-bold text-amber-300">{t.statusPending}</div>
              <p className="text-xs text-zinc-400">{t.awaitingAdmin}</p>
              <button
                type="button"
                onClick={() => setStep('amount')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Yangi to‘ldirish boshlash
              </button>
            </div>
          )}
        </div>

        {/* Side-by-Side To'ldirishlar tarixi */}
        <div className="xl:col-span-2 rounded-2xl border glass-panel p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{t.historyTitle}</h3>
          </div>

          {topupHistory.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center text-sm text-zinc-500">
              {t.emptyHistory}
            </div>
          ) : (
            <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
              {topupHistory.map((tx) => (
                <div key={tx.id} className="rounded-xl border glass-subtle p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                      +{tx.amountUzs.toLocaleString('uz-UZ')} so‘m
                    </span>
                    {tx.status === 'completed' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t.statusSuccess}</span>
                      </span>
                    ) : tx.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-500">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{t.statusFailed}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{t.statusPending}</span>
                      </span>
                    )}
                  </div>

                  {tx.comment && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 break-words">{tx.comment}</p>
                  )}

                  {tx.adminNote && tx.status === 'rejected' && (
                    <p className="text-[11px] text-red-400">{tx.adminNote}</p>
                  )}

                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                    <span>{tx.reference}</span>
                    <span>{new Date(tx.createdAt).toLocaleString('uz-UZ')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3-Month Ranks Store (VIP / Legend / Duke — zero server rentals) */}
      <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-emerald-500" />
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{t.ranksTitle}</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.ranksSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {services.map((srv) => {
            const isRankActive = Boolean(srv.grantsRank && activeRank === srv.grantsRank);
            const isOwned = isRankActive || (!srv.grantsRank && user.ownedItems.includes(srv.id));

            return (
              <div
                key={srv.id}
                className="rounded-xl border glass-subtle p-4 flex flex-col justify-between gap-4 hover:border-emerald-500/40 transition-colors"
              >
                <div className="space-y-2">
                  <div className="text-xs text-emerald-500 font-semibold">
                    {srv.categoryUz} · {srv.durationUz}
                  </div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{srv.titleUz}</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {srv.descriptionUz}
                  </p>
                  {srv.perks && srv.perks.length > 0 && (
                    <ul className="space-y-1 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {srv.perks.map((perk, idx) => (
                        <li key={idx}>· {perk}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-200/70 dark:border-white/10">
                  <span className="text-sm font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    {srv.priceUzs.toLocaleString('uz-UZ')} so‘m
                  </span>
                  {isOwned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t.activeBadge}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handlePurchase(srv)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {t.buy}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
