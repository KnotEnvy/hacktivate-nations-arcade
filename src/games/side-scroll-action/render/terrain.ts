// Solid ground, platforms, props and hazards, drawn in world coordinates.

import { blink, idleTime } from '@/games/shared/fx/comfort';
import { VIEW_H, VIEW_W } from '../core/constants';
import type { Ledge, Mover, Prop, Solid, StageDef } from '../content/stageTypes';
import { hazardState } from '../sim/hazards';
import { CRUMBLE_HOLD, moverPos } from '../sim/physics';
import type { World } from '../sim/types';
import { light } from './cache';
import { BONE, DANGER, EMBER, INK, SODIUM, type StagePalette } from './palette';

type Ctx = CanvasRenderingContext2D;

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, color: string) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

const circle = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const segment = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, color: string) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

const rivets = (ctx: Ctx, x0: number, x1: number, y: number, step: number, color: string) => {
  ctx.fillStyle = color;
  for (let x = x0; x < x1; x += step) ctx.fillRect(x, y, 3, 3);
};

/** Stable scatter from a position, so rubble does not crawl. */
const hash = (x: number): number => (Math.imul(x | 0, 2654435761) >>> 16) & 1023;

/** The lit top edge every standable surface gets, so footing is unmistakable. */
function lip(ctx: Ctx, x: number, y: number, w: number, p: StagePalette): void {
  rect(ctx, x, y - 1, w, 3, p.edge);
  rect(ctx, x, y + 2, w, 2, INK);
}

function wheels(ctx: Ctx, x: number, w: number, y: number, p: StagePalette, spin: number): void {
  for (const at of [34, 74, w - 74, w - 34]) {
    circle(ctx, x + at, y, 19, INK);
    ctx.strokeStyle = p.detail;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + at, y, 13, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI) / 3;
      segment(ctx, x + at - Math.cos(a) * 12, y - Math.sin(a) * 12, x + at + Math.cos(a) * 12, y + Math.sin(a) * 12, 2, p.detail);
    }
  }
}

/** What holds a high deck up: piers, bracing, a steam main and furnace slits. */
function understructure(ctx: Ctx, s: Solid, x0: number, x1: number, p: StagePalette, time: number): void {
  const top = s.y + 172;
  const bottom = s.y + s.h;
  const main = top + 16;
  rect(ctx, x0, main, x1 - x0, 14, p.detail);
  rect(ctx, x0, main, x1 - x0, 2, p.mid);
  for (let x = Math.floor(x0 / 170) * 170; x < x1; x += 170) {
    if (x < s.x + 8 || x + 34 > s.x + s.w) continue;
    rect(ctx, x, top, 24, bottom - top, p.detail);
    rect(ctx, x, top, 3, bottom - top, p.mid);
    rect(ctx, x - 4, main - 3, 32, 20, p.mid);
    if (x + 170 > s.x + s.w) continue;
    for (let y = top + 44; y < bottom - 40; y += 96) {
      segment(ctx, x + 24, y, x + 170, y + 80, 5, p.detail);
      segment(ctx, x + 170, y, x + 24, y + 80, 5, p.detail);
    }
    if (hash(x) % 2) continue;
    const glow = 0.5 + Math.sin(time * 3 + x) * 0.18;
    rect(ctx, x + 66, top + 58, 62, 30, INK);
    ctx.globalAlpha = glow;
    for (let i = 0; i < 4; i++) rect(ctx, x + 72 + i * 14, top + 63, 7, 20, SODIUM);
    ctx.globalAlpha = 1;
    light(ctx, x + 97, top + 73, 56, SODIUM, glow * 0.4);
  }
}

function solid(ctx: Ctx, s: Solid, stage: StageDef, p: StagePalette, time: number, camX: number): void {
  const x0 = Math.max(s.x, camX - 60);
  const x1 = Math.min(s.x + s.w, camX + VIEW_W + 60);
  const onTrain = stage.id === 'train';
  switch (s.style) {
    case 'ground': {
      rect(ctx, x0, s.y, x1 - x0, s.h + 40, p.body);
      // Sleepers and rails along the deck.
      for (let x = Math.floor(x0 / 34) * 34; x < x1; x += 34) {
        if (x >= s.x && x + 22 <= s.x + s.w) rect(ctx, x, s.y + 9, 22, 8, p.detail);
      }
      rect(ctx, x0, s.y + 6, x1 - x0, 2, p.mid);
      // Ballast, a buried main and footing timbers under the track.
      for (let x = Math.floor(x0 / 13) * 13; x < x1; x += 13) {
        if (x < s.x || x + 8 > s.x + s.w) continue;
        const h = hash(x);
        rect(ctx, x + (h % 6), s.y + 19 + (h % 5), 5, 3, p.detail);
        if (h % 3 === 0) rect(ctx, x + (h % 9), s.y + 36 + (h % 47), 7, 4, p.detail);
      }
      rect(ctx, x0, s.y + 27, x1 - x0, 2, p.near);
      rect(ctx, x0, s.y + 66, x1 - x0, 9, p.detail);
      rect(ctx, x0, s.y + 66, x1 - x0, 2, p.near);
      for (let x = Math.floor(x0 / 76) * 76; x < x1; x += 76) {
        if (x >= s.x && x + 8 <= s.x + s.w) rect(ctx, x, s.y + 63, 8, 15, p.near);
      }
      lip(ctx, x0, s.y, x1 - x0, p);
      break;
    }
    case 'boxcar':
    case 'tanker':
    case 'hopper':
    case 'flatbed': {
      const bottom = s.y + s.h;
      const floor = onTrain ? 540 : bottom;
      if (s.style === 'tanker') {
        ctx.fillStyle = p.body;
        ctx.beginPath();
        ctx.moveTo(s.x + 6, s.y);
        ctx.lineTo(s.x + s.w - 6, s.y);
        ctx.quadraticCurveTo(s.x + s.w + 14, s.y + (floor - s.y) / 2, s.x + s.w - 6, floor - 6);
        ctx.lineTo(s.x + 6, floor - 6);
        ctx.quadraticCurveTo(s.x - 14, s.y + (floor - s.y) / 2, s.x + 6, s.y);
        ctx.fill();
        for (let x = s.x + 60; x < s.x + s.w - 30; x += 90) rect(ctx, x, s.y + 3, 7, floor - s.y - 10, p.detail);
      } else if (s.style === 'hopper') {
        ctx.fillStyle = p.body;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.w, s.y);
        ctx.lineTo(s.x + s.w, s.y + 34);
        ctx.lineTo(s.x + s.w - 46, floor);
        ctx.lineTo(s.x + 46, floor);
        ctx.lineTo(s.x, s.y + 34);
        ctx.fill();
        for (let x = s.x + 50; x < s.x + s.w - 30; x += 56) segment(ctx, x, s.y + 6, x - 10, floor - 6, 4, p.detail);
      } else {
        rect(ctx, s.x, s.y, s.w, floor - s.y, p.body);
        for (let x = s.x + 14; x < s.x + s.w - 14; x += 26) rect(ctx, x, s.y + 10, 3, floor - s.y - 20, p.detail);
        if (s.style === 'boxcar') {
          // Sliding door with a diagonal brace.
          const dx = s.x + s.w / 2 - 34;
          rect(ctx, dx, s.y + 12, 68, floor - s.y - 20, INK);
          segment(ctx, dx + 4, floor - 12, dx + 64, s.y + 18, 4, p.detail);
          rect(ctx, dx - 6, s.y + 9, 80, 3, p.mid);
        }
      }
      rect(ctx, s.x + 4, floor - 8, s.w - 8, 8, INK);
      rivets(ctx, s.x + 8, s.x + s.w - 8, s.y + 6, 22, p.mid);
      if (onTrain) {
        wheels(ctx, s.x, s.w, 556, p, time * 14);
        segment(ctx, s.x - 20, 524, s.x + 8, 524, 5, INK);
        segment(ctx, s.x + s.w - 8, 524, s.x + s.w + 20, 524, 5, INK);
      } else if (bottom >= 500) {
        wheels(ctx, s.x, s.w, bottom - 2, p, 0);
      }
      lip(ctx, s.x, s.y, s.w, p);
      break;
    }
    case 'crate': {
      rect(ctx, s.x, s.y, s.w, s.h, p.body);
      ctx.strokeStyle = p.near;
      ctx.lineWidth = 4;
      ctx.strokeRect(s.x + 5, s.y + 6, s.w - 10, s.h - 11);
      segment(ctx, s.x + 7, s.y + s.h - 7, s.x + s.w - 7, s.y + 8, 4, p.near);
      lip(ctx, s.x, s.y, s.w, p);
      break;
    }
    case 'iron':
    case 'brick':
    case 'container':
    case 'girder':
    case 'conveyor': {
      rect(ctx, x0, s.y, x1 - x0, s.h, p.body);
      if (s.style === 'brick') {
        for (let row = 0; row < Math.min(7, s.h / 22); row++) {
          const y = s.y + 14 + row * 22;
          for (let x = Math.floor(x0 / 46) * 46 + (row % 2) * 23; x < x1; x += 46) {
            if (x >= s.x && x + 36 <= s.x + s.w) rect(ctx, x, y, 36, 3, p.detail);
          }
        }
      } else if (s.style === 'girder') {
        for (let x = s.x + 4; x < s.x + s.w - 24; x += 28) {
          segment(ctx, x, s.y + 6, x + 24, s.y + Math.min(s.h, 40) - 4, 3, p.detail);
          segment(ctx, x + 24, s.y + 6, x, s.y + Math.min(s.h, 40) - 4, 3, p.detail);
        }
        rect(ctx, s.x, s.y + Math.min(s.h, 40) - 4, s.w, 4, p.near);
      } else if (s.style === 'conveyor') {
        const dir = Math.sign(s.belt ?? 1);
        rect(ctx, s.x, s.y + 3, s.w, 16, INK);
        const shift = ((time * (s.belt ?? 0)) % 28 + 28) % 28;
        for (let x = s.x + shift; x < s.x + s.w - 12; x += 28) {
          ctx.strokeStyle = SODIUM;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x, s.y + 6);
          ctx.lineTo(x + 7 * dir, s.y + 11);
          ctx.lineTo(x, s.y + 16);
          ctx.stroke();
        }
        for (let x = s.x + 14; x < s.x + s.w; x += 44) circle(ctx, x, s.y + 28, 9, p.detail);
      } else {
        rivets(ctx, Math.floor(x0 / 30) * 30, x1, s.y + 9, 30, p.mid);
        for (let x = Math.floor(x0 / 110) * 110; x < x1; x += 110) {
          if (x > s.x && x < s.x + s.w) rect(ctx, x, s.y + 4, 3, Math.min(s.h, 130), p.detail);
        }
      }
      if (s.h > 280) understructure(ctx, s, x0, x1, p, time);
      lip(ctx, x0, s.y, x1 - x0, p);
      break;
    }
  }
}

function ledge(ctx: Ctx, x: number, y: number, w: number, style: Ledge['style'], p: StagePalette, worldTop: number): void {
  switch (style) {
    case 'catwalk':
      rect(ctx, x, y, w, 9, INK);
      for (let at = x + 6; at < x + w - 4; at += 18) segment(ctx, at, y + 9, at + 8, y + 22, 2, p.body);
      segment(ctx, x, y + 22, x + w, y + 22, 2, p.body);
      segment(ctx, x + 4, y, x + 4, worldTop, 1.5, p.near);
      segment(ctx, x + w - 4, y, x + w - 4, worldTop, 1.5, p.near);
      break;
    case 'girder':
      rect(ctx, x, y, w, 16, INK);
      for (let at = x + 8; at < x + w - 10; at += 22) circle(ctx, at + 4, y + 9, 4, p.detail);
      break;
    case 'plank':
      rect(ctx, x, y, w, 8, INK);
      segment(ctx, x + 10, y + 8, x + 24, y + 40, 4, INK);
      segment(ctx, x + w - 10, y + 8, x + w - 24, y + 40, 4, INK);
      break;
    case 'chain':
      rect(ctx, x, y, w, 12, INK);
      for (const at of [x + 7, x + w - 7]) {
        for (let cy = y - 8; cy > y - 210; cy -= 12) {
          ctx.strokeStyle = p.body;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(at, cy, 3, 6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    case 'cargo':
      rect(ctx, x, y, w, 34, p.body);
      for (let at = x + 8; at < x + w - 6; at += 16) rect(ctx, at, y + 5, 5, 24, p.detail);
      segment(ctx, x + 8, y, x + w / 2, y - 90, 2, INK);
      segment(ctx, x + w - 8, y, x + w / 2, y - 90, 2, INK);
      segment(ctx, x + w / 2, y - 90, x + w / 2, worldTop, 2, INK);
      break;
    case 'hook':
      rect(ctx, x, y, w, 13, INK);
      segment(ctx, x + w / 2, y - 4, x + w / 2, worldTop, 3, INK);
      segment(ctx, x + 10, y, x + w / 2, y - 46, 2.5, INK);
      segment(ctx, x + w - 10, y, x + w / 2, y - 46, 2.5, INK);
      circle(ctx, x + w / 2, y - 46, 6, INK);
      rect(ctx, x + 6, y + 13, w - 12, 4, p.detail);
      break;
  }
  lip(ctx, x, y, w, p);
}

function prop(ctx: Ctx, q: Prop, p: StagePalette, time: number): void {
  const { x, y, size } = q;
  switch (q.kind) {
    case 'lamp': {
      segment(ctx, x, y, x, y - size, 5, INK);
      segment(ctx, x, y - size, x + 30, y - size - 6, 4, INK);
      rect(ctx, x + 22, y - size - 10, 22, 8, INK);
      const flicker = 0.85 + Math.sin(time * 11 + x) * 0.04;
      light(ctx, x + 33, y - size + 6, 64, SODIUM, 0.45 * flicker);
      rect(ctx, x + 25, y - size - 2, 16, 4, BONE);
      break;
    }
    case 'signalpost': {
      segment(ctx, x, y, x, y - size, 6, INK);
      rect(ctx, x - 9, y - size - 34, 18, 36, INK);
      const green = Math.floor(time / 2 + x) % 3 === 0;
      circle(ctx, x, y - size - 23, 5, green ? '#4fe0a0' : p.detail);
      circle(ctx, x, y - size - 9, 5, green ? p.detail : DANGER);
      light(ctx, x, y - size - (green ? 23 : 9), 18, green ? '#4fe0a0' : DANGER, 0.6);
      break;
    }
    case 'barrel': {
      rect(ctx, x - size / 3, y - size, (size * 2) / 3, size, INK);
      rect(ctx, x - size / 3, y - size * 0.75, (size * 2) / 3, 3, p.mid);
      rect(ctx, x - size / 3, y - size * 0.3, (size * 2) / 3, 3, p.mid);
      break;
    }
    case 'chimney': {
      rect(ctx, x - 26, y - size, 52, size, p.near);
      rect(ctx, x - 33, y - size - 12, 66, 14, p.near);
      for (let i = 1; i < 6; i++) rect(ctx, x - 26, y - (size * i) / 6, 52, 4, p.body);
      break;
    }
    case 'pipe': {
      segment(ctx, x, y, x, y - size, 16, p.near);
      segment(ctx, x, y - size, x + 90, y - size, 16, p.near);
      for (let i = 0; i < 3; i++) rect(ctx, x - 11, y - (size * (i + 1)) / 4, 22, 6, p.body);
      break;
    }
    case 'crane': {
      segment(ctx, x, y, x, y - size, 14, p.near);
      segment(ctx, x - 40, y - size, x + 700, y - size, 10, p.near);
      for (let at = x - 40; at < x + 680; at += 46) segment(ctx, at, y - size + 5, at + 23, y - size + 26, 3, p.near);
      segment(ctx, x - 40, y - size + 26, x + 700, y - size + 26, 4, p.near);
      segment(ctx, x + 700, y, x + 700, y - size, 14, p.near);
      break;
    }
    case 'banner': {
      segment(ctx, x, y, x, y - size - 30, 3, INK);
      const sway = Math.sin(time * 4 + x) * 8;
      ctx.fillStyle = DANGER;
      ctx.beginPath();
      ctx.moveTo(x, y - size - 30);
      ctx.lineTo(x + 46 + sway, y - size - 22);
      ctx.lineTo(x + 34 + sway * 0.6, y - size - 12);
      ctx.lineTo(x + 48 + sway, y - size - 2);
      ctx.lineTo(x, y - size);
      ctx.fill();
      break;
    }
    case 'cable': {
      segment(ctx, x, y, x, y - size, 4, p.near);
      segment(ctx, x - 200, y - size + 80, x + 200, y - size - 40, 3, p.near);
      circle(ctx, x, y - size + 22, 14, p.near);
      break;
    }
  }
}

function hazards(ctx: Ctx, stage: StageDef, world: World, p: StagePalette): void {
  const t = idleTime(world.time);
  for (const h of stage.hazards) {
    const state = hazardState(h, world);
    switch (h.kind) {
      case 'slag':
      case 'rising': {
        const y = h.kind === 'rising' ? state.y : h.y;
        if (h.kind === 'rising' && world.timers[h.key] === undefined) break;
        ctx.fillStyle = '#c7380a';
        ctx.beginPath();
        ctx.moveTo(h.x, y + 700);
        for (let x = 0; x <= h.w; x += 20) {
          ctx.lineTo(h.x + x, y + 9 + Math.sin(t * 3 + x * 0.06) * 3 + Math.sin(t * 5.3 + x * 0.11) * 2);
        }
        ctx.lineTo(h.x + h.w, y + 700);
        ctx.fill();
        rect(ctx, h.x, y + 20, h.w, 700, '#8f2408');
        for (let x = 10; x < h.w - 20; x += 38) {
          const bob = (t * 26 + x * 3) % 40;
          rect(ctx, h.x + x, y + 14 + Math.sin(t * 2 + x) * 3, 18, 3, '#ffd27a');
          if (bob < 16) circle(ctx, h.x + x + 9, y + 10 - bob * 0.7, 3 - bob / 8, '#ffb54a');
        }
        for (let x = 30; x < h.w; x += 110) light(ctx, h.x + x, y + 8, 80, EMBER, 0.4);
        break;
      }
      case 'jet': {
        rect(ctx, h.x + 3, h.y + h.h - 6, h.w - 6, 8, INK);
        rect(ctx, h.x + 8, h.y + h.h - 9, h.w - 16, 4, state.warning > 0.2 ? DANGER : p.mid);
        if (state.rect) {
          for (let i = 0; i < 9; i++) {
            const k = (i / 9 + t * 2.6) % 1;
            const wob = Math.sin(i * 2.7 + t * 9) * 5 * k;
            ctx.globalAlpha = 0.85 * (1 - k * 0.6);
            circle(ctx, h.x + h.w / 2 + wob, h.y + h.h - k * h.h, 5 + k * 11, BONE);
          }
          ctx.globalAlpha = 1;
        } else if (state.warning > 0) {
          ctx.globalAlpha = state.warning;
          for (let i = 0; i < 3; i++) {
            circle(ctx, h.x + h.w / 2 + Math.sin(t * 20 + i) * 4, h.y + h.h - 12 - i * 9, 4, BONE);
          }
          ctx.globalAlpha = 1;
        }
        break;
      }
      case 'piston': {
        // A drop hammer: its shadow and stripes warn before it falls.
        const rest = h.y - 150;
        const drop = state.rect ? h.h : 0;
        const head = state.rect ? h.y : rest + state.warning * 16 + Math.sin(t * 60) * state.warning * 2;
        segment(ctx, h.x + h.w / 2, h.y - 420, h.x + h.w / 2, head + 10, 12, INK);
        const hh = state.rect ? drop : 54;
        rect(ctx, h.x, head, h.w, hh, INK);
        rect(ctx, h.x + 4, head + hh - 12, h.w - 8, 8, p.detail);
        for (let x = h.x + 8; x < h.x + h.w - 10; x += 18) segment(ctx, x, head + hh - 4, x + 9, head + hh - 12, 4, SODIUM);
        rect(ctx, h.x + 6, head + 6, h.w - 12, 3, p.mid);
        if (state.warning > 0) {
          ctx.globalAlpha = 0.25 + state.warning * 0.5;
          rect(ctx, h.x, h.y + h.h - 6, h.w, 6, DANGER);
          ctx.strokeStyle = DANGER;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.strokeRect(h.x, h.y, h.w, h.h);
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }
        break;
      }
      case 'signal': {
        if (state.rect) {
          const x = state.rect.x;
          segment(ctx, x + 12, h.y - 190, x + 12, h.y + h.h, 9, INK);
          rect(ctx, x, h.y, h.w, h.h, INK);
          for (let i = 0; i < 3; i++) segment(ctx, x + 2, h.y + 8 + i * 13, x + h.w - 2, h.y + 16 + i * 13, 4, SODIUM);
          ctx.strokeStyle = DANGER;
          ctx.lineWidth = 2;
          ctx.strokeRect(x, h.y, h.w, h.h);
          light(ctx, x + 12, h.y - 6, 24, DANGER, 0.9);
          circle(ctx, x + 12, h.y - 6, 5, BONE);
        } else if (state.warning > 0) {
          // A flashing marker at the edge of the screen it will come from.
          const x = Math.min(state.x, world.cam.x + VIEW_W - 34);
          if (blink(Math.floor(t * 8) % 2, 0) === 0) {
            ctx.fillStyle = DANGER;
            ctx.beginPath();
            ctx.moveTo(x - 16, h.y + 22);
            ctx.lineTo(x + 14, h.y + 2);
            ctx.lineTo(x + 14, h.y + 42);
            ctx.fill();
            rect(ctx, x + 4, h.y + 12, 4, 13, BONE);
            rect(ctx, x + 4, h.y + 29, 4, 4, BONE);
          }
        }
        break;
      }
    }
  }
}

/** Gaps in the decking read as a drop: black to the bottom, striped lips. */
function pits(ctx: Ctx, stage: StageDef, p: StagePalette, seen: (x: number, w: number) => boolean): void {
  const decks = stage.solids.filter(s => s.style === 'ground').sort((a, b) => a.x - b.x);
  for (let i = 1; i < decks.length; i++) {
    const x = decks[i - 1].x + decks[i - 1].w;
    const w = decks[i].x - x;
    const y = decks[i].y;
    if (w <= 0 || !seen(x, w)) continue;
    rect(ctx, x, y + 6, w, stage.height - y, '#070304');
    for (let d = 0; d < 3; d++) rect(ctx, x, y + 6 + d * 7, w, 7 - d * 2, p.near);
    for (const [edge, dir] of [[x, -1], [x + w, 1]]) {
      for (let n = 0; n < 4; n++) rect(ctx, edge + (dir < 0 ? -(n + 1) * 8 : n * 8), y + 3, 4, 5, n % 2 ? INK : DANGER);
    }
  }
}

export function drawTerrain(
  ctx: Ctx,
  stage: StageDef,
  world: World,
  p: StagePalette,
  calm: boolean,
  /** Extra height shown above the view, on a tall screen. */
  above = 0
): void {
  const camX = world.cam.x;
  const camY = world.cam.y;
  const seen = (x: number, w: number, pad = 80) => x + w > camX - pad && x < camX + VIEW_W + pad;
  const t = calm ? 0 : world.time;

  for (const q of stage.props) {
    if (seen(q.x - 240, q.kind === 'crane' ? 1000 : 480)) prop(ctx, q, p, t);
  }
  if (stage.id === 'train') {
    rect(ctx, camX - 20, 572, VIEW_W + 40, 6, p.body);
    rect(ctx, camX - 20, 578, VIEW_W + 40, VIEW_H, INK);
    const shift = (t * 620) % 46;
    for (let x = camX - 46 - shift; x < camX + VIEW_W + 46; x += 46) rect(ctx, x, 580, 24, 9, p.detail);
  }
  if (stage.id === 'yard') pits(ctx, stage, p, seen);

  for (const s of stage.solids) if (seen(s.x, s.w)) solid(ctx, s, stage, p, t, camX);
  for (const l of stage.ledges) {
    if (!seen(l.x, l.w)) continue;
    const crumble = l.crumbles ? world.crumbles.find(c => c.id === l.id) : undefined;
    if (crumble && crumble.t >= CRUMBLE_HOLD) continue;
    const shake = crumble && !calm ? Math.sin(world.time * 70) * 2.5 : 0;
    ledge(ctx, l.x + shake, l.y, l.w, l.style, p, camY - above - 40);
    if (l.crumbles) {
      // Cracks tell a weak girder from a sound one before you stand on it.
      segment(ctx, l.x + l.w * 0.3 + shake, l.y + 2, l.x + l.w * 0.42 + shake, l.y + 15, 2, p.edge);
      segment(ctx, l.x + l.w * 0.66 + shake, l.y + 2, l.x + l.w * 0.56 + shake, l.y + 15, 2, p.edge);
    }
  }
  for (const m of stage.movers as Mover[]) {
    const at = moverPos(m, world.time);
    if (seen(at.x, m.w)) ledge(ctx, at.x, at.y, m.w, m.style, p, camY - above - 40);
  }
  hazards(ctx, stage, world, p);

  // Gusts: streaks blowing the way the wind pushes.
  for (const w of stage.winds) {
    if (!seen(w.x0, w.x1 - w.x0)) continue;
    const phase = (world.time + w.phase) % w.period;
    const blowing = phase < w.on;
    const soon = !blowing && w.period - phase < 0.7;
    if (!blowing && !soon) continue;
    ctx.globalAlpha = blowing ? 0.55 : 0.25;
    const dir = Math.sign(w.push);
    const span = w.x1 - w.x0;
    for (let i = 0; i < 14; i++) {
      const k = ((i * 0.37 + world.time * 0.9 * dir) % 1 + 1) % 1;
      const x = w.x0 + k * span;
      const y = camY + 90 + ((i * 97) % 420);
      segment(ctx, x, y, x - dir * (34 + (i % 4) * 12), y, 1.6, BONE);
    }
    ctx.globalAlpha = 1;
  }

  // Checkpoint lamps turn green once passed.
  stage.checkpoints.forEach((cp, i) => {
    if (i === 0 || !seen(cp.x, 20)) return;
    const lit = world.checkpoint >= i;
    segment(ctx, cp.x, cp.y, cp.x, cp.y - 66, 4, INK);
    rect(ctx, cp.x - 9, cp.y - 86, 18, 22, INK);
    rect(ctx, cp.x - 5, cp.y - 82, 10, 14, lit ? '#5ef2b0' : p.mid);
    if (lit) light(ctx, cp.x, cp.y - 75, 34, '#5ef2b0', 0.7);
    ctx.fillStyle = lit ? '#5ef2b0' : p.edge;
    ctx.beginPath();
    ctx.moveTo(cp.x, cp.y - 96);
    ctx.lineTo(cp.x + 7, cp.y - 88);
    ctx.lineTo(cp.x - 7, cp.y - 88);
    ctx.fill();
  });
}
