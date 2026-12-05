export type AuthMethod = 'google' | 'gmail_code' | 'telegram';
export type UserRank = 'none' | 'vip' | 'legend' | 'duke';
export type AppLanguage = 'uz' | 'en' | 'ru';
export type BgThemeId = 'emerald' | 'nether' | 'end' | 'gold' | 'obsidian';
export type CatalogCategory = 'mod' | 'modpack' | 'resourcepack' | 'shader' | 'map';

export type NavSection =
  | 'home'
  | 'catalog'
  | 'versions'
  | 'servers'
  | 'friends'
  | 'wallet'
  | 'account'
  | 'admin';

export interface LauncherUser {
  uid: string;
  username: string;
  email: string;
  emailVerified: boolean;
  authMethod: AuthMethod;
  avatarUrl?: string;
  customSkinDataUrl?: string;
  twoFactorEnabled: boolean;
  telegram2faLinked: boolean;
  telegramHandle?: string;
  isAdmin: boolean;
  balanceUzs: number;
  rank: UserRank;
  rankExpiresAt: string | null;
  skinId: string;
  skinModel?: 'classic' | 'slim';
  ramMb: number;
  selectedVersion: string;
  theme: 'dark' | 'light';
  bgTheme: BgThemeId;
  language: AppLanguage;
  banned: boolean;
  installedPackages: string[];
  ownedItems: string[];
  encryptionAlgorithm: string;
  createdAt: string;
  updatedAt: string;
}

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

export interface CatalogProjectDetails {
  slug: string;
  title: string;
  category: CatalogCategory;
  author: string;
  descriptionText: string;
  iconUrl?: string;
  gallery: string[];
  mcVersions: string[];
  loaders: string[];
  downloads: number;
  followers: number;
  license?: string;
  clientSide?: string;
  serverSide?: string;
  projectUrl: string;
  sha256: string;
  sizeMb: number;
}

export interface MinecraftVersionEntry {
  id: string;
  baseVersion: string;
  type: 'release' | 'snapshot' | 'modded';
  loader: 'Vanilla' | 'Fabric' | 'Forge' | 'NeoForge' | 'Quilt' | 'OptiFine';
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

export interface OnlineServerEntry {
  id: string;
  name: string;
  address: string;
  region: string;
  mcVersion: string;
  modpackRequired?: string;
  playersOnline: number;
  maxPlayers: number;
  pingMs: number;
  tps: number;
  motdUz: string;
  syncedAt: string;
}

export interface LanRoomEntry {
  id: string;
  roomCode: string;
  hostUid: string;
  hostUsername: string;
  worldName: string;
  mcVersion: string;
  gameMode: 'Omon qolish' | 'Ijodiy' | 'Sarguzasht' | 'Hardkor';
  port: number;
  localIp: string;
  networkSubnet: string;
  playersCount: number;
  maxPlayers: number;
  passwordProtected: boolean;
  createdAt: string;
}

export interface CoopRoomEntry {
  id: string;
  roomCode: string;
  hostUid: string;
  hostUsername: string;
  worldName: string;
  mcVersion: string;
  gameMode: 'Omon qolish' | 'Ijodiy' | 'Sarguzasht' | 'Hardkor';
  players: Array<{ uid: string; username: string; skinId: string }>;
  maxPlayers: number;
  createdAt: string;
}

export interface FriendItem {
  id: string;
  friendUid: string;
  username: string;
  skinId: string;
  avatarUrl?: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
  onlineStatus: 'online' | 'playing' | 'offline';
  playingVersion?: string;
}

export interface WalletTransaction {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  ownerUsername: string;
  txType: 'topup_card' | 'purchase';
  method: string;
  amountUzs: number;
  currency: 'UZS';
  status: 'pending' | 'completed' | 'rejected';
  reference: string;
  comment?: string;
  receiptImageDataUrl?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceOffer {
  id: string;
  titleUz: string;
  categoryUz: string;
  priceUzs: number;
  durationUz: string;
  durationDays?: number;
  descriptionUz: string;
  grantsRank?: UserRank;
  perks?: string[];
}

export interface AnnouncementEntry {
  id: string;
  title: string;
  body: string;
  authorEmail: string;
  published: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface DesktopLaunchProgress {
  percent: number;
  stage: string;
  detail?: string;
}

export interface LenzyDesktopBridge {
  isDesktop: boolean;
  platform: string;
  launchMinecraft: (payload: {
    versionId: string;
    username: string;
    ramMb: number;
    serverAddress?: string;
    mods: Array<{
      id: string;
      slug: string;
      title: string;
      filename: string;
      url: string;
      targetFolder: string;
    }>;
  }) => Promise<{ ok: boolean; pid?: number; mcVersion: string; loader: string; mcDir: string }>;
  openMcDir: () => Promise<string>;
  onLaunchProgress: (callback: (data: DesktopLaunchProgress) => void) => () => void;
  onDeepLinkLaunch: (
    callback: (data: {
      versionId: string;
      username: string;
      ramMb: number;
      serverAddress?: string;
    }) => void,
  ) => () => void;
}

declare global {
  interface Window {
    lenzyDesktop?: LenzyDesktopBridge;
  }
}

