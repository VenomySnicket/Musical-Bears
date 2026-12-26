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

/** High-craft 1024×1024 painted snowfield with wind-carved sastrugi ridges & frost glints. */
export function createPaintedSnowSet(): MaterialTextureSet {
  const s = 1024;
  const map = finalizeTexture(
    makeCanvas(s, (ctx, sz) => {
      const grad = ctx.createLinearGradient(0, 0, sz, sz);
      grad.addColorStop(0, '#dbeafe');
      grad.addColorStop(0.32, '#f1f5f9');
      grad.addColorStop(0.65, '#e0f2fe');
      grad.addColorStop(1, '#dbeafe');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, sz, sz);

      // Sweeping sastrugi wind-carved snow ribbons
      for (let i = 0; i < 1100; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const w = 36 + Math.random() * 145;
        const h = 6 + Math.random() * 24;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.2 + (Math.random() - 0.5) * 0.24);
        const palette = [
          'rgba(255,255,255,0.62)',
          'rgba(186,230,253,0.32)',
          'rgba(199,210,254,0.24)',
          'rgba(224,242,254,0.42)',
          'rgba(254,243,199,0.16)',
        ];
        ctx.fillStyle = palette[i % palette.length];
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Soft shadowed snow-drift creases
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const len = 60 + Math.random() * 140;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len * 0.5, y - 10, x + len, y + 6);
        ctx.stroke();
      }

      // Crisp ice-crystal sparkle glints
      for (let i = 0; i < 1100; i++) {
        ctx.fillStyle =
          i % 4 === 0
            ? 'rgba(255,255,255,0.95)'
            : i % 4 === 1
            ? 'rgba(125,211,252,0.55)'
            : 'rgba(240,249,255,0.72)';
        const px = Math.random() * sz;
        const py = Math.random() * sz;
        const d = i % 9 === 0 ? 3 : 2;
        ctx.fillRect(px, py, d, d);
      }
    }),
    7,
    7,
    true
  );

  const bumpMap = finalizeTexture(
    makeCanvas(512, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      // Directional snow-drift relief
      for (let i = 0; i < 520; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const rx = 18 + Math.random() * 52;
        const ry = 6 + Math.random() * 16;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.2);
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.24)');
        g.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }),
    7,
    7,
    false
  );

  return { map, bumpMap };
}

/** Crisp 2048×2048 regulation 100×100 yd Battle Bear Flag stadium pitch with corner crests & yard hash marks. */
export function createChampionshipFieldSet(): MaterialTextureSet {
  const s = 2048;
  const map = finalizeTexture(
    makeCanvas(s, (ctx, sz) => {
      // Base rich stadium emerald
      ctx.fillStyle = '#19693d';
      ctx.fillRect(0, 0, sz, sz);

      // Alternating mowed turf stripes (20 strips = every 5 yards across the 100-yd field)
      const stripes = 20;
      const stripeW = sz / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#238c50' : '#186d3d';
        ctx.fillRect(i * stripeW, 0, stripeW, sz);
      }

      // Subtle perpendicular cross-mow sheen for authentic stadium checker texture
      for (let j = 0; j < stripes; j++) {
        ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(0, j * stripeW, sz, stripeW);
      }

      // Fine painterly grass grain
      for (let i = 0; i < 6000; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(134,239,172,0.16)'
            : i % 3 === 1
            ? 'rgba(20,83,45,0.22)'
            : 'rgba(253,224,71,0.06)';
        ctx.fillRect(x, y, 4, 16 + Math.random() * 18);
      }

      const pad = 42;
      const play = sz - pad * 2;

      // Subtle 10-yard grid lines across the full 100×100 yd stadium
      ctx.strokeStyle = 'rgba(248,250,252,0.22)';
      ctx.lineWidth = 4;
      for (let i = 1; i < 10; i++) {
        const p = pad + (play * i) / 10;
        ctx.beginPath();
        ctx.moveTo(p, pad);
        ctx.lineTo(p, sz - pad);
        ctx.moveTo(pad, p);
        ctx.lineTo(sz - pad, p);
        ctx.stroke();
      }

      // 5-yard perimeter hash ticks
      ctx.strokeStyle = 'rgba(248,250,252,0.45)';
      ctx.lineWidth = 3;
      for (let i = 1; i < 20; i++) {
        const p = pad + (play * i) / 20;
        ctx.beginPath();
        ctx.moveTo(p, pad);
        ctx.lineTo(p, pad + 20);
        ctx.moveTo(p, sz - pad);
        ctx.lineTo(p, sz - pad - 20);
        ctx.moveTo(pad, p);
        ctx.lineTo(pad + 20, p);
        ctx.moveTo(sz - pad, p);
        ctx.lineTo(sz - pad - 20, p);
        ctx.stroke();
      }

      // Crisp outer regulation 100×100 yd touchline
      ctx.strokeStyle = 'rgba(248,250,252,0.92)';
      ctx.lineWidth = 14;
      ctx.strokeRect(pad, pad, play, play);

      // Alliance dividing line (The Paw West vs The Claw East)
      ctx.beginPath();
      ctx.moveTo(sz / 2, pad);
      ctx.lineTo(sz / 2, sz - pad);
      ctx.strokeStyle = 'rgba(248,250,252,0.85)';
      ctx.lineWidth = 10;
      ctx.stroke();

      // North/South quadrant dashed chalk line
      ctx.beginPath();
      ctx.moveTo(pad, sz / 2);
      ctx.lineTo(sz - pad, sz / 2);
      ctx.strokeStyle = 'rgba(248,250,252,0.42)';
      ctx.lineWidth = 7;
      ctx.setLineDash([28, 24]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 Corner Genesis Zone Chalk Boxes + Bold Team Emblems
      const box = play * 0.18;
      const corners = [
        { x: pad, y: sz - pad - box, fill: 'rgba(56,189,248,0.25)', stroke: '#38bdf8', label: 'A' },
        { x: pad, y: pad, fill: 'rgba(250,204,21,0.25)', stroke: '#facc15', label: 'B' },
        { x: sz - pad - box, y: pad, fill: 'rgba(244,63,94,0.25)', stroke: '#f43f5e', label: 'C' },
        { x: sz - pad - box, y: sz - pad - box, fill: 'rgba(168,85,247,0.25)', stroke: '#a855f7', label: 'D' },
      ];
      corners.forEach((c) => {
        ctx.fillStyle = c.fill;
        ctx.fillRect(c.x, c.y, box, box);
        ctx.strokeStyle = 'rgba(248,250,252,0.85)';
        ctx.lineWidth = 8;
        ctx.strokeRect(c.x, c.y, box, box);

        // Painted corner emblem letter
        ctx.save();
        ctx.font = '900 130px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillText(c.label, c.x + box / 2, c.y + box / 2);
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = 4;
        ctx.strokeText(c.label, c.x + box / 2, c.y + box / 2);
        ctx.restore();
      });

      // Painted Alliance Midfield Field-Side Stencils
      ctx.save();
      ctx.font = '900 72px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(56,189,248,0.24)';
      ctx.fillText('THE PAW', sz * 0.25, sz * 0.5);
      ctx.fillStyle = 'rgba(244,63,94,0.24)';
      ctx.fillText('THE CLAW', sz * 0.75, sz * 0.5);
      ctx.restore();

      // Concentric Hill Contour Chalk Rings & Golden Union Crest (pixel radii scaled by 1/1.2 so world size stays identical on the 20% larger field)
      const cx = sz / 2;
      const cy = sz / 2;
      [517, 367, 217, 146].forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle =
          idx === 3
            ? 'rgba(250,204,21,0.88)'
            : idx === 2
            ? 'rgba(254,240,138,0.72)'
            : idx === 1
            ? 'rgba(254,240,138,0.42)'
            : 'rgba(254,240,138,0.24)';
        ctx.lineWidth = idx >= 2 ? 10 : 7;
        ctx.setLineDash(idx >= 2 ? [] : [32, 26]);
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
      for (let i = 0; i < 2000; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)';
        ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 6);
      }
    }),
    10,
    10,
    false
  );

  return { map, bumpMap };
}

export function createShingleRoofTexture(base = '#0369a1', highlight = '#38bdf8'): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(512, (ctx, sz) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, sz, sz);
      const rows = 10;
      const rowH = sz / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        const offset = (r % 2) * 24;
        for (let x = -48; x < sz + 48; x += 48) {
          ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.14)';
          ctx.fillRect(x + offset, y, 44, rowH - 3);
          ctx.strokeStyle = highlight;
          ctx.globalAlpha = 0.34;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x + offset + 22, y + rowH - 4, 20, 0, Math.PI);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }),
    4,
    2,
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

      for (let i = 0; i < 48; i++) {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#e879f9' : '#fbbf24';
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * sz,
          Math.random() * sz,
          35 + Math.random() * 85,
          12 + Math.random() * 26,
          Math.random() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 280; i++) {
        ctx.fillStyle = i % 7 === 0 ? '#fde68a' : 'rgba(255,255,255,0.95)';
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
      for (let i = 0; i < 75; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const r = 38 + Math.random() * 88;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
        const col = i % 3 === 0 ? base : i % 3 === 1 ? accent : '#fde68a';
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(248,250,252,0)');
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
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
      ctx.fillStyle = '#8b4513';
      ctx.fillRect(0, 0, sz, sz);
      for (let y = 0; y < sz; y += 4) {
        ctx.fillStyle = y % 12 === 0 ? 'rgba(69,26,3,0.46)' : 'rgba(217,119,6,0.28)';
        ctx.fillRect(0, y + Math.sin(y * 0.08) * 2.4, sz, 3);
      }
      for (let i = 0; i < 48; i++) {
        ctx.strokeStyle = 'rgba(254,215,170,0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(Math.random() * sz, Math.random() * sz, 48, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }),
    1,
    1,
    true
  );
}

export function createWoodBump(): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      for (let y = 0; y < sz; y += 3) {
        ctx.fillStyle = y % 9 === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.2)';
        ctx.fillRect(0, y + Math.sin(y * 0.12) * 1.5, sz, 2);
      }
    }),
    2,
    2,
    false
  );
}

export function createHammeredMetalBump(): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 280; i++) {
        const x = Math.random() * sz;
        const y = Math.random() * sz;
        const r = 6 + Math.random() * 14;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.28)');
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

/** Crystalline polygonal facet bump map for luminous Gemstone borders. */
export function createGemstoneBump(): THREE.CanvasTexture {
  return finalizeTexture(
    makeCanvas(256, (ctx, sz) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sz, sz);
      const step = 32;
      for (let y = 0; y < sz; y += step) {
        for (let x = 0; x < sz; x += step) {
          const shade = 95 + ((x * 13 + y * 29) % 130);
          ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + step, y);
          ctx.lineTo(x + step * 0.5, y + step);
          ctx.closePath();
          ctx.fill();

          const shade2 = 220 - ((x * 7 + y * 19) % 110);
          ctx.fillStyle = `rgb(${shade2},${shade2},${shade2})`;
          ctx.beginPath();
          ctx.moveTo(x + step, y);
          ctx.lineTo(x + step, y + step);
          ctx.lineTo(x + step * 0.5, y + step);
          ctx.closePath();
          ctx.fill();
        }
      }
    }),
    2,
    2,
    false
  );
}
