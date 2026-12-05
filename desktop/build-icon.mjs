import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const buildDir = path.join(__dirname, 'build');
fs.mkdirSync(buildDir, { recursive: true });

// Locate the official LZ logo generated in public/assets/aistudio/image_fe591005.png
const srcLogo = path.resolve(__dirname, '..', 'public', 'assets', 'aistudio', 'image_fe591005.png');
const outPng = path.join(buildDir, 'icon.png');
const outIco = path.join(buildDir, 'icon.ico');

if (!fs.existsSync(srcLogo)) {
  throw new Error(`Logo topilmadi: ${srcLogo}`);
}

const pngBuffer = fs.readFileSync(srcLogo);
fs.writeFileSync(outPng, pngBuffer);

// Build a standard Windows Vista/10/11 PNG-compressed ICO container (256x256)
// Header (6 bytes) + Directory entry (16 bytes) + PNG payload
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // Reserved
header.writeUInt16LE(1, 2); // Type: 1 = ICO
header.writeUInt16LE(1, 4); // Image count: 1

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // Width: 0 means 256px
entry.writeUInt8(0, 1); // Height: 0 means 256px
entry.writeUInt8(0, 2); // Color palette count
entry.writeUInt8(0, 3); // Reserved
entry.writeUInt16LE(1, 4); // Color planes
entry.writeUInt16LE(32, 6); // Bits per pixel
entry.writeUInt32LE(pngBuffer.length, 8); // Size of PNG bytes
entry.writeUInt32LE(22, 12); // Offset (6 + 16)

fs.writeFileSync(outIco, Buffer.concat([header, entry, pngBuffer]));
console.log(`Generated Windows icon: ${outIco} (${pngBuffer.length} bytes PNG)`);
