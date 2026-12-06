import React, { useEffect, useState } from 'react';
import { Bot, Check, Megaphone, Receipt, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { AuditLogEntry, LauncherUser, UserRank, WalletTransaction } from '../types';
import { GlassSelect } from './GlassSelect';

interface AdminSectionProps {
  user: LauncherUser | null;
  token: string | null;
}

const ALLOWED_ADMINS = new Set(['akbarjonilhomov17@gmail.com', 'lenzydev@gmail.com']);

const RANK_OPTIONS: Array<{ value: UserRank; label: string }> = [
  { value: 'none', label: 'Oddiy' },
  { value: 'vip', label: 'VIP (3 oy)' },
  { value: 'legend', label: 'Legend (3 oy)' },
  { value: 'duke', label: 'Duke (3 oy)' },
];

export function AdminSection({ user, token }: AdminSectionProps) {
  const [stats, setStats] = useState<{
    totalUsers: number;
    activeWsConnections: number;
    activeLanRooms: number;
    totalRevenueUzs: number;
    pendingTransactions: number;
  } | null>(null);
  const [users, setUsers] = useState<LauncherUser[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<WalletTransaction | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [botStatus, setBotStatus] = useState<{
    configured: boolean;
    botUsername: string;
    webhookUrl: string;
  } | null>(null);
  const [webhookBusy, setWebhookBusy] = useState(false);

  const isAuthorizedAdmin =
    Boolean(user?.emailVerified) &&
    Boolean(user?.email) &&
    ALLOWED_ADMINS.has(user!.email.toLowerCase());

  async function loadAdminData() {
    if (!token || !isAuthorizedAdmin) return;
    const [res, tgRes] = await Promise.all([
      fetch('/api/admin/overview', { headers: { Authorization: `Bearer ${token}` } }),
      fetch('/api/admin/telegram/status', { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    const data = await res.json();
    if (res.ok) {
      setStats(data.stats);
      setUsers(data.users || []);
      setTransactions(data.transactions || []);
      setAuditLogs(data.auditLogs || []);
    } else {
      setError(data.error || 'Admin ma’lumotlarini olishda ruxsat rad etildi.');
    }
    if (tgRes.ok) {
      setBotStatus(await tgRes.json());
    }
  }

  useEffect(() => {
    void loadAdminData();
  }, [token, isAuthorizedAdmin]);

  async function handleSetupWebhook() {
    if (!token) return;
    setWebhookBusy(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/telegram/setup-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ baseUrl: window.location.origin }),
      });
      const data = await res.json();
      if (data.webhookActive) {
        setFeedback(`Telegram webhook ulandi: ${data.webhookUrl}`);
      } else {
        setFeedback('Local/Preview rejimda polling faol (Vercel HTTPS domenda webhook avtomatik ulanadi).');
      }
      await loadAdminData();
    } catch {
      setError('Webhookni ulashda xatolik.');
    } finally {
      setWebhookBusy(false);
    }
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-10 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Kirish taqiqlangan</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Admin panel faqat akbarjonilhomov17@gmail.com yoki lenzydev@gmail.com orqali tasdiqlangan hisoblarga ko‘rsatiladi.
        </p>
      </div>
    );
  }

  async function handleReviewTransaction(txId: string, decision: 'completed' | 'rejected') {
    setFeedback(null);
    setError(null);
    const res = await fetch('/api/admin/transactions/review', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        txId,
        decision,
        adminNote: decision === 'rejected' ? rejectNote || 'Chek haqiqiy emas' : 'Chek tasdiqlandi',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Tranzaksiyani ko‘rib chiqib bo‘lmadi.');
      return;
    }
    setPreviewReceipt(null);
    setRejectNote('');
    setFeedback(
      decision === 'completed'
        ? 'Chek tasdiqlandi (Muvaffaqiyatli) va foydalanuvchi balansiga mablag‘ tushirildi!'
        : 'Chek rad etildi (Muvaffaqiyatsiz).',
    );
    await loadAdminData();
  }

  async function handleAdjustBalance(uid: string, delta: number) {
    setFeedback(null);
    const res = await fetch('/api/admin/users/update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ uid, balanceDeltaUzs: delta }),
    });
    if (res.ok) {
      setFeedback(`Foydalanuvchi balansi +${delta.toLocaleString('uz-UZ')} so‘mga o‘zgartirildi.`);
      await loadAdminData();
    }
  }

  async function handleUpdateRank(uid: string, rank: UserRank) {
    setFeedback(null);
    const res = await fetch('/api/admin/users/update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ uid, rank }),
    });
    if (res.ok) {
      setFeedback(`Foydalanuvchi ranki ${rank.toUpperCase()} ga o‘zgartirildi.`);
      await loadAdminData();
    }
  }

  async function handleToggleBan(target: LauncherUser) {
    const res = await fetch('/api/admin/users/update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ uid: target.uid, banned: !target.banned }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title: annTitle, body: annBody }),
    });
    if (res.ok) {
      setAnnTitle('');
      setAnnBody('');
      setFeedback('Yangi e’lon barcha ulangan launcher foydalanuvchilariga yuborildi.');
      await loadAdminData();
    }
  }

  const pendingReceipts = transactions.filter((t) => t.txType === 'topup_card' && t.status === 'pending');

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-emerald-500" />
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              LenzyLauncher Admin Boshqaruv Paneli
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Tasdiqlangan administrator: {user?.email}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-500">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-500">
          {feedback}
        </div>
      )}

      {/* KPI Strip */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border glass-panel p-4">
            <div className="text-xs text-zinc-500">Jami foydalanuvchilar</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1">{stats.totalUsers}</div>
          </div>
          <div className="rounded-2xl border glass-panel p-4">
            <div className="text-xs text-zinc-500">Kutilayotgan cheklar</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
              {stats.pendingTransactions}
            </div>
          </div>
          <div className="rounded-2xl border glass-panel p-4">
            <div className="text-xs text-zinc-500">Jonli WebSocket</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1">{stats.activeWsConnections}</div>
          </div>
          <div className="rounded-2xl border glass-panel p-4">
            <div className="text-xs text-zinc-500">Tasdiqlangan tushum</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-500 mt-1">
              {stats.totalRevenueUzs.toLocaleString('uz-UZ')}
            </div>
          </div>
        </div>
      )}

      {/* Telegram Bot Integration Status */}
      {botStatus && (
        <div className="rounded-2xl border glass-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Bot className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Telegram Bot (@{botStatus.botUsername})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {botStatus.configured
                  ? botStatus.webhookUrl
                    ? `Webhook faol: ${botStatus.webhookUrl}`
                    : 'Token ulangan · Webhookni faollashtirish uchun tugmani bosing'
                  : 'Server muhitida TELEGRAM_BOT_TOKEN kiritilmagan (Vercel Env Vars ga qo‘shing)'}
              </p>
            </div>
          </div>
          {botStatus.configured && (
            <button
              type="button"
              disabled={webhookBusy}
              onClick={handleSetupWebhook}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 shrink-0"
            >
              {webhookBusy ? 'Ulanmoqda...' : 'Webhookni shu domenga ulash'}
            </button>
          )}
        </div>
      )}

      {/* Pending Card Receipt Approvals */}
      <div className="rounded-2xl border border-amber-500/35 glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-5 h-5 text-amber-400" />
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Kutilayotgan karta cheklari ({pendingReceipts.length} ta)
          </h3>
        </div>

        {pendingReceipts.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Hozircha tasdiqlashni kutayotgan karta cheklari yo‘q.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingReceipts.map((tx) => (
              <div key={tx.id} className="rounded-xl border glass-subtle p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      {tx.ownerUsername}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">{tx.ownerEmail}</div>
                    <div className="text-base font-bold font-mono tabular-nums text-emerald-500 mt-1">
                      +{tx.amountUzs.toLocaleString('uz-UZ')} so‘m
                    </div>
                  </div>
                  {tx.receiptImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewReceipt(tx)}
                      className="shrink-0 rounded-lg overflow-hidden border border-white/20 hover:border-emerald-500"
                    >
                      <img
                        src={tx.receiptImageDataUrl}
                        alt="Chek rasmi"
                        className="w-16 h-16 object-cover"
                      />
                    </button>
                  )}
                </div>

                {tx.comment && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 bg-black/20 p-2 rounded-lg">
                    Izoh: {tx.comment}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-[11px] font-mono text-zinc-500">{tx.reference}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewTransaction(tx.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold hover:bg-red-500/10"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Rad etish</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewTransaction(tx.id, 'completed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Tasdiqlash</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Users Management */}
      <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          Foydalanuvchilar, Balans va Rank boshqaruvi
        </h3>

        <div className="space-y-3 md:hidden">
          {users.map((u) => (
            <div key={u.uid} className="rounded-xl border glass-subtle p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={u.avatarUrl || '/src/assets/images/avatar_player_default_1796451747486.jpg'}
                    alt={u.username}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/src/assets/images/avatar_player_default_1796451747486.jpg';
                    }}
                    className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">{u.username}</div>
                    <div className="text-[11px] text-zinc-500 truncate">{u.email}</div>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-emerald-500 shrink-0">
                  {u.balanceUzs.toLocaleString('uz-UZ')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/60 dark:border-white/10 text-xs">
                <span className="uppercase font-bold text-amber-400">{u.rank || 'none'}</span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAdjustBalance(u.uid, 50000)}
                    className="px-2.5 py-1 rounded bg-emerald-600/15 text-emerald-500 text-xs font-semibold"
                  >
                    +50k
                  </button>
                  {!ALLOWED_ADMINS.has(u.email.toLowerCase()) && (
                    <button
                      type="button"
                      onClick={() => handleToggleBan(u)}
                      className="px-2.5 py-1 rounded border border-zinc-300 dark:border-white/15 text-xs"
                    >
                      {u.banned ? 'Tiklash' : 'Bloklash'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200/70 dark:border-white/10 text-xs text-zinc-500">
                <th className="py-2.5 px-3">Nik / Email</th>
                <th className="py-2.5 px-3">Kirish / 2FA</th>
                <th className="py-2.5 px-3">Rank (3 oy)</th>
                <th className="py-2.5 px-3 text-right">Balans (UZS)</th>
                <th className="py-2.5 px-3 text-right">Boshqarish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/50 dark:divide-white/10">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={u.avatarUrl || '/src/assets/images/avatar_player_default_1796451747486.jpg'}
                        alt={u.username}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/src/assets/images/avatar_player_default_1796451747486.jpg';
                        }}
                        className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">{u.username}</div>
                        <div className="text-xs text-zinc-500">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-xs">
                    {u.authMethod} · {u.twoFactorEnabled ? '2FA' : '2FA yo‘q'}
                  </td>
                  <td className="py-2.5 px-3 w-40">
                    <GlassSelect
                      value={u.rank || 'none'}
                      onChange={(val) => handleUpdateRank(u.uid, val as UserRank)}
                      options={RANK_OPTIONS}
                    />
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">
                    {u.balanceUzs.toLocaleString('uz-UZ')}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAdjustBalance(u.uid, 50000)}
                        className="px-2.5 py-1 rounded bg-emerald-600/15 text-emerald-500 text-xs font-semibold hover:bg-emerald-600 hover:text-white transition-colors"
                      >
                        +50k
                      </button>
                      {!ALLOWED_ADMINS.has(u.email.toLowerCase()) && (
                        <button
                          type="button"
                          onClick={() => handleToggleBan(u)}
                          className="px-2.5 py-1 rounded border border-zinc-300 dark:border-white/15 text-xs hover:text-red-500"
                        >
                          {u.banned ? 'Tiklash' : 'Bloklash'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Announcements + Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handlePublishAnnouncement}
          className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Launcher e’loni yuborish
            </h3>
          </div>
          <input
            type="text"
            required
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="E’lon sarlavhasi"
            className="w-full px-3 py-2 text-sm rounded-lg border glass-subtle"
          />
          <textarea
            rows={3}
            required
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="Yangilanish yoki tadbir haqida xabar..."
            className="w-full px-3 py-2 text-sm rounded-lg border glass-subtle"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Barcha launcherlarga yuborish
          </button>
        </form>

        <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Xavfsizlik va Audit jurnali ({transactions.length} tranzaksiya)
          </h3>
          <div className="max-h-60 overflow-y-auto divide-y divide-zinc-200/60 dark:divide-white/10 text-xs">
            {auditLogs.length === 0 ? (
              <p className="text-zinc-500">Hozircha audit yozuvlari yo‘q.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between font-mono text-zinc-500">
                    <span>{log.action}</span>
                    <span>{new Date(log.createdAt).toLocaleTimeString('uz-UZ')}</span>
                  </div>
                  <div className="text-zinc-800 dark:text-zinc-200 break-words">
                    {log.actorEmail} — {log.detail}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Receipt Preview Modal */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Chek tekshiruvi · {previewReceipt.ownerUsername}
              </h3>
              <button type="button" onClick={() => setPreviewReceipt(null)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            {previewReceipt.receiptImageDataUrl && (
              <img
                src={previewReceipt.receiptImageDataUrl}
                alt="Chek to'liq ko'rinishi"
                className="w-full max-h-80 object-contain rounded-xl bg-black/40 border border-white/10"
              />
            )}
            <div className="text-sm font-mono font-bold text-emerald-500">
              Summa: {previewReceipt.amountUzs.toLocaleString('uz-UZ')} so‘m · {previewReceipt.reference}
            </div>
            {previewReceipt.comment && (
              <p className="text-xs text-zinc-400">Izoh: {previewReceipt.comment}</p>
            )}
            <input
              type="text"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Rad etilsa sabab yozing (ixtiyoriy)..."
              className="w-full px-3 py-2 text-xs rounded-lg border glass-subtle"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleReviewTransaction(previewReceipt.id, 'rejected')}
                className="px-4 py-2 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold"
              >
                Rad etish (Muvaffaqiyatsiz)
              </button>
              <button
                type="button"
                onClick={() => handleReviewTransaction(previewReceipt.id, 'completed')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Tasdiqlash (Muvaffaqiyatli)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
