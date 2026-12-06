import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { CheckCircle2, ExternalLink, Lock, Mail, Send, ShieldCheck, Smartphone, X } from 'lucide-react';
import { auth, googleProvider, syncGoogleProfileToFirestore } from '../lib/firebase';
import type { LauncherUser } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: LauncherUser, totpQrDataUrl?: string, totpSecret?: string) => void;
}

type AuthTab = 'gmail' | 'google' | 'telegram';
type GmailMode = 'login' | 'register' | 'login_2fa';

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('gmail');
  const [gmailMode, setGmailMode] = useState<GmailMode>('register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [emailTicketToken, setEmailTicketToken] = useState('');
  const [enable2fa, setEnable2fa] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');

  const [capabilities, setCapabilities] = useState<{
    smtpConfigured: boolean;
    telegramBotConfigured: boolean;
    botUsername: string;
  }>({
    smtpConfigured: false,
    telegramBotConfigured: false,
    botUsername: 'lenzylauncher_bot',
  });

  // Telegram state
  const [tgHintName, setTgHintName] = useState('');
  const [tgTicket, setTgTicket] = useState<{
    code: string;
    ticketToken?: string;
    botUsername: string;
    deepLink: string;
    botConfigured: boolean;
  } | null>(null);
  const [tgHandle, setTgHandle] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      try {
        const res = await fetch('/api/auth/capabilities');
        if (res.ok) {
          const data = await res.json();
          setCapabilities({
            smtpConfigured: Boolean(data.smtpConfigured),
            telegramBotConfigured: Boolean(data.telegramBotConfigured),
            botUsername: data.botUsername || 'lenzylauncher_bot',
          });
        }
      } catch {
        // Non-blocking capabilities lookup
      }
    })();
  }, [open]);

  // Auto-poll Telegram bot verification when bot token is active on server
  useEffect(() => {
    if (!open || tab !== 'telegram' || !tgTicket || !tgTicket.botConfigured) return;
    let stopped = false;
    const timer = setInterval(() => {
      if (stopped) return;
      void (async () => {
        try {
          const qs = new URLSearchParams({
            code: tgTicket.code,
            ticketToken: tgTicket.ticketToken || '',
          });
          const res = await fetch(`/api/auth/telegram/status?${qs.toString()}`);
          if (!res.ok) return;
          const data = await res.json();
          if (data.verified && data.token && data.user && !stopped) {
            stopped = true;
            onAuthenticated(data.token, data.user);
            onClose();
          }
        } catch {
          // Retry next interval
        }
      })();
    }, 2500);

    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [open, tab, tgTicket, onAuthenticated, onClose]);

  if (!open) return null;

  function formatFriendlyError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (!raw) return fallback;
    if (raw.includes('unauthorized-domain')) {
      const host = window.location.hostname || 'bu domen';
      return `Google kirish uchun "${host}" domeningizni Firebase Console -> Authentication -> Settings -> Authorized domains ro‘yxatiga qo‘shing. Hozircha Telegram bot yoki Email orqali darhol kirishingiz mumkin.`;
    }
    if (raw.includes('operation-not-allowed')) {
      return 'Bu usul Firebase Console’da yoqilmagan. Gmail/Parol yoki Telegram bot bo‘limidan foydalaning.';
    }
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'Email yoki parol noto‘g‘ri.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Juda ko‘p urinish bo‘ldi. Biroz kutib qayta urinib ko‘ring.';
    }
    if (raw.includes('Missing or insufficient permissions')) {
      return 'Bulut profilini sinxronlashda ruxsat cheklovi yuz berdi. Qayta urinib ko‘ring.';
    }
    if (raw.includes('popup-closed-by-user')) {
      return 'Google oynasi yopildi. Qayta urinib ko‘ring.';
    }
    return raw;
  }

  async function safeJson(res: Response): Promise<Record<string, any>> {
    const text = await res.text();
    try {
      return text ? (JSON.parse(text) as Record<string, any>) : {};
    } catch {
      throw new Error(`Server kutilmagan javob qaytardi (HTTP ${res.status}).`);
    }
  }

  async function handleSendGmailCode() {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/email/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'register' }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Kod yuborilmadi.');
      setCodeSent(true);
      setEmailTicketToken(data.ticketToken || '');
      setInfoMsg(
        `6 xonali tasdiqlash kodi ${email} manziliga yuborildi. Gmail pochta qutingizni (Spam bo‘limini ham) tekshiring.`,
      );
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Xatolik yuz berdi.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleGmailRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (capabilities.smtpConfigured) {
        if (!codeSent || !code.trim()) {
          const sendRes = await fetch('/api/auth/email/send-code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, purpose: 'register' }),
          });
          const sendData = await safeJson(sendRes);
          if (!sendRes.ok) throw new Error(sendData.error || 'Kod yuborilmadi.');
          setCodeSent(true);
          setEmailTicketToken(sendData.ticketToken || '');
          setInfoMsg(`6 xonali kod ${email} manziliga yuborildi. Kodni kiritib tasdiqlang.`);
          return;
        }

        const res = await fetch('/api/auth/email/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            code,
            username,
            password,
            enable2fa,
            ticketToken: emailTicketToken,
          }),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error || 'Ro‘yxatdan o‘tishda xatolik.');
        onAuthenticated(data.token, data.user, data.totpSetup?.qrDataUrl, data.totpSetup?.secret);
        onClose();
        return;
      }

      // Direct password-secured registration when server SMTP is not configured
      const res = await fetch('/api/auth/email/direct-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          username,
          password,
          enable2fa,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Ro‘yxatdan o‘tishda xatolik.');
      onAuthenticated(data.token, data.user, data.totpSetup?.qrDataUrl, data.totpSetup?.secret);
      onClose();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Xatolik yuz berdi.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleGmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/email/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Email yoki parol noto‘g‘ri (yoki ushbu serverda hali ro‘yxatdan o‘tilmagan).');
        }
        throw new Error(data.error || 'Kirishda xatolik.');
      }

      if (data.requires2fa) {
        setChallengeToken(data.challengeToken);
        setCode('');
        setGmailMode('login_2fa');
        if (data.deliveryMode === 'telegram') {
          setInfoMsg('2FA tasdiqlash kodi ulangan Telegram botingizga yuborildi!');
        } else if (data.deliveryMode === 'smtp') {
          setInfoMsg('2FA: Gmail pochtangizga yuborilgan 6 xonali kodni yoki Authenticator kodini kiriting.');
        } else {
          setInfoMsg('2FA: Google Authenticator ilovasidagi 6 xonali kodni kiriting.');
        }
      } else {
        onAuthenticated(data.token, data.user);
        onClose();
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Email yoki parol noto‘g‘ri.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify2fa(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeToken, code }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || '2FA tasdiqlanmadi.');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Xatolik yuz berdi.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      if (!fbUser.email) throw new Error('Google hisobidan email olinmadi.');
      const idToken = await fbUser.getIdToken();
      try {
        await syncGoogleProfileToFirestore({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          authMethod: 'google',
        });
      } catch {
        // Non-blocking cloud write
      }
      const syncRes = await fetch('/api/auth/google-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = await safeJson(syncRes);
      if (!syncRes.ok) throw new Error(data.error || 'Server bilan sinxronlash xatosi.');
      onAuthenticated(idToken, data.user);
      onClose();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Google orqali kirish bekor qilindi.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleTelegramInit() {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/telegram/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: tgHintName || tgHandle || 'UzGamer' }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Telegram kodi olinmadi.');
      setTgTicket(data as {
        code: string;
        ticketToken?: string;
        botUsername: string;
        deepLink: string;
        botConfigured: boolean;
      });
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Xatolik yuz berdi.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleTelegramVerify() {
    if (!tgTicket) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/telegram/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: tgTicket.code,
          ticketToken: tgTicket.ticketToken,
          telegramHandle: tgHandle || tgHintName,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Telegram tasdiqlanmadi.');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Xatolik yuz berdi.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border glass-panel text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200/70 dark:border-white/10">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/l__1__297b10ca.png"
              alt="LenzyLauncher LZ"
              className="w-10 h-10 rounded-xl object-cover border border-emerald-500/30 shrink-0"
            />
            <div>
              <h2 id="auth-modal-title" className="text-lg font-bold tracking-tight">
                LenzyLauncher hisobiga kirish
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                AES-256-GCM shifrlash · @{capabilities.botUsername} & Gmail
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/70 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Method Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg glass-subtle border">
            <button
              type="button"
              onClick={() => { setTab('gmail'); setErrorMsg(null); setInfoMsg(null); }}
              className={`px-2 sm:px-3 py-2 text-xs font-semibold rounded-md transition-colors truncate ${
                tab === 'gmail'
                  ? 'bg-white dark:bg-[#1A2029] text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Gmail / Email
            </button>
            <button
              type="button"
              onClick={() => { setTab('google'); setErrorMsg(null); setInfoMsg(null); }}
              className={`px-2 sm:px-3 py-2 text-xs font-semibold rounded-md transition-colors truncate ${
                tab === 'google'
                  ? 'bg-white dark:bg-[#1A2029] text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Google hisobi
            </button>
            <button
              type="button"
              onClick={() => { setTab('telegram'); setErrorMsg(null); setInfoMsg(null); }}
              className={`px-2 sm:px-3 py-2 text-xs font-semibold rounded-md transition-colors truncate ${
                tab === 'telegram'
                  ? 'bg-white dark:bg-[#1A2029] text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Telegram bot
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs sm:text-sm text-red-600 dark:text-red-400 break-words overflow-hidden space-y-2">
              <p>{errorMsg}</p>
              {errorMsg.includes('Authorized domains') && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href="https://console.firebase.google.com/project/hardy-balm-wx6pd/authentication/settings"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Firebase Domains
                  </a>
                  <button
                    type="button"
                    onClick={() => { setTab('telegram'); setErrorMsg(null); }}
                    className="px-2.5 py-1 rounded-md bg-sky-600 text-white text-xs font-semibold"
                  >
                    Telegram bot orqali kirish
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('gmail'); setErrorMsg(null); }}
                    className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Email bilan kirish
                  </button>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 break-words">
              {infoMsg}
            </div>
          )}

          {tab === 'gmail' && (
            <div className="space-y-4">
              {gmailMode !== 'login_2fa' && (
                <div className="flex items-center gap-4 text-sm border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <button
                    type="button"
                    onClick={() => { setGmailMode('register'); setErrorMsg(null); setInfoMsg(null); }}
                    className={`pb-1 font-medium border-b-2 transition-colors ${
                      gmailMode === 'register'
                        ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                        : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Ro‘yxatdan o‘tish
                  </button>
                  <button
                    type="button"
                    onClick={() => { setGmailMode('login'); setErrorMsg(null); setInfoMsg(null); }}
                    className={`pb-1 font-medium border-b-2 transition-colors ${
                      gmailMode === 'login'
                        ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                        : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Hisobga kirish
                  </button>
                </div>
              )}

              {gmailMode === 'register' && (
                <form onSubmit={handleGmailRegister} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Gmail / Email manzili
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="example@gmail.com"
                          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      {capabilities.smtpConfigured && (
                        <button
                          type="button"
                          disabled={busy || !email.includes('@')}
                          onClick={handleSendGmailCode}
                          className="px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {codeSent ? 'Qayta yuborish' : 'Kod yuborish'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {capabilities.smtpConfigured && codeSent && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          6 xonali Gmail kodi
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={code}
                          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className="w-full px-3 py-2.5 text-sm font-mono tracking-widest rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    <div className={capabilities.smtpConfigured && codeSent ? '' : 'sm:col-span-2'}>
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        O‘yinchi niki (Username)
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={32}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="UzbekCraft"
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Parol (kamida 8 belgi)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enable2fa}
                      onChange={(e) => setEnable2fa(e.target.checked)}
                      className="rounded border-zinc-400 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Authenticator 2FA himoyasini yoqish</span>
                  </label>

                  {!capabilities.smtpConfigured && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      SMTP sozlanmagani sababli hisob darhol parol orqali yaratiladi. Keyin «Hisob» bo‘limida Telegram 2FA ulashingiz mumkin.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {busy ? 'Yaratilmoqda...' : 'Ro‘yxatdan o‘tish va Kirish'}
                  </button>
                </form>
              )}

              {gmailMode === 'login' && (
                <form onSubmit={handleGmailLogin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Email manzili
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="example@gmail.com"
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Parol
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {busy ? 'Kirilmoqda...' : 'Hisobga kirish'}
                  </button>
                </form>
              )}

              {gmailMode === 'login_2fa' && (
                <form onSubmit={handleVerify2fa} className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-5 h-5" />
                    <span>2FA Tasdiqlash</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      6 xonali 2FA kodi (Telegram Bot, Authenticator yoki Gmail)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="w-full px-3 py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => { setGmailMode('login'); setErrorMsg(null); }}
                      className="px-4 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium"
                    >
                      Orqaga
                    </button>
                    <button
                      type="submit"
                      disabled={busy || code.length !== 6}
                      className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold disabled:opacity-50"
                    >
                      {busy ? 'Tekshirilmoqda...' : 'Tasdiqlash va Kirish'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {tab === 'google' && (
            <div className="space-y-4 py-2">
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Google hisobingiz orqali bir klikda xavfsiz kiring. Google profilingiz rasmi, Admin huquqlari (akbarjonilhomov17@gmail.com) va hamyoningiz avtomatik ulanadi.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#1A2029] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
                  G
                </span>
                <span>{busy ? 'Ulanmoqda...' : 'Google hisobi bilan davom etish'}</span>
              </button>
            </div>
          )}

          {tab === 'telegram' && (
            <div className="space-y-4">
              {!tgTicket ? (
                <>
                  <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg glass-subtle border">
                    <span className="text-zinc-600 dark:text-zinc-300">
                      Bot: <strong>@{capabilities.botUsername}</strong>
                    </span>
                    <span
                      className={`font-semibold ${
                        capabilities.telegramBotConfigured ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      {capabilities.telegramBotConfigured ? 'Bot faol (Webhook/API)' : 'Tezkor @username rejimi'}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Telegram @username yoki o‘yinchi niki
                    </label>
                    <input
                      type="text"
                      value={tgHintName}
                      onChange={(e) => {
                        setTgHintName(e.target.value);
                        setTgHandle(e.target.value);
                      }}
                      placeholder="@uzgamer"
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleTelegramInit}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {capabilities.telegramBotConfigured
                        ? `@${capabilities.botUsername} orqali kirish`
                        : 'Telegram bilan kirishni davom ettirish'}
                    </span>
                  </button>
                </>
              ) : (
                <div className="space-y-3.5">
                  <div className="p-3.5 rounded-lg bg-sky-500/10 border border-sky-500/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-400">
                        <Smartphone className="w-4 h-4" />
                        <span>@{tgTicket.botUsername} bilan tasdiqlash</span>
                      </div>
                      {tgTicket.botConfigured && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Avto-tekshiruv faol
                        </span>
                      )}
                    </div>

                    {tgTicket.botConfigured ? (
                      <>
                        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          Pastdagi tugmani bosib <strong>@{tgTicket.botUsername}</strong> ga kiring va{' '}
                          <strong>Start</strong> ni bosing (yoki{' '}
                          <code className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 font-mono font-semibold">
                            /start LENZY_{tgTicket.code}
                          </code>{' '}
                          yuboring). Sayt avtomatik ochiladi!
                        </p>
                        <a
                          href={tgTicket.deepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Telegram botni ochish (@{tgTicket.botUsername})</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </>
                    ) : (
                      <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                        Serverda <code>TELEGRAM_BOT_TOKEN</code> ulanmagani uchun @username orqali tezkor kirish yoqildi (Vercel Environment Variables’ga bot tokenini qo‘shsangiz to‘liq bot tasdiqlash ishlaydi).
                      </p>
                    )}
                  </div>

                  {!tgTicket.botConfigured && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                        Telegram @username
                      </label>
                      <input
                        type="text"
                        value={tgHandle}
                        onChange={(e) => setTgHandle(e.target.value)}
                        placeholder="@uzgamer"
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0E11]"
                      />
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTgTicket(null)}
                      className="px-4 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm"
                    >
                      Orqaga
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleTelegramVerify}
                      className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                    >
                      {busy
                        ? 'Tekshirilmoqda...'
                        : tgTicket.botConfigured
                          ? 'Botda Start bosdim — Kirish'
                          : 'Hisobga kirish'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
