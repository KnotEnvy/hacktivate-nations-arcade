// Little model props, lit from the upper left, each with a cast shadow.

import type { PropKind, Theme } from './themes';

type Ctx = CanvasRenderingContext2D;

const disc = (ctx: Ctx, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
};

const shadow = (ctx: Ctx, x: number, y: number, rx: number, ry: number) =>
  oval(ctx, x + rx * 0.35, y + ry * 0.2, rx, ry, 'rgba(40, 26, 10, 0.26)', 0.25);

const poly = (ctx: Ctx, fill: string, ...xy: number[]) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1]);
  ctx.closePath();
  ctx.fill();
};

/** Draws one prop about `s` px in radius with its foot at (x, y). */
export function drawProp(
  ctx: Ctx,
  kind: PropKind,
  x: number,
  y: number,
  s: number,
  theme: Theme,
  r: () => number
): void {
  switch (kind) {
    case 'tree': {
      shadow(ctx, x + s * 0.3, y, s * 1.05, s * 0.55);
      ctx.fillStyle = '#7a4c28';
      ctx.fillRect(x - s * 0.12, y - s * 0.6, s * 0.24, s * 0.65);
      const tones = ['#3f7f2e', '#4f9838', '#68b244'];
      disc(ctx, x, y - s * 1.0, s * 0.78, tones[0]);
      disc(ctx, x - s * 0.28, y - s * 1.14, s * 0.55, tones[1]);
      disc(ctx, x - s * 0.34, y - s * 1.3, s * 0.3, tones[2]);
      // Sponge-foliage flecks, as on a model railway.
      for (let i = 0; i < 14; i++) {
        disc(ctx, x + (r() - 0.6) * s * 1.1, y - s * 1.1 + (r() - 0.5) * s * 0.9, s * 0.06, '#8ccc55');
      }
      break;
    }
    case 'pine': {
      shadow(ctx, x + s * 0.25, y, s * 0.8, s * 0.4);
      const tone = theme.night ? ['#14402f', '#1c5540'] : ['#2d6a3a', '#3d8249'];
      for (let i = 0; i < 3; i++) {
        const w = s * (0.75 - i * 0.16);
        const base = y - s * (0.2 + i * 0.45);
        poly(ctx, tone[0], x - w, base, x, base - s * 0.8, x + w, base);
        poly(ctx, tone[1], x - w, base, x, base - s * 0.8, x - w * 0.1, base);
      }
      break;
    }
    case 'bush':
      shadow(ctx, x, y, s * 0.85, s * 0.4);
      disc(ctx, x - s * 0.35, y - s * 0.3, s * 0.45, '#4b8a34');
      disc(ctx, x + s * 0.32, y - s * 0.28, s * 0.42, '#437c2e');
      disc(ctx, x - s * 0.05, y - s * 0.52, s * 0.48, '#5fa03f');
      for (let i = 0; i < 6; i++) disc(ctx, x + (r() - 0.55) * s, y - s * 0.45 + (r() - 0.5) * s * 0.5, s * 0.07, '#96cf5c');
      break;
    case 'flowers':
    case 'tulips': {
      const colors = ['#e8445a', '#f8c537', '#ffffff', '#b05cd6', '#ff8a3d'];
      const color = colors[Math.floor(r() * colors.length)];
      for (let i = 0; i < 5; i++) {
        const fx = x + (i - 2) * s * 0.34 + (r() - 0.5) * 4;
        const fy = y + (r() - 0.5) * s * 0.7;
        ctx.strokeStyle = '#3c7a28';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy - s * 0.42);
        ctx.stroke();
        const hy = fy - s * 0.48;
        if (kind === 'tulips') {
          poly(ctx, color, fx - s * 0.17, hy - s * 0.2, fx - s * 0.06, hy - s * 0.06, fx, hy - s * 0.24, fx + s * 0.06, hy - s * 0.06, fx + s * 0.17, hy - s * 0.2, fx + s * 0.1, hy + s * 0.12, fx - s * 0.1, hy + s * 0.12);
        } else {
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2;
            disc(ctx, fx + Math.cos(a) * s * 0.12, hy + Math.sin(a) * s * 0.12, s * 0.1, color);
          }
          disc(ctx, fx, hy, s * 0.08, '#8a5b12');
        }
      }
      break;
    }
    case 'reeds':
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const fx = x + (r() - 0.5) * s * 1.2;
        const h = s * (0.8 + r() * 0.7);
        ctx.strokeStyle = '#57782c';
        ctx.beginPath();
        ctx.moveTo(fx, y);
        ctx.quadraticCurveTo(fx + 2, y - h * 0.5, fx + (r() - 0.5) * 9, y - h);
        ctx.stroke();
        if (i % 2 === 0) oval(ctx, fx + 1, y - h * 0.85, s * 0.08, s * 0.22, '#7b4a22');
      }
      break;
    case 'rock':
      shadow(ctx, x, y, s * 0.75, s * 0.34);
      poly(ctx, '#8d8a85', x - s * 0.7, y, x - s * 0.45, y - s * 0.55, x + s * 0.1, y - s * 0.75, x + s * 0.6, y - s * 0.4, x + s * 0.7, y);
      poly(ctx, '#b9b5ad', x - s * 0.45, y - s * 0.55, x + s * 0.1, y - s * 0.75, x + s * 0.05, y - s * 0.3, x - s * 0.55, y - s * 0.15);
      break;
    case 'cactus':
      shadow(ctx, x + s * 0.2, y, s * 0.7, s * 0.28);
      ctx.lineCap = 'round';
      for (const [w, c] of [[s * 0.36, '#2f7a47'], [s * 0.14, '#54a564']] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x, y - s * 0.1);
        ctx.lineTo(x, y - s * 1.5);
        ctx.moveTo(x, y - s * 0.62);
        ctx.quadraticCurveTo(x - s * 0.55, y - s * 0.62, x - s * 0.55, y - s * 1.12);
        ctx.moveTo(x, y - s * 0.85);
        ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.85, x + s * 0.5, y - s * 1.25);
        ctx.stroke();
      }
      disc(ctx, x, y - s * 1.66, s * 0.13, '#ef5f8a');
      break;
    case 'skull':
      shadow(ctx, x, y, s * 0.6, s * 0.25);
      oval(ctx, x, y - s * 0.3, s * 0.36, s * 0.32, '#f4ecd8');
      poly(ctx, '#f4ecd8', x - s * 0.18, y - s * 0.14, x + s * 0.18, y - s * 0.14, x + s * 0.1, y + s * 0.12, x - s * 0.1, y + s * 0.12);
      disc(ctx, x - s * 0.14, y - s * 0.32, s * 0.09, '#5a4632');
      disc(ctx, x + s * 0.14, y - s * 0.32, s * 0.09, '#5a4632');
      ctx.strokeStyle = '#e6dcc2';
      ctx.lineWidth = s * 0.14;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.28, y - s * 0.5);
      ctx.quadraticCurveTo(x - s * 0.75, y - s * 0.55, x - s * 0.8, y - s * 0.95);
      ctx.moveTo(x + s * 0.28, y - s * 0.5);
      ctx.quadraticCurveTo(x + s * 0.75, y - s * 0.55, x + s * 0.8, y - s * 0.95);
      ctx.stroke();
      break;
    case 'block': {
      const colors = [['#e8503f', '#ff8774', '#a22c20'], ['#2f7de1', '#6aaaf5', '#1b4f98'], ['#f2b631', '#ffd773', '#b07c10'], ['#46a85a', '#7cd08d', '#2a7039']];
      const [face, top, side] = colors[Math.floor(r() * colors.length)];
      const h = s * 0.95;
      shadow(ctx, x + s * 0.2, y, s * 0.9, s * 0.4);
      poly(ctx, face, x - h / 2, y - h, x + h / 2, y - h, x + h / 2, y, x - h / 2, y);
      poly(ctx, top, x - h / 2, y - h, x - h / 2 + s * 0.3, y - h - s * 0.3, x + h / 2 + s * 0.3, y - h - s * 0.3, x + h / 2, y - h);
      poly(ctx, side, x + h / 2, y - h, x + h / 2 + s * 0.3, y - h - s * 0.3, x + h / 2 + s * 0.3, y - s * 0.3, x + h / 2, y);
      ctx.fillStyle = '#fff6e0';
      ctx.font = `800 ${Math.round(h * 0.6)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ABCNHG'[Math.floor(r() * 6)], x, y - h / 2 + 1);
      break;
    }
    case 'marble': {
      const colors = ['#4fc3e8', '#e86bb0', '#8fdc5a', '#f7a23c'];
      const c = colors[Math.floor(r() * colors.length)];
      shadow(ctx, x, y, s * 0.5, s * 0.24);
      disc(ctx, x, y - s * 0.4, s * 0.45, c);
      oval(ctx, x + s * 0.05, y - s * 0.34, s * 0.3, s * 0.1, 'rgba(255,255,255,0.55)', -0.6);
      disc(ctx, x - s * 0.16, y - s * 0.56, s * 0.11, '#ffffff');
      break;
    }
    case 'mushroom':
      shadow(ctx, x, y, s * 0.6, s * 0.26);
      ctx.fillStyle = '#f4ead6';
      ctx.fillRect(x - s * 0.15, y - s * 0.55, s * 0.3, s * 0.55);
      ctx.fillStyle = theme.night ? '#6fe0d0' : '#d93f34';
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.55, s * 0.55, s * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 4; i++) disc(ctx, x + (i - 1.5) * s * 0.22, y - s * (0.66 + (i % 2) * 0.16), s * 0.07, '#fff8ea');
      break;
    case 'token':
      shadow(ctx, x, y, s * 0.6, s * 0.28);
      oval(ctx, x, y - s * 0.12, s * 0.55, s * 0.36, '#a9761c');
      oval(ctx, x, y - s * 0.22, s * 0.55, s * 0.36, '#e8b842');
      oval(ctx, x, y - s * 0.22, s * 0.34, s * 0.22, '#c8932a');
      oval(ctx, x - s * 0.18, y - s * 0.34, s * 0.14, s * 0.07, '#fff0b8');
      break;
    case 'star': {
      shadow(ctx, x, y, s * 0.55, s * 0.24);
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const d = i % 2 ? s * 0.25 : s * 0.55;
        pts.push(x + Math.cos(a) * d, y - s * 0.45 + Math.sin(a) * d);
      }
      poly(ctx, theme.night ? '#ffd56b' : '#ffcf3f', ...pts);
      disc(ctx, x - s * 0.1, y - s * 0.55, s * 0.08, '#fff5cc');
      break;
    }
    case 'tower':
      shadow(ctx, x + s * 0.3, y, s * 0.85, s * 0.4);
      ctx.fillStyle = '#a7a39b';
      ctx.fillRect(x - s * 0.45, y - s * 1.3, s * 0.9, s * 1.3);
      ctx.fillStyle = '#c9c5bd';
      ctx.fillRect(x - s * 0.45, y - s * 1.3, s * 0.35, s * 1.3);
      for (let i = 0; i < 3; i++) ctx.fillRect(x - s * 0.55 + i * s * 0.42, y - s * 1.55, s * 0.26, s * 0.3);
      poly(ctx, theme.accent, x, y - s * 2.1, x + s * 0.55, y - s * 1.95, x, y - s * 1.78);
      ctx.fillStyle = '#4a3f33';
      ctx.fillRect(x - s * 0.02, y - s * 2.1, s * 0.05, s * 0.6);
      disc(ctx, x, y - s * 0.75, s * 0.12, '#46423c');
      ctx.fillRect(x - s * 0.12, y - s * 0.75, s * 0.24, s * 0.22);
      break;
    case 'banner':
      shadow(ctx, x, y, s * 0.4, s * 0.16);
      ctx.fillStyle = '#6b4c2b';
      ctx.fillRect(x - s * 0.06, y - s * 1.6, s * 0.12, s * 1.6);
      poly(ctx, theme.accent, x + s * 0.06, y - s * 1.55, x + s * 0.8, y - s * 1.55, x + s * 0.8, y - s * 0.8, x + s * 0.43, y - s * 1.02, x + s * 0.06, y - s * 0.8);
      disc(ctx, x + s * 0.43, y - s * 1.32, s * 0.13, '#f4c542');
      break;
    case 'lantern': {
      shadow(ctx, x, y, s * 0.42, s * 0.18);
      ctx.fillStyle = '#2a2230';
      ctx.fillRect(x - s * 0.06, y - s * 1.1, s * 0.12, s * 1.1);
      const glow = ctx.createRadialGradient(x, y - s * 1.25, 1, x, y - s * 1.25, s * 2.1);
      glow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
      glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
      disc(ctx, x, y - s * 1.25, s * 2.1, glow as unknown as string);
      disc(ctx, x, y - s * 1.25, s * 0.3, '#ffe39a');
      poly(ctx, '#2a2230', x - s * 0.36, y - s * 1.45, x, y - s * 1.75, x + s * 0.36, y - s * 1.45);
      break;
    }
    case 'house': {
      const walls = ['#f6e7c8', '#cfe3f2', '#f7d0c4'][Math.floor(r() * 3)];
      shadow(ctx, x + s * 0.3, y, s * 1.0, s * 0.42);
      ctx.fillStyle = walls;
      ctx.fillRect(x - s * 0.6, y - s * 0.85, s * 1.2, s * 0.85);
      poly(ctx, theme.accent, x - s * 0.75, y - s * 0.8, x, y - s * 1.45, x + s * 0.75, y - s * 0.8);
      ctx.fillStyle = '#7a5334';
      ctx.fillRect(x - s * 0.13, y - s * 0.45, s * 0.26, s * 0.45);
      ctx.fillStyle = '#5b86b5';
      ctx.fillRect(x - s * 0.47, y - s * 0.62, s * 0.22, s * 0.22);
      ctx.fillRect(x + s * 0.25, y - s * 0.62, s * 0.22, s * 0.22);
      break;
    }
    case 'car': {
      const c = ['#e2493b', '#f2b631', '#2f7de1'][Math.floor(r() * 3)];
      shadow(ctx, x, y, s * 0.85, s * 0.3);
      ctx.fillStyle = c;
      ctx.fillRect(x - s * 0.7, y - s * 0.55, s * 1.4, s * 0.4);
      poly(ctx, c, x - s * 0.38, y - s * 0.55, x - s * 0.22, y - s * 0.92, x + s * 0.28, y - s * 0.92, x + s * 0.46, y - s * 0.55);
      poly(ctx, '#cfeaff', x - s * 0.24, y - s * 0.6, x - s * 0.14, y - s * 0.83, x + s * 0.2, y - s * 0.83, x + s * 0.32, y - s * 0.6);
      disc(ctx, x - s * 0.42, y - s * 0.14, s * 0.18, '#2b2b30');
      disc(ctx, x + s * 0.42, y - s * 0.14, s * 0.18, '#2b2b30');
      disc(ctx, x - s * 0.42, y - s * 0.14, s * 0.07, '#d8d8de');
      disc(ctx, x + s * 0.42, y - s * 0.14, s * 0.07, '#d8d8de');
      break;
    }
  }
}
