import { STAGE_ORDER, STAGES } from '../content';
import { drawBoss } from '../render/bossArt';
import { createBoss } from '../sim/bosses';
import { createWorld } from '../sim/world';

/** A canvas that refuses what a browser refuses: the game dies on a negative radius. */
function strictContext(): CanvasRenderingContext2D {
  const radius = (...values: number[]) => {
    if (values.some(v => !(v >= 0))) throw new Error(`bad radius ${values.join(', ')}`);
  };
  const gradient = () => ({ addColorStop: () => undefined });
  const methods: Record<string, unknown> = {
    createRadialGradient: gradient,
    createLinearGradient: gradient,
    arc: (_x: number, _y: number, r: number) => radius(r),
    ellipse: (_x: number, _y: number, rx: number, ry: number) => radius(rx, ry),
  };
  return new Proxy(methods, {
    get: (target, key: string) => target[key] ?? (() => undefined),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
}

it('draws every boss through a whole fight clock without a negative radius', () => {
  const ctx = strictContext();
  // Glows are painted once onto canvases of their own.
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  for (const stage of STAGE_ORDER) {
    STAGES[stage].arenas.forEach((arena, i) => {
      const world = createWorld({
        stage,
        difficulty: 'standard',
        mode: 'campaign',
        loadout: { runner: 'juno', rivetMod: null, secondary: null, secondaryMod: null, mods: {}, plating: 0, radiator: 0, dashCoil: 0, magnet: 0, punch: 0, spare: 0 },
        arena: i,
      });
      const boss = createBoss(world, arena);
      for (const state of ['enter', 'idle', 'rev']) {
        boss.state = state;
        for (world.time = 0; world.time < 6; world.time += 0.04) {
          boss.t = world.time;
          drawBoss(ctx, world);
        }
      }
    });
  }
});
