const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const AdmZip = require('adm-zip');

const USER_AGENT = 'LenzyLauncher-Desktop/2.5.2';

function getMcDir() {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, '.lenzymc');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'lenzymc');
  }
  return path.join(os.homedir(), '.lenzymc');
}

function getMojangOsName() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'osx';
  return 'linux';
}

function parseVersionAndLoader(versionId) {
  const loaders = ['Fabric', 'Forge', 'NeoForge', 'OptiFine', 'Quilt', 'Vanilla'];
  for (const l of loaders) {
    if (versionId.endsWith(`-${l}`)) {
      return { baseVersion: versionId.slice(0, -(l.length + 1)), loader: l };
    }
  }
  return { baseVersion: versionId, loader: 'Vanilla' };
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}

async function downloadFile(url, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`Yuklash xatosi (${res.status}): ${url}`);
  const arr = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, arr);
}

function findJavaBinary(mcDir, reqJava) {
  const isWin = process.platform === 'win32';
  const exeName = isWin ? 'javaw.exe' : 'java';
  const runtimeDir = path.join(mcDir, 'runtime', `java${reqJava}`);

  const candidates = [
    path.join(runtimeDir, 'bin', exeName),
    path.join(runtimeDir, 'Contents', 'Home', 'bin', exeName),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  try {
    const out = execFileSync('java', ['-version'], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    const text = String(out || '');
    const matchVer =
      reqJava === 8 ? text.includes('1.8.') : text.includes(`"${reqJava}.`) || text.includes(` ${reqJava}.`);
    if (matchVer) return 'java';
  } catch {
    // system java not compatible or missing
  }
  return null;
}

async function ensureJava(mcDir, reqJava, onProgress) {
  const existing = findJavaBinary(mcDir, reqJava);
  if (existing) return existing;

  onProgress({
    percent: 18,
    stage: `Java ${reqJava} yuklanmoqda...`,
    detail: `Adoptium Eclipse Temurin Java ${reqJava} (~45 MB) o‘rnatilmoqda`,
  });

  const osSlug = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const archSlug = process.arch === 'arm64' ? 'aarch64' : 'x64';
  const ext = process.platform === 'win32' ? 'zip' : 'tar.gz';
  const url = `https://api.adoptium.net/v3/binary/latest/${reqJava}/ga/${osSlug}/${archSlug}/jre/hotspot/normal/eclipse`;

  const tmpDir = path.join(mcDir, 'runtime', '_tmp');
  const destRuntime = path.join(mcDir, 'runtime', `java${reqJava}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(destRuntime, { recursive: true });

  const archivePath = path.join(tmpDir, `jre.${ext}`);
  await downloadFile(url, archivePath);

  onProgress({
    percent: 30,
    stage: `Java ${reqJava} ochilmoqda...`,
    detail: 'Arxiv fayllari chiqarilmoqda',
  });

  if (ext === 'zip') {
    const zip = new AdmZip(archivePath);
    zip.extractAllTo(tmpDir, true);
    fs.unlinkSync(archivePath);
    const subdirs = fs
      .readdirSync(tmpDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => path.join(tmpDir, d.name));
    if (subdirs[0]) {
      fs.cpSync(subdirs[0], destRuntime, { recursive: true, force: true });
    }
  } else {
    execFileSync('tar', ['-xzf', archivePath, '-C', destRuntime, '--strip-components=1']);
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
  const bin = findJavaBinary(mcDir, reqJava);
  if (!bin) throw new Error(`Java ${reqJava} o‘rnatish muvaffaqiyatsiz tugadi.`);
  return bin;
}

async function runPool(tasks, concurrency, onStep) {
  let idx = 0;
  let done = 0;
  const total = tasks.length;

  async function worker() {
    while (idx < total) {
      const current = idx++;
      try {
        await tasks[current]();
      } catch {
        // continue remaining assets cleanly
      }
      done++;
      onStep(done, total);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, total)) }, () => worker());
  await Promise.all(workers);
}

function findLenzyMcCoreBinary() {
  const exe = process.platform === 'win32' ? 'LenzyMcCore.exe' : 'LenzyMcCore';
  const candidates = [
    path.join(__dirname, 'app', exe),
    path.join(process.resourcesPath || __dirname, 'app', exe),
    path.join(process.resourcesPath || __dirname, exe),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function tryLaunchWithMinecraftLauncherLib(opts, mcDir, onProgress) {
  return new Promise((resolve) => {
    const coreBin = findLenzyMcCoreBinary();
    if (!coreBin) {
      resolve(null);
      return;
    }

    const modsPath = path.join(mcDir, 'mods_manifest.json');
    try {
      const modsList = (Array.isArray(opts.mods) ? opts.mods : [])
        .filter((m) => m && m.url && m.filename)
        .map((m) => ({
          url: m.url,
          filename: m.filename,
          folder: m.targetFolder || 'mods',
        }));
      fs.writeFileSync(modsPath, JSON.stringify(modsList), 'utf8');
    } catch {
      // ignore optional mods manifest failure
    }

    const args = [
      '--version',
      String(opts.versionId || '1.21.11-Fabric'),
      '--username',
      String(opts.username || 'LenzyPlayer'),
      '--ram',
      String(Math.min(16384, Math.max(1024, Number(opts.ramMb || 4096)))),
      '--mc-dir',
      mcDir,
      '--mods-json',
      modsPath,
      '--json-progress',
    ];
    if (opts.serverAddress) {
      args.push('--server', String(opts.serverAddress));
    }

    const child = spawn(coreBin, args, {
      cwd: mcDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let doneResult = null;
    let buf = '';

    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('{')) continue;
        try {
          const parsed = JSON.parse(trimmed);
          if (typeof parsed.percent === 'number' && parsed.stage) {
            onProgress({
              percent: parsed.percent,
              stage: parsed.stage,
              detail: parsed.detail || '',
            });
          }
          if (parsed.done) {
            doneResult = {
              ok: true,
              pid: parsed.pid,
              mcVersion: parsed.mcVersion,
              loader: parsed.loader,
              mcDir: parsed.mcDir || mcDir,
            };
          }
        } catch {
          // ignore partial JSON line
        }
      }
    });

    child.on('error', () => resolve(null));
    child.on('close', (code) => {
      if (code === 0 && doneResult) {
        resolve(doneResult);
      } else {
        resolve(null);
      }
    });
  });
}

async function launchRealMinecraft(opts, onProgress) {
  const versionId = String(opts.versionId || '1.21.11-Fabric');
  const username = String(opts.username || 'LenzyPlayer').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'LenzyPlayer';
  const ramMb = Math.min(16384, Math.max(1024, Number(opts.ramMb || 4096)));
  const serverAddress = String(opts.serverAddress || '').trim();
  const mods = Array.isArray(opts.mods) ? opts.mods : [];

  const mcDir = getMcDir();
  fs.mkdirSync(mcDir, { recursive: true });

  const coreLaunch = await tryLaunchWithMinecraftLauncherLib(opts, mcDir, onProgress);
  if (coreLaunch) {
    return coreLaunch;
  }

  const versDir = path.join(mcDir, 'versions');
  const libsDir = path.join(mcDir, 'libraries');
  const assetsDir = path.join(mcDir, 'assets');
  const nativesDir = path.join(mcDir, 'natives');

  for (const dir of [
    mcDir,
    versDir,
    libsDir,
    assetsDir,
    nativesDir,
    path.join(assetsDir, 'indexes'),
    path.join(assetsDir, 'objects'),
    path.join(mcDir, 'mods'),
    path.join(mcDir, 'shaderpacks'),
    path.join(mcDir, 'resourcepacks'),
    path.join(mcDir, 'datapacks'),
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const { baseVersion, loader } = parseVersionAndLoader(versionId);
  onProgress({ percent: 6, stage: 'Mojang manifest yuklanmoqda...', detail: `${baseVersion} (${loader}) tekshirilmoqda` });

  const manifest = await fetchJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
  const prefix = baseVersion.split('.').slice(0, 2).join('.');
  const verEntry =
    manifest.versions.find((v) => v.id === baseVersion) ||
    manifest.versions.find((v) => v.type === 'release' && v.id.startsWith(prefix)) ||
    manifest.versions.find((v) => v.id === manifest.latest.release) ||
    manifest.versions[0];

  const mcVer = verEntry.id;
  const verJsonPath = path.join(versDir, `${mcVer}.json`);
  let verJson;
  if (fs.existsSync(verJsonPath)) {
    verJson = JSON.parse(fs.readFileSync(verJsonPath, 'utf8'));
  } else {
    verJson = await fetchJson(verEntry.url);
    fs.writeFileSync(verJsonPath, JSON.stringify(verJson));
  }

  const reqJava = verJson.javaVersion?.majorVersion || 21;
  onProgress({ percent: 12, stage: `Java ${reqJava} tekshirilmoqda...`, detail: `Mojang ${mcVer}` });
  const javaBin = await ensureJava(mcDir, reqJava, onProgress);

  const clientJar = path.join(versDir, `${mcVer}.jar`);
  if (!fs.existsSync(clientJar)) {
    onProgress({ percent: 36, stage: `Minecraft ${mcVer} client.jar yuklanmoqda...`, detail: 'Mojang CDN' });
    await downloadFile(verJson.downloads.client.url, clientJar);
  }

  const mojangOs = getMojangOsName();
  const cpSet = new Set();
  const queue = [];

  for (const lib of verJson.libraries || []) {
    let allowed = true;
    if (Array.isArray(lib.rules)) {
      allowed = false;
      for (const r of lib.rules) {
        if (!r.os || r.os.name === mojangOs) {
          allowed = r.action === 'allow';
        }
      }
    }
    if (!allowed) continue;

    const art = lib.downloads?.artifact;
    if (art?.path && art?.url) {
      const dest = path.join(libsDir, art.path);
      if (!fs.existsSync(dest)) queue.push({ url: art.url, dest });
      cpSet.add(dest);
    }

    const natKey = `natives-${mojangOs}`;
    const nat = lib.downloads?.classifiers?.[natKey];
    if (nat?.path && nat?.url) {
      const natJar = path.join(libsDir, nat.path);
      if (!fs.existsSync(natJar)) {
        await downloadFile(nat.url, natJar);
        try {
          new AdmZip(natJar).extractAllTo(nativesDir, true);
        } catch {
          // ignore non-critical native extract warning
        }
      }
    }
  }

  let mainClass = verJson.mainClass || 'net.minecraft.client.main.Main';

  if (loader === 'Fabric' || loader === 'Quilt') {
    const metaBase =
      loader === 'Quilt'
        ? `https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(mcVer)}`
        : `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVer)}`;
    try {
      onProgress({ percent: 44, stage: `${loader} Loader ulanmoqda...`, detail: `${mcVer} profili` });
      const list = await fetchJson(metaBase);
      const chosen = list.find((x) => x.loader?.stable)?.loader?.version || list[0]?.loader?.version;
      if (chosen) {
        const prof = await fetchJson(`${metaBase}/${encodeURIComponent(chosen)}/profile/json`);
        if (prof.mainClass) mainClass = prof.mainClass;
        for (const fl of prof.libraries || []) {
          const [grp, art, ver] = String(fl.name || '').split(':');
          if (!grp || !art || !ver) continue;
          const rel = `${grp.replace(/\./g, '/')}/${art}/${ver}/${art}-${ver}.jar`;
          const dest = path.join(libsDir, rel);
          const url = `${String(fl.url || 'https://maven.fabricmc.net/').replace(/\/$/, '')}/${rel}`;
          if (!fs.existsSync(dest)) queue.push({ url, dest });
          cpSet.add(dest);
        }
      }
    } catch {
      // fallback to Vanilla if loader profile unavailable
    }
  }

  cpSet.add(clientJar);

  // Add Modrinth mod/shader/resourcepack downloads
  for (const m of mods) {
    if (!m?.url || !m?.filename) continue;
    const folder = ['mods', 'resourcepacks', 'shaderpacks', 'datapacks'].includes(m.targetFolder)
      ? m.targetFolder
      : 'mods';
    const dest = path.join(mcDir, folder, m.filename.replace(/[^a-zA-Z0-9._-]/g, '_'));
    if (!fs.existsSync(dest)) queue.push({ url: m.url, dest });
  }

  // Asset index & objects
  const idxId = verJson.assetIndex?.id || mcVer;
  const idxPath = path.join(assetsDir, 'indexes', `${idxId}.json`);
  if (!fs.existsSync(idxPath) && verJson.assetIndex?.url) {
    await downloadFile(verJson.assetIndex.url, idxPath);
  }
  if (fs.existsSync(idxPath)) {
    const idxData = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
    const objs = Object.values(idxData.objects || {});
    for (const obj of objs) {
      const h = obj.hash;
      if (!h) continue;
      const p2 = h.slice(0, 2);
      const dest = path.join(assetsDir, 'objects', p2, h);
      if (!fs.existsSync(dest)) {
        queue.push({ url: `https://resources.download.minecraft.net/${p2}/${h}`, dest });
      }
    }
  }

  if (queue.length > 0) {
    onProgress({
      percent: 50,
      stage: `${queue.length} ta fayl yuklanmoqda...`,
      detail: 'Kutubxonalar, tekstura/ovoz va modlar (12 oqim)',
    });
    let lastReport = 0;
    await runPool(
      queue.map((item) => () => downloadFile(item.url, item.dest)),
      12,
      (done, total) => {
        const now = Date.now();
        if (done === total || now - lastReport > 250) {
          lastReport = now;
          const pct = 50 + Math.round((done / total) * 45);
          onProgress({
            percent: pct,
            stage: `Fayllar yuklanmoqda (${done}/${total})`,
            detail: `${mods.length} ta mod · ${mcVer}`,
          });
        }
      },
    );
  }

  const sep = process.platform === 'win32' ? ';' : ':';
  const offlineUuid = crypto
    .createHash('md5')
    .update(`OfflinePlayer:${username}`)
    .digest('hex');

  const jvmArgs = [
    `-Xmx${ramMb}M`,
    `-Djava.library.path=${nativesDir}`,
    '-cp',
    Array.from(cpSet).join(sep),
    mainClass,
    '--username',
    username,
    '--version',
    mcVer,
    '--gameDir',
    mcDir,
    '--assetsDir',
    assetsDir,
    '--assetIndex',
    idxId,
    '--uuid',
    offlineUuid,
    '--accessToken',
    '0',
    '--userType',
    'legacy',
    '--width',
    '1280',
    '--height',
    '720',
  ];

  if (serverAddress) {
    jvmArgs.push('--quickPlayMultiplayer', serverAddress);
  }

  onProgress({
    percent: 98,
    stage: `Haqiqiy Minecraft ${mcVer} (${loader}) ochilmoqda!`,
    detail: `O‘yinchi: ${username}`,
  });

  let spawnArgs = jvmArgs;
  if (reqJava >= 16) {
    const argFile = path.join(mcDir, 'launch_args.txt');
    const escaped = jvmArgs.map((a) => `"${String(a).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join('\n');
    fs.writeFileSync(argFile, escaped, 'utf8');
    spawnArgs = [`@${argFile}`];
  }

  const child = spawn(javaBin, spawnArgs, {
    cwd: mcDir,
    detached: true,
    stdio: 'ignore',
  });
  child.unref();

  onProgress({
    percent: 100,
    stage: `Minecraft ${mcVer} (${loader}) ishga tushdi!`,
    detail: `PID ${child.pid || 'OK'}`,
  });

  return {
    ok: true,
    pid: child.pid,
    mcVersion: mcVer,
    loader,
    mcDir,
  };
}

module.exports = {
  getMcDir,
  launchRealMinecraft,
};
