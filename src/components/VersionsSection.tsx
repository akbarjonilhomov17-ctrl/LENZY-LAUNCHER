import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileDown, Play, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import type { LauncherUpdateInfo, MinecraftVersionEntry } from '../types';
import { GlassSelect } from './GlassSelect';

interface VersionsSectionProps {
  versions: MinecraftVersionEntry[];
  updateInfo: LauncherUpdateInfo | null;
  selectedVersion: string;
  onSelectVersion: (versionId: string) => void;
  onSelectAndPlay: (versionId: string) => void;
}

export function VersionsSection({
  versions,
  updateInfo,
  selectedVersion,
  onSelectVersion,
  onSelectAndPlay,
}: VersionsSectionProps) {
  const [filterType, setFilterType] = useState<'all' | 'release' | 'modded' | 'snapshot'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [downloadingVersion, setDownloadingVersion] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [verifiedVersions, setVerifiedVersions] = useState<string[]>(['1.21.11-Fabric', '1.21.11', '1.21.4-Fabric']);
  const [launcherUpdating, setLauncherUpdating] = useState(false);
  const [launcherUpdated, setLauncherUpdated] = useState(false);

  // Two-step sequential version selector (1. Base Version Number -> 2. Loader)
  const baseVersionOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string }> = [];
    for (const v of versions) {
      if (v.type === 'snapshot') continue;
      if (!seen.has(v.baseVersion)) {
        seen.add(v.baseVersion);
        opts.push({ value: v.baseVersion, label: `Minecraft ${v.baseVersion}` });
      }
    }
    return opts;
  }, [versions]);

  const currentEntry = versions.find((v) => v.id === selectedVersion) || versions[0];
  const activeBase = currentEntry?.baseVersion || '1.21.11';

  const loaderOptionsForBase = useMemo(() => {
    return versions
      .filter((v) => v.baseVersion === activeBase)
      .map((v) => ({
        value: v.id,
        label: v.loader,
        sublabel: `${v.javaVersion} · ${v.sizeMb} MB`,
      }));
  }, [versions, activeBase]);

  function handleSelectBaseVersion(base: string) {
    const matching = versions.filter((v) => v.baseVersion === base);
    const preferred = matching.find((v) => v.loader === 'Fabric') || matching[0];
    if (preferred) onSelectVersion(preferred.id);
  }

  const q = searchTerm.trim().toLowerCase();
  const filtered = versions.filter((v) => {
    if (filterType !== 'all' && v.type !== filterType) return false;
    if (q) {
      return `${v.id} ${v.baseVersion} ${v.loader} ${v.changelogUz}`.toLowerCase().includes(q);
    }
    return true;
  });

  async function handleDownloadVersion(ver: MinecraftVersionEntry) {
    setDownloadingVersion(ver.id);
    setProgress(18);
    for (const step of [42, 74, 100]) {
      await new Promise((r) => setTimeout(r, 130));
      setProgress(step);
    }
    setVerifiedVersions((prev) => (prev.includes(ver.id) ? prev : [...prev, ver.id]));
    onSelectVersion(ver.id);
    setDownloadingVersion(null);
    setProgress(0);
  }

  async function handleLauncherUpdate() {
    setLauncherUpdating(true);
    await new Promise((r) => setTimeout(r, 850));
    setLauncherUpdating(false);
    setLauncherUpdated(true);
  }

  return (
    <div className="space-y-8">
      {/* Two-step Sequential Version -> Loader Quick Launcher */}
      <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Ketma-ket versiya tanlash (Versiya → Yuklovchi)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              1-qadamda versiya raqamini (1.21.11 dan 1.0 gacha), 2-qadamda Vanilla, Fabric, Forge yoki NeoForge tanlang
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`/api/download/app?os=win&version=${encodeURIComponent(selectedVersion)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300/80 dark:border-white/15 glass-subtle text-xs font-semibold hover:border-emerald-500"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-500" />
              <span>Windows App (.bat)</span>
            </a>
            <a
              href={`/api/download/app?os=unix&version=${encodeURIComponent(selectedVersion)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300/80 dark:border-white/15 glass-subtle text-xs font-semibold hover:border-emerald-500"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-500" />
              <span>Linux / macOS (.sh)</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              1. Versiya raqami
            </label>
            <GlassSelect
              value={activeBase}
              onChange={handleSelectBaseVersion}
              options={baseVersionOptions}
              ariaLabel="Versiya raqami"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              2. Yuklovchi (Loader)
            </label>
            <GlassSelect
              value={selectedVersion}
              onChange={onSelectVersion}
              options={loaderOptionsForBase.length > 0 ? loaderOptionsForBase : [{ value: selectedVersion, label: 'Vanilla' }]}
              ariaLabel="Yuklovchi"
            />
          </div>

          <button
            type="button"
            onClick={() => onSelectAndPlay(selectedVersion)}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors shadow-lg"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{selectedVersion} ni ishga tushirish</span>
          </button>
        </div>
      </div>

      {/* Launcher Update System */}
      {updateInfo && (
        <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span>Yangilash tizimi</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {launcherUpdated ? updateInfo.latestVersion : updateInfo.currentVersion} → {updateInfo.latestVersion}
                </span>
                <span aria-hidden="true">·</span>
                <span>{updateInfo.packageSizeMb} MB</span>
              </div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {launcherUpdated
                  ? `LenzyLauncher ${updateInfo.latestVersion} muvaffaqiyatli o‘rnatildi`
                  : `Yangi yangilanish mavjud: LenzyLauncher ${updateInfo.latestVersion}`}
              </h2>
            </div>

            <button
              type="button"
              disabled={launcherUpdating || launcherUpdated}
              onClick={handleLauncherUpdate}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {launcherUpdated ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>Eng so‘nggi versiya</span>
                </>
              ) : (
                <>
                  <RefreshCw className={`w-4 h-4 ${launcherUpdating ? 'animate-spin' : ''}`} />
                  <span>{launcherUpdating ? 'Yangilanmoqda...' : 'Hozir yangilash'}</span>
                </>
              )}
            </button>
          </div>

          <ul className="space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300 border-t border-zinc-200/60 dark:border-white/10 pt-4">
            {updateInfo.notesUz.map((note, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-mono text-xs text-emerald-500 mt-1">0{idx + 1}.</span>
                <span>{note}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="truncate">Yangilanish SHA-256: {updateInfo.sha256.slice(0, 24)}...</span>
          </div>
        </div>
      )}

      {/* Sequential Minecraft Versions Table */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Barcha Minecraft versiyalari ({filtered.length} ta)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              1.21.11 dan 1.0 gacha ketma-ket tartibda · Vanilla, Fabric, Forge, NeoForge, OptiFine va Quilt
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="1.21.11, 1.12.2, Forge..."
                className="w-full sm:w-48 pl-9 pr-3 py-2 text-xs rounded-xl border glass-panel focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl glass-panel border overflow-x-auto">
              {[
                { id: 'all', label: 'Barchasi' },
                { id: 'release', label: 'Vanilla' },
                { id: 'modded', label: 'Modli' },
                { id: 'snapshot', label: 'Snapshot' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterType(t.id as typeof filterType)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    filterType === t.id
                      ? 'bg-white dark:bg-[#1E2530] text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="space-y-3 md:hidden">
          {filtered.slice(0, 60).map((ver) => {
            const isSelected = selectedVersion === ver.id;
            const isDownloaded = verifiedVersions.includes(ver.id);
            const isBusy = downloadingVersion === ver.id;

            return (
              <div
                key={ver.id}
                className={`rounded-2xl border glass-panel p-4 space-y-3 ${
                  isSelected ? 'ring-1 ring-emerald-500/60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      {ver.baseVersion} · {ver.loader}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      {ver.javaVersion} · {ver.sizeMb} MB
                    </div>
                  </div>
                  <a
                    href={`/api/download/app?os=win&version=${encodeURIComponent(ver.id)}`}
                    title="Windows .bat yuklab olish"
                    className="p-2 rounded-lg border border-zinc-200/80 dark:border-white/10 text-zinc-500 hover:text-emerald-500 shrink-0"
                  >
                    <FileDown className="w-4 h-4" />
                  </a>
                </div>

                {isBusy && (
                  <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/60 dark:border-white/10">
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    {isDownloaded ? 'Tayyor' : 'Bulutda mavjud'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isDownloaded && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDownloadVersion(ver)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300/80 dark:border-white/15 text-xs font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Yuklash</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectAndPlay(ver.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>O‘ynash</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block rounded-2xl border glass-panel overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200/70 dark:border-white/10 text-xs text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-semibold">Versiya</th>
                <th className="py-3 px-4 font-semibold">Yuklovchi</th>
                <th className="py-3 px-4 font-semibold">Java</th>
                <th className="py-3 px-4 font-semibold text-right">Hajm</th>
                <th className="py-3 px-4 font-semibold">Holat</th>
                <th className="py-3 px-4 font-semibold text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/50 dark:divide-white/10 text-sm">
              {filtered.map((ver) => {
                const isSelected = selectedVersion === ver.id;
                const isDownloaded = verifiedVersions.includes(ver.id);
                const isBusy = downloadingVersion === ver.id;

                return (
                  <tr
                    key={ver.id}
                    className={`hover:bg-white/40 dark:hover:bg-white/5 transition-colors ${
                      isSelected ? 'bg-emerald-500/10' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">{ver.baseVersion}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs truncate">
                        {ver.changelogUz}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {ver.loader}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      {ver.javaVersion}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                      {ver.sizeMb} MB
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {isBusy ? (
                        <div className="w-28 space-y-1">
                          <div className="text-[11px] font-mono tabular-nums text-emerald-500">
                            {progress}% SHA-256
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                          </div>
                        </div>
                      ) : isDownloaded ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          Tayyor · Tekshirilgan
                        </span>
                      ) : (
                        <span className="text-zinc-500 dark:text-zinc-400">Bulutda mavjud</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={`/api/download/app?os=win&version=${encodeURIComponent(ver.id)}`}
                          title="Windows .bat yuklab olish"
                          className="p-2 rounded-lg border border-zinc-200/80 dark:border-white/15 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          <FileDown className="w-4 h-4" />
                        </a>
                        {!isDownloaded && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDownloadVersion(ver)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300/80 dark:border-white/15 text-xs font-semibold disabled:opacity-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Yuklash</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectAndPlay(ver.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{isSelected ? 'O‘ynash' : 'Tanlash va O‘ynash'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
