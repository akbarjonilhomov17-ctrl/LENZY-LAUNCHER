import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { CheckCircle2, Lock, Mail, Send, ShieldCheck, Smartphone, X } from 'lucide-react';
import { auth, googleProvider, syncGoogleProfileToFirestore } from '../lib/firebase';
import type { LauncherUser } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: LauncherUser, totpQrDataUrl?: string, totpSecret?: string) => void;
}

type AuthTab = 'gmail' | 'google' | 'telegram';
type GmailMode = 'login' | 'register' | 'login_2fa' | 'verify_link';

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('gmail');
  const [gmailMode, setGmailMode] = useState<GmailMode>('register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [emailTicketToken, setEmailTicketToken] = useState('');
  const [enable2fa, setEnable2fa] = useState(true);
  const [codeSent, setCodeSent] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');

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

  if (!open) return null;

  function formatFriendlyError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (!raw) return fallback;
    if (raw.includes('unauthorized-domain')) {
      const host = window.location.hostname || 'bu domen';
      return `Google kirish uchun "${host}" domeningizni Firebase Console -> Authentication -> Settings -> Authorized domains ro‘yxatiga qo‘shishingiz kerak. Yuqoridagi "Gmail" yoki "Telegram bot" orqali hoziroq kirishingiz mumkin.`;
    }
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'Email yoki parol noto‘g‘ri.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Parol kamida 6-8 ta belgidan iborat bo‘lishi kerak.';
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

  async function completeFirebaseUserLogin(fbUser: NonNullable<typeof auth.currentUser>, desiredName?: string) {
    if (!fbUser.email) throw new Error('Email topilmadi.');
    const idToken = await fbUser.getIdToken(true);
    try {
      await syncGoogleProfileToFirestore({
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: desiredName || fbUser.displayName,
        authMethod: 'gmail_code',
      });
    } catch {
      // Backend sync still authorizes via Firebase ID token even if Firestore rules throttle
    }
    const syncRes = await fetch('/api/auth/google-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ username: desiredName || fbUser.displayName || undefined }),
    });
    const data = await syncRes.json();
    if (!syncRes.ok) throw new Error(data.error || 'Server bilan sinxronlash xatosi.');
    onAuthenticated(idToken, data.user);
    onClose();
  }

  async function startFirebaseEmailVerificationFallback() {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = username.trim();
    if (!cleanEmail.includes('@')) {
      throw new Error('To‘g‘ri Gmail manzilini kiriting.');
    }
    if (password.length < 8) {
      throw new Error('Gmail tasdiqlash yuborish uchun avval parolni (kamida 8 ta belgi) kiriting.');
    }
    if (cleanName.length < 2) {
      throw new Error('O‘yinchi nikini (kamida 2 ta belgi) kiriting.');
    }

    let fbUser;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      fbUser = cred.user;
      await updateProfile(fbUser, { displayName: cleanName });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/email-already-in-use')) {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        fbUser = cred.user;
        if (fbUser.emailVerified) {
          await completeFirebaseUserLogin(fbUser, cleanName);
          return;
        }
      } else {
        throw err;
      }
    }

    await sendEmailVerification(fbUser);
    setGmailMode('verify_link');
    setErrorMsg(null);
    setInfoMsg(
      `${cleanEmail} pochta qutingizga tasdiqlash havolasi yuborildi (Spam papkasini ham tekshiring). Havolani bosib tasdiqlagach, pastdagi tugmani bosing.`,
    );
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
      const data = await res.json();
      if (res.status === 503) {
        await startFirebaseEmailVerificationFallback();
        return;
      }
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
    setBusy(true);
    try {
      if (!code.trim() || !codeSent) {
        // Try SMTP first or seamlessly fall back to Firebase Gmail Verification
        const sendRes = await fetch('/api/auth/email/send-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, purpose: 'register' }),
        });
        const sendData = await sendRes.json();
        if (sendRes.status === 503) {
          await startFirebaseEmailVerificationFallback();
          return;
        }
        if (!sendRes.ok) throw new Error(sendData.error || 'Kod yuborilmadi.');
        setCodeSent(true);
        setEmailTicketToken(sendData.ticketToken || '');
        setInfoMsg(
          `6 xonali tasdiqlash kodi ${email} manziliga yuborildi. Kodni kiritib tasdiqlang.`,
        );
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ro‘yxatdan o‘tishda xatolik.');
      onAuthenticated(data.token, data.user, data.totpSetup?.qrDataUrl, data.totpSetup?.secret);
      onClose();
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Xatolik yuz berdi.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckEmailLinkVerified() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        throw new Error('Sessiya topilmadi. Qayta urinib ko‘ring.');
      }
      await fbUser.reload();
      if (!fbUser.emailVerified) {
        setErrorMsg('Gmail havolasi hali tasdiqlanmagan. Pochta qutingizdagi havolani bosib, qayta urinib ko‘ring.');
        return;
      }
      await completeFirebaseUserLogin(fbUser, username.trim() || fbUser.displayName || undefined);
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Tasdiqlashni tekshirishda xatolik.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleResendEmailLink() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) throw new Error('Sessiya topilmadi.');
      await sendEmailVerification(fbUser);
      setInfoMsg('Tasdiqlash havolasi qaytadan yuborildi. Gmail (yoki Spam) bo‘limini tekshiring.');
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Havola yuborishda xatolik.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleGmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/email/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (res.ok) {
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
        return;
      }

      // If not found in ephemeral server store (e.g. serverless restart or registered via Firebase), authenticate via Firebase Email Auth
      if (res.status === 401) {
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          setGmailMode('verify_link');
          setInfoMsg(`${email} pochtangizga tasdiqlash havolasi yuborildi. Uni bosib keyin kirishni bosing.`);
          return;
        }
        await completeFirebaseUserLogin(cred.user, cred.user.displayName || undefined);
        return;
      }

      throw new Error(data.error || 'Kirishda xatolik.');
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
      const data = await res.json();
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
      const data = await syncRes.json();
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
    setBusy(true);
    try {
      const res = await fetch('/api/auth/telegram/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: tgHintName || 'UzGamer' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Telegram kodi olinmadi.');
      setTgTicket(data);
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
      const data = await res.json();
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
              src="/assets/aistudio/image_fe591005.png"
              alt="LenzyLauncher LZ"
              className="w-10 h-10 rounded-xl object-cover border border-emerald-500/30 shrink-0"
            />
            <div>
              <h2 id="auth-modal-title" className="text-lg font-bold tracking-tight">
                LenzyLauncher hisobiga kirish
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                AES-256-GCM shifrlash · Telegram Bot & Gmail 2FA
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
              onClick={() => { setTab('gmail'); setErrorMsg(null); }}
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
              onClick={() => { setTab('google'); setErrorMsg(null); }}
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
              onClick={() => { setTab('telegram'); setErrorMsg(null); }}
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
                  <button
                    type="button"
                    onClick={() => { setTab('gmail'); setErrorMsg(null); }}
                    className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Gmail / Email orqali kirish
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('telegram'); setErrorMsg(null); }}
                    className="px-2.5 py-1 rounded-md bg-sky-600 text-white text-xs font-semibold"
                  >
                    Telegram bot orqali kirish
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
              {gmailMode !== 'login_2fa' && gmailMode !== 'verify_link' && (
                <div className="flex items-center gap-4 text-sm border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <button
                    type="button"
                    onClick={() => { setGmailMode('register'); setErrorMsg(null); }}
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
                    onClick={() => { setGmailMode('login'); setErrorMsg(null); }}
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
                      Gmail manzili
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
                      <button
                        type="button"
                        disabled={busy || !email.includes('@')}
                        onClick={handleSendGmailCode}
                        className="px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {codeSent ? 'Qayta yuborish' : 'Kod yuborish'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {codeSent && (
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
                    <div className={codeSent ? '' : 'sm:col-span-2'}>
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
                    <span>Ikki bosqichli autentifikatsiyani (2FA) yoqish — tavsiya etiladi</span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {busy ? 'Yuborilmoqda...' : 'Tasdiqlash va Ro‘yxatdan o‘tish'}
                  </button>
                </form>
              )}

              {gmailMode === 'verify_link' && (
                <div className="space-y-4 py-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Gmail pochta tasdiqlash</span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    <strong>{email}</strong> manzilingizga Google/Firebase tasdiqlash xabari yuborildi. Xabar ichidagi havolani bosing va so‘ng quyidagi tugmani bosing:
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCheckEmailLinkVerified}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {busy ? 'Tekshirilmoqda...' : 'Gmail tasdiqlandi — Hisobga kirish'}
                  </button>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendEmailLink}
                      className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                    >
                      Havolani qayta yuborish
                    </button>
                    <button
                      type="button"
                      onClick={() => { setGmailMode('register'); setErrorMsg(null); setInfoMsg(null); }}
                      className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                    >
                      Orqaga
                    </button>
                  </div>
                </div>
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
                Google hisobingiz orqali bir klikda xavfsiz kiring. Google profilingiz rasmi, o‘yin sozlamalari va hamyoningiz avtomatik ulanadi.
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
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      O‘yinchi niki (ixtiyoriy)
                    </label>
                    <input
                      type="text"
                      value={tgHintName}
                      onChange={(e) => setTgHintName(e.target.value)}
                      placeholder="Masalan: AmirbekMC"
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
                    <span>Telegram bot orqali kod olish</span>
                  </button>
                </>
              ) : (
                <div className="space-y-3.5">
                  <div className="p-3.5 rounded-lg bg-sky-500/10 border border-sky-500/30 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-400">
                      <Smartphone className="w-4 h-4" />
                      <span>@{tgTicket.botUsername} bilan tasdiqlash</span>
                    </div>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300">
                      Botga kirib quyidagi buyruqni yuboring:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 font-mono font-semibold">
                        /start LENZY_{tgTicket.code}
                      </code>
                    </p>
                    <a
                      href={tgTicket.deepLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Telegram botni ochish
                    </a>
                  </div>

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
                      {busy ? 'Tekshirilmoqda...' : 'Botda tasdiqlandi — Kirish'}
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
