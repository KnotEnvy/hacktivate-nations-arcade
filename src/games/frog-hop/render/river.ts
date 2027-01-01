// Things that float. Shape tells them apart, not only colour: logs have cut
// ends, turtles are round shells, diving turtles wear a ringed shell and blink
// before they go, crocodiles have a jaw that lifts before it snaps.

import { CROC_HEAD } from '../sim/lanes';
import { blink } from '@/games/shared/fx/comfort';
import type { Platform } from '../sim/types';
import { box, ellipse, line, makeLayer, poly, type Ctx } from './draw';

const cache = new Map<string, HTMLCanvasElement | null>();

function sprite(key: string, w: number, h: number, paint: (g: Ctx) => void): HTMLCanvasElement | null {
  let s = cache.get(key);
  if (s === undefined) {
    s = makeLayer(w, h, paint);
    cache.set(key, s);
  }
  return s;
}

function blit(g: Ctx, s: HTMLCanvasElement | null, x: number, y: number, w: number, h: number): void {
  if (s) g.drawImage(s, x, y - h / 2, w, h);
}

function paintLog(g: Ctx, w: number, h: number): void {
  box(g, 0, 3, w, h - 6, 15, '#3f2413');
  box(g, 2, 5, w - 4, h - 12, 13, '#8a5427');
  box(g, 8, 7, w - 26, 7, 3.5, '#b97c3f');
  for (let x = 16; x < w - 30; x += 27) {
    line(g, x, 20, x + 16, 19, '#5e3517', 2);
    line(g, x + 9, 27, x + 19, 27, '#5e3517', 2);
  }
  // Sawn end with growth rings.
  ellipse(g, w - 13, h / 2, 11, h / 2 - 5, '#3f2413');
  ellipse(g, w - 13, h / 2, 9, h / 2 - 7, '#dcae6c');
  g.strokeStyle = '#a8743c';
  g.lineWidth = 1.5;
  for (const r of [6, 3]) {
    g.beginPath();
    g.ellipse(w - 13, h / 2, r * 0.8, r * 1.3, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // A sprig of moss.
  ellipse(g, w * 0.3, 8, 9, 3.5, '#6f9c34');
  ellipse(g, w * 0.3 + 6, 6, 4, 3, '#93bd45');
}

function paintTurtle(g: Ctx, diver: boolean): void {
  const shellFill = diver ? '#c98d3c' : '#5f8f34';
  const rim = diver ? '#6d431a' : '#2f5019';
  const skin = '#a8c466';
  for (const [dx, dy] of [[8, 7], [8, 29], [28, 7], [28, 29]]) ellipse(g, dx, dy, 6, 4.5, skin, dy < 18 ? -0.6 : 0.6);
  ellipse(g, 37, 18, 6, 6.5, skin);
  ellipse(g, 39, 15.5, 1.5, 1.5, '#1b2a10');
  ellipse(g, 39, 20.5, 1.5, 1.5, '#1b2a10');
  ellipse(g, 19, 18, 17, 15.5, rim);
  ellipse(g, 19, 18, 14.5, 13, shellFill);
  g.strokeStyle = rim;
  g.lineWidth = 1.8;
  if (diver) {
    // Ringed shell: the ones that dive.
    for (const r of [9, 4]) {
      g.beginPath();
      g.arc(19, 18, r, 0, Math.PI * 2);
      g.stroke();
    }
  } else {
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = 19 + Math.cos(a) * 7;
      const py = 18 + Math.sin(a) * 6.5;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
      g.moveTo(px, py);
      g.lineTo(19 + Math.cos(a) * 13.5, 18 + Math.sin(a) * 12);
      g.moveTo(px, py);
    }
    g.stroke();
  }
  ellipse(g, 13, 11, 4, 2.5, 'rgba(255,255,255,0.4)', -0.5);
}

function turtles(g: Ctx, p: Platform, y: number, time: number, broad: number): void {
  const n = Math.max(2, Math.round(p.w / 40));
  const step = p.w / n;
  const leftward = p.speed < 0;
  const art = sprite(`turtle:${p.dives}`, 44, 36, c => paintTurtle(c, p.dives));
  for (let i = 0; i < n; i++) {
    const cx = p.x + step * i + step / 2;
    if (p.state === 'under') {
      g.strokeStyle = 'rgba(230,250,255,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx + Math.sin(time * 6 + i) * 3, y, 6 + ((time * 9 + i * 3) % 8), 0, Math.PI * 2);
      g.stroke();
      continue;
    }
    const warn = p.state === 'warn';
    const bob = warn ? Math.sin(time * 26 + i * 2) * 2.5 : Math.sin(time * 2 + i + p.id) * 1.2;
    g.save();
    g.translate(cx, y + bob);
    // Rounder shells on a tall view; where each turtle sits is unchanged.
    if (broad !== 1) g.scale(broad, 1);
    if (leftward) g.scale(-1, 1);
    if (warn) {
      const k = 0.82 + 0.1 * Math.sin(time * 18);
      g.scale(k, k);
      g.globalAlpha = 0.75;
    }
    if (art) g.drawImage(art, -22, -18, 44, 36);
    g.restore();
    if (warn) {
      ellipse(g, cx - 14, y + 12 - ((time * 30 + i * 7) % 16), 3, 3, 'rgba(235,252,255,0.85)');
      ellipse(g, cx + 14, y + 12 - ((time * 26 + i * 11) % 16), 2, 2, 'rgba(235,252,255,0.85)');
    }
  }
}

function lily(g: Ctx, p: Platform, y: number, time: number): void {
  const cx = p.x + p.w / 2;
  if (p.state === 'under') {
    g.strokeStyle = 'rgba(220,245,230,0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(cx, y, 20, 11, 0, 0, Math.PI * 2);
    g.stroke();
    return;
  }
  const art = sprite('lily', 68, 40, c => {
    for (const [fill, r] of [['#1f5a34', 0], ['#4da65a', 2.5]] as const) {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(34, 20);
      c.ellipse(34, 20, 33 - r, 19 - r, 0, 0.28, Math.PI * 2 - 0.28);
      c.closePath();
      c.fill();
    }
    for (let i = 0; i < 7; i++) {
      const a = 0.7 + i * 0.8;
      line(c, 34, 20, 34 + Math.cos(a) * 26, 20 + Math.sin(a) * 14, '#8fd08a', 1.3);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ellipse(c, 17 + Math.cos(a) * 4, 13 + Math.sin(a) * 3, 3.6, 2.6, '#ffd3e6', a);
    }
    ellipse(c, 17, 13, 2.4, 2, '#ffd35c');
  });
  const warn = p.state === 'warn';
  const wobble = warn ? Math.sin(time * 24) * 0.09 : Math.sin(time * 1.4 + p.id) * 0.03;
  g.save();
  g.translate(cx, y + (warn ? 3 : 0));
  g.rotate(wobble);
  if (warn) g.scale(0.88, 0.88);
  if (art) g.drawImage(art, -p.w / 2 - 2, -20, p.w + 4, 40);
  g.restore();
  if (warn) {
    g.strokeStyle = 'rgba(240,252,255,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(cx, y + 4, p.w / 2 + 5 + ((time * 20) % 5), 19, 0, 0.1, Math.PI - 0.1);
    g.stroke();
  }
}

function floe(g: Ctx, p: Platform, y: number, time: number): void {
  const art = sprite(`floe:${p.w}`, p.w, 40, c => {
    const w = p.w;
    poly(c, [[3, 14], [14, 5], [w * 0.55, 2], [w - 12, 7], [w - 2, 20], [w - 14, 34], [w * 0.45, 38], [10, 32]], '#8fc2de');
    poly(c, [[5, 13], [15, 5], [w * 0.55, 3], [w - 13, 8], [w - 4, 18], [w - 16, 28], [w * 0.45, 31], [11, 26]], '#eaf7ff');
    line(c, w * 0.3, 9, w * 0.42, 18, '#b5dbf0', 1.5);
    line(c, w * 0.42, 18, w * 0.55, 15, '#b5dbf0', 1.5);
    ellipse(c, w * 0.72, 12, 9, 3, '#ffffff');
  });
  blit(g, art, p.x, y + Math.sin(time * 1.8 + p.id * 2) * 1.2, p.w, 40);
}

function croc(g: Ctx, p: Platform, y: number, time: number): void {
  const w = p.w;
  const art = sprite('croc', w, 40, c => {
    const head = w - CROC_HEAD;
    // Tail, body and legs.
    poly(c, [[0, 20], [30, 10], [34, 30]], '#2f5c2c');
    for (const [lx, ly] of [[40, 6], [40, 34], [head - 16, 6], [head - 16, 34]]) ellipse(c, lx, ly, 9, 5, '#274c24');
    box(c, 22, 7, head - 14, 26, 13, '#2f5c2c');
    box(c, 26, 9, head - 22, 17, 8, '#4a8040');
    for (let x = 32; x < head; x += 12) {
      poly(c, [[x, 17], [x + 5, 11], [x + 10, 17]], '#8cb55a');
      poly(c, [[x, 25], [x + 5, 19], [x + 10, 25]], '#6d9a48');
    }
  });
  g.save();
  g.translate(p.x + w / 2, y + Math.sin(time * 1.6 + p.id) * 1.2);
  if (p.speed < 0) g.scale(-1, 1);
  if (art) g.drawImage(art, -w / 2, -20, w, 40);
  const hx = w / 2 - CROC_HEAD;
  const open = p.state === 'under';
  const warn = p.state === 'warn';
  if (open) {
    // Red mouth, teeth: unmistakably not a place to stand.
    poly(g, [[hx, -5], [hx + 42, -18], [hx + 42, 18], [hx, 5]], '#2f5c2c');
    poly(g, [[hx + 2, -3], [hx + 39, -14], [hx + 39, 14], [hx + 2, 3]], '#d8434a');
    for (let i = 8; i < 38; i += 8) {
      const edge = 3 + (i / 39) * 12;
      poly(g, [[hx + i - 3, -edge], [hx + i + 3, -edge - 1], [hx + i, -edge + 7]], '#fffbe8');
      poly(g, [[hx + i - 3, edge], [hx + i + 3, edge + 1], [hx + i, edge - 7]], '#fffbe8');
    }
  } else {
    box(g, hx - 4, -12, CROC_HEAD + 6, 24, 11, '#2f5c2c');
    box(g, hx, -9, CROC_HEAD - 2, 15, 7, '#4a8040');
    line(g, hx + 10, 1, hx + CROC_HEAD, 1, '#1d3a1b', 2);
    ellipse(g, hx + CROC_HEAD - 3, -4, 2, 2, '#1d3a1b');
    ellipse(g, hx + CROC_HEAD - 3, 5, 2, 2, '#1d3a1b');
  }
  const eye = warn && blink(Math.floor(time * 10) % 2, 1) ? '#ff5348' : '#ffe14a';
  for (const side of [-9, 9]) {
    ellipse(g, hx + 3, side, 6, 5.5, '#2f5c2c');
    ellipse(g, hx + 3, side, warn ? 4.5 : 3.4, warn ? 4.5 : 3.4, eye);
    box(g, hx + 2.3, side - 3, 1.6, 6, 0.8, '#1b1a10');
  }
  if (warn) {
    poly(g, [[hx + 20, -30], [hx + 29, -15], [hx + 11, -15]], '#ff5348');
    box(g, hx + 19, -26, 2.5, 6, 1, '#ffffff');
    box(g, hx + 19, -18.5, 2.5, 2.5, 1, '#ffffff');
  }
  g.restore();
}

export function drawPlatform(g: Ctx, p: Platform, y: number, time: number, broad = 1): void {
  if (p.kind !== 'turtle' && p.state !== 'under') {
    ellipse(g, p.x + p.w / 2 + 3, y + 9, p.w / 2 + 2, 12, 'rgba(5,25,45,0.28)');
  }
  if (p.kind === 'log') {
    const art = sprite(`log:${p.w}`, p.w, 38, c => paintLog(c, p.w, 38));
    blit(g, art, p.x, y + Math.sin(time * 1.7 + p.id) * 1.2, p.w, 38);
  } else if (p.kind === 'turtle') turtles(g, p, y, time, broad);
  else if (p.kind === 'lily') lily(g, p, y, time);
  else if (p.kind === 'floe') floe(g, p, y, time);
  else croc(g, p, y, time);
}
