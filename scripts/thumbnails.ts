import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import photos from '../data/photos.json';
import { thumbnailWidth } from '../src/lib/photoSize';

const publicDir = fileURLToPath(new URL('../public/photos/', import.meta.url));
const dir = fileURLToPath(new URL('../dist/thumbnails/', import.meta.url));
await mkdir(dir, { recursive: true });

// Decode a few at a time to keep the memory footprint small on CI.
const batch = 6;
for (let i = 0; i < photos.length; i += batch) {
  await Promise.all(photos.slice(i, i + batch).map(async photo => {
    const source = sharp(publicDir + photo.id + '.webp');
    const { width, height } = await source.metadata();
    if (width !== photo.width || height !== photo.height) {
      throw new Error('Adjust dimensions in data/photos.json for ' + photo.id + ' to ' + width + '×' + height);
    }
    const size = thumbnailWidth(photo);
    if (size < width) await source.resize(size).webp({ quality: 74 }).toFile(dir + photo.id + '.webp');
  }));
}
