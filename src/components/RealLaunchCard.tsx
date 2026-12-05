import React from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileDown,
  Gamepad2,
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
}

interface RealLaunchCardProps {
  session: RealLaunchSession;
  onRetryProtocolLaunch: () => void;
  onClose: () => void;
}

export function RealLaunchCard({
  session,
  onRetryProtocolLaunch,
  onClose,
}: RealLaunchCardProps) {
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const modsParam = encodeURIComponent(session.installedPackageIds.join(','));
  const winDownloadUrl = `/api/download/app?os=win&version=${encodeURIComponent(session.requestedVersion)}&username=${encodeURIComponent(session.username)}&ram=${session.ramMb}&mods=${modsParam}${session.targetAddress ? `&server=${encodeURIComponent(session.targetAddress)}` : ''}`;
  const unixDownloadUrl = `/api/download/app?os=unix&version=${encodeURIComponent(session.requestedVersion)}&username=${encodeURIComponent(session.username)}&ram=${session.ramMb}&mods=${modsParam}${session.targetAddress ? `&server=${encodeURIComponent(session.targetAddress)}` : ''}`;
  const androidBundleUrl = `/api/download/android-bundle?version=${encodeURIComponent(session.requestedVersion)}&mods=${modsParam}`;

  return (
    <div className="rounded-2xl border border-emerald-500/40 glass-panel p-5 sm:p-6 space-y-5 shadow-2xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200/70 dark:border-white/10 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-500 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Haqiqiy Minecraft {session.resolvedMojangVersion} ({session.loader}) yuklashga tayyor</span>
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

      {/* Real Native App Launcher Controls */}
      <div className="p-4 sm:p-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
          {isAndroid ? <Smartphone className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
          <span>
            {isAndroid
              ? 'Android qurilmada haqiqiy Minecraft / PojavLauncher ga kirish'
              : 'Kompyuterda haqiqiy Minecraftni yuklash va ochish'}
          </span>
        </div>

        {!isAndroid ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-zinc-600 dark:text-zinc-300">
            <div className="p-3 rounded-xl border border-white/10 bg-black/20 space-y-1">
              <div className="font-bold text-emerald-400">1-qadam: Dasturni yuklang</div>
              <p>Pastdagi <strong>Windows App (.bat)</strong> tugmasini bosib yuklab oling va faylni oching.</p>
            </div>
            <div className="p-3 rounded-xl border border-white/10 bg-black/20 space-y-1">
              <div className="font-bold text-emerald-400">2-qadam: Avtomatik yuklash</div>
              <p>Java 21, Mojang {session.resolvedMojangVersion}, Fabric va barcha modlaringiz avtomatik yuklanadi.</p>
            </div>
            <div className="p-3 rounded-xl border border-white/10 bg-black/20 space-y-1">
              <div className="font-bold text-emerald-400">3-qadam: Haqiqiy o‘yin</div>
              <p>Minecraft oynasi ochiladi va Desktopga yorliq + <code className="font-mono">lenzylauncher://</code> ulanadi.</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            Android telefonda Java Edition versiyalarini o‘ynash uchun <strong>PojavLauncher</strong> ilovasi kerak.
            Minecraft ilovasi yoki PojavLauncher o‘rnatilgan bo‘lsa quyidagi tugma orqali to‘g‘ridan-to‘g‘ri kiring:
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {isAndroid ? (
            <>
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
            </>
          ) : (
            <>
              <a
                href={winDownloadUrl}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-colors shadow-lg"
              >
                <FileDown className="w-4 h-4" />
                <span>Windows App Yuklash (.bat)</span>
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
            </>
          )}

          {session.clientJarUrl && (
            <a
              href={session.clientJarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300/70 dark:border-white/10 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-emerald-500"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Original client.jar</span>
            </a>
          )}
        </div>
      </div>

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
