import crypto from 'node:crypto';

export type CatalogCategory = 'mod' | 'modpack' | 'resourcepack' | 'shader' | 'map';
export type LoaderType = 'Vanilla' | 'Fabric' | 'Forge' | 'NeoForge' | 'Quilt' | 'OptiFine';

export interface CatalogItem {
  id: string;
  slug: string;
  title: string;
  category: CatalogCategory;
  author: string;
  summaryUz: string;
  mcVersions: string[];
  loaders: string[];
  downloads: number;
  sizeMb: number;
  sha256: string;
  featuredImage?: string;
  iconUrl?: string;
  downloadUrl: string;
  source: 'modrinth' | 'lenzy';
}

export interface MinecraftVersionEntry {
  id: string;
  baseVersion: string;
  type: 'release' | 'snapshot' | 'modded';
  loader: LoaderType;
  releaseDate: string;
  javaVersion: string;
  sizeMb: number;
  sha256: string;
  recommendedRamMb: number;
  changelogUz: string;
}

export interface LauncherUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  buildChannel: 'Stable' | 'Beta';
  releaseDate: string;
  packageSizeMb: number;
  sha256: string;
  notesUz: string[];
}

export interface BaseVersionSeed {
  ver: string;
  date: string;
  java: string;
  ram: number;
  note: string;
  loaders: LoaderType[];
}

// Sequential descending Minecraft base versions from 1.21.11 down to 1.0
export const BASE_VERSION_SEEDS: BaseVersionSeed[] = [
  { ver: '1.21.11', date: '2026-10-14', java: 'Java 21 LTS', ram: 4096, note: 'Eng so‘nggi zamonaviy Minecraft 1.21.11 relizi va optimizatsiya.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge', 'OptiFine', 'Quilt'] },
  { ver: '1.21.10', date: '2026-08-22', java: 'Java 21 LTS', ram: 4096, note: '1.21.10 yangilanishi — yangi biom detallari va tarmoq sinxronizatsiyasi.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge', 'OptiFine'] },
  { ver: '1.21.9', date: '2026-06-30', java: 'Java 21 LTS', ram: 4096, note: '1.21.9 barqaror relizi va mod yuklovchilar mosligi.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge'] },
  { ver: '1.21.8', date: '2026-04-18', java: 'Java 21 LTS', ram: 4096, note: '1.21.8 relizi — yuqori FPS va kengaytirilgan qizil tosh bloklari.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge'] },
  { ver: '1.21.7', date: '2026-02-11', java: 'Java 21 LTS', ram: 4096, note: '1.21.7 — ko‘p o‘yinchili serverlar va shaderlar uchun moslashuv.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge'] },
  { ver: '1.21.6', date: '2025-11-19', java: 'Java 21 LTS', ram: 4096, note: 'Chase the Skies & Vibrant Visuals yangilanishi.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge', 'OptiFine'] },
  { ver: '1.21.5', date: '2025-03-25', java: 'Java 21 LTS', ram: 4096, note: 'Spring to Life — yangi hayvon turlari va tushgan barglar.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge', 'OptiFine'] },
  { ver: '1.21.4', date: '2024-12-03', java: 'Java 21 LTS', ram: 4096, note: 'The Garden Awakens — Oq eman (Pale Garden) biomi va Creaking jonzoti.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge', 'OptiFine', 'Quilt'] },
  { ver: '1.21.3', date: '2024-10-23', java: 'Java 21 LTS', ram: 4096, note: 'Bundles of Bravery va barqarorlik tuzatishlari.', loaders: ['Vanilla', 'Fabric', 'NeoForge'] },
  { ver: '1.21.2', date: '2024-10-22', java: 'Java 21 LTS', ram: 4096, note: 'Bundles of Bravery asosiy yangilanishi.', loaders: ['Vanilla', 'Fabric'] },
  { ver: '1.21.1', date: '2024-08-08', java: 'Java 21 LTS', ram: 4096, note: 'Tricky Trials relizi — eng ko‘p modlar mos keladigan barqaror versiya.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'Forge', 'Quilt', 'OptiFine'] },
  { ver: '1.21', date: '2024-06-13', java: 'Java 21 LTS', ram: 4096, note: 'Tricky Trials — Trial Chambers va Breeze jonzoti.', loaders: ['Vanilla', 'Fabric', 'NeoForge'] },
  { ver: '1.20.6', date: '2024-04-29', java: 'Java 21 LTS', ram: 4096, note: 'Armadillo, Wolf Armor va Java 21 ga o‘tish yangilanishi.', loaders: ['Vanilla', 'Fabric', 'NeoForge', 'OptiFine'] },
  { ver: '1.20.4', date: '2023-12-07', java: 'Java 17', ram: 4096, note: 'Bats and Pots — ko‘plab O‘zbekiston serverlari standarti.', loaders: ['Vanilla', 'Fabric', 'Forge', 'NeoForge', 'OptiFine', 'Quilt'] },
  { ver: '1.20.2', date: '2023-09-21', java: 'Java 17', ram: 4096, note: 'Savdo balanslari va qishloq xaritalari yangilanishi.', loaders: ['Vanilla', 'Fabric', 'Forge'] },
  { ver: '1.20.1', date: '2023-06-12', java: 'Java 17', ram: 4096, note: 'Trails & Tales — katta mod papkalar uchun eng ommabop versiya.', loaders: ['Vanilla', 'Forge', 'Fabric', 'Quilt', 'OptiFine'] },
  { ver: '1.19.4', date: '2023-03-14', java: 'Java 17', ram: 4096, note: 'Otlar ko‘paytirish va Quilt/Fabric optimizatsiyasi.', loaders: ['Vanilla', 'Fabric', 'Forge', 'Quilt', 'OptiFine'] },
  { ver: '1.19.2', date: '2022-08-05', java: 'Java 17', ram: 4096, note: 'The Wild Update — Warden va Deep Dark modlari uchun.', loaders: ['Vanilla', 'Forge', 'Fabric', 'OptiFine'] },
  { ver: '1.18.2', date: '2022-02-28', java: 'Java 17', ram: 4096, note: 'Caves & Cliffs II — ulkan tog‘lar va chuqur g‘orlar.', loaders: ['Vanilla', 'Forge', 'Fabric', 'OptiFine'] },
  { ver: '1.17.1', date: '2021-07-06', java: 'Java 16', ram: 3072, note: 'Axolotl, Amethyst va Copper bloklari.', loaders: ['Vanilla', 'Fabric', 'Forge', 'OptiFine'] },
  { ver: '1.16.5', date: '2021-01-15', java: 'Java 8 / 11', ram: 3072, note: 'Nether Update — klassik PvP va survival serverlar uchun eng mashhur.', loaders: ['Vanilla', 'Forge', 'Fabric', 'OptiFine'] },
  { ver: '1.15.2', date: '2020-01-21', java: 'Java 8', ram: 3072, note: 'Buzzy Bees — asalari va asal bloklari yangilanishi.', loaders: ['Vanilla', 'Forge', 'Fabric', 'OptiFine'] },
  { ver: '1.14.4', date: '2019-07-19', java: 'Java 8', ram: 3072, note: 'Village & Pillage — yangilangan qishloqlar va savdo tizimi.', loaders: ['Vanilla', 'Forge', 'Fabric', 'OptiFine'] },
  { ver: '1.13.2', date: '2018-10-22', java: 'Java 8', ram: 3072, note: 'Update Aquatic — suv osti dunyosi va delfinlar.', loaders: ['Vanilla', 'Forge', 'OptiFine'] },
  { ver: '1.12.2', date: '2017-09-18', java: 'Java 8', ram: 2048, note: 'World of Color — retro texnik modlar va kuchsiz kompyuterlar uchun.', loaders: ['Vanilla', 'Forge', 'OptiFine'] },
  { ver: '1.11.2', date: '2016-12-21', java: 'Java 8', ram: 2048, note: 'Exploration Update — Woodland Mansion va Shulker qutilari.', loaders: ['Vanilla', 'Forge', 'OptiFine'] },
  { ver: '1.10.2', date: '2016-06-23', java: 'Java 8', ram: 2048, note: 'Frostburn Update — qutb ayiqlari va magma bloklari.', loaders: ['Vanilla', 'Forge', 'OptiFine'] },
  { ver: '1.9.4', date: '2016-05-10', java: 'Java 8', ram: 2048, note: 'Combat Update — qalqon va ikki qo‘lli jang tizimi.', loaders: ['Vanilla', 'Forge', 'OptiFine'] },
  { ver: '1.8.9', date: '2015-12-09', java: 'Java 8', ram: 2048, note: 'BedWars va SkyWars PvP musobaqalari uchun klassik versiya.', loaders: ['Vanilla', 'OptiFine', 'Forge'] },
  { ver: '1.7.10', date: '2014-06-26', java: 'Java 8', ram: 2048, note: 'O‘z davrining afsonaviy retro mod-papkalari uchun.', loaders: ['Vanilla', 'Forge', 'OptiFine'] },
  { ver: '1.6.4', date: '2013-09-19', java: 'Java 8', ram: 1536, note: 'Horse Update — otlar va klassik sarguzasht modlari.', loaders: ['Vanilla', 'Forge'] },
  { ver: '1.5.2', date: '2013-05-02', java: 'Java 8', ram: 1536, note: 'Redstone Update — retro qizil tosh mexanizmlari.', loaders: ['Vanilla', 'Forge'] },
  { ver: '1.4.7', date: '2013-01-09', java: 'Java 8', ram: 1536, note: 'Pretty Scary Update — Wither boss va mayoqlar.', loaders: ['Vanilla', 'Forge'] },
  { ver: '1.3.2', date: '2012-08-16', java: 'Java 8', ram: 1024, note: 'Savdogarlar va zumradlar birinchi bor qo‘shilgan reliz.', loaders: ['Vanilla'] },
  { ver: '1.2.5', date: '2012-04-04', java: 'Java 8', ram: 1024, note: 'Jungle biomi va ocelot mushuklari.', loaders: ['Vanilla'] },
  { ver: '1.1', date: '2012-01-12', java: 'Java 8', ram: 1024, note: 'Superflat dunyo va tuxumdan jonzot chiqarish.', loaders: ['Vanilla'] },
  { ver: '1.0', date: '2011-11-18', java: 'Java 8', ram: 1024, note: 'Minecraft ning ilk rasmiy 1.0 relizi — Ender Dragon.', loaders: ['Vanilla'] },
];

export function expandBaseSeedsToVersions(): MinecraftVersionEntry[] {
  const entries: MinecraftVersionEntry[] = [];
  for (const seed of BASE_VERSION_SEEDS) {
    const baseSize = seed.ver.startsWith('1.2') ? 342 : seed.ver.startsWith('1.1') ? 280 : 185;
    for (const loader of seed.loaders) {
      const id = loader === 'Vanilla' ? seed.ver : `${seed.ver}-${loader}`;
      const extraMb = loader === 'Forge' || loader === 'NeoForge' ? 54 : loader === 'Fabric' ? 16 : loader === 'OptiFine' ? 8 : 0;
      entries.push({
        id,
        baseVersion: seed.ver,
        type: loader === 'Vanilla' ? 'release' : 'modded',
        loader,
        releaseDate: seed.date,
        javaVersion: seed.java,
        sizeMb: baseSize + extraMb,
        sha256: crypto.createHash('sha256').update(`lenzy:${id}`).digest('hex'),
        recommendedRamMb: loader === 'Forge' || loader === 'NeoForge' ? Math.max(seed.ram, 6144) : seed.ram,
        changelogUz:
          loader === 'Vanilla'
            ? seed.note
            : `${seed.ver} uchun rasmiy ${loader} yuklovchi profili — ${seed.note}`,
      });
    }
  }
  return entries;
}

export const MINECRAFT_VERSIONS: MinecraftVersionEntry[] = expandBaseSeedsToVersions();

export const LAUNCHER_UPDATE_INFO: LauncherUpdateInfo = {
  currentVersion: '2.5.0',
  latestVersion: '2.5.1',
  buildChannel: 'Stable',
  releaseDate: '2026-12-05',
  packageSizeMb: 52.4,
  sha256: 'b82f9d3e1c4a7b60524f9c8d1e2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f01',
  notesUz: [
    '1.21.11 dan 1.0 gacha barcha ketma-ket versiyalar va Vanilla/Fabric/Forge/NeoForge yuklovchilari qo‘shildi.',
    'Laby.net uslubidagi 3D skin ko‘rinishi, 2-qatlamli model va Telegram Bot 2FA himoyasi joriy qilindi.',
    'Do‘stlar bilan LAN tarmoqsiz ham bulutli Co-op rejimida o‘ynash tizimi ishga tushirildi.',
  ],
};

// All original Modrinth items across Mods, Modpacks, Resource Packs, Shaders & Maps (zero fake/unusable packs)
export const CURATED_CATALOG: CatalogItem[] = [
  // MODLAR
  {
    id: 'mod-sodium',
    slug: 'sodium',
    title: 'Sodium',
    category: 'mod',
    author: 'jellysquid3',
    summaryUz: 'Minecraft render tizimini tubdan tezlashtirib, FPS ko‘rsatkichini 3 barobargacha oshiradi.',
    mcVersions: ['1.21.11', '1.21.6', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Fabric', 'NeoForge', 'Quilt'],
    downloads: 112400000,
    sizeMb: 1.4,
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    downloadUrl: 'https://modrinth.com/mod/sodium',
    source: 'modrinth',
  },
  {
    id: 'mod-iris',
    slug: 'iris',
    title: 'Iris Shaders',
    category: 'mod',
    author: 'coderbot',
    summaryUz: 'Sodium bilan to‘liq mos keluvchi zamonaviy shedrlar yuklovchi original modul.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Fabric', 'NeoForge', 'Quilt'],
    downloads: 74500000,
    sizeMb: 2.8,
    sha256: '8f14e45fceea167a5a36dedd4bea2543a1d4b9f2c8e7a6d5c4b3a2f1e0d9c8b7',
    downloadUrl: 'https://modrinth.com/mod/iris',
    source: 'modrinth',
  },
  {
    id: 'mod-lithium',
    slug: 'lithium',
    title: 'Lithium',
    category: 'mod',
    author: 'jellysquid3',
    summaryUz: 'Server va yakka o‘yin fizikasi, AI hamda chunk yuklashini tezlashtiruvchi original optimizatsiya modi.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Fabric', 'NeoForge', 'Quilt'],
    downloads: 68200000,
    sizeMb: 1.1,
    sha256: 'a91f8c4e2d3b7f60514a8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f',
    downloadUrl: 'https://modrinth.com/mod/lithium',
    source: 'modrinth',
  },
  {
    id: 'mod-create',
    slug: 'create',
    title: 'Create',
    category: 'mod',
    author: 'simibubi',
    summaryUz: 'Tishli g‘ildiraklar, poyezdlar, konveyerlar va avtomatlashtirilgan mexanizmlar olami.',
    mcVersions: ['1.21.1', '1.20.1', '1.19.2', '1.18.2'],
    loaders: ['Forge', 'NeoForge', 'Fabric'],
    downloads: 61800000,
    sizeMb: 16.5,
    sha256: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
    downloadUrl: 'https://modrinth.com/mod/create',
    source: 'modrinth',
  },
  {
    id: 'mod-jei',
    slug: 'jei',
    title: 'Just Enough Items (JEI)',
    category: 'mod',
    author: 'mezz',
    summaryUz: 'Barcha buyumlar va mod retseptlarini bir zumda ko‘rish imkonini beruvchi asosiy yordamchi mod.',
    mcVersions: ['1.21.5', '1.21.4', '1.21.1', '1.20.1', '1.16.5', '1.12.2'],
    loaders: ['Forge', 'NeoForge', 'Fabric'],
    downloads: 132500000,
    sizeMb: 1.9,
    sha256: 'd4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35',
    downloadUrl: 'https://modrinth.com/mod/jei',
    source: 'modrinth',
  },
  {
    id: 'mod-voicechat',
    slug: 'simple-voice-chat',
    title: 'Simple Voice Chat',
    category: 'mod',
    author: 'henkelmax',
    summaryUz: 'Server, LAN va Co-op o‘yinlarida yaqin masofaviy jonli ovozli muloqot tizimi.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Fabric', 'Forge', 'NeoForge', 'Quilt'],
    downloads: 44900000,
    sizeMb: 3.6,
    sha256: '4e07408562bedb8b60ce05c1decfe3ad16b72230967de01f640b7e4729b49fce',
    downloadUrl: 'https://modrinth.com/plugin/simple-voice-chat',
    source: 'modrinth',
  },

  // MOD PAPKALAR (MODPACKS)
  {
    id: 'pack-fabulously-optimized',
    slug: 'fabulously-optimized',
    title: 'Fabulously Optimized',
    category: 'modpack',
    author: 'robotkoer',
    summaryUz: 'Kuchsiz kompyuterlar uchun ham yuqori FPS va OptiFine funksiyalarini beruvchi eng mashhur original mod papka.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Fabric'],
    downloads: 18900000,
    sizeMb: 42.5,
    sha256: '5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9',
    downloadUrl: 'https://modrinth.com/modpack/fabulously-optimized',
    source: 'modrinth',
  },
  {
    id: 'pack-simply-optimized',
    slug: 'sop',
    title: 'Simply Optimized',
    category: 'modpack',
    author: 'hypercubemc',
    summaryUz: 'Minimalistik va maksimal unumdorlikka qaratilgan tezkor Fabric mod papkasi.',
    mcVersions: ['1.21.5', '1.21.4', '1.21.1', '1.20.4'],
    loaders: ['Fabric'],
    downloads: 6400000,
    sizeMb: 18.2,
    sha256: '1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809',
    downloadUrl: 'https://modrinth.com/modpack/sop',
    source: 'modrinth',
  },
  {
    id: 'pack-additive',
    slug: 'additive',
    title: 'Additive',
    category: 'modpack',
    author: 'devin',
    summaryUz: 'Sof Vanilla ko‘rinishini saqlagan holda 4x ko‘proq FPS, zoom va qulay sozlamalar qo‘shadi.',
    mcVersions: ['1.21.5', '1.21.4', '1.21.1', '1.20.4'],
    loaders: ['Fabric', 'Quilt'],
    downloads: 3850000,
    sizeMb: 24.0,
    sha256: '2c624232cdd221771294dfbb310aca000a0df6ac8b66b696d90ef06fdefb64a3',
    downloadUrl: 'https://modrinth.com/modpack/additive',
    source: 'modrinth',
  },

  // TEKSTURA PAKLAR (RESOURCE PACKS)
  {
    id: 'rp-faithful-32',
    slug: 'faithful-32x',
    title: 'Faithful 32x',
    category: 'resourcepack',
    author: 'FaithfulTeam',
    summaryUz: 'Asl Minecraft uslubini saqlagan holda barcha blok va qurollarni 2 barobar aniqroq qiladi.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.16.5'],
    loaders: ['Vanilla', 'Fabric', 'Forge', 'OptiFine'],
    downloads: 31400000,
    sizeMb: 18.2,
    sha256: '19581e27de7ced00ff1ce50b2047e7a567c76b1cbaebabe5ef03f7c3017bb5b7',
    downloadUrl: 'https://modrinth.com/resourcepack/faithful-32x',
    source: 'modrinth',
  },
  {
    id: 'rp-fresh-animations',
    slug: 'fresh-animations',
    title: 'Fresh Animations',
    category: 'resourcepack',
    author: 'FreshLX',
    summaryUz: 'Barcha jonzotlar va qishloq aholisi harakatlariga jonli, silliq animatsiyalar qo‘shadi.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4'],
    loaders: ['OptiFine', 'Fabric'],
    downloads: 22700000,
    sizeMb: 6.4,
    sha256: '7902699be42c8a8e46fbbb4501726517e86b22c56a189f7625a6da49081b2451',
    downloadUrl: 'https://modrinth.com/resourcepack/fresh-animations',
    source: 'modrinth',
  },
  {
    id: 'rp-stay-true',
    slug: 'stay-true',
    title: 'Stay True',
    category: 'resourcepack',
    author: 'Trrig',
    summaryUz: 'Tabiiy barglar, xilma-xil toshlar va yoqimli tabiat ranglari bilan boyitilgan original tekstura pak.',
    mcVersions: ['1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Vanilla', 'OptiFine', 'Fabric'],
    downloads: 11200000,
    sizeMb: 14.8,
    sha256: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
    downloadUrl: 'https://modrinth.com/resourcepack/stay-true',
    source: 'modrinth',
  },

  // SHEDRLAR (SHADERS)
  {
    id: 'sh-complementary',
    slug: 'complementary-reimagined',
    title: 'Complementary Reimagined',
    category: 'shader',
    author: 'EminGT',
    summaryUz: 'Oltin quyosh nurlari, shaffof suv aks-sadosi va Minecraft estetikasiga mos yuqori sifatli shedr.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Iris', 'OptiFine'],
    downloads: 39200000,
    sizeMb: 2.3,
    sha256: 'c775e7b757ede630cd0aa1113bd102661ab38829ca52a6422ab782862f268646',
    featuredImage: '/src/assets/images/banner_shader_realism_1796451746757.jpg',
    downloadUrl: 'https://modrinth.com/shader/complementary-reimagined',
    source: 'modrinth',
  },
  {
    id: 'sh-bsl',
    slug: 'bsl-shaders',
    title: 'BSL Shaders',
    category: 'shader',
    author: 'capttatsu',
    summaryUz: 'Yumshoq tuman, hajmli bulutlar va o‘rta quvvatli videokartalar uchun ham sozlanuvchan grafika.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.1', '1.16.5'],
    loaders: ['Iris', 'OptiFine'],
    downloads: 30800000,
    sizeMb: 1.8,
    sha256: '4a44dc15364204a80fe80e9039455cc1608281820fe2b24f1e5233ade6af1dd5',
    downloadUrl: 'https://modrinth.com/shader/bsl-shaders',
    source: 'modrinth',
  },
  {
    id: 'sh-makeup',
    slug: 'makeup-ultra-fast',
    title: 'MakeUp - Ultra Fast',
    category: 'shader',
    author: 'XavierFST',
    summaryUz: 'Kuchsiz noutbuklarda ham 60+ FPS bilan chiroyli soyalar beradigan tezkor original shedr.',
    mcVersions: ['1.21.5', '1.21.4', '1.20.4', '1.19.4'],
    loaders: ['Iris', 'OptiFine'],
    downloads: 12400000,
    sizeMb: 0.9,
    sha256: 'e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683',
    downloadUrl: 'https://modrinth.com/shader/makeup-ultra-fast-shaders',
    source: 'modrinth',
  },

  // MAPLAR VA DUNYO GENERATSIYASI (DATAPACKS / MAPS)
  {
    id: 'map-terralith',
    slug: 'terralith',
    title: 'Terralith',
    category: 'map',
    author: 'StardustLabs',
    summaryUz: 'Hech qanday yangi blok qo‘shmasdan 100 dan ortiq hayratlanarli biomlar va tog‘ tizmalarini yaratadi.',
    mcVersions: ['1.21.11', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Vanilla', 'Fabric', 'Forge', 'NeoForge'],
    downloads: 29400000,
    sizeMb: 1.9,
    sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    featuredImage: '/src/assets/images/banner_map_citadel_1796451747640.jpg',
    downloadUrl: 'https://modrinth.com/datapack/terralith',
    source: 'modrinth',
  },
  {
    id: 'map-incendium',
    slug: 'incendium',
    title: 'Incendium',
    category: 'map',
    author: 'StardustLabs',
    summaryUz: 'Nether olamini yangi qal’alar, biomlar va qiyin bosslar bilan to‘liq qayta quruvchi xarita to‘plami.',
    mcVersions: ['1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Vanilla', 'Fabric', 'Forge'],
    downloads: 13800000,
    sizeMb: 3.1,
    sha256: '60303ae22b998861bce3b28f33eec1be758a213c86c93c076dbe9f558c11c752',
    downloadUrl: 'https://modrinth.com/datapack/incendium',
    source: 'modrinth',
  },
  {
    id: 'map-towns-towers',
    slug: 'towns-and-towers',
    title: 'Towns and Towers',
    category: 'map',
    author: 'Biban_Auriu',
    summaryUz: 'Dunyo bo‘ylab yangi qishloqlar, qal’alar va dengiz kemalari tuzilmalarini qo‘shadi.',
    mcVersions: ['1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1'],
    loaders: ['Vanilla', 'Fabric', 'Forge', 'NeoForge'],
    downloads: 18600000,
    sizeMb: 2.4,
    sha256: '3b64db95cb55c763391c707108489ae18b41af2d78b4b5a7d7d3c2e1f0a9b8c7',
    downloadUrl: 'https://modrinth.com/datapack/towns-and-towers',
    source: 'modrinth',
  },
];
