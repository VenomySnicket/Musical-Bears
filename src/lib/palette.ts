import type { BearPalette } from '../types';

const DEFAULT_PALETTE: BearPalette = {
  primary: '#64748b',
  secondary: '#94a3b8',
  accent: '#38bdf8',
  glow: '#a855f7',
};

const cache = new Map<string, BearPalette>();

function toHex(r: number, g: number, b: number) {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function saturation(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

/**
 * Samples the bear portrait image directly (OpenSea i2c.seadn.io sends ACAO: *)
 * so every bear body inherits the exact color palette & vibe of its art.
 */
export function sampleBearPalette(imageUrl: string): Promise<BearPalette> {
  if (!imageUrl) return Promise.resolve(DEFAULT_PALETTE);
  const cached = cache.get(imageUrl);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(DEFAULT_PALETTE);
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        const buckets: Array<{ r: number; g: number; b: number; w: number; sat: number }> = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = saturation(r, g, b);
          buckets.push({ r, g, b, w: lum > 240 || lum < 12 ? 0.35 : 1 + sat * 2, sat });
        }

        if (buckets.length === 0) return resolve(DEFAULT_PALETTE);

        // Average all for primary base
        let pr = 0, pg = 0, pb = 0, pw = 0;
        for (const px of buckets) {
          pr += px.r * px.w;
          pg += px.g * px.w;
          pb += px.b * px.w;
          pw += px.w;
        }
        const primary = toHex(pr / pw, pg / pw, pb / pw);

        // Pick most vibrant cluster for accent
        const sortedSat = [...buckets].sort((a, b) => b.sat - a.sat);
        const top = sortedSat.slice(0, Math.max(4, Math.floor(sortedSat.length * 0.15)));
        let ar = 0, ag = 0, ab = 0;
        for (const px of top) {
          ar += px.r;
          ag += px.g;
          ab += px.b;
        }
        const accent = toHex(ar / top.length, ag / top.length, ab / top.length);

        // Secondary = lighter blend
        const secondary = toHex(
          (pr / pw) * 0.65 + 255 * 0.35,
          (pg / pw) * 0.65 + 255 * 0.35,
          (pb / pw) * 0.65 + 255 * 0.35
        );

        // Glow = boosted accent
        const glow = toHex(
          Math.min(255, (ar / top.length) * 1.15 + 24),
          Math.min(255, (ag / top.length) * 1.15 + 24),
          Math.min(255, (ab / top.length) * 1.15 + 24)
        );

        const result = { primary, secondary, accent, glow };
        cache.set(imageUrl, result);
        resolve(result);
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = imageUrl;
  });
}
