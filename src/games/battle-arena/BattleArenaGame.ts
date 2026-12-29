import { BaseGame } from '@/games/shared/BaseGame';
import type { GameManifest } from '@/lib/types';
import { KITS } from './content/fighters';
import { Controls } from './input/controls';
import { newMind } from './sim/ai';
import { startupOf, reachScale } from './sim/fighter';
import { emptyIntent } from './sim/types';
import { addFighter, createWorld, player, stepWorld } from './sim/world';

export class BattleArenaGame extends BaseGame {
  manifest: GameManifest = {
    id: 'battle-arena',
    title: 'Battle Arena',
    thumbnail: '/games/battle-arena/battle-arena-thumb.svg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 260,
    tier: 4,
    description: 'Last fighter standing in the sun-bleached colosseum.',
  };

  private controls = new Controls();
  private world = createWorld({ arena: 'ring', difficulty: 'gladiator', seed: 1 });

  protected onInit(): void {
    this.renderBaseHud = false;
    const me = addFighter(this.world, {
      kind: 'vela',
      name: 'You',
      x: -120,
      y: 0,
      isPlayer: true,
    });
    const foe = addFighter(this.world, {
      kind: 'vela',
      name: 'Rival',
      x: 120,
      y: 0,
    });
    foe.ai = newMind('duelist', 1);
    foe.windup = 1.25;
    void me;
  }

  protected onUpdate(dt: number): void {
    const c = this.controls;
    c.update(this.services.input, dt);
    const intent = emptyIntent();
    const axis = c.axis();
    intent.mx = axis.x;
    intent.my = axis.y;
    intent.attack = c.pressed('attack');
    intent.heavy = c.pressed('heavy');
    intent.heavyHeld = c.held('heavy');
    intent.dodge = c.pressed('dodge');
    intent.parry = c.pressed('parry');
    intent.sig = c.pressed('sig');
    stepWorld(this.world, intent, dt);
    this.world.events.length = 0;
    void player;
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    const w = this.world;
    ctx.fillStyle = '#444';
    ctx.fillRect(0, 0, 800, 600);
    ctx.save();
    ctx.translate(400, 320);
    ctx.scale(1, 0.7);
    ctx.strokeStyle = '#999';
    ctx.beginPath();
    ctx.arc(0, 0, w.ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    for (const f of w.fighters) {
      ctx.fillStyle = f.isPlayer ? '#6cf' : '#f96';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + Math.cos(f.face) * 24, f.y + Math.sin(f.face) * 24);
      ctx.stroke();
      if (f.state === 'attack' && f.move) {
        const s = f.move.shape;
        const live = f.t >= startupOf(f, f.move);
        ctx.fillStyle = live ? 'rgba(255,60,60,.5)' : 'rgba(255,255,255,.2)';
        ctx.beginPath();
        const k = reachScale(f);
        if (s.t === 'arc') {
          ctx.moveTo(f.x, f.y);
          ctx.arc(f.x, f.y, s.reach * k, f.face - s.half, f.face + s.half);
        } else if (s.t === 'line') {
          ctx.translate(f.x, f.y);
          ctx.rotate(f.face);
          ctx.rect(0, (-s.width * k) / 2, s.len * k, s.width * k);
          ctx.rotate(-f.face);
          ctx.translate(-f.x, -f.y);
        } else {
          ctx.arc(f.x + Math.cos(f.face) * s.off, f.y + Math.sin(f.face) * s.off, s.r * k, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.font = '14px monospace';
      ctx.fillText(`${KITS[f.kind].id} ${f.state} hp${f.hp.toFixed(0)} p${f.poise.toFixed(0)}`, f.x - 40, f.y - 26);
    }
    ctx.restore();
  }
}
