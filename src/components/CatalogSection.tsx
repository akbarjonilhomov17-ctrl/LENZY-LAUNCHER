import React, { useEffect, useState } from 'react';
import { Check, Download, ExternalLink, FileDown, Info, Search, ShieldCheck, X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n';
import type { AppLanguage, CatalogCategory, CatalogItem, CatalogProjectDetails } from '../types';
import { GlassSelect } from './GlassSelect';

interface CatalogSectionProps {
  installedPackages: string[];
  onToggleInstall: (item: CatalogItem) => void;
  selectedVersion: string;
  language: AppLanguage;
}

const SPOTLIGHTS: Array<{
  slug: string;
  title: string;
  subtitle: string;
  image: string;
  category: CatalogCategory;
}> = [
  {
    slug: 'sodium',
    title: 'Sodium',
    subtitle: 'Mod · FPS & Render Engine',
    image: '/src/assets/images/banner_modpack_rpg_1796451746366.jpg',
    category: 'mod',
  },
  {
    slug: 'complementary-reimagined',
    title: 'Complementary Reimagined',
    subtitle: 'Shedr · Iris & OptiFine',
    image: '/src/assets/images/banner_shader_realism_1796451746757.jpg',
    category: 'shader',
  },
  {
    slug: 'fabulously-optimized',
    title: 'Fabulously Optimized',
    subtitle: 'Mod papka · 1.21.x Fabric',
    image: '/src/assets/images/banner_map_citadel_1796451747640.jpg',
    category: 'modpack',
  },
];

const VERSION_FILTER_OPTIONS = [
  { value: '', label: 'Barcha versiyalar' },
  { value: '1.21.11', label: '1.21.11' },
  { value: '1.21.8', label: '1.21.8' },
  { value: '1.21.4', label: '1.21.4' },
  { value: '1.21.1', label: '1.21.1' },
  { value: '1.20.4', label: '1.20.4' },
  { value: '1.20.1', label: '1.20.1' },
  { value: '1.19.4', label: '1.19.4' },
  { value: '1.16.5', label: '1.16.5' },
  { value: '1.12.2', label: '1.12.2' },
  { value: '1.8.9', label: '1.8.9' },
];

const LOADER_FILTER_OPTIONS = [
  { value: '', label: 'Barcha loaderlar' },
  { value: 'Fabric', label: 'Fabric' },
  { value: 'Forge', label: 'Forge' },
  { value: 'NeoForge', label: 'NeoForge' },
  { value: 'OptiFine', label: 'OptiFine' },
  { value: 'Iris', label: 'Iris' },
  { value: 'Vanilla', label: 'Vanilla' },
];

export function CatalogSection({
  installedPackages,
  onToggleInstall,
  selectedVersion,
  language,
}: CatalogSectionProps) {
  const t = TRANSLATIONS[language].catalog;
  const [category, setCategory] = useState<CatalogCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [mcVersion, setMcVersion] = useState('');
  const [loader, setLoader] = useState('');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [fileDownloadingSlug, setFileDownloadingSlug] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  // Detail modal state
  const [detailItem, setDetailItem] = useState<CatalogItem | null>(null);
  const [details, setDetails] = useState<CatalogProjectDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const categoryTabs: { id: CatalogCategory | 'all'; label: string }[] = [
    { id: 'all', label: t.all },
    { id: 'mod', label: t.mod },
    { id: 'modpack', label: t.modpack },
    { id: 'resourcepack', label: t.resourcepack },
    { id: 'shader', label: t.shader },
    { id: 'map', label: t.map },
  ];

  const categoryLabels: Record<CatalogCategory, string> = {
    mod: t.mod,
    modpack: t.modpack,
    resourcepack: t.resourcepack,
    shader: t.shader,
    map: t.map,
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (category !== 'all') params.set('category', category);
    if (query.trim()) params.set('query', query.trim());
    if (mcVersion) params.set('mcVersion', mcVersion);
    if (loader) params.set('loader', loader);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/catalog?${params.toString()}`);
        const data = await res.json();
        if (active && Array.isArray(data.items)) {
          setItems(data.items);
        }
      } catch {
        // ignore transient errors
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [category, query, mcVersion, loader]);

  async function openProjectDetails(item: CatalogItem) {
    setDetailItem(item);
    setDetails(null);
    setDetailsLoading(true);
    try {
      const res = await fetch(`/api/catalog/project/${encodeURIComponent(item.slug)}`);
      const data = await res.json();
      if (res.ok && data.details) {
        setDetails(data.details);
      }
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleInstallClick(item: CatalogItem) {
    setDownloadingId(item.id);
    await new Promise((r) => setTimeout(r, 280));
    onToggleInstall(item);
    setDownloadingId(null);
  }

  async function handleDirectDownload(item: CatalogItem) {
    setFileDownloadingSlug(item.slug);
    setDownloadNotice(null);
    try {
      const targetMc = mcVersion || selectedVersion.split('-')[0];
      const targetLoader = loader || (selectedVersion.includes('-') ? selectedVersion.split('-')[1] : '');
      const params = new URLSearchParams({ slug: item.slug });
      if (targetMc) params.set('mcVersion', targetMc);
      if (targetLoader) params.set('loader', targetLoader);

      const res = await fetch(`/api/catalog/download?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        setDownloadNotice(data.error || 'Yuklab olish fayli topilmadi.');
        return;
      }

      const a = document.createElement('a');
      a.href = data.url;
      a.download = data.filename || `${item.slug}.jar`;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();

      setDownloadNotice(
        `Original fayl yuklanmoqda: ${data.filename} (v${data.versionNumber || 'latest'})`,
      );
    } catch {
      setDownloadNotice('Modrinth CDN bilan bog‘lanishda xatolik.');
    } finally {
      setFileDownloadingSlug(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Original Modrinth Spotlights (no Lenzy Zumrad) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SPOTLIGHTS.map((spot) => (
          <button
            key={spot.slug}
            type="button"
            onClick={() => setCategory(spot.category)}
            className="group relative h-40 rounded-2xl overflow-hidden border border-zinc-200/70 dark:border-white/10 text-left bg-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <img
              src={spot.image}
              alt={spot.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
            <div className="relative h-full p-4 flex flex-col justify-end">
              <span className="text-xs text-zinc-300">{spot.subtitle}</span>
              <h3 className="text-base font-bold text-white mt-0.5">{spot.title}</h3>
            </div>
          </button>
        ))}
      </div>

      {/* Filter Toolbar with Custom Frosted GlassSelect */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl glass-panel border">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                category === tab.id
                  ? 'bg-white dark:bg-[#1E2530] text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-60 min-w-[200px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border glass-panel focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <GlassSelect
            value={mcVersion}
            onChange={setMcVersion}
            options={VERSION_FILTER_OPTIONS.map((o, i) => (i === 0 ? { ...o, label: t.allVersions } : o))}
            ariaLabel="Minecraft versiyasi"
            className="w-44"
          />

          <GlassSelect
            value={loader}
            onChange={setLoader}
            options={LOADER_FILTER_OPTIONS.map((o, i) => (i === 0 ? { ...o, label: t.allLoaders } : o))}
            ariaLabel="Yuklovchi"
            className="w-44"
          />
        </div>
      </div>

      {downloadNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3">
          <span>{downloadNotice}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            className="text-xs font-semibold shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 rounded-2xl border glass-panel p-5 opacity-70" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border glass-panel p-10 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Tanlangan filtrlar bo‘yicha natija topilmadi.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setQuery('');
              setMcVersion('');
              setLoader('');
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
          >
            Filtrlarni tozalash
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((item) => {
            const isInstalled = installedPackages.includes(item.id);
            const isWorking = downloadingId === item.id;
            const isDownloadingFile = fileDownloadingSlug === item.slug;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border glass-panel p-5 gap-4 transition-colors hover:border-emerald-500/40"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => openProjectDetails(item)}
                      className="flex items-start gap-3 min-w-0 text-left group"
                    >
                      {item.iconUrl && (
                        <img
                          src={item.iconUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-10 h-10 rounded-xl object-cover border border-zinc-200/70 dark:border-white/10 shrink-0 bg-zinc-900"
                        />
                      )}
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-500 transition-colors leading-snug truncate">
                          {item.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          <span>{categoryLabels[item.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.author}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{item.sizeMb} MB</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openProjectDetails(item)}
                      title={t.details}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-500 hover:bg-zinc-100/70 dark:hover:bg-white/10 transition-colors shrink-0"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-sm text-zinc-600 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                    {item.summaryUz}
                  </p>
                </div>

                <div className="space-y-3 pt-2 border-t border-zinc-200/60 dark:border-white/10">
                  <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="truncate">
                      {item.loaders.slice(0, 2).join(' / ')} · {item.mcVersions.slice(0, 2).join(', ')}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {(item.downloads / 1000).toFixed(0)}k {t.downloads}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openProjectDetails(item)}
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 hover:text-emerald-500 dark:text-zinc-400"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t.details} · {item.sha256.slice(0, 6)}</span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isDownloadingFile}
                        onClick={() => handleDirectDownload(item)}
                        title={t.downloadFile}
                        className="p-1.5 rounded-lg border border-zinc-300/80 dark:border-white/15 glass-subtle text-zinc-600 dark:text-zinc-300 hover:text-emerald-500 transition-colors disabled:opacity-50"
                      >
                        <FileDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => handleInstallClick(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isInstalled
                            ? 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-100 hover:bg-red-500/15 hover:text-red-500'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {isWorking ? (
                          <span>...</span>
                        ) : isInstalled ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.installed}</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            <span>{t.install}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Mod / Pack / Shader / Map Description Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border glass-panel shadow-2xl overflow-hidden my-auto">
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-zinc-200/70 dark:border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                {(details?.iconUrl || detailItem.iconUrl) && (
                  <img
                    src={details?.iconUrl || detailItem.iconUrl}
                    alt={detailItem.title}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-white/15 bg-zinc-900 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {details?.title || detailItem.title}
                  </h3>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {categoryLabels[detailItem.category]} · {details?.author || detailItem.author} · {detailItem.sizeMb} MB
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
              {detailsLoading ? (
                <div className="py-8 text-center text-sm text-zinc-500">Modrinth ma’lumotlari yuklanmoqda...</div>
              ) : (
                <>
                  {details?.gallery && details.gallery.length > 0 && (
                    <div className="grid grid-cols-2 gap-3">
                      {details.gallery.slice(0, 2).map((imgUrl, idx) => (
                        <img
                          key={idx}
                          src={imgUrl}
                          alt={`${detailItem.title} screenshot`}
                          referrerPolicy="no-referrer"
                          className="w-full h-36 object-cover rounded-xl border border-white/10"
                        />
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Tavsif (Description)</h4>
                    <p className="text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                      {details?.descriptionText || detailItem.summaryUz}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl glass-subtle border">
                      <div className="text-zinc-500">Loaderlar</div>
                      <div className="font-semibold mt-0.5 truncate">
                        {(details?.loaders || detailItem.loaders).join(', ')}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl glass-subtle border">
                      <div className="text-zinc-500">Versiyalar</div>
                      <div className="font-semibold mt-0.5 truncate">
                        {(details?.mcVersions || detailItem.mcVersions).slice(0, 3).join(', ')}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl glass-subtle border">
                      <div className="text-zinc-500">Litsenziya</div>
                      <div className="font-semibold mt-0.5 truncate">{details?.license || 'Open Source'}</div>
                    </div>
                    <div className="p-3 rounded-xl glass-subtle border">
                      <div className="text-zinc-500">Client / Server</div>
                      <div className="font-semibold mt-0.5 truncate">
                        {details?.clientSide || 'required'} / {details?.serverSide || 'optional'}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl glass-subtle border text-xs font-mono text-zinc-500 break-all">
                    SHA-256: {details?.sha256 || detailItem.sha256}
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-zinc-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <a
                href={details?.projectUrl || detailItem.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Modrinth sahifasi</span>
              </a>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDirectDownload(detailItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-white/15 text-xs font-semibold hover:border-emerald-500"
                >
                  <FileDown className="w-4 h-4 text-emerald-500" />
                  <span>{t.downloadFile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInstallClick(detailItem)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>{installedPackages.includes(detailItem.id) ? t.installed : t.install}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
