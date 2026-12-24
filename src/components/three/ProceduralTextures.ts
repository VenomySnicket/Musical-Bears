import * as THREE from 'three';

function makeCanvas(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  return canvas;
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = repeatX, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface MaterialTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createPaintedSnowSet(): MaterialTextureSet {
  const s = 512;
  const map = finalizeTexture(
    makeCanvas(s, (ctx, sz) => {
      const grad = ctx.createLinearGradient(0, 0, sz, sz);
      grad.addColorStop(0, '#dbeafe');
      grad.addColorStop(0.35, '#eff6ff');
      grad.addColorStop(0.7, '#e0f2fe');
      grad.addColorStop(1, '#dbeafe');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, sz, sz);

      // Wind-swept painterly snowdrifts
      for (let i = 0; i < 650; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const w = 22 + Math.random() * 88;
        const h = 5 + Math.random() * 18;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.18 + (Math.random() - 0.5) * 0.22);
        const palette = [
          'rgba(255,255,255,0.58)',
          'rgba(186,230,253,0.28)',
          'rgba(199,210,254,0.22)',
          'rgba(254,243,199,0.16)',
        ];
        ctx.fillStyle = palette[i % palette.length];
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Fine sparkle speckles
      for (let i = 0; i < 480; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(125,211,252,0.45)';
        ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
      }

      // Subtle artistic cross-hatch grain
      ctx.strokeStyle = 'rgba(100,116,139,0.06)';
      ctx.lineWidth = 1;
      for (let i = -sz; i < sz * 2; i += 14) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + sz, sz);
        ctx.stroke();
      }
    }),
    7,
    7,
    true
  );

  const bumpMap = finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 360; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const r = 12 + Math.random() * 28;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.32)' : 'rgba(0,0,0,0.22)');
        g.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    7,
    7,
    false
  );

  return { map, bumpMap };
}

export function createChampionshipFieldSet(): MaterialTextureSet {
  const s = 1024;
  const map = finalizeTexture(
    makeCanvas(s, (ctx, sz) => {
      // Base rich stadium emerald
      ctx.fillStyle = '#1d6f42';
      ctx.fillRect(0, 0, sz, sz);

      // Alternating mowed turf stripes (20 strips = every 5 yards across the 100-yd field)
      const stripes = 20;
      const stripeW = sz / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#228b4f' : '#186a3b';
        ctx.fillRect(i * stripeW, 0, stripeW, sz);
      }

      // Soft painterly grass strokes
      for (let i = 0; i < 2400; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(134,239,172,0.16)'
            : i % 3 === 1
            ? 'rgba(20,83,45,0.22)'
            : 'rgba(253,224,71,0.06)';
        ctx.fillRect(x, y, 3, 14 + Math.random() * 14);
      }

      const pad = 20;
      const play = sz - pad * 2;

      // Subtle 10-yard grid lines across the full 100×100 yd stadium so players feel the huge scale
      ctx.strokeStyle = 'rgba(248,250,252,0.18)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 10; i++) {
        const p = pad + (play * i) / 10;
        ctx.beginPath();
        ctx.moveTo(p, pad);
        ctx.lineTo(p, sz - pad);
        ctx.moveTo(pad, p);
        ctx.lineTo(sz - pad, p);
        ctx.stroke();
      }

      // Crisp outer regulation 100×100 yd touchline
      ctx.strokeStyle = 'rgba(248,250,252,0.9)';
      ctx.lineWidth = 8;
      ctx.strokeRect(pad, pad, play, play);

      // Alliance dividing line (The Paw West vs The Claw East)
      ctx.beginPath();
      ctx.moveTo(sz / 2, pad);
      ctx.lineTo(sz / 2, sz - pad);
      ctx.strokeStyle = 'rgba(248,250,252,0.78)';
      ctx.lineWidth = 6;
      ctx.stroke();

      // North/South quadrant dashed chalk line
      ctx.beginPath();
      ctx.moveTo(pad, sz / 2);
      ctx.lineTo(sz - pad, sz / 2);
      ctx.strokeStyle = 'rgba(248,250,252,0.38)';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 14]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 Corner Genesis Zone Chalk Boxes (A: SW Blue, B: NW Yellow, C: NE Red, D: SE Purple)
      const box = play * 0.18;
      const corners = [
        { x: pad, y: sz - pad - box, fill: 'rgba(56,189,248,0.22)' },
        { x: pad, y: pad, fill: 'rgba(250,204,21,0.22)' },
        { x: sz - pad - box, y: pad, fill: 'rgba(244,63,94,0.22)' },
        { x: sz - pad - box, y: sz - pad - box, fill: 'rgba(168,85,247,0.22)' },
      ];
      corners.forEach((c) => {
        ctx.fillStyle = c.fill;
        ctx.fillRect(c.x, c.y, box, box);
        ctx.strokeStyle = 'rgba(248,250,252,0.78)';
        ctx.lineWidth = 4;
        ctx.strokeRect(c.x, c.y, box, box);
      });

      // Concentric Hill Contour Chalk Rings around Union Zone Gazebo
      const cx = sz / 2;
      const cy = sz / 2;
      [310, 220, 125].forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = idx === 2 ? 'rgba(254,240,138,0.72)' : idx === 1 ? 'rgba(254,240,138,0.42)' : 'rgba(254,240,138,0.24)';
        ctx.lineWidth = idx === 2 ? 6 : 4;
        ctx.setLineDash(idx === 2 ? [] : [18, 14]);
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }),
    1,
    1,
    true
  );

  const bumpMap = finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)';
        ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 5);
      }
    }),
    8,
    5,
    false
  );

  return { map, bumpMap };
}

export function createShingleRoofTexture(base = '#0369a1', highlight = '#38bdf8'): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, sz, sz);
      const rows = 8;
      const rowH = sz / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        const offset = (r % 2) * 16;
        for (let x = -32; x < sz + 32; x += 32) {
          ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
          ctx.fillRect(x + offset, y, 30, rowH - 2);
          ctx.strokeStyle = highlight;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x + offset + 15, y + rowH - 3, 14, 0, Math.PI);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }),
    3,
    1,
    true
  );
}

export function createNebulaTexture(): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(512, (ctx, sz) => {
      const g = ctx.createRadialGradient(sz * 0.35, sz * 0.3, 18, sz * 0.5, sz * 0.5, sz * 0.72);
      g.addColorStop(0, '#f0abfc');
      g.addColorStop(0.28, '#818cf8');
      g.addColorStop(0.62, '#1e1b4b');
      g.addColorStop(1, '#09090b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, sz, sz);

      // Swirling nebula ribbons
      for (let i = 0; i < 40; i++) {
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#e879f9' : '#fbbf24';
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * sz,
          Math.random() * sz,
          35 + Math.random() * 80,
          12 + Math.random() * 24,
          Math.random() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = i % 7 === 0 ? '#fde68a' : 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(Math.random() * sz, Math.random() * sz, 0.8 + Math.random() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    1,
    1,
    true
  );
}

export function createWatercolorTexture(base: string, accent: string): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(512, (ctx, sz) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, sz, sz);
      // Warm watercolor blooms
      for (let i = 0; i < 70; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const r = 38 + Math.random() * 85;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
        const col = i % 3 === 0 ? base : i % 3 === 1 ? accent : '#fde68a';
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(248,250,252,0)');
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle cold-press paper tooth
      ctx.globalAlpha = 0.08;
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#334155' : '#94a3b8';
        ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
      }
      ctx.globalAlpha = 1;
    }),
    1,
    1,
    true
  );
}

export function createWoodTexture(): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(512, (ctx, sz) => {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, 0, sz, sz);
      for (let y = 0; y < sz; y += 5) {
        ctx.fillStyle = y % 15 === 0 ? 'rgba(69,26,3,0.42)' : 'rgba(217,119,6,0.25)';
        ctx.fillRect(0, y + Math.sin(y * 0.08) * 2, sz, 3);
      }
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = 'rgba(254,215,170,0.12)';
        ctx.beginPath();
        ctx.ellipse(Math.random() * sz, Math.random() * sz, 45, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }),
    1,
    1,
    true
  );
}

export function createHammeredMetalBump(): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 240; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const r = 6 + Math.random() * 14;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.24)');
        g.addColorStop(1, 'rgba(90,90,90,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    2,
    2,
    false
  );
}
