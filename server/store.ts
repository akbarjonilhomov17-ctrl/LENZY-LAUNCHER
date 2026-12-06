import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  decryptSensitiveString,
  encryptSensitiveString,
  isAdminEmail,
} from './crypto.ts';

export type AuthMethod = 'google' | 'gmail_code' | 'telegram';
export type UserRank = 'none' | 'vip' | 'legend' | 'duke';
export type AppLanguage = 'uz' | 'en' | 'ru';
export type BgThemeId = 'emerald' | 'nether' | 'end' | 'gold' | 'obsidian';
export type PresenceStatus = 'online' | 'playing' | 'offline';

export interface StoredUser {
  uid: string;
  username: string;
  email: string;
  emailVerified: boolean;
  authMethod: AuthMethod;
  avatarUrl?: string;
  customSkinDataUrl?: string;
  telegramAvatarFilePath?: string;
  passwordHash: string | null;
  twoFactorEnabled: boolean;
  totpSecretEnc: string | null;
  telegramIdEnc: string | null;
  telegramChatIdEnc?: string | null;
  telegramHandle?: string;
  balanceUzs: number;
  rank: UserRank;
  rankExpiresAt: string | null;
  skinId: string;
  skinModel: 'classic' | 'slim';
  ramMb: number;
  selectedVersion: string;
  theme: 'dark' | 'light';
  bgTheme: BgThemeId;
  language: AppLanguage;
  banned: boolean;
  installedPackages: string[];
  ownedItems: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FriendRecord {
  id: string;
  ownerUid: string;
  friendUid: string;
  friendUsername: string;
  friendSkinId: string;
  status: 'pending' | 'accepted';
  createdAt: string;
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

export interface EmailVerificationTicket {
  email: string;
  codeHash: string;
  purpose: 'register' | 'login_2fa';
  expiresAt: number;
  attempts: number;
}

export interface TelegramAuthTicket {
  code: string;
  usernameHint: string;
  verified: boolean;
  telegramId?: string;
  telegramUsername?: string;
  expiresAt: number;
}

export interface Telegram2faLinkTicket {
  code: string;
  uid: string;
  expiresAt: number;
}

export const CARD_PAYMENT_DETAILS = {
  cardNumber: '4023 0610 6422 6316',
  cardHolder: 'AKMALJON RAXMANOV',
  bankLabel: 'Ipak Yo‘li Banki · VISA',
};

// Official Ranks (VIP 25,000, Legend 50,000, Duke 100,000 — 3 months validity) + Cosmetics (No server rental)
export const SERVICES_CATALOG: ServiceOffer[] = [
  {
    id: 'rank-vip',
    titleUz: 'VIP Rank',
    categoryUz: 'Rank (3 oylik)',
    priceUzs: 25000,
    durationUz: '3 oy (90 kun)',
    durationDays: 90,
    descriptionUz: 'Maxsus launcher fon mavzulari, VIP nishon va tezkor yuklab olish ustuvorligi.',
    grantsRank: 'vip',
    perks: ['3 oy amal qiladi', 'Shisha fon mavzulari ochiladi', 'VIP profil nishoni'],
  },
  {
    id: 'rank-legend',
    titleUz: 'Legend Rank',
    categoryUz: 'Rank (3 oylik)',
    priceUzs: 50000,
    durationUz: '3 oy (90 kun)',
    durationDays: 90,
    descriptionUz: 'Barcha VIP imkoniyatlari, premium fon mavzulari, HD skin va Co-op kengaytirilgan xonalari.',
    grantsRank: 'legend',
    perks: ['3 oy amal qiladi', 'Barcha fon mavzulari', '8 kishilik Co-op xonalar'],
  },
  {
    id: 'rank-duke',
    titleUz: 'Duke Rank',
    categoryUz: 'Rank (3 oylik)',
    priceUzs: 100000,
    durationUz: '3 oy (90 kun)',
    durationDays: 90,
    descriptionUz: 'Eng yuqori maqom: barcha eksklyuziv mavzular, maxsus Duke nishoni, plash va ustuvor sinxronizatsiya.',
    grantsRank: 'duke',
    perks: ['3 oy amal qiladi', 'Eksklyuziv Duke mavzulari va plash', 'Maksimal tezlik va qo‘llab-quvvatlash'],
  },
  {
    id: 'cape-emerald',
    titleUz: 'Yulduzli Qanot Plashi (Cape)',
    categoryUz: 'Kosmetika',
    priceUzs: 45000,
    durationUz: 'Umrbod',
    descriptionUz: 'Barcha LenzyLauncher o‘yinchilari 3D ko‘rinishda ko‘ra oladigan eksklyuziv elytra va plash.',
  },
];

const VAULT_FILE = process.env.VERCEL
  ? '/tmp/.lenzy-vault.enc'
  : path.resolve(process.cwd(), 'data', 'lenzy-vault.enc');

class LenzyStore {
  users = new Map<string, StoredUser>();
  friends: FriendRecord[] = [];
  transactions: WalletTransaction[] = [];
  announcements: AnnouncementEntry[] = [
    {
      id: 'ann-1',
      title: 'LenzyLauncher 2.5.1 — 1.21.11 va Co-op tizimi ishga tushdi',
      body: 'Endi barcha Minecraft versiyalari (1.21.11 gacha), Laby uslubidagi 3D skin ko‘rinishi, Telegram Bot 2FA va LAN siz do‘stlar bilan o‘ynash tizimi mavjud.',
      authorEmail: 'lenzydev@gmail.com',
      published: true,
      createdAt: new Date(Date.now() - 86400_000).toISOString(),
    },
  ];
  auditLogs: AuditLogEntry[] = [];
  emailTickets = new Map<string, EmailVerificationTicket>();
  telegramTickets = new Map<string, TelegramAuthTicket>();
  telegram2faTickets = new Map<string, Telegram2faLinkTicket>();
  verifiedTelegramCodes = new Map<
    string,
    { telegramId: string; chatId: string; username: string; avatarFilePath?: string; verifiedAt: number }
  >();
  verifiedTelegram2faCodes = new Map<
    string,
    { telegramId: string; chatId: string; username: string; verifiedAt: number }
  >();
  presence = new Map<string, { status: PresenceStatus; version?: string; updatedAt: string }>();
  lanRooms = new Map<string, LanRoomEntry>();
  coopRooms = new Map<string, CoopRoomEntry>();
  githubRepo: string = process.env.GITHUB_REPO?.trim() || '';
  onlineServers: OnlineServerEntry[] = [
    {
      id: 'srv-lenzycraft',
      name: 'LenzyCraft Uzbekistan',
      address: 'play.lenzycraft.uz',
      region: 'Toshkent (UZ)',
      mcVersion: '1.21.11',
      playersOnline: 482,
      maxPlayers: 1000,
      pingMs: 12,
      tps: 20.0,
      motdUz: 'O‘zbekcha Survival, SkyBlock va Klanlar jangi · 24/7',
      syncedAt: new Date().toISOString(),
    },
    {
      id: 'srv-samarkand-pvp',
      name: 'Registon PvP Arena',
      address: 'pvp.registonmc.uz',
      region: 'Samarqand (UZ)',
      mcVersion: '1.20.4',
      playersOnline: 292,
      maxPlayers: 500,
      pingMs: 22,
      tps: 20.0,
      motdUz: 'BedWars, Duels va Reyting musobaqalari',
      syncedAt: new Date().toISOString(),
    },
    {
      id: 'srv-tashkent-mods',
      name: 'SilkRoad Create & Tech',
      address: 'tech.silkroadmc.uz',
      region: 'Toshkent (UZ)',
      mcVersion: '1.21.1',
      modpackRequired: 'Fabulously Optimized',
      playersOnline: 164,
      maxPlayers: 300,
      pingMs: 16,
      tps: 19.9,
      motdUz: 'Texnik modlar, poyezdlar va kooperativ dunyolar',
      syncedAt: new Date().toISOString(),
    },
    {
      id: 'srv-eu-creative',
      name: 'EuroBuild Creative',
      address: 'build.eurocraft.net',
      region: 'Frankfurt (EU)',
      mcVersion: '1.21.11',
      playersOnline: 127,
      maxPlayers: 400,
      pingMs: 74,
      tps: 20.0,
      motdUz: 'WorldEdit, Axiom va me’morchilik maydonlari',
      syncedAt: new Date().toISOString(),
    },
  ];

  constructor() {
    this.loadEncryptedVaultIfConfigured();
    if (!this.users.has('u_lenzy_helper')) {
      const now = new Date().toISOString();
      this.users.set('u_lenzy_helper', {
        uid: 'u_lenzy_helper',
        username: 'SardorCraft',
        email: 'sardor.craft@example.uz',
        emailVerified: true,
        authMethod: 'gmail_code',
        passwordHash: null,
        twoFactorEnabled: true,
        totpSecretEnc: null,
        telegramIdEnc: null,
        balanceUzs: 50000,
        rank: 'vip',
        rankExpiresAt: new Date(Date.now() + 90 * 86400_000).toISOString(),
        skinId: 'laby_emerald',
        skinModel: 'classic',
        ramMb: 4096,
        selectedVersion: '1.21.11-Fabric',
        theme: 'dark',
        bgTheme: 'emerald',
        language: 'uz',
        banned: false,
        installedPackages: ['mod-sodium', 'sh-complementary'],
        ownedItems: ['rank-vip'],
        createdAt: now,
        updatedAt: now,
      });
      this.presence.set('u_lenzy_helper', {
        status: 'playing',
        version: '1.21.11-Fabric',
        updatedAt: now,
      });
    }

    this.lanRooms.set('lan-demo-1', {
      id: 'lan-demo-1',
      roomCode: 'LZ-4092',
      hostUid: 'u_lenzy_helper',
      hostUsername: 'SardorCraft',
      worldName: 'Toshkent Survival LAN',
      mcVersion: '1.21.11-Fabric',
      gameMode: 'Omon qolish',
      port: 25565,
      localIp: '192.168.1.42',
      networkSubnet: '192.168.1.0/24',
      playersCount: 2,
      maxPlayers: 8,
      passwordProtected: false,
      createdAt: new Date().toISOString(),
    });

    this.coopRooms.set('coop-demo-1', {
      id: 'coop-demo-1',
      roomCode: 'COOP-7741',
      hostUid: 'u_lenzy_helper',
      hostUsername: 'SardorCraft',
      worldName: 'Bulutli Do‘stlar Dunyosi',
      mcVersion: '1.21.11-Fabric',
      gameMode: 'Omon qolish',
      players: [{ uid: 'u_lenzy_helper', username: 'SardorCraft', skinId: 'laby_emerald' }],
      maxPlayers: 8,
      createdAt: new Date().toISOString(),
    });
  }

  private loadEncryptedVaultIfConfigured() {
    try {
      if (!fs.existsSync(VAULT_FILE)) return;
      const raw = fs.readFileSync(VAULT_FILE, 'utf8');
      const json = decryptSensitiveString(raw);
      const parsed = JSON.parse(json) as {
        users?: [string, StoredUser][];
        friends?: FriendRecord[];
        transactions?: WalletTransaction[];
        announcements?: AnnouncementEntry[];
        auditLogs?: AuditLogEntry[];
        githubRepo?: string;
      };
      if (typeof parsed.githubRepo === 'string' && parsed.githubRepo) {
        this.githubRepo = parsed.githubRepo;
      }
      if (parsed.users) {
        this.users = new Map(
          parsed.users.map(([uid, u]) => [
            uid,
            {
              ...u,
              rank: u.rank || 'none',
              rankExpiresAt: u.rankExpiresAt ?? null,
              skinModel: u.skinModel || 'classic',
              bgTheme: u.bgTheme || 'emerald',
              language: u.language || 'uz',
            },
          ]),
        );
      }
      if (parsed.friends) this.friends = parsed.friends;
      if (parsed.transactions) this.transactions = parsed.transactions;
      if (parsed.announcements) this.announcements = parsed.announcements;
      if (parsed.auditLogs) this.auditLogs = parsed.auditLogs;
    } catch {
      // Ignore corrupt vault on key rotation
    }
  }

  persistVault() {
    try {
      const dir = path.dirname(VAULT_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const payload = JSON.stringify({
        users: Array.from(this.users.entries()),
        friends: this.friends,
        transactions: this.transactions,
        announcements: this.announcements,
        auditLogs: this.auditLogs.slice(0, 200),
        githubRepo: this.githubRepo,
      });
      fs.writeFileSync(VAULT_FILE, encryptSensitiveString(payload), 'utf8');
    } catch {
      // Non-fatal persistence safeguard
    }
  }

  addAuditLog(actorEmail: string, action: string, detail: string) {
    this.auditLogs.unshift({
      id: `aud_${crypto.randomUUID().slice(0, 8)}`,
      actorEmail,
      action,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 200) {
      this.auditLogs.length = 200;
    }
    this.persistVault();
  }

  findUserByEmail(email: string): StoredUser | undefined {
    const target = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === target) return user;
    }
    return undefined;
  }

  findUserByQuery(q: string): StoredUser | undefined {
    const clean = q.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (
        user.username.toLowerCase() === clean ||
        user.email.toLowerCase() === clean ||
        user.uid.toLowerCase() === clean ||
        (user.telegramHandle && user.telegramHandle.toLowerCase() === clean.replace(/^@/, ''))
      ) {
        return user;
      }
    }
    return undefined;
  }

  findUserByTelegramChatOrHandle(chatId?: string, handle?: string): StoredUser | undefined {
    const cleanHandle = (handle || '').trim().replace(/^@/, '').toLowerCase();
    for (const user of this.users.values()) {
      if (cleanHandle && user.telegramHandle?.toLowerCase() === cleanHandle) return user;
      if (chatId && user.telegramChatIdEnc) {
        try {
          if (decryptSensitiveString(user.telegramChatIdEnc) === chatId) return user;
        } catch {
          // ignore
        }
      }
    }
    return undefined;
  }

  getActiveRank(user: StoredUser): UserRank {
    if (!user.rank || user.rank === 'none') return 'none';
    if (user.rankExpiresAt && new Date(user.rankExpiresAt).getTime() < Date.now()) {
      return 'none';
    }
    return user.rank;
  }

  sanitizeUser(user: StoredUser) {
    const admin = user.emailVerified && isAdminEmail(user.email);
    const activeRank = this.getActiveRank(user);
    return {
      uid: user.uid,
      username: user.username,
      email: user.email,
      emailVerified: user.emailVerified,
      authMethod: user.authMethod,
      avatarUrl: user.avatarUrl,
      customSkinDataUrl: user.customSkinDataUrl,
      twoFactorEnabled: user.twoFactorEnabled,
      telegram2faLinked: Boolean(user.telegramChatIdEnc),
      telegramHandle: user.telegramHandle,
      isAdmin: admin,
      balanceUzs: user.balanceUzs,
      rank: activeRank,
      rankExpiresAt: activeRank === 'none' ? null : user.rankExpiresAt,
      skinId: user.skinId,
      skinModel: user.skinModel || 'classic',
      ramMb: user.ramMb,
      selectedVersion: user.selectedVersion,
      theme: user.theme,
      bgTheme: user.bgTheme || 'emerald',
      language: user.language || 'uz',
      banned: user.banned,
      installedPackages: user.installedPackages,
      ownedItems: user.ownedItems,
      encryptionAlgorithm: 'AES-256-GCM + scrypt',
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

export const store = new LenzyStore();
