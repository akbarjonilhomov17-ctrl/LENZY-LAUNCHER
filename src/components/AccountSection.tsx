import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Lock,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { BG_THEMES, TRANSLATIONS } from '../i18n';
import { updateFirestorePreferences } from '../lib/firebase';
import type { AppLanguage, BgThemeId, LauncherUser } from '../types';
import { GlassSelect } from './GlassSelect';
import { LABY_SKIN_PRESETS, SkinViewer3D, type SkinModelType } from './SkinViewer3D';

interface AccountSectionProps {
  user: LauncherUser | null;
  token: string | null;
  theme: 'dark' | 'light';
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleTheme: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: LauncherUser) => void;
  onLogout: () => void;
}

const DEFAULT_AVATAR = '/assets/aistudio/l__1__297b10ca.png';

export function AccountSection({
  user,
  token,
  theme,
  language,
  onChangeLanguage,
  onToggleTheme,
  onRequireAuth,
  onUserUpdated,
  onLogout,
}: AccountSectionProps) {
  const t = TRANSLATIONS[language].account;

  const [username, setUsername] = useState(user?.username || '');
  const [ramMb, setRamMb] = useState(user?.ramMb || 4096);
  const [skinId, setSkinId] = useState(user?.skinId || 'laby_emerald');
  const [skinModel, setSkinModel] = useState<SkinModelType>(user?.skinModel || 'classic');
  const [customSkinDataUrl, setCustomSkinDataUrl] = useState<string | undefined>(user?.customSkinDataUrl);
  const [skinLookupInput, setSkinLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [bgTheme, setBgTheme] = useState<BgThemeId>(user?.bgTheme || 'emerald');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(user?.twoFactorEnabled || false);

  // TOTP verification state
  const [totpQr, setTotpQr] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpTestCode, setTotpTestCode] = useState('');
  const [totpStatus, setTotpStatus] = useState<string | null>(null);

  // Telegram 2FA linking state
  const [tg2faTicket, setTg2faTicket] = useState<{
    code: string;
    botUsername: string;
    deepLink: string;
  } | null>(null);
  const [tg2faHandle, setTg2faHandle] = useState('');
  const [tg2faBusy, setTg2faBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [skinError, setSkinError] = useState<string | null>(null);
  const [secError, setSecError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setRamMb(user.ramMb);
      setSkinId(user.skinId || 'laby_emerald');
      setSkinModel(user.skinModel || 'classic');
      setCustomSkinDataUrl(user.customSkinDataUrl);
      setBgTheme(user.bgTheme || 'emerald');
      setTwoFactorEnabled(user.twoFactorEnabled);
    }
  }, [user]);

  if (!user || !token) {
    return (
      <div className="rounded-2xl border glass-panel p-10 text-center space-y-4">
        <User className="w-10 h-10 text-emerald-500 mx-auto" />
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{t.settingsTitle}</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          laby.net 3D Skin, RAM, til, fon va 2FA himoyasini boshqarish uchun kiring.
        </p>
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

  function handleUploadSkinFile(e: React.ChangeEvent<HTMLInputElement>) {
    setSkinError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/png') {
      setSkinError('Faqat .png formatdagi Minecraft skin fayli qabul qilinadi.');
      return;
    }
    if (file.size > 250 * 1024) {
      setSkinError('Skin fayli hajmi 250 KB dan oshmasligi kerak.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomSkinDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleLookupSkinByNick() {
    const clean = skinLookupInput.trim();
    if (!/^[a-zA-Z0-9_]{2,16}$/.test(clean)) {
      setSkinError('Minecraft nik 2-16 ta harf yoki raqamdan iborat bo‘lishi kerak.');
      return;
    }
    setSkinError(null);
    setLookupBusy(true);
    try {
      const res = await fetch(`/api/skin/lookup?name=${encodeURIComponent(clean)}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Ushbu nik bo‘yicha skin topilmadi.');
      }
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      if (bmp.height === 32) {
        ctx.drawImage(bmp, 0, 0, 64, 32, 0, 0, 64, 32);
        ctx.drawImage(bmp, 0, 16, 16, 16, 16, 48, 16, 16);
        ctx.drawImage(bmp, 40, 16, 16, 16, 32, 48, 16, 16);
      } else {
        ctx.drawImage(bmp, 0, 0, 64, 64);
      }
      setCustomSkinDataUrl(canvas.toDataURL('image/png'));
      setSavedMsg(`"${clean}" skini 3D studio ga yuklandi. Saqlash tugmasini bosing.`);
    } catch (err) {
      setSkinError(err instanceof Error ? err.message : 'Skin yuklanmadi.');
    } finally {
      setLookupBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/account/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username,
          ramMb,
          skinId,
          skinModel,
          customSkinDataUrl: customSkinDataUrl ?? null,
          twoFactorEnabled,
          theme,
          bgTheme,
          language,
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onUserUpdated(data.user);
        if (user?.authMethod === 'google') {
          await updateFirestorePreferences(user.uid, {
            username,
            ramMb,
            skinId,
            twoFactorEnabled,
            theme,
          });
        }
        setSavedMsg('Barcha hisob sozlamalari va 3D skin shifrlangan holda saqlandi.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleLoadTotpQr() {
    setSecError(null);
    const res = await fetch('/api/account/2fa/qr', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      setTotpQr(data.qrDataUrl);
      setTotpSecret(data.secret);
    }
  }

  async function handleVerifyTotpTest() {
    setSecError(null);
    setTotpStatus(null);
    const res = await fetch('/api/account/2fa/verify-test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ code: totpTestCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSecError(data.error || '2FA kodi mos kelmadi.');
      return;
    }
    onUserUpdated(data.user);
    setTwoFactorEnabled(true);
    setTotpTestCode('');
    setTotpStatus('Authenticator 2FA muvaffaqiyatli tasdiqlandi va yoqildi!');
  }

  async function handleInitTelegram2fa() {
    setSecError(null);
    setTg2faBusy(true);
    try {
      const res = await fetch('/api/account/2fa/telegram/init', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Telegram 2FA kodi olinmadi.');
      setTg2faTicket(data);
    } catch (err) {
      setSecError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setTg2faBusy(false);
    }
  }

  async function handleVerifyTelegram2fa() {
    if (!tg2faTicket) return;
    setSecError(null);
    setTg2faBusy(true);
    try {
      const res = await fetch('/api/account/2fa/telegram/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: tg2faTicket.code, telegramHandle: tg2faHandle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Telegram 2FA tasdiqlanmadi.');
      onUserUpdated(data.user);
      setTwoFactorEnabled(true);
      setTg2faTicket(null);
      setTotpStatus('Telegram Bot 2FA himoyasi hisobingizga ulandi!');
    } catch (err) {
      setSecError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setTg2faBusy(false);
    }
  }

  const avatarSrc = user.avatarUrl || DEFAULT_AVATAR;
  const hasRank = user.rank && user.rank !== 'none';
  const hasCape = user.ownedItems.includes('cape-emerald') || user.rank === 'legend' || user.rank === 'duke';

  const languageOptions = [
    { value: 'uz', label: 'O‘zbekcha (UZ)' },
    { value: 'en', label: 'English (EN)' },
    { value: 'ru', label: 'Русский (RU)' },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <form
        onSubmit={handleSaveProfile}
        className="xl:col-span-2 rounded-2xl border glass-panel p-5 sm:p-6 space-y-6"
      >
        {/* Header Profile Info */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200/70 dark:border-white/10 pb-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={avatarSrc}
              alt={user.username}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR;
              }}
              className="w-14 h-14 rounded-xl object-cover border border-zinc-200 dark:border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate">{user.username}</h2>
                {hasRank && (
                  <span className="text-xs font-bold uppercase text-amber-400">· {user.rank}</span>
                )}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 break-all">
                {user.email} · {user.authMethod}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold hover:bg-red-500/10 self-start sm:self-auto shrink-0"
          >
            {t.logout}
          </button>
        </div>

        {/* Laby.net Style 3D Skin Viewer + Skin Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          <SkinViewer3D
            skinId={skinId}
            skinModel={skinModel}
            customSkinDataUrl={customSkinDataUrl}
            username={username || user.username}
            hasCape={hasCape}
            onModelChange={(m) => setSkinModel(m)}
          />

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                {t.playerUsername}
              </label>
              <input
                type="text"
                minLength={2}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border glass-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                {t.selectedSkin}
              </label>
              <div className="grid grid-cols-4 gap-2 mb-2.5">
                {LABY_SKIN_PRESETS.map((preset) => {
                  const selected = !customSkinDataUrl && skinId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSkinId(preset.id);
                        setCustomSkinDataUrl(undefined);
                        setSkinModel(preset.model);
                      }}
                      className={`p-1.5 rounded-xl border text-center transition-all ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500/40'
                          : 'border-zinc-300/60 dark:border-white/10 glass-subtle hover:border-emerald-500/40'
                      }`}
                    >
                      <img
                        src={`/api/skin/head?name=${encodeURIComponent(preset.mcUsername)}`}
                        alt={preset.label}
                        className="w-8 h-8 mx-auto rounded-md mb-1 object-cover"
                      />
                      <div className="text-[10px] font-semibold truncate">{preset.label}</div>
                    </button>
                  );
                })}
              </div>
              <GlassSelect
                value={skinId}
                onChange={(val) => {
                  setSkinId(val);
                  setCustomSkinDataUrl(undefined);
                  const found = LABY_SKIN_PRESETS.find((s) => s.id === val);
                  if (found) setSkinModel(found.model);
                }}
                options={LABY_SKIN_PRESETS.map((s) => ({ value: s.id, label: s.label }))}
              />
            </div>

            {/* Laby.net / Mojang Nick Lookup */}
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Nik bo‘yicha 3D skin qidirish (laby.net / Mojang)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={skinLookupInput}
                  onChange={(e) => setSkinLookupInput(e.target.value)}
                  placeholder="Notch, Dream, Jeb_..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl border glass-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  disabled={lookupBusy}
                  onClick={handleLookupSkinByNick}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{lookupBusy ? '...' : 'Yuklash'}</span>
                </button>
              </div>
            </div>

            {/* Device .png Skin Upload */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300 dark:border-white/15 glass-subtle text-xs font-semibold cursor-pointer hover:border-emerald-500/50 transition-colors">
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t.uploadSkin}</span>
                  <input
                    type="file"
                    accept="image/png"
                    onChange={handleUploadSkinFile}
                    className="sr-only"
                  />
                </label>
                {customSkinDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomSkinDataUrl(undefined)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.resetSkin}</span>
                  </button>
                )}
              </div>
              {skinError && <p className="text-xs text-red-500">{skinError}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium mb-2">
                <span className="text-zinc-500 dark:text-zinc-400">{t.ramLabel}</span>
                <span className="font-mono tabular-nums text-emerald-500 font-semibold">
                  {ramMb} MB ({(ramMb / 1024).toFixed(1)} GB)
                </span>
              </div>
              <input
                type="range"
                min={2048}
                max={16384}
                step={1024}
                value={ramMb}
                onChange={(e) => setRamMb(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
        </div>

        {/* Language & Theme Settings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border glass-subtle space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Globe className="w-4 h-4 text-emerald-500" />
              <span>{t.languageLabel}</span>
            </div>
            <GlassSelect
              value={language}
              onChange={(val) => onChangeLanguage(val as AppLanguage)}
              options={languageOptions}
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl border glass-subtle">
            <div className="flex items-center gap-3 min-w-0">
              {theme === 'dark' ? (
                <Moon className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : (
                <Sun className="w-5 h-5 text-amber-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{t.interfaceTheme}</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {theme === 'dark' ? t.darkModeDesc : t.lightModeDesc}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-white/15 text-xs font-semibold shrink-0"
            >
              {t.switchBtn}
            </button>
          </div>
        </div>

        {/* Rank-Gated Background Theme Selector */}
        <div className="p-4 rounded-xl border glass-subtle space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-semibold">{t.bgThemeLabel}</span>
            </div>
            {!hasRank && (
              <span className="text-[11px] text-amber-400 font-medium">VIP / Legend / Duke talab qilinadi</span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(Object.keys(BG_THEMES) as BgThemeId[]).map((id) => {
              const info = BG_THEMES[id];
              const locked = id !== 'emerald' && !hasRank;
              const selected = bgTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={locked}
                  onClick={() => setBgTheme(id)}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/15 font-bold'
                      : locked
                        ? 'border-zinc-300/40 dark:border-white/5 opacity-50 cursor-not-allowed'
                        : 'border-zinc-300/70 dark:border-white/15 hover:border-emerald-500/40'
                  }`}
                >
                  <div
                    className="w-full h-3 rounded-md mb-1.5"
                    style={{ backgroundColor: info.accent }}
                  />
                  <div className="truncate">
                    {language === 'en' ? info.labelEn : language === 'ru' ? info.labelRu : info.labelUz}
                  </div>
                </button>
              );
            })}
          </div>
          {!hasRank && <p className="text-xs text-zinc-500">{t.bgThemeLocked}</p>}
        </div>

        {savedMsg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-emerald-400">
            {savedMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? t.saving : t.saveSettings}</span>
        </button>
      </form>

      {/* Working 2FA (Authenticator TOTP Verify + Telegram Bot 2FA Link) */}
      <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{t.securityTitle}</h3>
        </div>

        <label className="flex items-start gap-3 p-3.5 rounded-xl border glass-subtle cursor-pointer">
          <input
            type="checkbox"
            checked={twoFactorEnabled}
            onChange={(e) => setTwoFactorEnabled(e.target.checked)}
            className="mt-0.5 rounded border-zinc-400 text-emerald-600 focus:ring-emerald-500"
          />
          <div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{t.enable2faTitle}</div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{t.enable2faDesc}</p>
          </div>
        </label>

        {secError && (
          <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
            {secError}
          </div>
        )}
        {totpStatus && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-500">
            {totpStatus}
          </div>
        )}

        {/* Telegram Bot 2FA Linking */}
        <div className="p-4 rounded-xl border glass-subtle space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
              <Send className="w-4 h-4" />
              <span>{t.telegram2faTitle}</span>
            </div>
            {user.telegram2faLinked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500">
                <CheckCircle2 className="w-3.5 h-3.5" />
                @{user.telegramHandle || 'Ulangan'}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.telegram2faDesc}</p>

          {!tg2faTicket ? (
            <button
              type="button"
              disabled={tg2faBusy}
              onClick={handleInitTelegram2fa}
              className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
            >
              {user.telegram2faLinked ? 'Telegram 2FA ni yangilash' : t.linkTelegram2fa}
            </button>
          ) : (
            <div className="space-y-2.5 pt-1">
              <div className="text-xs text-zinc-300">
                Botga yuboring:{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/40 font-mono text-emerald-400">
                  /start 2FA_{tg2faTicket.code}
                </code>
              </div>
              <a
                href={tg2faTicket.deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-xs font-semibold text-sky-400 hover:underline"
              >
                @{tg2faTicket.botUsername} ni ochish →
              </a>
              <input
                type="text"
                value={tg2faHandle}
                onChange={(e) => setTg2faHandle(e.target.value)}
                placeholder="Telegram @username"
                className="w-full px-3 py-1.5 text-xs rounded-lg border glass-panel"
              />
              <button
                type="button"
                disabled={tg2faBusy}
                onClick={handleVerifyTelegram2fa}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                {tg2faBusy ? 'Tekshirilmoqda...' : 'Telegram 2FA ni tasdiqlash'}
              </button>
            </div>
          )}
        </div>

        {/* TOTP Authenticator QR + Live Verify Test */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleLoadTotpQr}
            className="w-full py-2.5 px-3 rounded-lg border border-zinc-300 dark:border-white/15 glass-subtle text-xs font-semibold hover:border-emerald-500/40"
          >
            Authenticator (TOTP) QR kodini ko‘rsatish
          </button>

          {totpQr && (
            <div className="p-4 rounded-xl glass-subtle border text-center space-y-3">
              <img src={totpQr} alt="2FA TOTP QR" className="w-36 h-36 mx-auto rounded bg-white p-1.5" />
              <div className="text-[11px] font-mono break-all text-zinc-500">{totpSecret}</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  inputMode="numeric"
                  value={totpTestCode}
                  onChange={(e) => setTotpTestCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6 xonali kod"
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border glass-panel text-center tracking-widest"
                />
                <button
                  type="button"
                  disabled={totpTestCode.length !== 6}
                  onClick={handleVerifyTotpTest}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {t.verifyTotpTest}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2 pt-3 border-t border-zinc-200/70 dark:border-white/10 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-semibold">
            <Lock className="w-4 h-4 text-emerald-500" />
            <span>Ma’lumotlar himoyasi</span>
          </div>
          <p>Shifrlash standarti: {user.encryptionAlgorithm}</p>
          <p className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-500" />
            <span>Parol scrypt tuzli xesh bilan saqlanadi</span>
          </p>
        </div>
      </div>
    </div>
  );
}
