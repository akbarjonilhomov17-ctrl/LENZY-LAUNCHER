import crypto from 'node:crypto';
import { CURATED_CATALOG } from './catalogData.ts';

export interface ResolvedModFile {
  id: string;
  slug: string;
  title: string;
  category: string;
  filename: string;
  url: string;
  sizeBytes: number;
  targetFolder: 'mods' | 'resourcepacks' | 'shaderpacks' | 'datapacks';
}

export interface MinecraftLaunchSpec {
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
  assetIndexId: string;
  assetIndexUrl: string;
  librariesCount: number;
  fabricLoaderVersion?: string;
  mods: ResolvedModFile[];
  recommendedRamMb: number;
  isLiveMojangData: boolean;
}

const SKIN_HEADERS = {
  'User-Agent': 'LenzyLauncher/2.5.1 (https://lenzylauncher.uz)',
};

export async function fetchMojangSkinPng(name: string): Promise<Buffer | null> {
  const clean = name.trim();
  if (!/^[a-zA-Z0-9_]{2,16}$/.test(clean)) return null;

  try {
    const res = await fetch(`https://minotar.net/skin/${encodeURIComponent(clean)}`, {
      headers: SKIN_HEADERS,
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok && (res.headers.get('content-type') || '').includes('image/png')) {
      return Buffer.from(await res.arrayBuffer());
    }
  } catch {
    // next provider
  }

  try {
    const res = await fetch(`https://mc-heads.net/skin/${encodeURIComponent(clean)}`, {
      headers: SKIN_HEADERS,
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  } catch {
    // next provider
  }

  try {
    const profRes = await fetch(
      `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(clean)}`,
      { headers: SKIN_HEADERS, signal: AbortSignal.timeout(4000) },
    );
    if (!profRes.ok) return null;
    const prof = (await profRes.json()) as { id?: string };
    if (!prof.id) return null;

    const sessRes = await fetch(
      `https://sessionserver.mojang.com/session/minecraft/profile/${encodeURIComponent(prof.id)}`,
      { headers: SKIN_HEADERS, signal: AbortSignal.timeout(4000) },
    );
    if (!sessRes.ok) return null;
    const sess = (await sessRes.json()) as {
      properties?: Array<{ name: string; value: string }>;
    };
    const texProp = sess.properties?.find((p) => p.name === 'textures');
    if (!texProp?.value) return null;

    const decoded = JSON.parse(Buffer.from(texProp.value, 'base64').toString('utf8')) as {
      textures?: { SKIN?: { url?: string } };
    };
    const skinUrl = decoded.textures?.SKIN?.url;
    if (!skinUrl || !skinUrl.startsWith('http')) return null;

    const imgRes = await fetch(skinUrl.replace(/^http:\/\//, 'https://'), {
      headers: SKIN_HEADERS,
      signal: AbortSignal.timeout(4500),
    });
    if (!imgRes.ok) return null;
    return Buffer.from(await imgRes.arrayBuffer());
  } catch {
    return null;
  }
}

export async function fetchMojangSkinHeadPng(name: string): Promise<Buffer | null> {
  const clean = name.trim();
  if (!/^[a-zA-Z0-9_]{2,16}$/.test(clean)) return null;

  for (const url of [
    `https://minotar.net/helm/${encodeURIComponent(clean)}/64.png`,
    `https://mc-heads.net/avatar/${encodeURIComponent(clean)}/64`,
  ]) {
    try {
      const res = await fetch(url, {
        headers: SKIN_HEADERS,
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      // fallback
    }
  }
  return null;
}

function parseVersionAndLoader(versionId: string): { baseVersion: string; loader: string } {
  const knownLoaders = ['Fabric', 'Forge', 'NeoForge', 'OptiFine', 'Quilt', 'Vanilla'];
  for (const l of knownLoaders) {
    if (versionId.endsWith(`-${l}`)) {
      return {
        baseVersion: versionId.slice(0, -(l.length + 1)),
        loader: l,
      };
    }
  }
  return { baseVersion: versionId, loader: 'Vanilla' };
}

function inferJavaMajor(baseVersion: string): number {
  const parts = baseVersion.split('.').map((n) => parseInt(n, 10) || 0);
  const major = parts[0] || 1;
  const minor = parts[1] || 0;
  const patch = parts[2] || 0;
  if (major >= 26) return 21;
  if (minor >= 21) return 21;
  if (minor === 20 && patch >= 5) return 21;
  if (minor >= 18) return 17;
  if (minor === 17) return 16;
  return 8;
}

export async function resolveModrinthFiles(
  modIds: string[],
  mcVersion: string,
  loader: string,
): Promise<ResolvedModFile[]> {
  const uniqueIds = Array.from(new Set(modIds.filter(Boolean)));
  // Always ensure Fabric API is included when Fabric loader + mods are selected
  if (loader === 'Fabric' && uniqueIds.length > 0 && !uniqueIds.includes('fabric-api')) {
    uniqueIds.unshift('fabric-api');
  }
  const cleanIds = uniqueIds.slice(0, 14);
  const results: ResolvedModFile[] = [];

  await Promise.all(
    cleanIds.map(async (pkgId) => {
      const curated = CURATED_CATALOG.find((c) => c.id === pkgId || c.slug === pkgId);
      const slug = curated?.slug || pkgId.replace(/^mr-/, '');
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(slug)) return;

      try {
        const verRes = await fetch(
          `https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version`,
          { headers: SKIN_HEADERS, signal: AbortSignal.timeout(4500) },
        );
        if (!verRes.ok) return;
        const versionsList = (await verRes.json()) as Array<{
          game_versions: string[];
          loaders: string[];
          files: Array<{ url: string; filename: string; primary: boolean; size: number }>;
        }>;
        const lLower = loader.toLowerCase();
        const matched =
          versionsList.find(
            (v) =>
              v.game_versions.includes(mcVersion) &&
              (lLower === 'vanilla' || v.loaders.some((l) => l.toLowerCase() === lLower)),
          ) ||
          versionsList.find((v) => v.game_versions.includes(mcVersion)) ||
          versionsList[0];

        const file = matched?.files?.find((f) => f.primary) || matched?.files?.[0];
        if (!file || !file.url.startsWith('https://cdn.modrinth.com/')) return;

        const category = curated?.category || (slug === 'fabric-api' ? 'mod' : 'mod');
        const targetFolder: ResolvedModFile['targetFolder'] =
          category === 'shader'
            ? 'shaderpacks'
            : category === 'resourcepack'
              ? 'resourcepacks'
              : category === 'map'
                ? 'datapacks'
                : 'mods';

        results.push({
          id: pkgId,
          slug,
          title: curated?.title || (slug === 'fabric-api' ? 'Fabric API' : slug),
          category,
          filename: file.filename,
          url: file.url,
          sizeBytes: file.size,
          targetFolder,
        });
      } catch {
        // Skip unreachable mod
      }
    }),
  );

  return results;
}

export async function resolveMinecraftLaunchSpec(
  versionId: string,
  modIds: string[] = [],
): Promise<MinecraftLaunchSpec> {
  const { baseVersion, loader } = parseVersionAndLoader(versionId);
  let resolvedMojangVersion = baseVersion;
  let javaMajor = inferJavaMajor(baseVersion);
  let mainClass = 'net.minecraft.client.main.Main';
  let clientJarUrl = '';
  let clientJarSha1 = '';
  let clientJarSizeMb = 27.4;
  let assetIndexId = baseVersion.split('.').slice(0, 2).join('.');
  let assetIndexUrl = '';
  let librariesCount = 52;
  let fabricLoaderVersion: string | undefined;
  let isLiveMojangData = false;

  try {
    const manifestRes = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json', {
      headers: SKIN_HEADERS,
      signal: AbortSignal.timeout(4500),
    });
    if (manifestRes.ok) {
      const manifest = (await manifestRes.json()) as {
        latest?: { release?: string };
        versions?: Array<{ id: string; type: string; url: string }>;
      };
      const all = manifest.versions || [];
      let entry = all.find((v) => v.id === baseVersion);
      if (!entry) {
        const prefix = baseVersion.split('.').slice(0, 2).join('.');
        entry =
          all.find((v) => v.type === 'release' && v.id.startsWith(prefix)) ||
          all.find((v) => v.id === manifest.latest?.release) ||
          all.find((v) => v.type === 'release');
      }

      if (entry?.url) {
        resolvedMojangVersion = entry.id;
        const verJsonRes = await fetch(entry.url, {
          headers: SKIN_HEADERS,
          signal: AbortSignal.timeout(4500),
        });
        if (verJsonRes.ok) {
          const verJson = (await verJsonRes.json()) as {
            mainClass?: string;
            javaVersion?: { majorVersion?: number };
            assetIndex?: { id?: string; url?: string };
            downloads?: { client?: { url?: string; sha1?: string; size?: number } };
            libraries?: unknown[];
          };
          isLiveMojangData = true;
          mainClass = verJson.mainClass || mainClass;
          javaMajor = verJson.javaVersion?.majorVersion || javaMajor;
          assetIndexId = verJson.assetIndex?.id || assetIndexId;
          assetIndexUrl = verJson.assetIndex?.url || '';
          clientJarUrl = verJson.downloads?.client?.url || '';
          clientJarSha1 = verJson.downloads?.client?.sha1 || '';
          if (verJson.downloads?.client?.size) {
            clientJarSizeMb = Math.round((verJson.downloads.client.size / (1024 * 1024)) * 10) / 10;
          }
          librariesCount = Array.isArray(verJson.libraries) ? verJson.libraries.length : librariesCount;
        }
      }
    }
  } catch {
    // Fallback
  }

  if (loader === 'Fabric') {
    try {
      const fabRes = await fetch(
        `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(resolvedMojangVersion)}`,
        { headers: SKIN_HEADERS, signal: AbortSignal.timeout(4000) },
      );
      if (fabRes.ok) {
        const loaders = (await fabRes.json()) as Array<{
          loader?: { version?: string; stable?: boolean };
        }>;
        const stable = loaders.find((l) => l.loader?.stable) || loaders[0];
        if (stable?.loader?.version) {
          fabricLoaderVersion = stable.loader.version;
          mainClass = 'net.fabricmc.loader.impl.launch.knot.KnotClient';
        }
      }
    } catch {
      // Optional Fabric lookup
    }
  }

  const mods = await resolveModrinthFiles(modIds, resolvedMojangVersion, loader);

  return {
    requestedVersion: versionId,
    baseVersion,
    resolvedMojangVersion,
    loader,
    javaMajor,
    javaLabel: `Java ${javaMajor} LTS`,
    mainClass,
    clientJarUrl,
    clientJarSha1,
    clientJarSizeMb,
    assetIndexId,
    assetIndexUrl,
    librariesCount,
    fabricLoaderVersion,
    mods,
    recommendedRamMb: javaMajor >= 21 ? 4096 : 2048,
    isLiveMojangData,
  };
}

function sanitizeCmdArg(val: string, fallback: string): string {
  const clean = val.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 48);
  return clean || fallback;
}

export function buildWindowsLauncherBat(opts: {
  versionId: string;
  username: string;
  ramMb: number;
  serverAddress?: string;
  modUrls: ResolvedModFile[];
}): string {
  const safeVer = sanitizeCmdArg(opts.versionId, '1.21.11-Fabric');
  const safeUser = sanitizeCmdArg(opts.username, 'Player');
  const safeRam = Math.min(16384, Math.max(1024, Math.round(opts.ramMb || 4096)));
  const safeServer = opts.serverAddress ? sanitizeCmdArg(opts.serverAddress, '') : '';

  const modsJson = JSON.stringify(
    opts.modUrls.map((m) => ({
      filename: m.filename.replace(/[^a-zA-Z0-9._-]/g, '_'),
      url: m.url,
      folder: m.targetFolder,
    })),
  );

  const psScript = [
    '$ErrorActionPreference = "Stop"',
    '[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12',
    'try {',
    '  $uriRaw = $env:URI_ARG',
    '  $verId = $env:DEFAULT_VER',
    '  $playerName = $env:DEFAULT_USER',
    '  $ramMb = [int]$env:DEFAULT_RAM',
    '  $serverAddr = $env:DEFAULT_SRV',
    '  if ($uriRaw -and $uriRaw.StartsWith("lenzylauncher://")) {',
    '    try {',
    '      $u = [System.Uri]$uriRaw',
    '      $qs = $u.Query.TrimStart("?").Split("&") | Where-Object { $_ }',
    '      foreach ($kv in $qs) {',
    '        $p = $kv.Split("=", 2)',
    '        if ($p.Length -eq 2) {',
    '          $k = $p[0]; $v = [System.Uri]::UnescapeDataString($p[1])',
    '          if ($k -eq "version" -and $v) { $verId = $v }',
    '          if ($k -eq "user" -and $v) { $playerName = $v }',
    '          if ($k -eq "ram" -and $v -match "^\\d+$") { $ramMb = [int]$v }',
    '          if ($k -eq "server" -and $v) { $serverAddr = $v }',
    '        }',
    '      }',
    '    } catch {}',
    '  }',
    '  $mcDir = Join-Path $env:APPDATA ".lenzymc"',
    '  $versDir = Join-Path $mcDir "versions"',
    '  $libsDir = Join-Path $mcDir "libraries"',
    '  $assetsDir = Join-Path $mcDir "assets"',
    '  $nativesDir = Join-Path $mcDir "natives"',
    '  foreach ($d in @($mcDir,$versDir,$libsDir,$assetsDir,$nativesDir,(Join-Path $mcDir "mods"),(Join-Path $mcDir "shaderpacks"),(Join-Path $mcDir "resourcepacks"),(Join-Path $mcDir "datapacks"))) { New-Item -ItemType Directory -Force -Path $d | Out-Null }',
    '  try {',
    '    $desk = [Environment]::GetFolderPath("Desktop")',
    '    $lnk = Join-Path $desk "LenzyLauncher.lnk"',
    '    if (-not (Test-Path $lnk)) {',
    '      $ws = New-Object -ComObject WScript.Shell',
    '      $sc = $ws.CreateShortcut($lnk)',
    '      $sc.TargetPath = Join-Path $mcDir "LenzyLauncher.bat"',
    '      $sc.WorkingDirectory = $mcDir',
    '      $sc.Save()',
    '    }',
    '  } catch {}',
    '  Write-Host ("  Versiya: " + $verId + " | Nick: " + $playerName + " | RAM: " + $ramMb + " MB") -ForegroundColor White',
    '  Write-Host "  Protokol: lenzylauncher:// faollashtirildi" -ForegroundColor Cyan',
    '  $loader = "Vanilla"; $baseVer = $verId',
    '  foreach ($l in @("Fabric","Forge","NeoForge","OptiFine","Quilt","Vanilla")) {',
    '    if ($verId.EndsWith("-$l")) { $loader = $l; $baseVer = $verId.Substring(0, $verId.Length - $l.Length - 1); break }',
    '  }',
    '  Write-Host "[1/5] Mojang rasmiy versiya manifesti yuklanmoqda..."',
    '  $manifest = Invoke-RestMethod -Uri "https://launchermeta.mojang.com/mc/game/version_manifest_v2.json" -TimeoutSec 25',
    '  $verEntry = $manifest.versions | Where-Object { $_.id -eq $baseVer } | Select-Object -First 1',
    '  if (-not $verEntry) {',
    '    $prefix = ($baseVer.Split(".")[0..1] -join ".")',
    '    $verEntry = $manifest.versions | Where-Object { $_.type -eq "release" -and $_.id.StartsWith($prefix) } | Select-Object -First 1',
    '    if (-not $verEntry) { $verEntry = $manifest.versions | Where-Object { $_.id -eq $manifest.latest.release } | Select-Object -First 1 }',
    '  }',
    '  $mcVer = $verEntry.id',
    '  $verJsonPath = Join-Path $versDir "$mcVer.json"',
    '  if (-not (Test-Path $verJsonPath)) { Invoke-WebRequest -Uri $verEntry.url -OutFile $verJsonPath -UseBasicParsing -TimeoutSec 25 }',
    '  $verJson = Get-Content $verJsonPath -Raw | ConvertFrom-Json',
    '  $reqJava = if ($verJson.javaVersion) { [int]$verJson.javaVersion.majorVersion } else { 21 }',
    '  Write-Host ("[2/5] Java " + $reqJava + " tekshirilmoqda...")',
    '  $javaExe = $null',
    '  $localJavaw = Join-Path $mcDir ("runtime\\java" + $reqJava + "\\bin\\javaw.exe")',
    '  $localJava = Join-Path $mcDir ("runtime\\java" + $reqJava + "\\bin\\java.exe")',
    '  if (Test-Path $localJavaw) { $javaExe = $localJavaw } elseif (Test-Path $localJava) { $javaExe = $localJava }',
    '  if (-not $javaExe) {',
    '    $sysJava = Get-Command java -ErrorAction SilentlyContinue',
    '    if ($sysJava) {',
    '      $jOut = cmd /c "java -version 2>&1" | Out-String',
    '      if ($jOut -match ("version `"?" + $reqJava + "\\.") -or ($reqJava -eq 8 -and $jOut -match "1\\.8\\.")) { $javaExe = $sysJava.Source }',
    '    }',
    '  }',
    '  if (-not $javaExe) {',
    '    Write-Host ("  Adoptium Java " + $reqJava + " yuklanmoqda (~45 MB)...") -ForegroundColor Yellow',
    '    $jreZip = Join-Path $mcDir "runtime_jre.zip"',
    '    $jreTmp = Join-Path $mcDir "runtime\\_tmp"',
    '    $jreExtract = Join-Path $mcDir ("runtime\\java" + $reqJava)',
    '    New-Item -ItemType Directory -Force -Path $jreTmp,$jreExtract | Out-Null',
    '    $apiUrl = "https://api.adoptium.net/v3/binary/latest/$reqJava/ga/windows/x64/jre/hotspot/normal/eclipse"',
    '    $wc = New-Object System.Net.WebClient',
    '    $wc.Headers.Add("User-Agent", "LenzyLauncher/2.5.2")',
    '    $wc.DownloadFile($apiUrl, $jreZip)',
    '    Write-Host "  Java arxivi ochilmoqda..."',
    '    if (Get-Command tar.exe -ErrorAction SilentlyContinue) {',
    '      & tar.exe -xf $jreZip -C $jreTmp',
    '    } else {',
    '      Expand-Archive -Path $jreZip -DestinationPath $jreTmp -Force',
    '    }',
    '    $inner = Get-ChildItem $jreTmp -Directory | Select-Object -First 1',
    '    if ($inner) { Copy-Item "$($inner.FullName)\\*" $jreExtract -Recurse -Force }',
    '    Remove-Item $jreTmp,$jreZip -Recurse -Force -ErrorAction SilentlyContinue',
    '    $javaExe = if (Test-Path $localJavaw) { $localJavaw } else { $localJava }',
    '  }',
    '  $clientJar = Join-Path $versDir "$mcVer.jar"',
    '  if (-not (Test-Path $clientJar)) {',
    '    Write-Host ("[3/5] Minecraft " + $mcVer + " client.jar yuklanmoqda...")',
    '    Invoke-WebRequest -Uri $verJson.downloads.client.url -OutFile $clientJar -UseBasicParsing -TimeoutSec 60',
    '  }',
    '  $cpList = [System.Collections.Generic.List[string]]::new()',
    '  $dlQueue = [System.Collections.Generic.List[hashtable]]::new()',
    '  foreach ($lib in $verJson.libraries) {',
    '    $allowed = $true',
    '    if ($lib.rules) {',
    '      $allowed = $false',
    '      foreach ($r in $lib.rules) {',
    '        $matchOs = (-not $r.os) -or ($r.os.name -eq "windows")',
    '        if ($matchOs) { $allowed = ($r.action -eq "allow") }',
    '      }',
    '    }',
    '    if (-not $allowed) { continue }',
    '    if ($lib.downloads -and $lib.downloads.artifact) {',
    '      $art = $lib.downloads.artifact',
    '      $dest = Join-Path $libsDir ($art.path -replace "/","\\")',
    '      if (-not (Test-Path $dest)) { $dlQueue.Add(@{ url=$art.url; dest=$dest }) }',
    '      if (-not $cpList.Contains($dest)) { $cpList.Add($dest) }',
    '    }',
    '    if ($lib.downloads -and $lib.downloads.classifiers -and $lib.downloads.classifiers."natives-windows") {',
    '      $nat = $lib.downloads.classifiers."natives-windows"',
    '      $natJar = Join-Path $libsDir ($nat.path -replace "/","\\")',
    '      if (-not (Test-Path $natJar)) {',
    '        New-Item -ItemType Directory -Force -Path (Split-Path $natJar) | Out-Null',
    '        Invoke-WebRequest -Uri $nat.url -OutFile $natJar -UseBasicParsing -TimeoutSec 25',
    '        try {',
    '          if (Get-Command tar.exe -ErrorAction SilentlyContinue) { & tar.exe -xf $natJar -C $nativesDir } else { Expand-Archive -Path $natJar -DestinationPath $nativesDir -Force }',
    '        } catch {}',
    '      }',
    '    }',
    '  }',
    '  $mainClass = $verJson.mainClass',
    '  if ($loader -eq "Fabric" -or $loader -eq "Quilt") {',
    '    $metaUrl = if ($loader -eq "Quilt") { "https://meta.quiltmc.org/v3/versions/loader/$mcVer" } else { "https://meta.fabricmc.net/v2/versions/loader/$mcVer" }',
    '    try {',
    '      $fabList = Invoke-RestMethod -Uri $metaUrl -TimeoutSec 20',
    '      $fabVer = ($fabList | Where-Object { $_.loader.stable } | Select-Object -First 1).loader.version',
    '      if (-not $fabVer) { $fabVer = $fabList[0].loader.version }',
    '      if ($fabVer) {',
    '        Write-Host ("  " + $loader + " Loader " + $fabVer + " ulanmoqda...") -ForegroundColor Cyan',
    '        $fabProf = Invoke-RestMethod -Uri ($metaUrl + "/" + $fabVer + "/profile/json") -TimeoutSec 20',
    '        $mainClass = $fabProf.mainClass',
        '        foreach ($flib in $fabProf.libraries) {',
        '          $pts = $flib.name.Split(":")',
        '          $relPath = ($pts[0] -replace "\\.","/") + "/" + $pts[1] + "/" + $pts[2] + "/" + $pts[1] + "-" + $pts[2] + ".jar"',
        '          $fDest = Join-Path $libsDir ($relPath -replace "/","\\")',
        '          $fBase = if ($flib.url) { $flib.url.TrimEnd("/") } else { "https://libraries.minecraft.net" }',
        '          $fUrl = ($fBase + "/" + $relPath)',
        '          if (-not (Test-Path $fDest)) { $dlQueue.Add(@{ url=$fUrl; dest=$fDest }) }',
        '          if (-not $cpList.Contains($fDest)) { $cpList.Add($fDest) }',
        '        }',
    '      }',
    '    } catch { Write-Host ("  Loader ogohlantirish: " + $_) -ForegroundColor Yellow }',
    '  }',
    '  $cpList.Add($clientJar)',
    '  $modsJsonPath = Join-Path $mcDir "mods_manifest.json"',
    '  if (Test-Path $modsJsonPath) {',
    '    $modsCfg = Get-Content $modsJsonPath -Raw | ConvertFrom-Json',
    '    foreach ($m in $modsCfg) {',
    '      $mDest = Join-Path ($mcDir + "\\" + $m.folder) $m.filename',
    '      if (-not (Test-Path $mDest)) { $dlQueue.Add(@{ url=$m.url; dest=$mDest }) }',
    '    }',
    '  }',
    '  Write-Host "[4/5] Resurslar indeksi yuklanmoqda..."',
    '  $idxDir = Join-Path $assetsDir "indexes"; New-Item -ItemType Directory -Force -Path $idxDir | Out-Null',
    '  $idxFile = Join-Path $idxDir ($verJson.assetIndex.id + ".json")',
    '  if (-not (Test-Path $idxFile)) { Invoke-WebRequest -Uri $verJson.assetIndex.url -OutFile $idxFile -UseBasicParsing -TimeoutSec 25 }',
    '  $idxData = Get-Content $idxFile -Raw | ConvertFrom-Json',
    '  $objDir = Join-Path $assetsDir "objects"',
    '  foreach ($prop in $idxData.objects.PSObject.Properties) {',
    '    $h = $prop.Value.hash; $p2 = $h.Substring(0,2)',
    '    $aFile = Join-Path (Join-Path $objDir $p2) $h',
    '    if (-not (Test-Path $aFile)) { $dlQueue.Add(@{ url=("https://resources.download.minecraft.net/" + $p2 + "/" + $h); dest=$aFile }) }',
    '  }',
    '  if ($dlQueue.Count -gt 0) {',
    '    Write-Host ("[5/5] Jami " + $dlQueue.Count + " ta fayl 12 oqimda yuklanmoqda...") -ForegroundColor Cyan',
    '    $pool = [RunspaceFactory]::CreateRunspacePool(1, 12)',
    '    $pool.Open()',
    '    $jobs = [System.Collections.Generic.List[hashtable]]::new()',
    '    $sb = { param($u,$d) [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; New-Item -ItemType Directory -Force -Path (Split-Path $d) | Out-Null; $w = New-Object System.Net.WebClient; $w.Headers.Add("User-Agent","LenzyLauncher/2.5.2"); $w.DownloadFile($u, $d) }',
    '    foreach ($item in $dlQueue) {',
    '      $ps = [PowerShell]::Create().AddScript($sb).AddArgument($item.url).AddArgument($item.dest)',
    '      $ps.RunspacePool = $pool',
    '      $jobs.Add(@{ ps=$ps; handle=$ps.BeginInvoke() })',
    '    }',
    '    $done = 0; $total = $jobs.Count',
    '    foreach ($j in $jobs) {',
    '      try { $j.ps.EndInvoke($j.handle) | Out-Null } catch {} finally { $j.ps.Dispose() }',
    '      $done++',
    '      if ($done % 150 -eq 0 -or $done -eq $total) { Write-Host ("  Yuklandi: " + $done + " / " + $total) }',
    '    }',
    '    $pool.Close(); $pool.Dispose()',
    '  }',
    '  $cpJoined = $cpList -join ";"',
    '  $offlineUuid = [System.Guid]::NewGuid().ToString("N")',
    '  $jvmAndGameArgs = @(',
    '    ("-Xmx" + $ramMb + "M"),',
    '    ("-Djava.library.path=" + $nativesDir),',
    '    "-cp", $cpJoined,',
    '    $mainClass,',
    '    "--username", $playerName,',
    '    "--version", $mcVer,',
    '    "--gameDir", $mcDir,',
    '    "--assetsDir", $assetsDir,',
    '    "--assetIndex", $verJson.assetIndex.id,',
    '    "--uuid", $offlineUuid,',
    '    "--accessToken", "0",',
    '    "--userType", "legacy",',
    '    "--width", "1280",',
    '    "--height", "720"',
    '  )',
    '  if ($serverAddr) { $jvmAndGameArgs += @("--quickPlayMultiplayer", $serverAddr) }',
    '  Write-Host ("[TAYYOR] Haqiqiy Minecraft " + $mcVer + " (" + $loader + ") ochilmoqda!") -ForegroundColor Green',
    '  if ($reqJava -ge 16) {',
    '    $argFile = Join-Path $mcDir "launch_args.txt"',
    '    $quoted = $jvmAndGameArgs | ForEach-Object { "`"" + ($_ -replace "\\\\", "\\\\\\\\" -replace "`"", "\\`"") + "`"" }',
    '    [IO.File]::WriteAllLines($argFile, $quoted, (New-Object System.Text.UTF8Encoding($false)))',
    '    Start-Process -FilePath $javaExe -ArgumentList @("""@$argFile""") -WorkingDirectory $mcDir',
    '  } else {',
    '    Start-Process -FilePath $javaExe -ArgumentList $jvmAndGameArgs -WorkingDirectory $mcDir',
    '  }',
    '  Write-Host "O‘yin ishga tushirildi! 5 soniyadan so‘ng bu oyna yopiladi..." -ForegroundColor Green',
    '  Start-Sleep -Seconds 5',
    '} catch {',
    '  Write-Host ""',
    '  Write-Host ("[XATOLIK] " + $_.Exception.Message) -ForegroundColor Red',
    '  Read-Host "Yopish uchun Enter tugmasini bosing"',
    '  exit 1',
    '}',
  ].join('\r\n');

  return [
    '@echo off',
    'chcp 65001 >nul',
    `title LenzyLauncher — Haqiqiy Minecraft ${safeVer}`,
    'echo ====================================================',
    'echo   LenzyLauncher — Haqiqiy Minecraft Yuklovchi',
    `echo   Versiya: ${safeVer} ^| O'yinchi: ${safeUser}`,
    'echo   Fayllar tekshirilmoqda, iltimos kuting...',
    'echo ====================================================',
    'set "LENZY_DIR=%APPDATA%\\.lenzymc"',
    'if not exist "%LENZY_DIR%" mkdir "%LENZY_DIR%"',
    'copy /Y "%~f0" "%LENZY_DIR%\\LenzyLauncher.bat" >nul 2>&1',
    'reg add "HKCU\\Software\\Classes\\lenzylauncher" /ve /d "URL:LenzyLauncher Protocol" /f >nul 2>&1',
    'reg add "HKCU\\Software\\Classes\\lenzylauncher" /v "URL Protocol" /d "" /f >nul 2>&1',
    'reg add "HKCU\\Software\\Classes\\lenzylauncher\\shell\\open\\command" /ve /d "\\"%LENZY_DIR%\\LenzyLauncher.bat\\" \\"%%1\\"" /f >nul 2>&1',
    'set "URI_ARG=%~1"',
    `set "DEFAULT_VER=${safeVer}"`,
    `set "DEFAULT_USER=${safeUser}"`,
    `set "DEFAULT_RAM=${safeRam}"`,
    `set "DEFAULT_SRV=${safeServer}"`,
    'set "LENZY_SELF=%~f0"',
    'set "PS_SCRIPT=%LENZY_DIR%\\lenzy_runner.ps1"',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=[IO.File]::ReadAllText($env:LENZY_SELF,[Text.Encoding]::UTF8); $m=\'<#LENZY_MODS#>\'; $p=\'<#LENZY_PS#>\'; $mi=$c.IndexOf($m); $pi=$c.IndexOf($p); $mj=$c.Substring($mi+$m.Length, $pi-($mi+$m.Length)).Trim(); [IO.File]::WriteAllText((Join-Path $env:LENZY_DIR \'mods_manifest.json\'), $mj, (New-Object Text.UTF8Encoding $false)); [IO.File]::WriteAllText($env:PS_SCRIPT, $c.Substring($pi+$p.Length), (New-Object Text.UTF8Encoding $false))"',
    'if errorlevel 1 (',
    '  echo [XATOLIK] PowerShell ishga tushirishda xatolik.',
    '  pause',
    '  exit /b 1',
    ')',
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%PS_SCRIPT%"',
    'if errorlevel 1 pause',
    'exit /b',
    '<#LENZY_MODS#>',
    modsJson,
    '<#LENZY_PS#>',
    psScript,
  ].join('\r\n');
}

export function buildUnixLauncherSh(opts: {
  versionId: string;
  username: string;
  ramMb: number;
  serverAddress?: string;
  modUrls: ResolvedModFile[];
}): string {
  const safeVer = sanitizeCmdArg(opts.versionId, '1.21.11-Fabric');
  const safeUser = sanitizeCmdArg(opts.username, 'Player');
  const safeRam = Math.min(16384, Math.max(1024, Math.round(opts.ramMb || 4096)));
  const modsJson = JSON.stringify(
    opts.modUrls.map((m) => ({
      filename: m.filename.replace(/[^a-zA-Z0-9._-]/g, '_'),
      url: m.url,
      folder: m.targetFolder,
    })),
  );

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `VER_ID="${safeVer}"`,
    `PLAYER_NAME="${safeUser}"`,
    `RAM_MB="${safeRam}"`,
    `SERVER_ADDR="${opts.serverAddress ? sanitizeCmdArg(opts.serverAddress, '') : ''}"`,
    'MC_DIR="$HOME/.lenzymc"',
    'mkdir -p "$MC_DIR/versions" "$MC_DIR/libraries" "$MC_DIR/assets/indexes" "$MC_DIR/assets/objects" "$MC_DIR/natives" "$MC_DIR/mods" "$MC_DIR/shaderpacks" "$MC_DIR/resourcepacks" "$MC_DIR/datapacks"',
    'echo "===================================================="',
    'echo "  LenzyLauncher Real Minecraft Runner (Linux/macOS)"',
    'echo "  Versiya: $VER_ID | Nick: $PLAYER_NAME | RAM: ${RAM_MB} MB"',
    'echo "===================================================="',
    'if ! command -v python3 >/dev/null 2>&1; then',
    '  echo "[XATO] python3 kerak."',
    '  exit 1',
    'fi',
    'if ! command -v java >/dev/null 2>&1; then',
    '  echo "[XATO] Java (JDK/JRE 21) topilmadi. https://adoptium.net dan o`rnating."',
    '  exit 1',
    'fi',
    `cat > "$MC_DIR/mods_manifest.json" <<'LENZY_MODS_EOF'\n${modsJson}\nLENZY_MODS_EOF`,
    'python3 - "$MC_DIR" "$VER_ID" "$PLAYER_NAME" "$RAM_MB" "$SERVER_ADDR" <<\'PY_EOF\'',
    'import json, os, sys, urllib.request, uuid, subprocess, concurrent.futures',
    'mc_dir, ver_id, player, ram_mb, srv = sys.argv[1:6]',
    'loader = "Vanilla"',
    'base_ver = ver_id',
    'for l in ["Fabric","Forge","NeoForge","OptiFine","Quilt","Vanilla"]:',
    '    if ver_id.endswith("-" + l):',
    '        loader = l; base_ver = ver_id[:-len(l)-1]; break',
    'def get_json(url):',
    '    req = urllib.request.Request(url, headers={"User-Agent":"LenzyLauncher/2.5.1"})',
    '    with urllib.request.urlopen(req, timeout=20) as r: return json.loads(r.read().decode())',
    'def dl(pair):',
    '    url, dest = pair',
    '    if os.path.exists(dest): return',
    '    os.makedirs(os.path.dirname(dest), exist_ok=True)',
    '    req = urllib.request.Request(url, headers={"User-Agent":"LenzyLauncher/2.5.1"})',
    '    with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f: f.write(r.read())',
    'manifest = get_json("https://launchermeta.mojang.com/mc/game/version_manifest_v2.json")',
    'entry = next((v for v in manifest["versions"] if v["id"] == base_ver), None)',
    'if not entry:',
    '    pref = ".".join(base_ver.split(".")[:2])',
    '    entry = next((v for v in manifest["versions"] if v["type"]=="release" and v["id"].startswith(pref)), None) or next(v for v in manifest["versions"] if v["id"]==manifest["latest"]["release"])',
    'mc_ver = entry["id"]',
    'vjson = get_json(entry["url"])',
    'client_jar = os.path.join(mc_dir, "versions", f"{mc_ver}.jar")',
    'queue = [(vjson["downloads"]["client"]["url"], client_jar)]',
    'cp = []',
    'os_name = "osx" if sys.platform == "darwin" else "linux"',
    'for lib in vjson["libraries"]:',
    '    if "rules" in lib:',
    '        ok = False',
    '        for r in lib["rules"]:',
    '            if "os" not in r or r["os"].get("name") == os_name: ok = (r["action"] == "allow")',
    '        if not ok: continue',
    '    art = lib.get("downloads", {}).get("artifact")',
    '    if art:',
    '        p = os.path.join(mc_dir, "libraries", art["path"])',
    '        queue.append((art["url"], p))',
    '        if p not in cp: cp.append(p)',
    'main_class = vjson["mainClass"]',
    'if loader == "Fabric":',
    '    try:',
    '        flist = get_json(f"https://meta.fabricmc.net/v2/versions/loader/{mc_ver}")',
    '        fver = next((x["loader"]["version"] for x in flist if x["loader"].get("stable")), flist[0]["loader"]["version"])',
    '        fprof = get_json(f"https://meta.fabricmc.net/v2/versions/loader/{mc_ver}/{fver}/profile/json")',
    '        main_class = fprof["mainClass"]',
    '        for fl in fprof["libraries"]:',
    '            g, a, v = fl["name"].split(":")[:3]',
    '            rel = f"{g.replace(\".\",\"/\")}/{a}/{v}/{a}-{v}.jar"',
    '            p = os.path.join(mc_dir, "libraries", rel)',
    '            queue.append((fl["url"].rstrip("/") + "/" + rel, p))',
    '            if p not in cp: cp.append(p)',
    '    except Exception as e: print("Fabric ogohlantirish:", e)',
    'cp.append(client_jar)',
    'with open(os.path.join(mc_dir, "mods_manifest.json")) as mf:',
    '    for m in json.load(mf):',
    '        queue.append((m["url"], os.path.join(mc_dir, m["folder"], m["filename"])))',
    'idx_id = vjson["assetIndex"]["id"]',
    'idx_path = os.path.join(mc_dir, "assets/indexes", f"{idx_id}.json")',
    'dl((vjson["assetIndex"]["url"], idx_path))',
    'idx_obj = json.load(open(idx_path))["objects"]',
    'for info in idx_obj.values():',
    '    h = info["hash"]',
    '    queue.append((f"https://resources.download.minecraft.net/{h[:2]}/{h}", os.path.join(mc_dir, "assets/objects", h[:2], h)))',
    'print(f"[1/2] {len(queue)} ta fayl yuklanmoqda...")',
    'with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:',
    '    list(ex.map(dl, queue))',
    'cmd = ["java", f"-Xmx{ram_mb}M", f"-Djava.library.path={os.path.join(mc_dir, \'natives\')}", "-cp", ":".join(cp), main_class, "--username", player, "--version", mc_ver, "--gameDir", mc_dir, "--assetsDir", os.path.join(mc_dir, "assets"), "--assetIndex", idx_id, "--uuid", uuid.uuid4().hex, "--accessToken", "0", "--userType", "legacy", "--width", "1280", "--height", "720"]',
    'if srv: cmd += ["--quickPlayMultiplayer", srv]',
    'print(f"[2/2] Haqiqiy Minecraft {mc_ver} ({loader}) ishga tushmoqda!")',
    'subprocess.run(cmd, check=True)',
    'PY_EOF',
  ].join('\n');
}

export function buildPythonLauncherPy(opts: {
  versionId: string;
  username: string;
  ramMb: number;
  serverAddress?: string;
  modUrls: ResolvedModFile[];
}): string {
  const safeVer = sanitizeCmdArg(opts.versionId, '1.21.11-Fabric');
  const safeUser = sanitizeCmdArg(opts.username, 'LenzyPlayer');
  const safeRam = Math.min(16384, Math.max(1024, Math.round(opts.ramMb || 4096)));
  const safeServer = opts.serverAddress ? sanitizeCmdArg(opts.serverAddress, '') : '';
  const modsJson = JSON.stringify(
    opts.modUrls.map((m) => ({
      filename: m.filename.replace(/[^a-zA-Z0-9._-]/g, '_'),
      url: m.url,
      folder: m.targetFolder,
    })),
  );

  return [
    '#!/usr/bin/env python3',
    '# LenzyLauncher Python Runner (minecraft-launcher-lib)',
    'import hashlib, json, os, subprocess, sys, urllib.request',
    '',
    'try:',
    '    import minecraft_launcher_lib as mclib',
    'except ImportError:',
    '    print("minecraft-launcher-lib o\'rnatilmoqda...")',
    '    subprocess.check_call([sys.executable, "-m", "pip", "install", "minecraft-launcher-lib"])',
    '    import minecraft_launcher_lib as mclib',
    '',
    `VER_ID = ${JSON.stringify(safeVer)}`,
    `PLAYER_NAME = ${JSON.stringify(safeUser)}`,
    `RAM_MB = ${safeRam}`,
    `SERVER_ADDR = ${JSON.stringify(safeServer)}`,
    `MODS = ${modsJson}`,
    '',
    'if sys.platform == "win32":',
    '    mc_dir = os.path.join(os.environ.get("APPDATA", os.path.expanduser("~")), ".lenzymc")',
    'elif sys.platform == "darwin":',
    '    mc_dir = os.path.join(os.path.expanduser("~"), "Library", "Application Support", "lenzymc")',
    'else:',
    '    mc_dir = os.path.join(os.path.expanduser("~"), ".lenzymc")',
    'os.makedirs(mc_dir, exist_ok=True)',
    '',
    'loader = "Vanilla"',
    'base_ver = VER_ID',
    'for l in ("Fabric", "Forge", "NeoForge", "OptiFine", "Quilt", "Vanilla"):',
    '    if VER_ID.endswith("-" + l):',
    '        loader = l; base_ver = VER_ID[:-len(l)-1]; break',
    '',
    'versions = mclib.utils.get_version_list()',
    'mc_ver = next((v["id"] for v in versions if v["id"] == base_ver), None)',
    'if not mc_ver:',
    '    pref = ".".join(base_ver.split(".")[:2])',
    '    mc_ver = next((v["id"] for v in versions if v.get("type") == "release" and v["id"].startswith(pref)), None) or mclib.utils.get_latest_version()["release"]',
    '',
    'print(f"[1/4] Minecraft {mc_ver} ({loader}) yuklanmoqda...")',
    'mclib.install.install_minecraft_version(mc_ver, mc_dir, callback={"setStatus": lambda s: print(" ", s)})',
    'launch_id = mc_ver',
    'if loader == "Fabric":',
    '    try:',
    '        mclib.fabric.install_fabric(mc_ver, mc_dir)',
    '        launch_id = next((v["id"] for v in mclib.utils.get_installed_versions(mc_dir) if "fabric" in v["id"].lower() and mc_ver in v["id"]), mc_ver)',
    '    except Exception as e: print("Fabric ogohlantirish:", e)',
    'elif loader == "Quilt":',
    '    try:',
    '        mclib.quilt.install_quilt(mc_ver, mc_dir)',
    '        launch_id = next((v["id"] for v in mclib.utils.get_installed_versions(mc_dir) if "quilt" in v["id"].lower() and mc_ver in v["id"]), mc_ver)',
    '    except Exception as e: print("Quilt ogohlantirish:", e)',
    'elif loader == "Forge":',
    '    try:',
    '        fv = mclib.forge.find_forge_version(mc_ver)',
    '        if fv and mclib.forge.supports_forge(fv):',
    '            mclib.forge.install_forge_version(fv, mc_dir)',
    '            launch_id = next((v["id"] for v in mclib.utils.get_installed_versions(mc_dir) if "forge" in v["id"].lower() and mc_ver in v["id"]), mc_ver)',
    '    except Exception as e: print("Forge ogohlantirish:", e)',
    '',
    'print(f"[2/4] {len(MODS)} ta mod/resurs yuklanmoqda...")',
    'for m in MODS:',
    '    d = os.path.join(mc_dir, m.get("folder", "mods"))',
    '    os.makedirs(d, exist_ok=True)',
    '    dest = os.path.join(d, m["filename"])',
    '    if not os.path.exists(dest):',
    '        req = urllib.request.Request(m["url"], headers={"User-Agent": "LenzyLauncher/2.5.3"})',
    '        with urllib.request.urlopen(req, timeout=45) as r, open(dest, "wb") as f: f.write(r.read())',
    '',
    'uid = hashlib.md5(f"OfflinePlayer:{PLAYER_NAME}".encode()).hexdigest()',
    'opts = {"username": PLAYER_NAME, "uuid": f"{uid[:8]}-{uid[8:12]}-{uid[12:16]}-{uid[16:20]}-{uid[20:32]}", "token": "0", "jvmArguments": [f"-Xmx{RAM_MB}M"]}',
    'if SERVER_ADDR: opts["server"] = SERVER_ADDR',
    'print(f"[3/4] Haqiqiy Minecraft {launch_id} ochilmoqda!")',
    'cmd = mclib.command.get_minecraft_command(launch_id, mc_dir, opts)',
    'subprocess.run(cmd, cwd=mc_dir)',
    '',
  ].join('\n');
}

export function computeBundleFingerprint(spec: MinecraftLaunchSpec): string {
  return crypto.createHash('sha256').update(`${spec.resolvedMojangVersion}:${spec.loader}:${spec.clientJarSha1}`).digest('hex').slice(0, 16);
}
