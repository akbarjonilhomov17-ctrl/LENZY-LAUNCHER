import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Bell,
  Compass,
  Crown,
  Download,
  FileDown,
  Globe,
  Home,
  Laptop,
  Menu,
  Moon,
  Play,
  Shield,
  Sun,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AccountSection } from './components/AccountSection';
import { AdminSection } from './components/AdminSection';
import { AuthModal } from './components/AuthModal';
import { CatalogSection } from './components/CatalogSection';
import { FriendsSection } from './components/FriendsSection';
import { GlassSelect } from './components/GlassSelect';
import { RealLaunchCard, type RealLaunchSession } from './components/RealLaunchCard';
import { ServersLanSection } from './components/ServersLanSection';
import { SkinViewer3D } from './components/SkinViewer3D';
import { VersionsSection } from './components/VersionsSection';
import { WalletSection } from './components/WalletSection';
import { BG_THEMES, TRANSLATIONS } from './i18n';
import { auth, syncGoogleProfileToFirestore } from './lib/firebase';
import type {
  AnnouncementEntry,
  AppLanguage,
  BgThemeId,
  CatalogItem,
  CoopRoomEntry,
  LanRoomEntry,
  LauncherUpdateInfo,
  LauncherUser,
  MinecraftVersionEntry,
  NavSection,
  OnlineServerEntry,
} from './types';

const ADMIN_EMAILS = new Set(['akbarjonilhomov17@gmail.com', 'lenzydev@gmail.com']);

const LANG_OPTIONS = [
  { value: 'uz', label: 'UZ' },
  { value: 'en', label: 'EN' },
  { value: 'ru', label: 'RU' },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [language, setLanguage] = useState<AppLanguage>('uz');

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<LauncherUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [totpModal, setTotpModal] = useState<{ qrDataUrl: string; secret: string } | null>(null);

  const [versions, setVersions] = useState<MinecraftVersionEntry[]>([]);
  const [updateInfo, setUpdateInfo] = useState<LauncherUpdateInfo | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementEntry[]>([]);
  const [servers, setServers] = useState<OnlineServerEntry[]>([]);
  const [lanRooms, setLanRooms] = useState<LanRoomEntry[]>([]);

  const [guestVersion, setGuestVersion] = useState('1.21.11-Fabric');
  const [guestInstalled, setGuestInstalled] = useState<string[]>(['mod-sodium', 'mod-iris']);
  const [wsConnected, setWsConnected] = useState(false);
  const [friendRefreshTick, setFriendRefreshTick] = useState(0);
  const [walletRefreshTick, setWalletRefreshTick] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Real Mojang / Fabric / Modrinth Launch Pipeline state
  const [launching, setLaunching] = useState(false);
  const [launchProgress, setLaunchProgress] = useState(0);
  const [launchStepText, setLaunchStepText] = useState('');
  const [realLaunchSession, setRealLaunchSession] = useState<RealLaunchSession | null>(null);
  const [githubRepo, setGithubRepo] = useState<string>(() => {
    try {
      return localStorage.getItem('lenzy_github_repo') || (import.meta.env.VITE_GITHUB_REPO as string) || '';
    } catch {
      return '';
    }
  });

  const wsRef = useRef<WebSocket | null>(null);
  const launchAreaRef = useRef<HTMLDivElement | null>(null);

  const t = TRANSLATIONS[language];
  const activeVersion = user?.selectedVersion || guestVersion;
  const installedPackages = user?.installedPackages || guestInstalled;
  const activeBgTheme: BgThemeId = user?.rank && user.rank !== 'none' ? user.bgTheme || 'emerald' : 'emerald';
  const themeCfg = BG_THEMES[activeBgTheme] || BG_THEMES.emerald;

  const isAdmin =
    Boolean(user?.emailVerified) &&
    Boolean(user?.email) &&
    ADMIN_EMAILS.has(user!.email.toLowerCase());

  // Sequential 2-step Version Number -> Loader options for Hero Launchpad
  const baseVersionOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string }> = [];
    for (const v of versions) {
      if (v.type === 'snapshot') continue;
      if (!seen.has(v.baseVersion)) {
        seen.add(v.baseVersion);
        opts.push({ value: v.baseVersion, label: v.baseVersion });
      }
    }
    return opts.length > 0 ? opts : [{ value: '1.21.11', label: '1.21.11' }];
  }, [versions]);

  const currentVersionEntry = versions.find((v) => v.id === activeVersion) || versions[0];
  const activeBaseVersion = currentVersionEntry?.baseVersion || activeVersion.split('-')[0] || '1.21.11';

  const loaderOptionsForActiveBase = useMemo(() => {
    const matching = versions.filter((v) => v.baseVersion === activeBaseVersion);
    if (matching.length === 0) {
      return [{ value: activeVersion, label: activeVersion.includes('-') ? activeVersion.split('-')[1] : 'Vanilla' }];
    }
    return matching.map((v) => ({
      value: v.id,
      label: v.loader,
      sublabel: `${v.javaVersion} · ${v.sizeMb} MB`,
    }));
  }, [versions, activeBaseVersion, activeVersion]);

  function handleSelectBaseVersion(baseVer: string) {
    const matching = versions.filter((v) => v.baseVersion === baseVer);
    const preferred = matching.find((v) => v.loader === 'Fabric') || matching[0];
    if (preferred) void handleSelectVersion(preferred.id);
  }

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Initial public data fetch + Electron desktop listeners
  useEffect(() => {
    void (async () => {
      try {
        const [verRes, updRes, srvRes, cfgRes] = await Promise.all([
          fetch('/api/versions'),
          fetch('/api/updates'),
          fetch('/api/servers'),
          fetch('/api/settings/public'),
        ]);
        if (verRes.ok) {
          const d = await verRes.json();
          setVersions(d.versions || []);
        }
        if (updRes.ok) {
          const d = await updRes.json();
          setUpdateInfo(d.launcher || null);
          setAnnouncements(d.announcements || []);
        }
        if (srvRes.ok) {
          const d = await srvRes.json();
          setServers(d.servers || []);
          setLanRooms(d.lanRooms || []);
        }
        if (cfgRes.ok) {
          const d = await cfgRes.json();
          if (d.githubRepo) {
            setGithubRepo((prev) => prev || d.githubRepo);
          }
        }
        try {
          const savedToken = localStorage.getItem('lenzy_session_token');
          if (savedToken && !auth.currentUser) {
            const meRes = await fetch('/api/account/me', {
              headers: { Authorization: `Bearer ${savedToken}` },
            });
            if (meRes.ok) {
              const meData = await meRes.json();
              if (meData.user) {
                setToken(savedToken);
                setUser(meData.user);
                if (meData.user.theme) setTheme(meData.user.theme);
                if (meData.user.language) setLanguage(meData.user.language);
              }
            } else if (meRes.status === 401) {
              localStorage.removeItem('lenzy_session_token');
            }
          }
        } catch {
          // Non-blocking session restore
        }
      } catch {
        // Non-blocking initial load
      }
    })();

    const desktop = window.lenzyDesktop;
    if (!desktop?.isDesktop) return;

    const unsubProg = desktop.onLaunchProgress((prog) => {
      setLaunchProgress(prog.percent);
      setLaunchStepText(prog.detail ? `${prog.stage} · ${prog.detail}` : prog.stage);
    });
    const unsubDeep = desktop.onDeepLinkLaunch((dl) => {
      setLaunching(true);
      setLaunchProgress(15);
      setLaunchStepText(`lenzylauncher:// orqali ${dl.versionId} ishga tushmoqda...`);
    });
    return () => {
      unsubProg();
      unsubDeep();
    };
  }, []);

  // Listen to Firebase Google & Email Auth state across reloads
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && fbUser.email && fbUser.emailVerified) {
        try {
          const idToken = await fbUser.getIdToken();
          try {
            await syncGoogleProfileToFirestore({
              uid: fbUser.uid,
              email: fbUser.email,
              displayName: fbUser.displayName,
            });
          } catch {
            // Firestore profile sync is best-effort
          }
          const res = await fetch('/api/auth/google-sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
          });
          if (res.ok) {
            const data = await res.json();
            setToken(idToken);
            setUser(data.user);
            if (data.user?.theme) setTheme(data.user.theme);
            if (data.user?.language) setLanguage(data.user.language);
          }
        } catch {
          // Ignore sync errors when unauthenticated
        }
      }
    });
    return () => unsub();
  }, []);

  // Real-time WebSocket synchronization (with clean HTTP polling fallback on serverless)
  useEffect(() => {
    let closed = false;
    let openedOnce = false;
    let failCount = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    function startPollingFallback() {
      if (closed || pollTimer) return;
      pollTimer = setInterval(() => {
        if (closed || document.hidden) return;
        void (async () => {
          try {
            const [srvRes, updRes] = await Promise.all([
              fetch('/api/servers'),
              fetch('/api/updates'),
            ]);
            if (srvRes.ok) {
              const d = await srvRes.json();
              if (d.servers) setServers(d.servers);
              if (d.lanRooms) setLanRooms(d.lanRooms);
            }
            if (updRes.ok) {
              const d = await updRes.json();
              if (d.announcements) setAnnouncements(d.announcements);
            }
            if (token) {
              const meRes = await fetch('/api/account/me', {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (meRes.ok) {
                const me = await meRes.json();
                if (me.user) setUser(me.user);
              }
            }
          } catch {
            // Silent background poll retry
          }
        })();
      }, 20000);
    }

    function connect() {
      if (closed) return;
      let ws: WebSocket;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      } catch {
        startPollingFallback();
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        openedOnce = true;
        failCount = 0;
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        setWsConnected(true);
        if (token) {
          ws.send(JSON.stringify({ type: 'auth', payload: { token } }));
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { type: string; payload: unknown };
          if (msg.type === 'init') {
            const p = msg.payload as { servers?: OnlineServerEntry[]; lanRooms?: LanRoomEntry[] };
            if (p.servers) setServers(p.servers);
            if (p.lanRooms) setLanRooms(p.lanRooms);
          } else if (msg.type === 'lan:list') {
            setLanRooms(msg.payload as LanRoomEntry[]);
          } else if (msg.type === 'servers:sync') {
            setServers(msg.payload as OnlineServerEntry[]);
          } else if (msg.type === 'presence:sync' || msg.type === 'friend:update' || msg.type === 'coop:list') {
            setFriendRefreshTick((n) => n + 1);
          } else if (msg.type === 'wallet:updated') {
            const p = msg.payload as { balanceUzs?: number; status?: string; amountUzs?: number };
            if (typeof p.balanceUzs === 'number') {
              setUser((prev) => (prev ? { ...prev, balanceUzs: p.balanceUzs! } : prev));
            }
            setWalletRefreshTick((n) => n + 1);
            if (p.status === 'completed') {
              showToast(`Balans to‘ldirish tasdiqlandi: +${(p.amountUzs || 0).toLocaleString('uz-UZ')} so‘m!`);
            } else if (p.status === 'rejected') {
              showToast('Karta cheki admin tomonidan rad etildi (Muvaffaqiyatsiz).');
            }
          } else if (msg.type === 'friend:invite') {
            const inv = msg.payload as { fromUsername: string; roomName: string };
            showToast(`${inv.fromUsername} sizni "${inv.roomName}" o‘yiniga taklif qildi!`);
          } else if (msg.type === 'announcement:new') {
            const ann = msg.payload as AnnouncementEntry;
            setAnnouncements((prev) => [ann, ...prev]);
            showToast(`Yangi e’lon: ${ann.title}`);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (closed) return;
        if (!openedOnce) {
          failCount += 1;
          if (failCount >= 2) {
            // Serverless hosts (e.g., Vercel) do not keep persistent WS sockets; switch to HTTP polling
            startPollingFallback();
            return;
          }
        }
        reconnectTimer = setTimeout(connect, 2500);
      };
    }

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pollTimer) clearInterval(pollTimer);
      wsRef.current?.close();
    };
  }, [token]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function handleAuthenticated(
    newToken: string,
    newUser: LauncherUser,
    totpQrDataUrl?: string,
    totpSecret?: string,
  ) {
    setToken(newToken);
    setUser(newUser);
    try {
      localStorage.setItem('lenzy_session_token', newToken);
    } catch {
      // Ignore storage limits
    }
    if (newUser.theme) setTheme(newUser.theme);
    if (newUser.language) setLanguage(newUser.language);
    if (totpQrDataUrl && totpSecret) {
      setTotpModal({ qrDataUrl: totpQrDataUrl, secret: totpSecret });
    }
    showToast(`Xush kelibsiz, ${newUser.username}!`);
  }

  async function handleLogout() {
    setToken(null);
    setUser(null);
    setRealLaunchSession(null);
    try {
      localStorage.removeItem('lenzy_session_token');
    } catch {
      // Ignore storage limits
    }
    if (section === 'admin') setSection('home');
    try {
      await signOut(auth);
    } catch {
      // Ignore if non-Firebase session
    }
    showToast('Hisobdan chiqildi.');
  }

  async function handleSelectVersion(versionId: string) {
    if (user && token) {
      setUser({ ...user, selectedVersion: versionId });
      await fetch('/api/account/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ selectedVersion: versionId }),
      });
    } else {
      setGuestVersion(versionId);
    }
  }

  async function handleTogglePackage(item: CatalogItem) {
    if (user && token) {
      const res = await fetch('/api/packages/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ packageId: item.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser({ ...user, installedPackages: data.installedPackages });
      }
    } else {
      setGuestInstalled((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id],
      );
    }
  }

  function triggerProtocolUri(uri: string) {
    try {
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = uri;
      document.body.appendChild(iframe);
      setTimeout(() => {
        iframe.remove();
      }, 1500);
    } catch {
      // Ignore browser protocol restrictions
    }
  }

  async function handleLaunchGame(
    targetAddress?: string,
    targetLabel?: string,
    overrideVersion?: string,
    coopRoom?: CoopRoomEntry,
  ) {
    const launchVer = coopRoom?.mcVersion || overrideVersion || activeVersion;
    if (overrideVersion) {
      await handleSelectVersion(overrideVersion);
    }

    const playerName = user?.username || 'LenzyPlayer';
    const playerRam = user?.ramMb || 4096;

    setSection('home');
    setLaunching(true);
    setLaunchProgress(25);
    setLaunchStepText(`Mojang rasmiy serveridan ${launchVer} fayllari tekshirilmoqda...`);

    try {
      const modsCsv = installedPackages.join(',');
      const res = await fetch(
        `/api/minecraft/resolve?version=${encodeURIComponent(launchVer)}&mods=${encodeURIComponent(modsCsv)}`,
      );
      if (!res.ok) throw new Error('Versiya ma’lumotlarini olishda xatolik.');
      const { spec } = await res.json();

      setLaunchProgress(75);
      setLaunchStepText(`${spec.librariesCount} ta kutubxona va ${spec.mods.length} ta Modrinth fayli tayyorlanmoqda...`);

      const sessionObj: RealLaunchSession = {
        ...spec,
        username: playerName,
        ramMb: playerRam,
        targetLabel: targetLabel ? `${targetLabel}${targetAddress ? ` (${targetAddress})` : ''}` : undefined,
        targetAddress,
        coopRoomCode: coopRoom?.roomCode,
        coopRoomId: coopRoom?.id,
        installedPackageIds: installedPackages,
      };
      if (window.lenzyDesktop?.isDesktop) {
        setLaunchProgress(40);
        setLaunchStepText(`Kompyuter ilovasi ${spec.resolvedMojangVersion} fayllarini yuklamoqda...`);
        const desktopResult = await window.lenzyDesktop.launchMinecraft({
          versionId: launchVer,
          username: playerName,
          ramMb: playerRam,
          serverAddress: targetAddress,
          mods: spec.mods,
        });
        sessionObj.desktopPid = desktopResult.pid;
        sessionObj.desktopMcDir = desktopResult.mcDir;
        setRealLaunchSession({ ...sessionObj });
        setLaunchProgress(100);
        setLaunchStepText(`Haqiqiy Minecraft ${spec.resolvedMojangVersion} (${spec.loader}) ishga tushdi!`);
        showToast(`Haqiqiy Minecraft ${spec.resolvedMojangVersion} ochildi!`);
      } else {
        setRealLaunchSession(sessionObj);
        setLaunchProgress(100);
        setLaunchStepText(`Haqiqiy Minecraft ${spec.resolvedMojangVersion} (${spec.loader}) tayyor!`);

        const isAndroid = /Android/i.test(navigator.userAgent || '');
        if (!isAndroid) {
          const protocolUri = `lenzylauncher://launch?version=${encodeURIComponent(launchVer)}&user=${encodeURIComponent(playerName)}&ram=${playerRam}${targetAddress ? `&server=${encodeURIComponent(targetAddress)}` : ''}`;
          triggerProtocolUri(protocolUri);
        }

        setTimeout(() => {
          launchAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
        showToast(`Minecraft ${spec.resolvedMojangVersion} (${spec.loader}) yuklashga tayyor!`);
      }

      if (wsRef.current?.readyState === WebSocket.OPEN && user) {
        wsRef.current.send(
          JSON.stringify({
            type: 'presence:update',
            payload: { status: 'playing', version: launchVer },
          }),
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Launch tayyorlashda xatolik.');
    } finally {
      setLaunching(false);
    }
  }

  async function handleSaveGithubRepo(rawRepo: string) {
    const clean = rawRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
    setGithubRepo(clean);
    try {
      localStorage.setItem('lenzy_github_repo', clean);
    } catch {
      // ignore storage failure
    }
    if (isAdmin && token) {
      try {
        await fetch('/api/settings/github-repo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ githubRepo: clean }),
        });
      } catch {
        // ignore network failure
      }
    }
    showToast(clean ? `GitHub repo saqlandi: ${clean}` : 'GitHub repo tozalandi.');
  }

  function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && token) {
      setUser({ ...user, theme: next });
      void fetch('/api/account/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ theme: next }),
      });
    }
  }

  function handleChangeLanguage(lang: AppLanguage) {
    setLanguage(lang);
    if (user && token) {
      setUser({ ...user, language: lang });
      void fetch('/api/account/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ language: lang }),
      });
    }
  }

  const navItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'catalog', label: t.nav.catalog, icon: Compass },
    { id: 'versions', label: t.nav.versions, icon: Download },
    { id: 'servers', label: t.nav.servers, icon: Globe },
    { id: 'friends', label: t.nav.friends, icon: Users },
    { id: 'wallet', label: t.nav.wallet, icon: Wallet },
    { id: 'account', label: t.nav.account, icon: User },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: t.nav.admin, icon: Shield });
  }

  const DEFAULT_AVATAR = '/assets/aistudio/image_fe591005.png';
  const avatarSrc = user?.avatarUrl || DEFAULT_AVATAR;

  return (
    <div className="relative min-h-screen flex bg-zinc-100 text-zinc-900 dark:bg-[#070A0E] dark:text-zinc-100 overflow-x-hidden">
      {/* Ambient Frosted Glass Backdrop (respects Rank Theme) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src="/assets/aistudio/image_37ddf0fc.png"
          alt=""
          className="w-full h-full object-cover opacity-[0.14] dark:opacity-[0.24] scale-105 blur-2xl"
        />
        <div
          className={`absolute inset-0 bg-gradient-to-br ${
            theme === 'dark' ? themeCfg.gradientDark : themeCfg.gradientLight
          }`}
        />
      </div>

      {/* Desktop Glass Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-20 border-r glass-panel">
        <div className="px-5 py-4 border-b border-zinc-200/70 dark:border-white/10 flex items-center gap-3">
          <img
            src="/assets/aistudio/image_fe591005.png"
            alt="LenzyLauncher LZ"
            className="w-9 h-9 rounded-xl object-cover border border-emerald-500/40 shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            LenzyLauncher
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Asosiy menyu">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-white/50 dark:hover:bg-white/5 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Account Summary */}
        <div className="p-4 border-t border-zinc-200/70 dark:border-white/10 space-y-3">
          {user ? (
            <button
              type="button"
              onClick={() => setSection('account')}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/50 dark:hover:bg-white/5 text-left transition-colors"
            >
              <img
                src={avatarSrc}
                alt={user.username}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR;
                }}
                className="w-9 h-9 rounded-lg object-cover border border-zinc-200 dark:border-white/15 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold truncate flex items-center gap-1.5">
                  <span className="truncate">{user.username}</span>
                  {user.rank && user.rank !== 'none' && (
                    <span className="text-[10px] uppercase font-bold text-amber-400 shrink-0">
                      {user.rank}
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                  {user.balanceUzs.toLocaleString('uz-UZ')} so‘m
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
            >
              {t.header.login}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] glass-panel border-r flex flex-col p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/image_fe591005.png"
                  alt="LZ"
                  className="w-8 h-8 rounded-lg object-cover"
                />
                <span className="font-display text-lg font-bold">LenzyLauncher</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-zinc-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="space-y-1 flex-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                      section === item.id
                        ? 'bg-emerald-600/15 text-emerald-500 font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setSection('account');
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-3 p-2.5 rounded-xl glass-subtle border text-left"
              >
                <img
                  src={avatarSrc}
                  alt={user.username}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR;
                  }}
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{user.username}</div>
                  <div className="text-[11px] text-emerald-500 font-mono">
                    {user.balanceUzs.toLocaleString('uz-UZ')} so‘m
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b glass-panel flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t.header.openMenu}
              className="lg:hidden p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-white/40 dark:hover:bg-white/10 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
              {t.nav[section]}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
            <button
              type="button"
              onClick={() => setSection('versions')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
            >
              {t.header.version}: <strong className="text-zinc-900 dark:text-zinc-100">{activeVersion}</strong>
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setSection('servers')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
            >
              {t.header.lan}:{' '}
              <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">
                {lanRooms.length} {t.header.worlds}
              </strong>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="w-20 hidden sm:block">
              <GlassSelect
                value={language}
                onChange={(val) => handleChangeLanguage(val as AppLanguage)}
                options={LANG_OPTIONS}
                ariaLabel="Language"
              />
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={t.header.toggleTheme}
              className="p-2 rounded-xl border border-zinc-300/70 dark:border-white/15 glass-subtle text-zinc-600 dark:text-zinc-300 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => handleLaunchGame()}
                disabled={launching}
                className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{launching ? t.header.launching : t.header.play}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {t.header.login}
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto space-y-8">
          {toast && (
            <div className="p-3.5 rounded-xl border border-emerald-500/30 glass-panel text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 shrink-0" />
                <span>{toast}</span>
              </div>
              <button type="button" onClick={() => setToast(null)} className="text-xs font-semibold shrink-0">
                OK
              </button>
            </div>
          )}

          {section === 'home' && (
            <div className="space-y-8">
              {/* Hero Launchpad with Official LenzyLauncher Banner & Sequential 2-Step Version Selector */}
              <section className="relative rounded-2xl overflow-hidden border border-zinc-200/70 dark:border-white/15 bg-zinc-900 min-h-[360px] flex items-end shadow-2xl">
                <img
                  src="/assets/aistudio/image_37ddf0fc.png"
                  alt="LenzyLauncher Banner"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06090d] via-[#06090d]/70 to-black/25" />

                <div className="relative w-full p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-300 font-medium">
                      <span>{t.home.badge}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeVersion}</span>
                    </div>
                    <h2
                      className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight"
                      style={{ textWrap: 'balance' }}
                    >
                      {t.home.heroTitle}
                    </h2>
                    <p className="text-sm text-zinc-200 max-w-xl leading-relaxed">
                      {t.home.heroSubtitle}
                    </p>
                  </div>

                  {/* Sequential 2-Step Selector: 1. Version Number -> 2. Loader */}
                  <div className="w-full lg:w-80 space-y-2.5 shrink-0">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          {t.home.selectVersion}
                        </label>
                        <GlassSelect
                          variant="hero"
                          value={activeBaseVersion}
                          onChange={handleSelectBaseVersion}
                          options={baseVersionOptions}
                          ariaLabel={t.home.selectVersion}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          {t.home.selectLoader}
                        </label>
                        <GlassSelect
                          variant="hero"
                          value={activeVersion}
                          onChange={handleSelectVersion}
                          options={loaderOptionsForActiveBase}
                          ariaLabel={t.home.selectLoader}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={launching}
                      onClick={() => handleLaunchGame()}
                      className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-base font-bold transition-colors shadow-lg disabled:opacity-60 whitespace-nowrap"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      <span>{launching ? t.header.launching : t.header.play}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Launch Progress */}
              {launching && (
                <div className="rounded-2xl border border-emerald-500/30 glass-panel p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-zinc-700 dark:text-zinc-200">{launchStepText}</span>
                    <span className="font-mono tabular-nums text-emerald-500">{launchProgress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-200"
                      style={{ width: `${launchProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Real Mojang/Fabric Launch Control */}
              {realLaunchSession && !launching && (
                <div ref={launchAreaRef}>
                  <RealLaunchCard
                    session={realLaunchSession}
                    githubRepo={githubRepo}
                    onSaveGithubRepo={handleSaveGithubRepo}
                    onRetryProtocolLaunch={() => {
                      const uri = `lenzylauncher://launch?version=${encodeURIComponent(realLaunchSession.requestedVersion)}&user=${encodeURIComponent(realLaunchSession.username)}&ram=${realLaunchSession.ramMb}${realLaunchSession.targetAddress ? `&server=${encodeURIComponent(realLaunchSession.targetAddress)}` : ''}`;
                      triggerProtocolUri(uri);
                      showToast('lenzylauncher:// so‘rovi yuborildi. Agar ochilmasa, PC App (.exe) yoki Windows Skript (.bat) ni bir marta ishga tushiring.');
                    }}
                    onClose={() => setRealLaunchSession(null)}
                  />
                </div>
              )}

              {/* Standalone Desktop App Download + 3D Character Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                <div className="lg:col-span-2 rounded-2xl border glass-panel p-5 sm:p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-emerald-500 text-xs font-semibold">
                      <Laptop className="w-4 h-4" />
                      <span>Desktop App · {activeVersion}</span>
                    </div>
                    <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                      {t.home.downloadAppTitle}
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {t.home.downloadAppDesc}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {githubRepo ? (
                      <a
                        href={`https://github.com/${githubRepo}/releases/latest/download/LenzyLauncher-Setup.exe`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-colors shadow"
                      >
                        <FileDown className="w-4 h-4" />
                        <span>PC Launcher (.exe) Yuklash</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleLaunchGame()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-colors shadow"
                      >
                        <FileDown className="w-4 h-4" />
                        <span>PC Launcher (.exe / .bat) Tayyorlash</span>
                      </button>
                    )}
                    <a
                      href={`/api/download/app?os=win&version=${encodeURIComponent(activeVersion)}&username=${encodeURIComponent(user?.username || 'Player')}&ram=${user?.ramMb || 4096}&mods=${encodeURIComponent(installedPackages.join(','))}`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-white/15 glass-subtle text-xs sm:text-sm font-semibold hover:border-emerald-500 transition-colors"
                    >
                      <FileDown className="w-4 h-4 text-emerald-500" />
                      <span>{t.home.downloadWin}</span>
                    </a>
                    <a
                      href={`/api/download/app?os=unix&version=${encodeURIComponent(activeVersion)}&username=${encodeURIComponent(user?.username || 'Player')}&ram=${user?.ramMb || 4096}&mods=${encodeURIComponent(installedPackages.join(','))}`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-white/15 glass-subtle text-xs sm:text-sm font-semibold hover:border-emerald-500 transition-colors"
                    >
                      <FileDown className="w-4 h-4 text-emerald-500" />
                      <span>{t.home.downloadUnix}</span>
                    </a>
                  </div>
                </div>

                <div className="rounded-2xl border glass-panel p-4">
                  <SkinViewer3D
                    skinId={user?.skinId || 'laby_emerald'}
                    skinModel={user?.skinModel || 'classic'}
                    customSkinDataUrl={user?.customSkinDataUrl}
                    username={user?.username || 'LenzyPlayer'}
                    hasCape={
                      Boolean(user?.ownedItems.includes('cape-emerald')) ||
                      user?.rank === 'legend' ||
                      user?.rank === 'duke'
                    }
                    heightClass="h-52"
                  />
                </div>
              </div>

              {/* 4-Column Quick Overview Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => setSection('catalog')}
                  className="rounded-2xl border glass-panel p-5 text-left hover:border-emerald-500/50 transition-colors"
                >
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.home.installedContent}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {installedPackages.length} {t.home.packagesCount}
                  </div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">
                    {t.home.viewCatalog}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('friends')}
                  className="rounded-2xl border glass-panel p-5 text-left hover:border-emerald-500/50 transition-colors"
                >
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.home.lanAndOnline}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {lanRooms.length} LAN · {servers.length} Server
                  </div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">
                    {t.home.joinNetwork}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('wallet')}
                  className="rounded-2xl border glass-panel p-5 text-left hover:border-emerald-500/50 transition-colors"
                >
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.home.walletBalance}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {(user?.balanceUzs ?? 0).toLocaleString('uz-UZ')} so‘m
                  </div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">
                    {t.home.topupCard}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('account')}
                  className="rounded-2xl border glass-panel p-5 text-left hover:border-emerald-500/50 transition-colors"
                >
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.home.securityStatus}</div>
                  <div className="text-xl font-bold mt-1 flex items-center gap-1.5">
                    {user?.rank && user.rank !== 'none' && <Crown className="w-5 h-5 text-amber-400 shrink-0" />}
                    <span className="truncate">
                      {user?.twoFactorEnabled
                        ? t.home.twoFaOn
                        : user
                          ? t.home.protectedLabel
                          : t.home.guest}
                    </span>
                  </div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">
                    {t.home.skinAndSecurity}
                  </div>
                </button>
              </div>

              {/* Latest Announcements */}
              <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  {t.home.newsTitle}
                </h3>
                <div className="divide-y divide-zinc-200/60 dark:divide-white/10">
                  {announcements.map((ann) => (
                    <div key={ann.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {ann.title}
                        </h4>
                        <span className="text-xs font-mono text-zinc-500">
                          {new Date(ann.createdAt).toLocaleDateString('uz-UZ')}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-600 dark:text-zinc-300">{ann.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'catalog' && (
            <CatalogSection
              installedPackages={installedPackages}
              onToggleInstall={handleTogglePackage}
              selectedVersion={activeVersion}
              language={language}
            />
          )}

          {section === 'versions' && (
            <VersionsSection
              versions={versions}
              updateInfo={updateInfo}
              selectedVersion={activeVersion}
              onSelectVersion={handleSelectVersion}
              onSelectAndPlay={(verId) => void handleLaunchGame(undefined, undefined, verId)}
            />
          )}

          {section === 'servers' && (
            <ServersLanSection
              servers={servers}
              lanRooms={lanRooms}
              user={user}
              token={token}
              wsConnected={wsConnected}
              onRequireAuth={() => setAuthModalOpen(true)}
              onRefreshSync={() => {
                if (wsRef.current?.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({ type: 'servers:refresh' }));
                }
                showToast('Serverlar holati sinxronlandi.');
              }}
              onLaunchServer={(addr, lbl) => handleLaunchGame(addr, lbl)}
            />
          )}

          {section === 'friends' && (
            <FriendsSection
              user={user}
              token={token}
              language={language}
              onRequireAuth={() => setAuthModalOpen(true)}
              refreshTrigger={friendRefreshTick}
              onLaunchCoop={(room) => void handleLaunchGame(undefined, room.worldName, room.mcVersion, room)}
            />
          )}

          {section === 'wallet' && (
            <WalletSection
              user={user}
              token={token}
              language={language}
              refreshTick={walletRefreshTick}
              onRequireAuth={() => setAuthModalOpen(true)}
              onUserUpdated={(u) => setUser(u)}
            />
          )}

          {section === 'account' && (
            <AccountSection
              user={user}
              token={token}
              theme={theme}
              language={language}
              onChangeLanguage={handleChangeLanguage}
              onToggleTheme={handleToggleTheme}
              onRequireAuth={() => setAuthModalOpen(true)}
              onUserUpdated={(u) => setUser(u)}
              onLogout={handleLogout}
            />
          )}

          {section === 'admin' && isAdmin && <AdminSection user={user} token={token} />}
        </main>
      </div>

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* 2FA Setup QR Modal after Email Registration */}
      {totpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border glass-panel p-6 space-y-4 text-center">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              2FA Authenticator sozlandi
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Google Authenticator ilovasiga ushbu QR kodni skanerlang. Keyingi kirishlarda 6 xonali kodni shu ilovadan yoki Gmail xabaridan kiritasiz.
            </p>
            <img
              src={totpModal.qrDataUrl}
              alt="2FA QR kod"
              className="w-40 h-40 mx-auto rounded-lg bg-white p-2"
            />
            <div className="text-xs font-mono break-all bg-zinc-100 dark:bg-[#0B0E11] p-2 rounded">
              {totpModal.secret}
            </div>
            <button
              type="button"
              onClick={() => setTotpModal(null)}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
            >
              Saqladim, davom etish
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
