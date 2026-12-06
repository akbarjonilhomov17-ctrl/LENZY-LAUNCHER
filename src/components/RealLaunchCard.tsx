import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileDown,
  FolderOpen,
  Gamepad2,
  Github,
  HardDrive,
  Laptop,
  Play,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';

export interface ResolvedModItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  filename: string;
  url: string;
  sizeBytes: number;
  targetFolder: 'mods' | 'resourcepacks' | 'shaderpacks' | 'datapacks';
}

export interface RealLaunchSession {
  requestedVersion: string;
  baseVersion: string;
  resolvedMojangVersion: string;
  loader: string;
  javaMajor: number;
  javaLabel: string;
  mainClass: string;
  clientJarUrl: string;
  clientJarSha1: string;
  clientJarSizeMb: number;
  librariesCount: number;
  fabricLoaderVersion?: string;
  mods: ResolvedModItem[];
  username: string;
  ramMb: number;
  targetLabel?: string;
  targetAddress?: string;
  coopRoomCode?: string;
  coopRoomId?: string;
  installedPackageIds: string[];
  desktopPid?: number;
  desktopMcDir?: string;
}

interface RealLaunchCardProps {
  session: RealLaunchSession;
  githubRepo: string;
  onSaveGithubRepo: (repo: string) => void;
  onRetryProtocolLaunch: () => void;
  onClose: () => void;
}

export function RealLaunchCard({
  session,
  githubRepo,
  onSaveGithubRepo,
  onRetryProtocolLaunch,
  onClose,
}: RealLaunchCardProps) {
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const isDesktop = Boolean(window.lenzyDesktop?.isDesktop);
  const [repoInput, setRepoInput] = useState(githubRepo);

  const cleanRepo = githubRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const setupExeUrl = cleanRepo
    ? `https://github.com/${cleanRepo}/releases/latest/download/LenzyLauncher-Setup.exe`
    : '';
  const portableExeUrl = cleanRepo
    ? `https://github.com/${cleanRepo}/releases/latest/download/LenzyLauncher-Portable.exe`
    : '';
  const coreExeUrl = cleanRepo
    ? `https://github.com/${cleanRepo}/releases/latest/download/LenzyMcCore.exe`
    : '';

  const modsParam = encodeURIComponent(session.installedPackageIds.join(','));
  const winDownloadUrl = `/api/download/app?os=win&version=${encodeURIComponent(session.requestedVersion)}&username=${encodeURIComponent(session.username)}&ram=${session.ramMb}&mods=${modsParam}${session.targetAddress ? `&server=${encodeURIComponent(session.targetAddress)}` : ''}`;
  const pyDownloadUrl = `/api/download/app?os=py&version=${encodeURIComponent(session.requestedVersion)}&username=${encodeURIComponent(session.username)}&ram=${session.ramMb}&mods=${modsParam}${session.targetAddress ? `&server=${encodeURIComponent(session.targetAddress)}` : ''}`;
  const unixDownloadUrl = `/api/download/app?os=unix&version=${encodeURIComponent(session.requestedVersion)}&username=${encodeURIComponent(session.username)}&ram=${session.ramMb}&mods=${modsParam}${session.targetAddress ? `&server=${encodeURIComponent(session.targetAddress)}` : ''}`;
  const androidBundleUrl = `/api/download/android-bundle?version=${encodeURIComponent(session.requestedVersion)}&mods=${modsParam}`;

  return (
    <div className="rounded-2xl border border-emerald-500/40 glass-panel p-5 sm:p-6 space-y-5 shadow-2xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200/70 dark:border-white/10 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-500 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {session.desktopPid
                ? `Haqiqiy Minecraft ${session.resolvedMojangVersion} (${session.loader}) ishga tushdi (PID ${session.desktopPid})`
                : `Haqiqiy Minecraft ${session.resolvedMojangVersion} (${session.loader}) yuklashga tayyor`}
            </span>
            {session.fabricLoaderVersion && (
              <span className="font-mono text-zinc-400">
                · Fabric {session.fabricLoaderVersion}
              </span>
            )}
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 truncate">
            {session.targetLabel
              ? `${session.resolvedMojangVersion} — ${session.targetLabel}`
              : `Minecraft ${session.resolvedMojangVersion} (${session.loader})`}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            O‘yinchi: <strong>{session.username}</strong> · {session.ramMb} MB RAM · {session.javaLabel}
            {session.coopRoomCode ? ` · Co-op: ${session.coopRoomCode}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Yopish"
          className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Real Mojang & Fabric Spec Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-xl border glass-subtle space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <HardDrive className="w-3.5 h-3.5 text-emerald-500" />
            <span>Mojang client.jar</span>
          </div>
          <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
            {session.clientJarSizeMb} MB
          </div>
        </div>

        <div className="p-3 rounded-xl border glass-subtle space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Cpu className="w-3.5 h-3.5 text-emerald-500" />
            <span>Kutubxonalar</span>
          </div>
          <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
            {session.librariesCount} ta JAR
          </div>
        </div>

        <div className="p-3 rounded-xl border glass-subtle space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Terminal className="w-3.5 h-3.5 text-emerald-500" />
            <span>Main Class</span>
          </div>
          <div className="font-mono text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {session.mainClass.split('.').slice(-2).join('.')}
          </div>
        </div>

        <div className="p-3 rounded-xl border glass-subtle space-y-1">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>SHA-1 Tekshiruv</span>
          </div>
          <div className="font-mono text-[11px] font-semibold text-emerald-500 truncate">
            {session.clientJarSha1 ? `${session.clientJarSha1.slice(0, 12)}...` : 'Mojang Official'}
          </div>
        </div>
      </div>

      {/* Desktop App Action Area */}
      {isDesktop ? (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 dark:text-zinc-300">
            Haqiqiy Minecraft kompyuteringizda ishga tushirildi ({session.desktopMcDir || '%APPDATA%\\.lenzymc'}).
          </div>
          <button
            type="button"
            onClick={() => void window.lenzyDesktop?.openMcDir()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-500/40 text-emerald-500 text-xs font-semibold hover:bg-emerald-500/10"
          >
            <FolderOpen className="w-4 h-4" />
            <span>.lenzymc papkasini ochish</span>
          </button>
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
            {isAndroid ? <Smartphone className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
            <span>
              {isAndroid
                ? 'Android qurilmada haqiqiy Minecraft / PojavLauncher ga kirish'
                : 'PC Launcher (.exe) va tezkor Windows yuklovchi'}
            </span>
          </div>

          {!isAndroid ? (
            <>
              {/* GitHub Releases PC .exe Builder & Direct Download */}
              <div className="p-4 rounded-xl border border-white/10 bg-black/25 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Github className="w-4 h-4 text-emerald-400" />
                    <span>GitHub orqali PC dastur (.exe) yuklab olish</span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-400">
                    LenzyLauncher-Setup.exe
                  </span>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">
                  Saytni GitHub’ga yuklaganingizda (<strong>Actions → Build LenzyLauncher PC (.exe)</strong>) avtomatik tarzda tayyor{' '}
                  <code className="font-mono text-emerald-300">LenzyLauncher-Setup.exe</code> va{' '}
                  <code className="font-mono text-emerald-300">LenzyLauncher-Portable.exe</code> yaratiladi. GitHub repo nomingizni kiriting:
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="username/lenzylauncher"
                    className="flex-1 px-3 py-2 rounded-lg border border-white/15 bg-black/40 text-xs font-mono text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => onSaveGithubRepo(repoInput)}
                    className="px-4 py-2 rounded-lg bg-zinc-100 text-zinc-900 hover:bg-white text-xs font-bold whitespace-nowrap"
                  >
                    Repo saqlash
                  </button>
                </div>

                {cleanRepo && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={setupExeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-colors shadow-lg"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>PC Launcher Yuklash (.exe Setup)</span>
                    </a>
                    <a
                      href={portableExeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>Portable (.exe)</span>
                    </a>
                    <a
                      href={coreExeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/40 text-sky-300 hover:bg-sky-500/10 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <Terminal className="w-4 h-4" />
                      <span>LenzyMcCore.exe</span>
                    </a>
                    <a
                      href={`https://github.com/${cleanRepo}/actions`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-zinc-300 hover:text-white underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>GitHub Actions / Releases</span>
                    </a>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={winDownloadUrl}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs sm:text-sm font-semibold transition-colors border border-white/10"
                >
                  <FileDown className="w-4 h-4 text-emerald-400" />
                  <span>Tezkor Windows Skript (.bat)</span>
                </a>
                <a
                  href={pyDownloadUrl}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/40 text-sky-600 dark:text-sky-400 text-xs sm:text-sm font-semibold hover:bg-sky-500/10 transition-colors"
                >
                  <Terminal className="w-4 h-4" />
                  <span>Python Launcher (.py)</span>
                </a>
                <a
                  href={unixDownloadUrl}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-white/15 glass-subtle text-xs sm:text-sm font-semibold hover:border-emerald-500 transition-colors"
                >
                  <FileDown className="w-4 h-4 text-emerald-500" />
                  <span>Linux / macOS (.sh)</span>
                </a>
                <button
                  type="button"
                  onClick={onRetryProtocolLaunch}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-semibold hover:bg-emerald-500/10 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>O‘rnatilgan Launcherni ochish (lenzylauncher://)</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="intent://#Intent;package=net.kdt.pojavlaunch;end"
                target="_top"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-colors shadow"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>PojavLauncher (Java Edition) ni ochish</span>
              </a>
              <a
                href="intent://#Intent;scheme=minecraft;package=com.mojang.minecraftpe;end"
                target="_top"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-bold transition-colors shadow"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Minecraft ilovasini ochish</span>
              </a>
              <a
                href={androidBundleUrl}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-white/15 glass-subtle text-xs font-semibold hover:border-emerald-500 transition-colors"
              >
                <FileDown className="w-4 h-4 text-emerald-500" />
                <span>Pojav Profili (.json)</span>
              </a>
            </div>
          )}

          {session.clientJarUrl && (
            <div>
              <a
                href={session.clientJarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300/70 dark:border-white/10 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-emerald-500"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Original Mojang client.jar</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Direct Modrinth .jar downloads */}
      {session.mods.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Avtomatik yuklanadigan Modrinth fayllar ({session.mods.length} ta):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {session.mods.map((m) => (
              <a
                key={m.id}
                href={m.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border glass-subtle hover:border-emerald-500/50 transition-colors text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{m.title}</div>
                  <div className="text-[11px] font-mono text-zinc-500 truncate">
                    /{m.targetFolder}/{m.filename}
                  </div>
                </div>
                <FileDown className="w-4 h-4 text-emerald-500 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
