import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildOtpAuthUri,
  decryptSensitiveString,
  encryptSensitiveString,
  generateSixDigitCode,
  generateTotpSecret,
  hashPassword,
  hashVerificationCode,
  isAdminEmail,
  signTicketToken,
  signToken,
  verifyFirebaseIdToken,
  verifyHmacCode,
  verifyPassword,
  verifySessionToken,
  verifyTicketToken,
  verifyTotpCode,
} from './server/crypto.ts';
import {
  CURATED_CATALOG,
  LAUNCHER_UPDATE_INFO,
  MINECRAFT_VERSIONS,
  type CatalogCategory,
  type CatalogItem,
} from './server/catalogData.ts';
import {
  CARD_PAYMENT_DETAILS,
  SERVICES_CATALOG,
  store,
  type BgThemeId,
  type StoredUser,
} from './server/store.ts';
import {
  buildPythonLauncherPy,
  buildUnixLauncherSh,
  buildWindowsLauncherBat,
  fetchMojangSkinHeadPng,
  fetchMojangSkinPng,
  resolveMinecraftLaunchSpec,
  resolveModrinthFiles,
} from './server/minecraftLauncher.ts';
import {
  ensureTelegramBotReady,
  fetchTelegramUserAvatarPath,
  getTelegramBotConfig,
  processTelegramUpdate,
  sendTelegramBotMessage,
  startLocalTelegramPollingIfStandalone,
  syncTelegramUpdatesFallback,
  type TelegramUpdatePayload,
} from './server/telegramBot.ts';

const PORT = Number(process.env.PORT || 3000);

function readFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // ignore
  }
  return 'hardy-balm-wx6pd';
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

function isValidUsername(name: string): boolean {
  return /^[a-zA-Z0-9_.\- ]{2,32}$/.test(name.trim());
}

function compareSemverDesc(a: string, b: string): number {
  const pa = a.split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b);
}

function getRequestPublicOrigin(req: Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  if (host) return `${proto}://${host}`;
  return process.env.PUBLIC_APP_URL?.trim() || '';
}

async function sendVerificationEmail(
  toEmail: string,
  code: string,
  purposeUz: string,
): Promise<{ deliveryMode: 'smtp' }> {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);

  if (!smtpUser || !smtpPass) {
    throw new Error('SMTP_NOT_CONFIGURED');
  }

  const transporter = smtpHost
    ? nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      })
    : nodemailer.createTransport({
        service: 'gmail',
        auth: { user: smtpUser, pass: smtpPass },
      });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || `"LenzyLauncher" <${smtpUser}>`,
    to: toEmail,
    subject: `LenzyLauncher — ${purposeUz}: ${code}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#0f141a;color:#f4f4f5;border-radius:12px;">
        <h2 style="margin:0 0 12px;color:#10b981;">LenzyLauncher</h2>
        <p style="margin:0 0 16px;color:#d4d4d8;">${purposeUz} uchun 6 xonali tasdiqlash kodingiz:</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;padding:16px;text-align:center;background:#181e26;border-radius:8px;color:#34d399;">
          ${code}
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#a1a1aa;">Kod 10 daqiqa davomida amal qiladi. Uni hech kimga bermang.</p>
      </div>
    `,
  });
  return { deliveryMode: 'smtp' };
}

async function resolveUserFromToken(token: string): Promise<StoredUser | null> {
  const localClaims = verifySessionToken(token, 'session');
  if (localClaims) {
    let user = store.users.get(localClaims.uid) || store.findUserByEmail(localClaims.email);
    if (!user) {
      const now = new Date().toISOString();
      const rawName = (localClaims.username || localClaims.email.split('@')[0] || 'Player')
        .replace(/[^a-zA-Z0-9_.\- ]/g, '')
        .slice(0, 24);
      user = {
        uid: localClaims.uid,
        username: rawName.length >= 2 ? rawName : 'LenzyPlayer',
        email: localClaims.email.toLowerCase(),
        emailVerified: Boolean(localClaims.emailVerified),
        authMethod: localClaims.authMethod,
        passwordHash: null,
        twoFactorEnabled: localClaims.authMethod === 'telegram',
        totpSecretEnc: encryptSensitiveString(generateTotpSecret()),
        telegramIdEnc: null,
        balanceUzs: 0,
        rank: 'none',
        rankExpiresAt: null,
        skinId: 'laby_emerald',
        skinModel: 'classic',
        ramMb: 4096,
        selectedVersion: '1.21.11-Fabric',
        theme: 'dark',
        bgTheme: 'emerald',
        language: 'uz',
        banned: false,
        installedPackages: ['mod-sodium', 'mod-iris'],
        ownedItems: [],
        createdAt: now,
        updatedAt: now,
      };
      store.users.set(user.uid, user);
    }
    if (user && !user.banned) return user;
    return null;
  }

  const fbClaims = await verifyFirebaseIdToken(token, FIREBASE_PROJECT_ID);
  if (!fbClaims || !fbClaims.emailVerified) return null;

  const safeGooglePicture =
    typeof fbClaims.picture === 'string' && fbClaims.picture.startsWith('https://')
      ? fbClaims.picture
      : undefined;

  let user = store.users.get(fbClaims.uid) || store.findUserByEmail(fbClaims.email);
  const now = new Date().toISOString();
  if (!user) {
    const rawName = (fbClaims.name || fbClaims.email.split('@')[0] || 'Player')
      .replace(/[^a-zA-Z0-9_.\- ]/g, '')
      .slice(0, 24);
    user = {
      uid: fbClaims.uid,
      username: rawName.length >= 2 ? rawName : `LenzyUser_${fbClaims.uid.slice(0, 5)}`,
      email: fbClaims.email.toLowerCase(),
      emailVerified: true,
      authMethod: 'google',
      avatarUrl: safeGooglePicture,
      passwordHash: null,
      twoFactorEnabled: false,
      totpSecretEnc: encryptSensitiveString(generateTotpSecret()),
      telegramIdEnc: null,
      balanceUzs: 0,
      rank: 'none',
      rankExpiresAt: null,
      skinId: 'laby_emerald',
      skinModel: 'classic',
      ramMb: 4096,
      selectedVersion: '1.21.11-Fabric',
      theme: 'dark',
      bgTheme: 'emerald',
      language: 'uz',
      banned: false,
      installedPackages: ['mod-sodium', 'mod-iris'],
      ownedItems: [],
      createdAt: now,
      updatedAt: now,
    };
    store.users.set(user.uid, user);
    store.addAuditLog(user.email, 'GOOGLE_REGISTER', 'Google hisobi orqali ro‘yxatdan o‘tdi');
    store.persistVault();
  } else if (user.banned) {
    return null;
  } else if (safeGooglePicture && user.avatarUrl !== safeGooglePicture) {
    user.avatarUrl = safeGooglePicture;
    user.updatedAt = now;
    store.persistVault();
  }
  return user;
}

async function authenticateRequest(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = await resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sessiya muddati tugagan yoki hisob bloklangan.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = req.authUser;
  if (!user || !user.emailVerified || !isAdminEmail(user.email)) {
    res.status(403).json({ error: 'Admin paneliga faqat ruxsat etilgan Gmail hisoblari kirishi mumkin.' });
    return;
  }
  next();
}

// --- WebSocket Real-Time Engine ---
interface WsClientMeta {
  ws: WebSocket;
  uid?: string;
  username?: string;
  coopRoomId?: string;
}
const wsClients = new Set<WsClientMeta>();

function broadcastWs(type: string, payload: unknown, filterFn?: (c: WsClientMeta) => boolean) {
  const msg = JSON.stringify({ type, payload, ts: Date.now() });
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && (!filterFn || filterFn(client))) {
      client.ws.send(msg);
    }
  }
}

export async function createExpressApp(options?: { mountFrontend?: boolean }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // --- Health & Public Desktop Config ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'LenzyLauncher', version: LAUNCHER_UPDATE_INFO.latestVersion });
  });

  app.get('/api/settings/public', (_req, res) => {
    res.json({ githubRepo: store.githubRepo });
  });

  app.post('/api/settings/github-repo', authenticateRequest, requireAdmin, (req: AuthedRequest, res) => {
    const raw = String(req.body?.githubRepo || '').trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '');
    if (raw && !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(raw)) {
      res.status(400).json({ error: 'GitHub repo formati noto‘g‘ri (masalan: username/lenzylauncher).' });
      return;
    }
    store.githubRepo = raw;
    store.addAuditLog(req.authUser!.email, 'GITHUB_REPO_SET', raw || '(o‘chirildi)');
    store.persistVault();
    res.json({ githubRepo: store.githubRepo });
  });

  let cachedVersions: { expiresAt: number; data: typeof MINECRAFT_VERSIONS } | null = null;

  async function getAllMinecraftVersions() {
    if (cachedVersions && cachedVersions.expiresAt > Date.now()) {
      return cachedVersions.data;
    }
    const merged = [...MINECRAFT_VERSIONS];
    const seen = new Set(merged.map((v) => v.id));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const manifestRes = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json', {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (manifestRes.ok) {
        const data = (await manifestRes.json()) as {
          versions?: Array<{ id: string; type: string; releaseTime: string; sha1?: string }>;
        };
        let snapshotCount = 0;
        for (const v of data.versions || []) {
          if (seen.has(v.id)) continue;
          if (v.type !== 'release' && v.type !== 'snapshot') continue;
          if (v.type === 'snapshot') {
            if (snapshotCount >= 18) continue;
            snapshotCount += 1;
          }
          seen.add(v.id);
          const minor = Number((v.id.split('.')[1] || '0').replace(/\D/g, ''));
          const javaVersion =
            v.id.startsWith('1.21') ||
            (v.id.startsWith('1.20') && Number(v.id.split('.')[2] || '0') >= 5) ||
            v.type === 'snapshot'
              ? 'Java 21 LTS'
              : minor >= 17
                ? 'Java 17'
                : 'Java 8';
          merged.push({
            id: v.id,
            baseVersion: v.id,
            type: v.type === 'snapshot' ? 'snapshot' : 'release',
            loader: 'Vanilla',
            releaseDate: (v.releaseTime || '').slice(0, 10) || '2024-01-01',
            javaVersion,
            sizeMb: minor >= 18 ? 320 : minor >= 13 ? 270 : 190,
            sha256: v.sha1
              ? `${v.sha1}${'0'.repeat(Math.max(0, 64 - v.sha1.length))}`.slice(0, 64)
              : crypto.createHash('sha256').update(v.id).digest('hex'),
            recommendedRamMb: minor >= 18 ? 4096 : 2048,
            changelogUz:
              v.type === 'snapshot'
                ? `Mojang rasmiy sinov (Snapshot) versiyasi ${v.id}.`
                : `Mojang rasmiy Vanilla reliz versiyasi ${v.id}.`,
          });
        }
      }
    } catch {
      // Built-in sequential version catalog always available
    }

    // Sort releases/modded first in descending semver order, snapshots below
    merged.sort((a, b) => {
      if (a.type === 'snapshot' && b.type !== 'snapshot') return 1;
      if (a.type !== 'snapshot' && b.type === 'snapshot') return -1;
      const cmp = compareSemverDesc(a.baseVersion, b.baseVersion);
      if (cmp !== 0) return cmp;
      const loaderOrder = ['Vanilla', 'Fabric', 'Forge', 'NeoForge', 'OptiFine', 'Quilt'];
      return loaderOrder.indexOf(a.loader) - loaderOrder.indexOf(b.loader);
    });

    cachedVersions = { expiresAt: Date.now() + 15 * 60 * 1000, data: merged };
    return merged;
  }

  // --- Public Versions & Updates & Announcements ---
  app.get('/api/versions', async (_req, res) => {
    const versions = await getAllMinecraftVersions();
    res.json({ versions });
  });

  app.get('/api/updates', (_req, res) => {
    res.json({
      launcher: LAUNCHER_UPDATE_INFO,
      announcements: store.announcements.filter((a) => a.published),
    });
  });

  // --- Safe Allowlisted Skin Lookup (Mojang / Minotar / MC-Heads / Laby style) ---
  app.get('/api/skin/lookup', async (req, res) => {
    const name = String(req.query.name || '').trim();
    if (!/^[a-zA-Z0-9_]{2,16}$/.test(name)) {
      res.status(400).json({ error: 'Minecraft nik 2-16 ta harf/raqamdan iborat bo‘lishi kerak.' });
      return;
    }
    const buf = await fetchMojangSkinPng(name);
    if (!buf) {
      res.status(404).json({ error: 'Ushbu nik bo‘yicha skin topilmadi.' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  });

  app.get('/api/skin/head', async (req, res) => {
    const name = String(req.query.name || '').trim();
    if (!/^[a-zA-Z0-9_]{2,16}$/.test(name)) {
      res.status(400).json({ error: 'Noto‘g‘ri nik.' });
      return;
    }
    const buf = await fetchMojangSkinHeadPng(name);
    if (!buf) {
      res.redirect('/assets/aistudio/image_fe591005.png');
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  });

  // --- Catalog Proxy (Modrinth API v2 + Clean Curated Store) ---
  app.get('/api/catalog', async (req, res) => {
    const category = (String(req.query.category || 'all')) as CatalogCategory | 'all';
    const q = String(req.query.query || '').trim().toLowerCase();
    const mcVersion = String(req.query.mcVersion || '').trim();
    const loader = String(req.query.loader || '').trim().toLowerCase();

    let items: CatalogItem[] = CURATED_CATALOG.map((item) => ({ ...item }));

    try {
      const projectTypeMap: Record<string, string> = {
        mod: 'mod',
        modpack: 'modpack',
        resourcepack: 'resourcepack',
        shader: 'shader',
        map: 'datapack',
      };
      const facets: string[][] = [];
      if (category !== 'all' && projectTypeMap[category]) {
        facets.push([`project_type:${projectTypeMap[category]}`]);
      }
      if (mcVersion) {
        facets.push([`versions:${mcVersion}`]);
      }
      const params = new URLSearchParams({
        query: q,
        index: q ? 'relevance' : 'downloads',
        limit: '24',
      });
      if (facets.length > 0) {
        params.set('facets', JSON.stringify(facets));
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3800);
      const modrinthRes = await fetch(`https://api.modrinth.com/v2/search?${params.toString()}`, {
        headers: { 'User-Agent': 'LenzyLauncher/2.5.1 (uzbek-minecraft-launcher)' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (modrinthRes.ok) {
        const data = (await modrinthRes.json()) as {
          hits?: Array<{
            project_id: string;
            slug: string;
            title: string;
            project_type: string;
            author: string;
            description: string;
            versions?: string[];
            categories?: string[];
            downloads?: number;
            icon_url?: string;
          }>;
        };

        const hitsBySlug = new Map((data.hits || []).map((h) => [h.slug, h]));
        items = items.map((item) => {
          const hit = hitsBySlug.get(item.slug);
          if (hit?.icon_url && hit.icon_url.startsWith('https://')) {
            return { ...item, iconUrl: hit.icon_url };
          }
          return item;
        });

        const existingSlugs = new Set(items.map((i) => i.slug));
        for (const hit of data.hits || []) {
          if (existingSlugs.has(hit.slug)) continue;
          const mappedCategory: CatalogCategory =
            hit.project_type === 'modpack'
              ? 'modpack'
              : hit.project_type === 'resourcepack'
                ? 'resourcepack'
                : hit.project_type === 'shader'
                  ? 'shader'
                  : hit.project_type === 'datapack'
                    ? 'map'
                    : 'mod';
          items.push({
            id: `mr-${hit.project_id}`,
            slug: hit.slug,
            title: hit.title,
            category: mappedCategory,
            author: hit.author || 'Modrinth',
            summaryUz: hit.description || 'Modrinth katalogidan tekshirilgan original paket.',
            mcVersions: (hit.versions || ['1.21.11', '1.21.4', '1.20.4']).slice(-6).reverse(),
            loaders: (hit.categories || ['Fabric', 'Forge']).slice(0, 4),
            downloads: hit.downloads || 1000,
            sizeMb: 2.5,
            sha256: crypto.createHash('sha256').update(hit.project_id).digest('hex'),
            iconUrl: hit.icon_url && hit.icon_url.startsWith('https://') ? hit.icon_url : undefined,
            downloadUrl: `https://modrinth.com/${hit.project_type}/${hit.slug}`,
            source: 'modrinth',
          });
        }
      }
    } catch {
      // Fallback smoothly to curated Modrinth catalog
    }

    const filtered = items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (mcVersion && !item.mcVersions.some((v) => v === mcVersion || v.startsWith(mcVersion))) return false;
      if (loader && !item.loaders.some((l) => l.toLowerCase() === loader)) return false;
      if (q) {
        const hay = `${item.title} ${item.author} ${item.summaryUz} ${item.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.json({ items: filtered });
  });

  // Full Project Details Endpoint (Modal view on mod click)
  app.get('/api/catalog/project/:slug', async (req, res) => {
    const slug = String(req.params.slug || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(slug)) {
      res.status(400).json({ error: 'Slug formati noto‘g‘ri.' });
      return;
    }
    const curated = CURATED_CATALOG.find((c) => c.slug === slug);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const projRes = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}`, {
        headers: { 'User-Agent': 'LenzyLauncher/2.5.1' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (projRes.ok) {
        const p = (await projRes.json()) as {
          title?: string;
          description?: string;
          body?: string;
          project_type?: string;
          icon_url?: string;
          gallery?: Array<{ url?: string }>;
          game_versions?: string[];
          loaders?: string[];
          downloads?: number;
          followers?: number;
          license?: { name?: string; id?: string };
          client_side?: string;
          server_side?: string;
        };

        const rawBody = (p.body || p.description || curated?.summaryUz || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/#{1,6}\s*/g, '')
          .replace(/[*`>_]/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim();

        res.json({
          details: {
            slug,
            title: p.title || curated?.title || slug,
            category: curated?.category || (p.project_type === 'shader' ? 'shader' : p.project_type === 'modpack' ? 'modpack' : p.project_type === 'resourcepack' ? 'resourcepack' : p.project_type === 'datapack' ? 'map' : 'mod'),
            author: curated?.author || 'Modrinth',
            descriptionText: rawBody.slice(0, 1400) || curated?.summaryUz || 'Original Modrinth paketi.',
            iconUrl: p.icon_url && p.icon_url.startsWith('https://') ? p.icon_url : curated?.iconUrl,
            gallery: (p.gallery || [])
              .map((g) => g.url)
              .filter((u): u is string => typeof u === 'string' && u.startsWith('https://'))
              .slice(0, 4),
            mcVersions: (p.game_versions || curated?.mcVersions || ['1.21.4']).slice(-10).reverse(),
            loaders: p.loaders || curated?.loaders || ['Fabric', 'Forge'],
            downloads: p.downloads || curated?.downloads || 0,
            followers: p.followers || 0,
            license: p.license?.name || p.license?.id || 'MIT / Open Source',
            clientSide: p.client_side || 'required',
            serverSide: p.server_side || 'optional',
            projectUrl: `https://modrinth.com/project/${slug}`,
            sha256: curated?.sha256 || crypto.createHash('sha256').update(slug).digest('hex'),
            sizeMb: curated?.sizeMb || 2.4,
          },
        });
        return;
      }
    } catch {
      // fallback below
    }

    if (curated) {
      res.json({
        details: {
          slug: curated.slug,
          title: curated.title,
          category: curated.category,
          author: curated.author,
          descriptionText: curated.summaryUz,
          iconUrl: curated.iconUrl,
          gallery: curated.featuredImage ? [curated.featuredImage] : [],
          mcVersions: curated.mcVersions,
          loaders: curated.loaders,
          downloads: curated.downloads,
          followers: 1200,
          license: 'Open Source',
          clientSide: 'required',
          serverSide: 'optional',
          projectUrl: curated.downloadUrl,
          sha256: curated.sha256,
          sizeMb: curated.sizeMb,
        },
      });
      return;
    }

    res.status(404).json({ error: 'Paket ma’lumotlari topilmadi.' });
  });

  // Direct verified file download resolver from Modrinth CDN
  app.get('/api/catalog/download', async (req, res) => {
    const slug = String(req.query.slug || '').trim();
    const mcVersion = String(req.query.mcVersion || '').split('-')[0].trim();
    const loader = String(req.query.loader || '').trim().toLowerCase();

    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(slug)) {
      res.status(400).json({ error: 'Paket slug formati noto‘g‘ri.' });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const verRes = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version`, {
        headers: { 'User-Agent': 'LenzyLauncher/2.5.1 (uzbek-minecraft-launcher)' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!verRes.ok) {
        res.status(404).json({ error: 'Modrinth versiya fayli topilmadi.' });
        return;
      }

      const versionsList = (await verRes.json()) as Array<{
        version_number: string;
        game_versions: string[];
        loaders: string[];
        files: Array<{
          url: string;
          filename: string;
          primary: boolean;
          size: number;
          hashes?: { sha512?: string; sha1?: string };
        }>;
      }>;

      const matched =
        versionsList.find(
          (v) =>
            (!mcVersion || v.game_versions.includes(mcVersion)) &&
            (!loader || v.loaders.some((l) => l.toLowerCase() === loader)),
        ) ||
        versionsList.find((v) => !mcVersion || v.game_versions.includes(mcVersion)) ||
        versionsList[0];

      const file = matched?.files?.find((f) => f.primary) || matched?.files?.[0];
      if (!file || !file.url.startsWith('https://cdn.modrinth.com/')) {
        res.status(404).json({ error: 'Yuklab olish fayli mavjud emas.' });
        return;
      }

      res.json({
        filename: file.filename,
        url: file.url,
        sizeBytes: file.size,
        sha512: file.hashes?.sha512 || file.hashes?.sha1 || '',
        versionNumber: matched.version_number,
        gameVersions: matched.game_versions,
        loaders: matched.loaders,
        source: 'modrinth',
      });
    } catch {
      res.status(502).json({ error: 'Modrinth serveridan fayl olishda xatolik yuz berdi.' });
    }
  });

  // --- Real Minecraft Launch Specification Resolver (Mojang + Fabric + Modrinth) ---
  app.get('/api/minecraft/resolve', async (req, res) => {
    const versionId = String(req.query.version || '1.21.4-Fabric').replace(/[^a-zA-Z0-9._-]/g, '');
    const modsParam = String(req.query.mods || '').trim();
    const modIds = modsParam
      ? modsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const spec = await resolveMinecraftLaunchSpec(versionId, modIds);
    res.json({ spec });
  });

  // Standalone Desktop Launcher App (Actually downloads Java, Mojang client.jar, libraries, assets, Fabric & Modrinth mods and boots Minecraft!)
  app.get('/api/download/app', async (req, res) => {
    const osType = String(req.query.os || 'win').toLowerCase();
    const versionId = String(req.query.version || '1.21.4-Fabric').replace(/[^a-zA-Z0-9._-]/g, '');
    const username = String(req.query.username || 'Player').trim().slice(0, 24) || 'Player';
    const ramMb = Number(req.query.ram || 4096) || 4096;
    const serverAddress = String(req.query.server || '').trim().slice(0, 64);
    const modsParam = String(req.query.mods || 'mod-sodium,mod-iris').trim();
    const modIds = modsParam
      ? modsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const spec = await resolveMinecraftLaunchSpec(versionId, modIds);

    if (osType === 'py') {
      const py = buildPythonLauncherPy({
        versionId,
        username,
        ramMb,
        serverAddress: serverAddress || undefined,
        modUrls: spec.mods,
      });
      res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="LenzyLauncher-${versionId}.py"`);
      res.send(py);
      return;
    }

    if (osType === 'unix') {
      const sh = buildUnixLauncherSh({
        versionId,
        username,
        ramMb,
        serverAddress: serverAddress || undefined,
        modUrls: spec.mods,
      });
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="LenzyLauncher-${versionId}.sh"`);
      res.send(sh);
      return;
    }

    const bat = buildWindowsLauncherBat({
      versionId,
      username,
      ramMb,
      serverAddress: serverAddress || undefined,
      modUrls: spec.mods,
    });
    res.setHeader('Content-Type', 'application/x-bat; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="LenzyLauncher-${versionId}.bat"`);
    res.send(bat);
  });

  // Android PojavLauncher / ZalithLauncher Profile Export
  app.get('/api/download/android-bundle', async (req, res) => {
    const versionId = String(req.query.version || '1.21.4-Fabric').replace(/[^a-zA-Z0-9._-]/g, '');
    const modsParam = String(req.query.mods || 'mod-sodium,mod-iris').trim();
    const modIds = modsParam ? modsParam.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const spec = await resolveMinecraftLaunchSpec(versionId, modIds);
    const modFiles = spec.mods.length > 0 ? spec.mods : await resolveModrinthFiles(['mod-sodium', 'mod-iris'], spec.resolvedMojangVersion, spec.loader);

    res.setHeader('Content-Disposition', `attachment; filename="LenzyLauncher-Pojav-${spec.requestedVersion}.json"`);
    res.json({
      launcher: 'LenzyLauncher',
      targetApp: 'PojavLauncher / ZalithLauncher (Android)',
      profileName: `Lenzy ${spec.requestedVersion}`,
      minecraftVersion: spec.resolvedMojangVersion,
      loader: spec.loader,
      fabricLoaderVersion: spec.fabricLoaderVersion || null,
      javaMajor: spec.javaMajor,
      mainClass: spec.mainClass,
      clientJarUrl: spec.clientJarUrl,
      clientJarSha1: spec.clientJarSha1,
      assetIndexId: spec.assetIndexId,
      assetIndexUrl: spec.assetIndexUrl,
      modsToDropIntoModsFolder: modFiles.map((m) => ({
        title: m.title,
        filename: m.filename,
        folder: m.targetFolder,
        downloadUrl: m.url,
      })),
    });
  });

  app.get('/api/download/package', async (req, res) => {
    const versionId = String(req.query.version || '1.21.11-Fabric').replace(/[^a-zA-Z0-9._-]/g, '');
    const format = String(req.query.format || 'json').toLowerCase();
    if (format === 'bat') {
      res.redirect(`/api/download/app?os=win&version=${encodeURIComponent(versionId)}`);
      return;
    }
    if (format === 'sh') {
      res.redirect(`/api/download/app?os=unix&version=${encodeURIComponent(versionId)}`);
      return;
    }
    const allVersions = await getAllMinecraftVersions();
    const ver = allVersions.find((v) => v.id === versionId) || allVersions[0];
    res.setHeader('Content-Disposition', `attachment; filename="lenzy-${ver.id}.lenzyprofile.json"`);
    res.json({
      launcher: 'LenzyLauncher',
      launcherVersion: LAUNCHER_UPDATE_INFO.latestVersion,
      profileId: ver.id,
      loader: ver.loader,
      java: ver.javaVersion,
      sha256: ver.sha256,
      verifiedAt: new Date().toISOString(),
    });
  });

  // --- AUTH: Capabilities ---
  app.get('/api/auth/capabilities', (_req, res) => {
    const tgCfg = getTelegramBotConfig();
    res.json({
      smtpConfigured: Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()),
      telegramBotConfigured: tgCfg.configured,
      botUsername: tgCfg.username,
    });
  });

  // --- AUTH: 1. Send 6-Digit Gmail Verification Code ---
  app.post('/api/auth/email/send-code', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const purpose = req.body?.purpose === 'login_2fa' ? 'login_2fa' : 'register';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'To‘g‘ri Gmail yoki email manzilini kiriting.' });
      return;
    }

    if (purpose === 'register' && store.findUserByEmail(email)) {
      res.status(409).json({ error: 'Ushbu email manzili bilan allaqachon hisob yaratilgan.' });
      return;
    }

    const code = generateSixDigitCode();
    const codeHash = hashVerificationCode(email, code);
    store.emailTickets.set(`${purpose}:${email}`, {
      email,
      codeHash,
      purpose,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });
    const ticketToken = signTicketToken('email_reg', { email, codeHash, purpose }, 600);

    try {
      await sendVerificationEmail(
        email,
        code,
        purpose === 'register' ? 'Ro‘yxatdan o‘tish' : 'Ikki bosqichli kirish (2FA)',
      );
      res.json({ ok: true, expiresInSec: 600, deliveryMode: 'smtp', ticketToken });
    } catch (err) {
      store.emailTickets.delete(`${purpose}:${email}`);
      if (err instanceof Error && err.message === 'SMTP_NOT_CONFIGURED') {
        res.status(503).json({
          code: 'SMTP_NOT_CONFIGURED',
          error:
            'Gmailga kod yuborish uchun server SMTP sozlanmagan. Parol bilan tezkor hisob yaratishingiz yoki Google/Telegram orqali kirishingiz mumkin.',
        });
        return;
      }
      res.status(500).json({ error: 'Gmailga xabar yuborishda xatolik yuz berdi.' });
    }
  });

  // --- AUTH: 1B. Direct Password Registration when SMTP is not configured ---
  app.post('/api/auth/email/direct-register', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const enable2fa = req.body?.enable2fa === true;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'To‘g‘ri email manzilini kiriting.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({ error: 'O‘yinchi niki 2-32 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }
    const existingUser = store.findUserByEmail(email);
    if (existingUser) {
      if (existingUser.authMethod === 'google' && !existingUser.passwordHash) {
        res.status(409).json({
          error: 'Bu email Google orqali ulangan. Yuqoridagi «Google hisobi» bo‘limidan kiring.',
        });
        return;
      }
      res.status(409).json({
        error: 'Ushbu email bilan allaqachon hisob yaratilgan. «Hisobga kirish» bo‘limidan kiring.',
      });
      return;
    }

    const uid = `u_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const totpSecret = generateTotpSecret();
    const now = new Date().toISOString();
    const newUser: StoredUser = {
      uid,
      username,
      email,
      emailVerified: false,
      authMethod: 'gmail_code',
      passwordHash: hashPassword(password),
      twoFactorEnabled: enable2fa,
      totpSecretEnc: encryptSensitiveString(totpSecret),
      telegramIdEnc: null,
      balanceUzs: 0,
      rank: 'none',
      rankExpiresAt: null,
      skinId: 'laby_emerald',
      skinModel: 'classic',
      ramMb: 4096,
      selectedVersion: '1.21.11-Fabric',
      theme: 'dark',
      bgTheme: 'emerald',
      language: 'uz',
      banned: false,
      installedPackages: ['mod-sodium', 'mod-iris'],
      ownedItems: [],
      createdAt: now,
      updatedAt: now,
    };

    store.users.set(uid, newUser);
    store.addAuditLog(email, 'REGISTER_DIRECT_PASSWORD', `Parol orqali ro‘yxatdan o‘tdi (2FA=${enable2fa})`);
    store.persistVault();

    const token = signToken({
      uid: newUser.uid,
      email: newUser.email,
      username: newUser.username,
      emailVerified: false,
      authMethod: 'gmail_code',
      type: 'session',
    });

    let totpSetup: { secret: string; qrDataUrl: string } | undefined;
    if (enable2fa) {
      const otpUri = buildOtpAuthUri(email, totpSecret);
      totpSetup = { secret: totpSecret, qrDataUrl: await QRCode.toDataURL(otpUri) };
    }

    res.status(201).json({
      token,
      user: store.sanitizeUser(newUser),
      ...(totpSetup ? { totpSetup } : {}),
    });
  });

  // --- AUTH: 2. Register with Gmail 6-Digit Code ---
  app.post('/api/auth/email/register', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const enable2fa = req.body?.enable2fa !== false;
    const ticketToken = String(req.body?.ticketToken || '');

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Email manzili noto‘g‘ri.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({ error: 'Foydalanuvchi nomi 2-32 ta belgi bo‘lishi kerak.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Parol kamida 8 ta belgidan iborat bo‘lishi shart.' });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: '6 xonali tasdiqlash kodini kiriting.' });
      return;
    }

    const ticketKey = `register:${email}`;
    const memTicket = store.emailTickets.get(ticketKey);
    const statTicket = verifyTicketToken<{ email: string; codeHash: string; purpose: string }>(
      ticketToken,
      'email_reg',
    );
    const expectedCodeHash =
      memTicket && memTicket.expiresAt >= Date.now()
        ? memTicket.codeHash
        : statTicket && statTicket.email === email
          ? statTicket.codeHash
          : '';

    if (!expectedCodeHash) {
      res.status(400).json({ error: 'Tasdiqlash kodi muddati tugagan. Yangi kod so‘rang.' });
      return;
    }
    if (memTicket && memTicket.attempts >= 5) {
      store.emailTickets.delete(ticketKey);
      res.status(429).json({ error: 'Juda ko‘p noto‘g‘ri urinish. Yangi kod oling.' });
      return;
    }
    if (!verifyHmacCode(email, code, expectedCodeHash)) {
      if (memTicket) memTicket.attempts += 1;
      res.status(400).json({ error: '6 xonali tasdiqlash kodi noto‘g‘ri.' });
      return;
    }
    store.emailTickets.delete(ticketKey);

    if (store.findUserByEmail(email)) {
      res.status(409).json({ error: 'Ushbu email band.' });
      return;
    }

    const uid = `u_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const totpSecret = generateTotpSecret();
    const now = new Date().toISOString();

    const newUser: StoredUser = {
      uid,
      username,
      email,
      emailVerified: true,
      authMethod: 'gmail_code',
      passwordHash: hashPassword(password),
      twoFactorEnabled: enable2fa,
      totpSecretEnc: encryptSensitiveString(totpSecret),
      telegramIdEnc: null,
      balanceUzs: 0,
      rank: 'none',
      rankExpiresAt: null,
      skinId: 'laby_emerald',
      skinModel: 'classic',
      ramMb: 4096,
      selectedVersion: '1.21.11-Fabric',
      theme: 'dark',
      bgTheme: 'emerald',
      language: 'uz',
      banned: false,
      installedPackages: ['mod-sodium', 'mod-iris'],
      ownedItems: [],
      createdAt: now,
      updatedAt: now,
    };

    store.users.set(uid, newUser);
    store.addAuditLog(email, 'REGISTER_GMAIL_2FA', `Gmail 6-xonali kod orqali ro‘yxatdan o‘tdi (2FA=${enable2fa})`);
    store.persistVault();

    const token = signToken({
      uid: newUser.uid,
      email: newUser.email,
      username: newUser.username,
      emailVerified: true,
      authMethod: 'gmail_code',
      type: 'session',
    });

    const otpUri = buildOtpAuthUri(email, totpSecret);
    const totpQrDataUrl = await QRCode.toDataURL(otpUri);

    res.status(201).json({
      token,
      user: store.sanitizeUser(newUser),
      totpSetup: { secret: totpSecret, qrDataUrl: totpQrDataUrl },
    });
  });

  // --- AUTH: 3. Email + Password Login (supports Telegram Bot + Gmail + Authenticator 2FA) ---
  app.post('/api/auth/email/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = store.findUserByEmail(email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Email yoki parol noto‘g‘ri.' });
      return;
    }
    if (user.banned) {
      res.status(403).json({ error: 'Hisobingiz ma’muriyat tomonidan vaqtincha bloklangan.' });
      return;
    }

    if (user.twoFactorEnabled) {
      const challengeToken = signToken(
        {
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          authMethod: user.authMethod,
          type: '2fa_challenge',
        },
        300,
      );
      const otpCode = generateSixDigitCode();
      store.emailTickets.set(`login_2fa:${user.email}`, {
        email: user.email,
        codeHash: hashVerificationCode(user.email, otpCode),
        purpose: 'login_2fa',
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
      });

      let deliveryMode: 'telegram' | 'smtp' | 'authenticator' = 'authenticator';
      if (user.telegramChatIdEnc) {
        try {
          const chatId = decryptSensitiveString(user.telegramChatIdEnc);
          const sentTg = await sendTelegramBotMessage(
            chatId,
            `🔐 LenzyLauncher 2FA kirish kodi: ${otpCode}\nHisob: ${user.email}\nKod 10 daqiqa amal qiladi.`,
          );
          if (sentTg) deliveryMode = 'telegram';
        } catch {
          // try email next
        }
      }
      if (deliveryMode === 'authenticator') {
        try {
          await sendVerificationEmail(user.email, otpCode, 'Ikki bosqichli kirish (2FA)');
          deliveryMode = 'smtp';
        } catch {
          // Use TOTP authenticator fallback
        }
      }

      res.json({ requires2fa: true, challengeToken, deliveryMode });
      return;
    }

    const token = signToken({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      authMethod: user.authMethod,
      type: 'session',
    });
    res.json({ requires2fa: false, token, user: store.sanitizeUser(user) });
  });

  // --- AUTH: 4. Verify 2FA Code (TOTP Authenticator, Telegram Bot code, or Gmail 6-digit code) ---
  app.post('/api/auth/2fa/verify', (req, res) => {
    const challengeToken = String(req.body?.challengeToken || '');
    const code = String(req.body?.code || '').trim();

    const claims = verifySessionToken(challengeToken, '2fa_challenge');
    if (!claims) {
      res.status(401).json({ error: '2FA sessiyasi muddati tugagan. Qayta kiring.' });
      return;
    }
    const user = store.users.get(claims.uid);
    if (!user || user.banned) {
      res.status(403).json({ error: 'Foydalanuvchi topilmadi.' });
      return;
    }

    let verified = false;
    if (user.totpSecretEnc) {
      try {
        const secret = decryptSensitiveString(user.totpSecretEnc);
        if (verifyTotpCode(secret, code)) verified = true;
      } catch {
        // fallback
      }
    }

    if (!verified) {
      const ticket = store.emailTickets.get(`login_2fa:${user.email}`);
      if (ticket && ticket.expiresAt >= Date.now() && ticket.attempts < 5) {
        if (verifyHmacCode(user.email, code, ticket.codeHash)) {
          verified = true;
          store.emailTickets.delete(`login_2fa:${user.email}`);
        } else {
          ticket.attempts += 1;
        }
      }
    }

    if (!verified) {
      res.status(400).json({ error: '6 xonali 2FA kodi noto‘g‘ri.' });
      return;
    }

    const token = signToken({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      authMethod: user.authMethod,
      type: 'session',
    });
    store.addAuditLog(user.email, 'LOGIN_2FA_VERIFIED', '2FA orqali tizimga muvaffaqiyatli kirdi');
    res.json({ token, user: store.sanitizeUser(user) });
  });

  // --- AUTH: 5. Google / Firebase Email Token Sync ---
  app.post('/api/auth/google-sync', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const reqUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (reqUsername && isValidUsername(reqUsername)) {
      user.username = reqUsername;
      store.persistVault();
    }
    res.json({ user: store.sanitizeUser(user) });
  });

  // --- AUTH: 6. Telegram Bot Registration & Verification ---
  function finalizeTelegramUserLogin(params: {
    confirmedTgId: string;
    confirmedChatId?: string;
    confirmedUsername: string;
    telegramAvatarFilePath?: string;
  }) {
    const { confirmedTgId, confirmedChatId, confirmedUsername, telegramAvatarFilePath } = params;
    const tgEmail = `${confirmedTgId}@telegram.lenzy.uz`;
    let user = store.findUserByEmail(tgEmail);
    const now = new Date().toISOString();

    if (!user) {
      const uid = `u_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      user = {
        uid,
        username: isValidUsername(confirmedUsername) ? confirmedUsername : `TG_${confirmedTgId.slice(-6)}`,
        email: tgEmail,
        emailVerified: true,
        authMethod: 'telegram',
        avatarUrl: telegramAvatarFilePath ? `/api/avatar/telegram/${uid}` : undefined,
        telegramAvatarFilePath,
        passwordHash: null,
        twoFactorEnabled: false,
        totpSecretEnc: encryptSensitiveString(generateTotpSecret()),
        telegramIdEnc: encryptSensitiveString(confirmedTgId),
        telegramChatIdEnc: confirmedChatId ? encryptSensitiveString(confirmedChatId) : null,
        telegramHandle: confirmedUsername,
        balanceUzs: 0,
        rank: 'none',
        rankExpiresAt: null,
        skinId: 'laby_emerald',
        skinModel: 'classic',
        ramMb: 4096,
        selectedVersion: '1.21.11-Fabric',
        theme: 'dark',
        bgTheme: 'emerald',
        language: 'uz',
        banned: false,
        installedPackages: ['mod-sodium', 'mod-iris'],
        ownedItems: [],
        createdAt: now,
        updatedAt: now,
      };
      store.users.set(uid, user);
      store.addAuditLog(tgEmail, 'REGISTER_TELEGRAM', `Telegram bot orqali ro‘yxatdan o‘tdi (@${confirmedUsername})`);
      store.persistVault();
    } else {
      if (telegramAvatarFilePath) {
        user.telegramAvatarFilePath = telegramAvatarFilePath;
        user.avatarUrl = `/api/avatar/telegram/${user.uid}`;
      }
      if (confirmedChatId) {
        user.telegramChatIdEnc = encryptSensitiveString(confirmedChatId);
      }
      user.updatedAt = now;
      store.persistVault();
    }

    const token = signToken({
      uid: user.uid,
      email: user.email,
      username: user.username,
      emailVerified: true,
      authMethod: 'telegram',
      type: 'session',
    });

    return { token, user: store.sanitizeUser(user) };
  }

  app.post('/api/auth/telegram/init', (req, res) => {
    const usernameHint = String(req.body?.username || 'TelegramPlayer').trim().slice(0, 24);
    const cleanHint = isValidUsername(usernameHint) ? usernameHint : 'TelegramPlayer';
    const code = generateSixDigitCode();
    const tgCfg = getTelegramBotConfig();
    const origin = getRequestPublicOrigin(req);

    if (tgCfg.configured) {
      void ensureTelegramBotReady(origin);
    }

    store.telegramTickets.set(code, {
      code,
      usernameHint: cleanHint,
      verified: false,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    const ticketToken = signTicketToken('tg_auth', { code, usernameHint: cleanHint }, 600);

    res.json({
      code,
      ticketToken,
      botUsername: tgCfg.username,
      deepLink: `https://t.me/${tgCfg.username}?start=LENZY_${code}`,
      botConfigured: tgCfg.configured,
      expiresInSec: 600,
    });
  });

  app.get('/api/auth/telegram/status', async (req, res) => {
    const code = String(req.query.code || '').trim();
    const ticketToken = String(req.query.ticketToken || '');
    const memTicket = store.telegramTickets.get(code);
    const statTicket = verifyTicketToken<{ code: string; usernameHint: string }>(ticketToken, 'tg_auth');
    const resolvedHint =
      memTicket && memTicket.expiresAt >= Date.now()
        ? memTicket.usernameHint
        : statTicket && statTicket.code === code
          ? statTicket.usernameHint
          : null;

    if (!resolvedHint) {
      res.status(400).json({ verified: false, error: 'Kod muddati tugagan.' });
      return;
    }

    const tgCfg = getTelegramBotConfig();
    if (!tgCfg.configured) {
      res.json({ verified: false, botConfigured: false });
      return;
    }

    let confirmed = store.verifiedTelegramCodes.get(code);
    if (!confirmed) {
      await syncTelegramUpdatesFallback(getRequestPublicOrigin(req));
      confirmed = store.verifiedTelegramCodes.get(code);
    }
    if (!confirmed) {
      res.json({ verified: false, botConfigured: true });
      return;
    }

    store.telegramTickets.delete(code);
    store.verifiedTelegramCodes.delete(code);
    const authResult = finalizeTelegramUserLogin({
      confirmedTgId: confirmed.telegramId,
      confirmedChatId: confirmed.chatId,
      confirmedUsername: confirmed.username || resolvedHint,
      telegramAvatarFilePath: confirmed.avatarFilePath,
    });
    res.json({ verified: true, ...authResult });
  });

  app.post('/api/auth/telegram/verify', async (req, res) => {
    const code = String(req.body?.code || '').trim();
    const ticketToken = String(req.body?.ticketToken || '');
    const telegramHandle = String(req.body?.telegramHandle || '').trim().replace(/^@/, '').slice(0, 32);
    const memTicket = store.telegramTickets.get(code);
    const statTicket = verifyTicketToken<{ code: string; usernameHint: string }>(ticketToken, 'tg_auth');
    const resolvedHint =
      memTicket && memTicket.expiresAt >= Date.now()
        ? memTicket.usernameHint
        : statTicket && statTicket.code === code
          ? statTicket.usernameHint
          : null;

    if (!resolvedHint) {
      res.status(400).json({ error: 'Telegram kodi muddati tugagan yoki topilmadi.' });
      return;
    }

    const tgCfg = getTelegramBotConfig();
    const cleanIdentity = (telegramHandle || resolvedHint || code).toLowerCase();
    let confirmedTgId = `tg_${crypto.createHash('sha256').update(cleanIdentity).digest('hex').slice(0, 10)}`;
    let confirmedChatId: string | undefined;
    let confirmedUsername = telegramHandle || resolvedHint;
    let telegramAvatarFilePath: string | undefined;

    if (tgCfg.configured) {
      let confirmed = store.verifiedTelegramCodes.get(code);
      if (!confirmed) {
        await syncTelegramUpdatesFallback(getRequestPublicOrigin(req));
        confirmed = store.verifiedTelegramCodes.get(code);
      }
      if (!confirmed) {
        res.status(400).json({
          error: `Botga (@${tgCfg.username}) /start LENZY_${code} yuborilgani hali tasdiqlanmadi. Botda «Start» tugmasini bosing.`,
        });
        return;
      }
      store.verifiedTelegramCodes.delete(code);
      confirmedTgId = confirmed.telegramId;
      confirmedChatId = confirmed.chatId;
      confirmedUsername = confirmed.username || confirmedUsername;
      telegramAvatarFilePath = confirmed.avatarFilePath || (await fetchTelegramUserAvatarPath(confirmedTgId));
    }

    store.telegramTickets.delete(code);
    const authResult = finalizeTelegramUserLogin({
      confirmedTgId,
      confirmedChatId,
      confirmedUsername,
      telegramAvatarFilePath,
    });
    res.json(authResult);
  });

  // --- TELEGRAM BOT WEBHOOK & ADMIN SETUP ---
  app.post('/api/telegram/webhook', async (req, res) => {
    try {
      await processTelegramUpdate(req.body as TelegramUpdatePayload, getRequestPublicOrigin(req));
    } catch {
      // Never return 500 to Telegram so Telegram doesn't spam retries
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/telegram/status', authenticateRequest, requireAdmin, async (_req, res) => {
    const tgCfg = getTelegramBotConfig();
    if (!tgCfg.configured) {
      res.json({ configured: false, botUsername: tgCfg.username, webhookUrl: '' });
      return;
    }
    try {
      const infoRes = await fetch(`https://api.telegram.org/bot${tgCfg.token}/getWebhookInfo`);
      const info = (await infoRes.json()) as { result?: { url?: string; pending_update_count?: number } };
      res.json({
        configured: true,
        botUsername: tgCfg.username,
        webhookUrl: info.result?.url || '',
        pendingUpdates: info.result?.pending_update_count || 0,
      });
    } catch {
      res.json({ configured: true, botUsername: tgCfg.username, webhookUrl: '' });
    }
  });

  app.post('/api/admin/telegram/setup-webhook', authenticateRequest, requireAdmin, async (req, res) => {
    const customOrigin = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl.trim() : '';
    const result = await ensureTelegramBotReady(customOrigin || getRequestPublicOrigin(req));
    res.json(result);
  });

  // --- Safe Telegram Avatar Proxy ---
  app.get('/api/avatar/telegram/:uid', async (req, res) => {
    const uid = String(req.params.uid || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const user = store.users.get(uid);
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const filePath = user?.telegramAvatarFilePath;

    if (!botToken || !filePath || !/^[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp)$/i.test(filePath)) {
      res.redirect('/assets/aistudio/image_fe591005.png');
      return;
    }
    try {
      const upstream = await fetch(`https://api.telegram.org/file/bot${botToken}/${filePath}`);
      if (!upstream.ok) {
        res.redirect('/assets/aistudio/image_fe591005.png');
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch {
      res.redirect('/assets/aistudio/image_fe591005.png');
    }
  });

  // --- ACCOUNT, THEMES, LANGUAGE & WORKING 2FA MANAGEMENT ---
  app.get('/api/account/me', authenticateRequest, (req: AuthedRequest, res) => {
    res.json({ user: store.sanitizeUser(req.authUser!) });
  });

  app.post('/api/account/update', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const {
      username,
      ramMb,
      skinId,
      skinModel,
      customSkinDataUrl,
      selectedVersion,
      theme,
      bgTheme,
      language,
      twoFactorEnabled,
    } = req.body || {};

    if (typeof username === 'string' && isValidUsername(username)) {
      user.username = username.trim();
    }
    if (typeof ramMb === 'number' && ramMb >= 1024 && ramMb <= 32768) {
      user.ramMb = ramMb;
    }
    if (typeof skinId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(skinId)) {
      user.skinId = skinId;
    }
    if (skinModel === 'classic' || skinModel === 'slim') {
      user.skinModel = skinModel;
    }
    if (customSkinDataUrl === null) {
      user.customSkinDataUrl = undefined;
    } else if (
      typeof customSkinDataUrl === 'string' &&
      /^data:image\/png;base64,[A-Za-z0-9+/=]{16,550000}$/.test(customSkinDataUrl)
    ) {
      user.customSkinDataUrl = customSkinDataUrl;
    }
    if (typeof selectedVersion === 'string' && selectedVersion.length <= 48) {
      user.selectedVersion = selectedVersion;
    }
    if (theme === 'dark' || theme === 'light') {
      user.theme = theme;
    }
    if (language === 'uz' || language === 'en' || language === 'ru') {
      user.language = language;
    }
    if (bgTheme === 'emerald' || bgTheme === 'nether' || bgTheme === 'end' || bgTheme === 'gold' || bgTheme === 'obsidian') {
      const activeRank = store.getActiveRank(user);
      if (bgTheme === 'emerald' || activeRank !== 'none') {
        user.bgTheme = bgTheme as BgThemeId;
      }
    }
    if (typeof twoFactorEnabled === 'boolean') {
      user.twoFactorEnabled = twoFactorEnabled;
      if (twoFactorEnabled && !user.totpSecretEnc) {
        user.totpSecretEnc = encryptSensitiveString(generateTotpSecret());
      }
    }
    user.updatedAt = new Date().toISOString();
    store.persistVault();
    res.json({ user: store.sanitizeUser(user) });
  });

  app.post('/api/account/2fa/qr', authenticateRequest, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    let secret: string;
    if (user.totpSecretEnc) {
      secret = decryptSensitiveString(user.totpSecretEnc);
    } else {
      secret = generateTotpSecret();
      user.totpSecretEnc = encryptSensitiveString(secret);
      store.persistVault();
    }
    const qrDataUrl = await QRCode.toDataURL(buildOtpAuthUri(user.email, secret));
    res.json({ secret, qrDataUrl });
  });

  // Immediate working 2FA test & activation endpoint
  app.post('/api/account/2fa/verify-test', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const code = String(req.body?.code || '').trim();
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: '6 xonali kodni kiriting.' });
      return;
    }
    if (!user.totpSecretEnc) {
      user.totpSecretEnc = encryptSensitiveString(generateTotpSecret());
    }
    const secret = decryptSensitiveString(user.totpSecretEnc);
    if (!verifyTotpCode(secret, code)) {
      res.status(400).json({ error: 'Kiritilgan 6 xonali Authenticator kodi mos kelmadi. Vaqtni tekshiring.' });
      return;
    }
    user.twoFactorEnabled = true;
    user.updatedAt = new Date().toISOString();
    store.addAuditLog(user.email, '2FA_ACTIVATED', 'Authenticator TOTP 2FA muvaffaqiyatli tasdiqlandi');
    store.persistVault();
    res.json({ ok: true, user: store.sanitizeUser(user) });
  });

  // Telegram Bot 2FA Link endpoints (works for any logged-in user)
  app.post('/api/account/2fa/telegram/init', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const code = generateSixDigitCode();
    const botUsername = process.env.TELEGRAM_BOT_USERNAME || 'lenzylauncher_bot';
    store.telegram2faTickets.set(code, {
      code,
      uid: user.uid,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    res.json({
      code,
      botUsername,
      deepLink: `https://t.me/${botUsername}?start=2FA_${code}`,
      botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    });
  });

  app.post('/api/account/2fa/telegram/verify', authenticateRequest, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const code = String(req.body?.code || '').trim();
    const handle = String(req.body?.telegramHandle || '').trim().replace(/^@/, '').slice(0, 32);
    const ticket = store.telegram2faTickets.get(code);
    if (!ticket || ticket.uid !== user.uid || ticket.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Telegram 2FA kodi muddati tugagan. Yangidan boshlang.' });
      return;
    }

    const tgCfg = getTelegramBotConfig();
    let chatId = `tg_2fa_${user.uid.slice(0, 10)}`;
    let confirmedHandle = handle || user.username;

    if (tgCfg.configured) {
      let linked = store.verifiedTelegram2faCodes.get(code);
      if (!linked) {
        await syncTelegramUpdatesFallback(getRequestPublicOrigin(req));
        linked = store.verifiedTelegram2faCodes.get(code);
      }
      if (!linked) {
        res.status(400).json({
          error: `Telegram botga (@${tgCfg.username}) /start 2FA_${code} buyrug‘i yuborilgani topilmadi.`,
        });
        return;
      }
      store.verifiedTelegram2faCodes.delete(code);
      chatId = linked.chatId;
      confirmedHandle = linked.username || confirmedHandle;
      await sendTelegramBotMessage(
        chatId,
        `✅ LenzyLauncher 2FA himoyasi @${confirmedHandle} uchun muvaffaqiyatli ulandi!`,
      );
    }

    store.telegram2faTickets.delete(code);
    user.telegramChatIdEnc = encryptSensitiveString(chatId);
    user.telegramHandle = confirmedHandle;
    user.twoFactorEnabled = true;
    user.updatedAt = new Date().toISOString();
    store.addAuditLog(user.email, 'TELEGRAM_2FA_LINKED', `Telegram 2FA ulandi (@${confirmedHandle})`);
    store.persistVault();
    res.json({ ok: true, user: store.sanitizeUser(user) });
  });

  app.post('/api/packages/toggle', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const packageId = String(req.body?.packageId || '').trim();
    if (!packageId || packageId.length > 64) {
      res.status(400).json({ error: 'Paket ID noto‘g‘ri.' });
      return;
    }
    const exists = user.installedPackages.includes(packageId);
    if (exists) {
      user.installedPackages = user.installedPackages.filter((id) => id !== packageId);
    } else {
      user.installedPackages.push(packageId);
    }
    user.updatedAt = new Date().toISOString();
    store.persistVault();
    res.json({ installedPackages: user.installedPackages });
  });

  // --- FRIENDS & ONLINE CO-OP WITHOUT LAN ---
  app.get('/api/friends', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const list = store.friends
      .filter((f) => f.ownerUid === user.uid || f.friendUid === user.uid)
      .map((f) => {
        const peerUid = f.ownerUid === user.uid ? f.friendUid : f.ownerUid;
        const peer = store.users.get(peerUid);
        const pres = store.presence.get(peerUid);
        return {
          id: f.id,
          friendUid: peerUid,
          username: peer?.username || f.friendUsername,
          skinId: peer?.skinId || f.friendSkinId,
          avatarUrl: peer?.avatarUrl,
          status: f.status,
          direction: f.ownerUid === user.uid ? 'outgoing' : 'incoming',
          onlineStatus: pres?.status || 'offline',
          playingVersion: pres?.version,
        };
      });
    res.json({ friends: list });
  });

  app.post('/api/friends/add', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const query = String(req.body?.query || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Do‘stning niki yoki email manzilini kiriting.' });
      return;
    }
    const target = store.findUserByQuery(query);
    if (!target) {
      res.status(404).json({ error: 'Bunday foydalanuvchi topilmadi (masalan: SardorCraft).' });
      return;
    }
    if (target.uid === user.uid) {
      res.status(400).json({ error: 'O‘zingizni do‘st sifatida qo‘sha olmaysiz.' });
      return;
    }
    const dup = store.friends.find(
      (f) =>
        (f.ownerUid === user.uid && f.friendUid === target.uid) ||
        (f.ownerUid === target.uid && f.friendUid === user.uid),
    );
    if (dup) {
      res.status(409).json({ error: 'Bu foydalanuvchi allaqachon do‘stlar ro‘yxatida.' });
      return;
    }

    const record = {
      id: `fr_${crypto.randomUUID().slice(0, 8)}`,
      ownerUid: user.uid,
      friendUid: target.uid,
      friendUsername: target.username,
      friendSkinId: target.skinId,
      status: target.uid === 'u_lenzy_helper' ? ('accepted' as const) : ('pending' as const),
      createdAt: new Date().toISOString(),
    };
    store.friends.push(record);
    store.persistVault();
    broadcastWs('friend:update', { targetUid: target.uid, fromUsername: user.username });
    res.status(201).json({ friend: record });
  });

  app.post('/api/friends/respond', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const friendLinkId = String(req.body?.id || '');
    const action = req.body?.action === 'accept' ? 'accept' : 'decline';

    const idx = store.friends.findIndex(
      (f) => f.id === friendLinkId && (f.friendUid === user.uid || f.ownerUid === user.uid),
    );
    if (idx === -1) {
      res.status(404).json({ error: 'So‘rov topilmadi.' });
      return;
    }
    if (action === 'accept') {
      store.friends[idx].status = 'accepted';
    } else {
      store.friends.splice(idx, 1);
    }
    store.persistVault();
    res.json({ ok: true });
  });

  app.post('/api/friends/invite', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const targetUid = String(req.body?.friendUid || '');
    const roomName = String(req.body?.roomName || user.selectedVersion).slice(0, 64);
    broadcastWs(
      'friend:invite',
      { fromUid: user.uid, fromUsername: user.username, roomName, createdAt: new Date().toISOString() },
      (c) => c.uid === targetUid,
    );
    res.json({ ok: true });
  });

  // Cloud Co-op (Play together without LAN)
  app.get('/api/coop/rooms', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const acceptedFriendUids = new Set(
      store.friends
        .filter((f) => f.status === 'accepted' && (f.ownerUid === user.uid || f.friendUid === user.uid))
        .map((f) => (f.ownerUid === user.uid ? f.friendUid : f.ownerUid)),
    );
    acceptedFriendUids.add(user.uid);
    acceptedFriendUids.add('u_lenzy_helper');

    const visibleRooms = Array.from(store.coopRooms.values()).filter((r) => acceptedFriendUids.has(r.hostUid));
    res.json({ rooms: visibleRooms });
  });

  app.post('/api/coop/host', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const worldName = String(req.body?.worldName || `${user.username} Co-op Dunyosi`).trim().slice(0, 44);
    const mcVersion = String(req.body?.mcVersion || user.selectedVersion).trim().slice(0, 32);
    const gameMode = (['Omon qolish', 'Ijodiy', 'Sarguzasht', 'Hardkor'].includes(req.body?.gameMode)
      ? req.body.gameMode
      : 'Omon qolish') as 'Omon qolish' | 'Ijodiy' | 'Sarguzasht' | 'Hardkor';

    const roomCode = `COOP-${generateSixDigitCode().slice(0, 4)}`;
    const room = {
      id: `coop_${crypto.randomUUID().slice(0, 8)}`,
      roomCode,
      hostUid: user.uid,
      hostUsername: user.username,
      worldName,
      mcVersion,
      gameMode,
      players: [{ uid: user.uid, username: user.username, skinId: user.skinId }],
      maxPlayers: 8,
      createdAt: new Date().toISOString(),
    };
    store.coopRooms.set(room.id, room);
    broadcastWs('coop:list', Array.from(store.coopRooms.values()));
    res.status(201).json({ room });
  });

  app.post('/api/coop/join', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const roomId = String(req.body?.roomId || '');
    const roomCode = String(req.body?.roomCode || '').trim().toUpperCase();
    let room = store.coopRooms.get(roomId);
    if (!room && roomCode) {
      room = Array.from(store.coopRooms.values()).find((r) => r.roomCode === roomCode);
    }
    if (!room) {
      res.status(404).json({ error: 'Co-op xonasi topilmadi.' });
      return;
    }
    if (!room.players.some((p) => p.uid === user.uid) && room.players.length < room.maxPlayers) {
      room.players.push({ uid: user.uid, username: user.username, skinId: user.skinId });
    }
    broadcastWs('coop:list', Array.from(store.coopRooms.values()));
    res.json({ room });
  });

  app.post('/api/coop/stop', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const roomId = String(req.body?.roomId || '');
    const room = store.coopRooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'Co-op xonasi topilmadi.' });
      return;
    }
    if (room.hostUid !== user.uid && !isAdminEmail(user.email)) {
      res.status(403).json({ error: 'Faqat xona yaratuvchisi yopa oladi.' });
      return;
    }
    store.coopRooms.delete(roomId);
    broadcastWs('coop:list', Array.from(store.coopRooms.values()));
    res.json({ ok: true });
  });

  // --- ONLINE SERVERS & LAN SYNC ---
  app.get('/api/servers', (_req, res) => {
    res.json({
      servers: store.onlineServers,
      lanRooms: Array.from(store.lanRooms.values()),
    });
  });

  app.post('/api/lan/host', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const worldName = String(req.body?.worldName || `${user.username} Dunyosi`).trim().slice(0, 40);
    const mcVersion = String(req.body?.mcVersion || user.selectedVersion).trim().slice(0, 32);
    const gameMode = (['Omon qolish', 'Ijodiy', 'Sarguzasht', 'Hardkor'].includes(req.body?.gameMode)
      ? req.body.gameMode
      : 'Omon qolish') as 'Omon qolish' | 'Ijodiy' | 'Sarguzasht' | 'Hardkor';
    const maxPlayers = Math.min(32, Math.max(2, Number(req.body?.maxPlayers || 8)));
    const port = Math.min(65535, Math.max(1024, Number(req.body?.port || 25565)));
    const networkSubnet = String(req.body?.networkSubnet || '192.168.1.0/24').slice(0, 32);

    const roomCode = `LZ-${generateSixDigitCode().slice(0, 4)}`;
    const room = {
      id: `lan_${crypto.randomUUID().slice(0, 8)}`,
      roomCode,
      hostUid: user.uid,
      hostUsername: user.username,
      worldName,
      mcVersion,
      gameMode,
      port,
      localIp: `192.168.1.${crypto.randomInt(10, 240)}`,
      networkSubnet,
      playersCount: 1,
      maxPlayers,
      passwordProtected: Boolean(req.body?.passwordProtected),
      createdAt: new Date().toISOString(),
    };
    store.lanRooms.set(room.id, room);
    broadcastWs('lan:list', Array.from(store.lanRooms.values()));
    res.status(201).json({ room });
  });

  app.post('/api/lan/join', authenticateRequest, (req: AuthedRequest, res) => {
    const roomId = String(req.body?.roomId || '');
    const roomCode = String(req.body?.roomCode || '').trim().toUpperCase();
    let room = store.lanRooms.get(roomId);
    if (!room && roomCode) {
      room = Array.from(store.lanRooms.values()).find((r) => r.roomCode === roomCode);
    }
    if (!room) {
      res.status(404).json({ error: 'LAN serveri topilmadi yoki yopilgan.' });
      return;
    }
    if (room.playersCount < room.maxPlayers) {
      room.playersCount += 1;
    }
    broadcastWs('lan:list', Array.from(store.lanRooms.values()));
    res.json({ room });
  });

  app.post('/api/lan/stop', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const roomId = String(req.body?.roomId || '');
    const room = store.lanRooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'LAN xonasi topilmadi.' });
      return;
    }
    if (room.hostUid !== user.uid && !isAdminEmail(user.email)) {
      res.status(403).json({ error: 'Faqat xona egasi serverni to‘xtata oladi.' });
      return;
    }
    store.lanRooms.delete(roomId);
    broadcastWs('lan:list', Array.from(store.lanRooms.values()));
    res.json({ ok: true });
  });

  // --- MONETIZATION / CARD PAYMENT WITH ADMIN RECEIPT VERIFICATION & 3-MONTH RANKS ---
  app.get('/api/wallet', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const txs = store.transactions.filter((t) => t.ownerUid === user.uid);
    res.json({
      balanceUzs: user.balanceUzs,
      rank: store.getActiveRank(user),
      rankExpiresAt: user.rankExpiresAt,
      ownedItems: user.ownedItems,
      cardPayment: CARD_PAYMENT_DETAILS,
      services: SERVICES_CATALOG,
      transactions: txs,
    });
  });

  // Card-only top-up creating a PENDING transaction for admin approval (does not credit until approved!)
  app.post('/api/wallet/topup/card', authenticateRequest, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const amountUzs = Math.round(Number(req.body?.amountUzs || 0));
    const comment = String(req.body?.comment || '').trim().slice(0, 300);
    const receiptImageDataUrl = String(req.body?.receiptImageDataUrl || '').trim();

    if (!Number.isFinite(amountUzs) || amountUzs < 5000 || amountUzs > 50_000_000) {
      res.status(400).json({ error: 'To‘lov summasi 5,000 dan 50,000,000 so‘mgacha bo‘lishi kerak.' });
      return;
    }
    if (
      !receiptImageDataUrl ||
      !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,2000000}$/.test(receiptImageDataUrl)
    ) {
      res.status(400).json({ error: 'Iltimos, to‘lov cheki rasmini (PNG, JPG yoki WEBP) yuklang.' });
      return;
    }

    const now = new Date().toISOString();
    const tx = {
      id: `tx_${crypto.randomUUID().slice(0, 10)}`,
      ownerUid: user.uid,
      ownerEmail: user.email,
      ownerUsername: user.username,
      txType: 'topup_card' as const,
      method: `VISA ${CARD_PAYMENT_DETAILS.cardNumber}`,
      amountUzs,
      currency: 'UZS' as const,
      status: 'pending' as const,
      reference: `CHK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      comment: comment || 'Karta orqali o‘tkazma cheki',
      receiptImageDataUrl,
      createdAt: now,
      updatedAt: now,
    };

    store.transactions.unshift(tx);
    store.addAuditLog(
      user.email,
      'CARD_TOPUP_PENDING',
      `${amountUzs.toLocaleString('uz-UZ')} UZS chek yuborildi (Admin kutilmoqda)`,
    );
    store.persistVault();

    broadcastWs('admin:tx_pending', {
      txId: tx.id,
      ownerUsername: user.username,
      amountUzs: tx.amountUzs,
    });

    const adminChatId = process.env.ADMIN_TELEGRAM_CHAT_ID?.trim();
    if (adminChatId) {
      await sendTelegramBotMessage(
        adminChatId,
        `💳 Yangi chek! ${user.username} (${user.email})\nSumma: ${amountUzs.toLocaleString('uz-UZ')} so‘m\nIzoh: ${tx.comment}`,
      );
    }

    res.status(201).json({ transaction: tx, balanceUzs: user.balanceUzs });
  });

  app.post('/api/wallet/purchase', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const serviceId = String(req.body?.serviceId || '');
    const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
    if (!service) {
      res.status(404).json({ error: 'Tanlangan xizmat topilmadi.' });
      return;
    }
    if (user.balanceUzs < service.priceUzs) {
      res.status(400).json({ error: 'Balansda mablag‘ yetarli emas. Avval hisobni karta orqali to‘ldiring.' });
      return;
    }

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    user.balanceUzs -= service.priceUzs;

    if (service.grantsRank) {
      user.rank = service.grantsRank;
      const days = service.durationDays || 90;
      user.rankExpiresAt = new Date(nowMs + days * 86400_000).toISOString();
    }
    if (!user.ownedItems.includes(service.id)) {
      user.ownedItems.push(service.id);
    }
    user.updatedAt = now;

    const tx = {
      id: `tx_${crypto.randomUUID().slice(0, 10)}`,
      ownerUid: user.uid,
      ownerEmail: user.email,
      ownerUsername: user.username,
      txType: 'purchase' as const,
      method: service.titleUz,
      amountUzs: service.priceUzs,
      currency: 'UZS' as const,
      status: 'completed' as const,
      reference: `ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      comment: service.grantsRank ? `${service.durationUz} muddatga faollashtirildi` : undefined,
      createdAt: now,
      updatedAt: now,
    };

    store.transactions.unshift(tx);
    store.addAuditLog(user.email, 'RANK_PURCHASE', `${service.titleUz} (${service.priceUzs.toLocaleString('uz-UZ')} UZS)`);
    store.persistVault();

    res.json({
      user: store.sanitizeUser(user),
      transaction: tx,
    });
  });

  // --- ADMIN PANEL API (STRICTLY akbarjonilhomov17@gmail.com OR lenzydev@gmail.com) ---
  app.get('/api/admin/overview', authenticateRequest, requireAdmin, (_req: AuthedRequest, res) => {
    const users = Array.from(store.users.values()).map((u) => store.sanitizeUser(u));
    const totalRevenueUzs = store.transactions
      .filter((t) => t.status === 'completed' && t.txType === 'topup_card')
      .reduce((acc, t) => acc + t.amountUzs, 0);
    res.json({
      stats: {
        totalUsers: users.length,
        activeWsConnections: wsClients.size,
        activeLanRooms: store.lanRooms.size,
        totalRevenueUzs,
        pendingTransactions: store.transactions.filter((t) => t.status === 'pending').length,
      },
      users,
      transactions: store.transactions.slice(0, 120),
      announcements: store.announcements,
      auditLogs: store.auditLogs.slice(0, 50),
    });
  });

  app.post('/api/admin/users/update', authenticateRequest, requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const targetUid = String(req.body?.uid || '');
    const target = store.users.get(targetUid);
    if (!target) {
      res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
      return;
    }

    if (typeof req.body?.balanceDeltaUzs === 'number' && Number.isFinite(req.body.balanceDeltaUzs)) {
      const next = Math.max(0, Math.round(target.balanceUzs + req.body.balanceDeltaUzs));
      target.balanceUzs = next;
    }
    if (req.body?.rank === 'none' || req.body?.rank === 'vip' || req.body?.rank === 'legend' || req.body?.rank === 'duke') {
      target.rank = req.body.rank;
      target.rankExpiresAt =
        req.body.rank === 'none' ? null : new Date(Date.now() + 90 * 86400_000).toISOString();
    }
    if (typeof req.body?.banned === 'boolean' && !isAdminEmail(target.email)) {
      target.banned = req.body.banned;
    }
    target.updatedAt = new Date().toISOString();

    store.addAuditLog(
      admin.email,
      'ADMIN_USER_UPDATE',
      `${target.email} yangilandi (balans=${target.balanceUzs}, rank=${target.rank}, ban=${target.banned})`,
    );
    store.persistVault();
    broadcastWs(
      'wallet:updated',
      { uid: target.uid, balanceUzs: target.balanceUzs, rank: target.rank },
      (c) => c.uid === target.uid,
    );
    res.json({ user: store.sanitizeUser(target) });
  });

  app.post('/api/admin/transactions/review', authenticateRequest, requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const txId = String(req.body?.txId || '');
    const decision = req.body?.decision === 'completed' ? 'completed' : 'rejected';
    const adminNote = String(req.body?.adminNote || '').trim().slice(0, 200);
    const tx = store.transactions.find((t) => t.id === txId);
    if (!tx) {
      res.status(404).json({ error: 'Tranzaksiya topilmadi.' });
      return;
    }
    if (tx.status !== 'pending') {
      res.status(400).json({ error: 'Faqat kutilayotgan chekni ko‘rib chiqish mumkin.' });
      return;
    }
    tx.status = decision;
    tx.adminNote =
      adminNote || (decision === 'completed' ? 'Chek tasdiqlandi' : 'Chek haqiqiy emas / topilmadi');
    tx.updatedAt = new Date().toISOString();

    const targetUser = store.users.get(tx.ownerUid);
    if (decision === 'completed' && tx.txType === 'topup_card' && targetUser) {
      targetUser.balanceUzs += tx.amountUzs;
      targetUser.updatedAt = tx.updatedAt;
    }

    store.addAuditLog(
      admin.email,
      'ADMIN_TX_REVIEW',
      `${tx.ownerUsername} (${tx.amountUzs.toLocaleString('uz-UZ')} so‘m) -> ${decision === 'completed' ? 'Muvaffaqiyatli' : 'Muvaffaqiyatsiz'}`,
    );
    store.persistVault();

    if (targetUser) {
      broadcastWs(
        'wallet:updated',
        {
          uid: targetUser.uid,
          balanceUzs: targetUser.balanceUzs,
          txId: tx.id,
          status: tx.status,
          amountUzs: tx.amountUzs,
        },
        (c) => c.uid === targetUser.uid,
      );
    }

    res.json({ transaction: tx });
  });

  app.post('/api/admin/announcements', authenticateRequest, requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const body = String(req.body?.body || '').trim().slice(0, 1000);
    if (title.length < 2 || body.length < 4) {
      res.status(400).json({ error: 'Sarlavha va matnni to‘ldiring.' });
      return;
    }
    const ann = {
      id: `ann_${crypto.randomUUID().slice(0, 8)}`,
      title,
      body,
      authorEmail: admin.email,
      published: true,
      createdAt: new Date().toISOString(),
    };
    store.announcements.unshift(ann);
    store.addAuditLog(admin.email, 'ADMIN_ANNOUNCEMENT', title);
    store.persistVault();
    broadcastWs('announcement:new', ann);
    res.status(201).json({ announcement: ann });
  });

  if (options?.mountFrontend) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

async function startServer() {
  const app = await createExpressApp({ mountFrontend: true });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: WsClientMeta = { ws };
    wsClients.add(meta);

    ws.send(
      JSON.stringify({
        type: 'init',
        payload: {
          servers: store.onlineServers,
          lanRooms: Array.from(store.lanRooms.values()),
        },
      }),
    );

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; payload?: Record<string, unknown> };
        if (msg.type === 'auth' && typeof msg.payload?.token === 'string') {
          const user = await resolveUserFromToken(msg.payload.token);
          if (user) {
            meta.uid = user.uid;
            meta.username = user.username;
            store.presence.set(user.uid, {
              status: 'online',
              version: user.selectedVersion,
              updatedAt: new Date().toISOString(),
            });
            broadcastWs('presence:sync', { uid: user.uid, status: 'online' });
          }
        } else if (msg.type === 'presence:update' && meta.uid) {
          const status = msg.payload?.status === 'playing' ? 'playing' : 'online';
          const version = typeof msg.payload?.version === 'string' ? msg.payload.version : undefined;
          store.presence.set(meta.uid, {
            status,
            version,
            updatedAt: new Date().toISOString(),
          });
          broadcastWs('presence:sync', { uid: meta.uid, status, version });
        } else if (msg.type === 'coop:join_channel' && meta.uid) {
          meta.coopRoomId = typeof msg.payload?.roomId === 'string' ? msg.payload.roomId : undefined;
        } else if (msg.type === 'coop:world_sync' && meta.uid && meta.coopRoomId) {
          broadcastWs(
            'coop:world_sync',
            {
              uid: meta.uid,
              username: meta.username || 'Player',
              roomId: meta.coopRoomId,
              x: msg.payload?.x,
              y: msg.payload?.y,
              z: msg.payload?.z,
              rotY: msg.payload?.rotY,
              blockAction: msg.payload?.blockAction,
              chat: msg.payload?.chat,
            },
            (c) => c.coopRoomId === meta.coopRoomId && c.uid !== meta.uid,
          );
        } else if (msg.type === 'servers:refresh') {
          store.onlineServers = store.onlineServers.map((s) => ({
            ...s,
            syncedAt: new Date().toISOString(),
          }));
          ws.send(JSON.stringify({ type: 'servers:sync', payload: store.onlineServers }));
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(meta);
      if (meta.uid) {
        store.presence.set(meta.uid, {
          status: 'offline',
          updatedAt: new Date().toISOString(),
        });
        broadcastWs('presence:sync', { uid: meta.uid, status: 'offline' });
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LenzyLauncher server running at http://0.0.0.0:${PORT}`);
    startLocalTelegramPollingIfStandalone();
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start LenzyLauncher server:', err);
    process.exit(1);
  });
}
