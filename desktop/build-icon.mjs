import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const buildDir = path.join(__dirname, 'build');
fs.mkdirSync(buildDir, { recursive: true });

// Locate the official LZ logo in public/assets/aistudio/l__1__297b10ca.png
const srcLogo = path.resolve(__dirname, '..', 'public', 'assets', 'aistudio', 'l__1__297b10ca.png');
const srcFaviconIco = path.resolve(__dirname, '..', 'public', 'favicon.ico');
const outPng = path.join(buildDir, 'icon.png');
const outIco = path.join(buildDir, 'icon.ico');

if (!fs.existsSync(srcLogo)) {
  throw new Error(`Logo topilmadi: ${srcLogo}`);
}

const pngBuffer = fs.readFileSync(srcLogo);
fs.writeFileSync(outPng, pngBuffer);

if (fs.existsSync(srcFaviconIco)) {
  fs.copyFileSync(srcFaviconIco, outIco);
  console.log(`Copied multi-resolution Windows icon from public/favicon.ico -> ${outIco}`);
} else {
  // Build a standard Windows Vista/10/11 PNG-compressed ICO container (256x256 fallback)
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry.writeUInt8(0, 0);
  entry.writeUInt8(0, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);

  fs.writeFileSync(outIco, Buffer.concat([header, entry, pngBuffer]));
  console.log(`Generated Windows icon: ${outIco} (${pngBuffer.length} bytes PNG)`);
}
