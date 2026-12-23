import * as THREE from 'three';

function makeCanvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPaintedSnowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#dbeafe');
      grad.addColorStop(0.5, '#e8f1fb');
      grad.addColorStop(1, '#cfe3f8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Painterly brush strokes
      for (let i = 0; i < 420; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        const w = 18 + Math.random() * 52;
        const h = 4 + Math.random() * 12;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((Math.random() - 0.5) * 0.5);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.45)' : i % 3 === 1 ? 'rgba(147,197,253,0.18)' : 'rgba(196,181,253,0.12)';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      }
      // Subtle paper grain / cross-hatch hint
      ctx.strokeStyle = 'rgba(148,163,184,0.08)';
      ctx.lineWidth = 1;
      for (let i = -s; i < s * 2; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.stroke();
      }
    },
    6
  );
}

export function createFieldTurfTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(34,197,94,0.22)' : 'rgba(15,118,110,0.14)';
        ctx.fillRect(0, (i * s) / 8, s, s / 8);
      }
      for (let i = 0; i < 500; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(187,247,208,0.12)' : 'rgba(6,78,59,0.2)';
        ctx.fillRect(x, y, 3, 12);
      }
    },
    4
  );
}

export function createNebulaTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s * 0.4, s * 0.3, 10, s * 0.5, s * 0.5, s * 0.7);
    g.addColorStop(0, '#c084fc');
    g.addColorStop(0.35, '#3b82f6');
    g.addColorStop(0.7, '#1e1b4b');
    g.addColorStop(1, '#09090b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 5 === 0 ? '#f0abfc' : 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createWatercolorTexture(base: string, accent: string): THREE.CanvasTexture {
  return makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 36; i++) {
      ctx.globalAlpha = 0.22 + Math.random() * 0.16;
      ctx.fillStyle = i % 2 === 0 ? base : accent;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 26 + Math.random() * 54, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

export function createWoodTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#92400e';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(69,26,3,0.4)' : 'rgba(217,119,6,0.22)';
      ctx.fillRect(0, y, s, 3);
    }
  });
}
