import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pngPath = path.join(root, 'build', 'icon.png');
const icoPath = path.join(root, 'build', 'icon.ico');

if (!fs.existsSync(pngPath)) {
  throw new Error('缺少 build/icon.png，无法生成 icon.ico。');
}

const png = fs.readFileSync(pngPath);
if (png.readUInt32BE(0) !== 0x89504e47 || png.toString('ascii', 1, 4) !== 'PNG') {
  throw new Error('build/icon.png 不是有效 PNG 文件。');
}

const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
const iconWidth = width >= 256 ? 0 : width;
const iconHeight = height >= 256 ? 0 : height;
const headerSize = 6;
const directorySize = 16;
const imageOffset = headerSize + directorySize;

const ico = Buffer.alloc(imageOffset + png.length);
ico.writeUInt16LE(0, 0);
ico.writeUInt16LE(1, 2);
ico.writeUInt16LE(1, 4);
ico.writeUInt8(iconWidth, 6);
ico.writeUInt8(iconHeight, 7);
ico.writeUInt8(0, 8);
ico.writeUInt8(0, 9);
ico.writeUInt16LE(1, 10);
ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(png.length, 14);
ico.writeUInt32LE(imageOffset, 18);
png.copy(ico, imageOffset);

fs.writeFileSync(icoPath, ico);
console.log(`已生成 ${path.relative(root, icoPath)}`);
