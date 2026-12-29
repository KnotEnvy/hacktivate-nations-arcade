// A region as a painted scroll: lanterns along a brush road. Lit ones are won.

import { sansFont } from '@/games/shared/hud/canvasUi';
import { ENEMIES } from '../content/enemies';
import { PUZZLE_BY_ID } from '../content/puzzles';
import { REGIONS, type MapNode } from '../content/regions';
import { nodeStatus, regionOpen } from '../progress/campaign';
import { paperLantern } from '../render/heroes';
import { brush, circle, darkness, glow, INK, paintSoon, poly, tag, text, type Ctx, type Light, still, type Point } from '../render/paint';
import { mapBackdrop } from '../render/scenery';
import { Screen, type Button, type Host } from './common';
import { TownScreen } from './town';
import { mapOrIntro, openNode } from './open';
import { fightJobs } from './warm';

const FAMILY = { wards: 'Wards', lanterns: 'Lanterns', ink: 'Ink' } as const;

export function nodeTitle(node: MapNode): string {
  if (node.kind === 'puzzle') {
    const p = PUZZLE_BY_ID.get(node.puzzle!)!;
    return `${FAMILY[p.family]}: ${p.title}`;
  }
  if (node.kind === 'story') return 'Someone waits';
  if (node.kind === 'treasure') return 'A lost bundle';
  if (node.kind === 'boss') return ENEMIES[node.foes![0]].name;
  return [...new Set(node.foes!.map(f => ENEMIES[f].name))].join(', ');
}

/** A small painted sign of what waits at a node. */
function emblem(ctx: Ctx, node: MapNode, x: number, y: number, ink: string): void {
  switch (node.kind) {
    case 'battle':
    case 'elite':
      brush(ctx, [[x - 8, y - 8], [x + 8, y + 8]], 4, ink, 2, 0.3);
      brush(ctx, [[x + 8, y - 8], [x - 8, y + 8]], 4, ink, 3, 0.3);
      if (node.kind === 'elite') brush(ctx, [[x, y - 11], [x, y + 11]], 3.4, ink, 4, 0);
      break;
    case 'boss':
      poly(ctx, [[x - 11, y + 8], [x - 12, y - 9], [x - 5, y - 2], [x, y - 12], [x + 5, y - 2], [x + 12, y - 9], [x + 11, y + 8]], ink);
      break;
    case 'puzzle':
      brush(ctx, [[x, y - 10], [x + 10, y], [x, y + 10], [x - 10, y], [x, y - 10]], 3.4, ink, 5, 0);
      circle(ctx, x, y, 3, ink);
      break;
    case 'story':
      for (const k of [-6, 0, 6]) circle(ctx, x + k, y, 2.6, ink);
      break;
    case 'treasure':
      poly(ctx, [[x - 10, y - 3], [x + 10, y - 3], [x + 8, y + 9], [x - 8, y + 9]], ink);
      brush(ctx, [[x - 10, y - 4], [x, y - 11], [x + 10, y - 4]], 3, ink, 6, 0);
      break;
  }
}

const curve = (a: Point, b: Point, bow: number): Point[] => {
  const mx = (a[0] + b[0]) / 2 - ((b[1] - a[1]) * bow) / 100;
  const my = (a[1] + b[1]) / 2 + ((b[0] - a[0]) * bow) / 100;
  return Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * mx + t * t * b[0],
      u * u * a[1] + 2 * u * t * my + t * t * b[1],
    ] as Point;
  });
};

export class MapScreen extends Screen {
  private index: number;
  private note: string | null = null;

  constructor(host: Host, region?: number) {
    super(host);
    this.index = region ?? host.save.region;
    if (!regionOpen(host.save, this.index)) this.index = 0;
    host.save.region = this.index;
    host.save.place = 'map';
    host.persist();
    const next = REGIONS[this.index].nodes.find(n => nodeStatus(host.save, n) === 'open');
    if (next) this.focus(next.id);
    const ahead = REGIONS[this.index].nodes.filter(n => nodeStatus(host.save, n) === 'open');
    paintSoon(fightJobs(this.index, host.save.party, ahead.flatMap(n => n.foes ?? [])));
  }

  private turn(by: number): void {
    this.host.sounds.play('brush', 0.6);
    this.host.go(mapOrIntro(this.host, this.index + by));
    this.host.persist();
  }

  buttons(): Button[] {
    const { save } = this.host;
    const list: Button[] = REGIONS[this.index].nodes.map(node => ({
      id: node.id,
      x: node.x - 24,
      y: node.y - 26,
      w: 48,
      h: 52,
      bare: true,
      disabled: nodeStatus(save, node) === 'locked',
      run: () => openNode(this.host, node, this.index),
    }));
    list.push({ id: 'town', x: 18, y: 548, w: 140, h: 44, label: 'Town', run: () => this.host.go(new TownScreen(this.host)) });
    if (this.index > 0) {
      list.push({ id: 'prev', x: 482, y: 548, w: 146, h: 44, label: 'Lower road', run: () => this.turn(-1) });
    }
    if (this.index < 4 && regionOpen(save, this.index + 1)) {
      list.push({ id: 'next', x: 640, y: 548, w: 146, h: 44, label: 'Higher road', tone: 'light', run: () => this.turn(1) });
    }
    return list;
  }

  update(dt: number): void {
    this.age += dt;
    if (this.host.input.back()) {
      this.host.go(new TownScreen(this.host));
      return;
    }
    this.handleButtons();
  }

  draw(ctx: Ctx): void {
    const { save, clock } = this.host;
    const region = REGIONS[this.index];
    const marks = region.nodes.map(n => nodeStatus(save, n)[0]).join('');
    const boss = region.nodes[9];
    const lit = save.cleared.includes(boss.id);
    still(ctx, `map:${this.index}:${marks}`, g => {
      g.drawImage(mapBackdrop(this.index), 0, 0, 800, 600);
      const lights: Light[] = [{ x: 400, y: 30, r: 300 }];
      for (const node of region.nodes) {
        const status = nodeStatus(save, node);
        if (status === 'cleared') lights.push({ x: node.x, y: node.y, r: 150 });
        if (status === 'open') lights.push({ x: node.x, y: node.y, r: 130 });
      }
      darkness(g, 0, 0, 800, 600, 0.45, lights);

      for (const node of region.nodes) {
        if (!node.from) continue;
        const from = region.nodes.find(n => n.id === node.from)!;
        const walked = save.cleared.includes(node.id);
        brush(
          g,
          curve([from.x, from.y], [node.x, node.y], node.side ? -14 : 12),
          walked ? 7 : node.side ? 3.5 : 5,
          walked ? 'rgba(255,200,130,0.8)' : 'rgba(239,230,210,0.3)',
          node.x + node.y,
          0.9
        );
      }

      tag(g, 18, 14, 380, 70, 'dark');
      text(g, `${this.index + 1}. ${region.name}`, 34, 44, { size: 25 });
      text(g, region.law, 34, 73, { size: 20, weight: 500, color: INK.paperDim });
      tag(g, 614, 14, 172, 40, lit ? 'lit' : 'dark');
      text(g, lit ? 'Beacon lit' : 'Beacon dark', 700, 42, { size: 21, align: 'center', color: lit ? INK.lampHot : INK.paperDim });
    });

    let hover: MapNode | null = null;
    for (const node of region.nodes) {
      const status = nodeStatus(save, node);
      const button = this.buttons().find(b => b.id === node.id)!;
      const hot = this.isHot(button);
      const r = node.kind === 'boss' ? 24 : node.side ? 15 : 18;
      const open = status === 'open';
      if (status === 'cleared') {
        glow(ctx, node.x, node.y, r * 2.8, INK.lamp, 0.65);
        paperLantern(ctx, node.x, node.y, r);
        emblem(ctx, node, node.x, node.y, 'rgba(96,42,10,0.85)');
        if (save.helped.includes(node.id)) {
          ctx.strokeStyle = INK.coin;
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(node.x, node.y, r * 1.55, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else {
        const sway = open ? Math.sin(clock * 2.2 + node.x) * 1.5 : 0;
        if (open) glow(ctx, node.x, node.y, r * 3.2, INK.lamp, 0.55 + Math.sin(clock * 3.4) * 0.2);
        paperLantern(ctx, node.x + sway, node.y, r, false);
        if (open) glow(ctx, node.x + sway, node.y, r * 1.3, INK.lamp, 0.5);
        emblem(ctx, node, node.x + sway, node.y, open ? '#fff1d6' : 'rgba(239,230,210,0.5)');
      }
      if (hot) {
        hover = node;
        glow(ctx, node.x, node.y, r * 2.4, INK.lampHot, 0.55);
      }
    }

    this.note = hover ? `${nodeTitle(hover)}${save.helped.includes(hover.id) ? ' · treasure waits' : ''}` : null;
    if (hover) {
      ctx.font = sansFont(21, 700);
      const w = Math.min(760, ctx.measureText(this.note!).width + 32);
      const x = Math.max(12, Math.min(788 - w, hover.x - w / 2));
      const y = hover.y > 480 ? hover.y - 72 : hover.y + 34;
      tag(ctx, x, y, w, 36, 'light');
      text(ctx, this.note!, x + w / 2, y + 26, { size: 21, weight: 700, align: 'center', color: INK.black, shadow: false });
    }
    this.drawButtons(ctx);
  }
}
