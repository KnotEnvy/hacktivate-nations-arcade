import { OVERLAY } from '../data/constants';
import { RecapFlow } from '../progression/RecapFlow';
import { offscreenThreats, somethingUnder, type WorldView } from '../rendering/sightlines';
import { UiHits } from '../ui/hits';
import { TapInput } from '../ui/tapInput';

/** A finger the test can put down and lift. */
function rig() {
  let finger: { x: number; y: number } | null = null;
  const pad = new TapInput(() => ({
    isKeyPressed: () => false,
    isLeftPressed: () => false,
    isRightPressed: () => false,
    isUpPressed: () => false,
    isDownPressed: () => false,
    isMousePressed: () => false,
    getMousePosition: () => ({ x: 0, y: 0 }),
    getTouches: () => (finger ? [{ id: 1, ...finger }] : []),
  }));
  const hits = new UiHits();
  return {
    pad,
    hits,
    down: (x: number, y: number) => (finger = { x, y }),
    lift: () => (finger = null),
    frame: () => pad.poll(1 / 60, hits),
  };
}

const retireButton = (hits: UiHits) => hits.add(90, 514, 236, 60, { kind: 'hold', code: 'KeyR' });

it('holds the key for as long as a press that began on the button lasts', () => {
  const t = rig();
  retireButton(t.hits);
  t.down(150, 545);
  t.frame();
  t.frame();
  expect(t.pad.isKeyPressed('KeyR')).toBe(true);
  t.lift();
  t.frame();
  expect(t.pad.isKeyPressed('KeyR')).toBe(false);
});

it('never retires a hero for a finger that was already down when the button appeared', () => {
  const t = rig();
  t.down(150, 545); // resting on a HUD slot as the hero falls
  t.frame();
  retireButton(t.hits);
  for (let i = 0; i < 300; i++) t.frame();
  expect(t.pad.isKeyPressed('KeyR')).toBe(false);
});

it('reports a short press as a tap and a long one as nothing', () => {
  const t = rig();
  t.down(10, 10);
  t.frame();
  t.lift();
  expect(t.frame()).toEqual({ x: 10, y: 10 });
  t.down(10, 10);
  for (let i = 0; i < 60; i++) t.frame();
  t.lift();
  expect(t.frame()).toBeNull();
});

it('does not turn the recap page under a finger that is still holding retire', () => {
  let held = true;
  let ended = 0;
  let retired = 0;
  const recap = new RecapFlow({
    input: () => ({ isKeyPressed: (code: string) => held && code === 'KeyR' }) as never,
    confirmWas: () => false,
    progression: () => ({ hasCharacter: () => true, retire: () => retired++ }) as never,
    playSound: () => {},
    endGame: () => ended++,
  });
  recap.timer = OVERLAY.RECAP_AUTO_DISMISS - 0.5; // read to the last moment, then decided
  recap.update(1);
  expect(ended).toBe(0);
  recap.update(1);
  expect(retired).toBe(1);
  held = false;
  recap.update(0.1);
  expect(ended).toBe(1);
});

it('flags a shot readied off-screen at the edge, and leaves what is in view alone', () => {
  const world: WorldView = {
    camX: 0,
    camY: 0,
    zoom: 1.25,
    hero: { x: 320, y: 240 },
    enemies: [
      { x: 320, y: 100, alive: true, windup: 0.3 }, // in view
      { x: 900, y: 240, alive: true, windup: 0.3 }, // off to the right
      { x: 320, y: 900, alive: true, windup: 0 }, // off, but idle
    ],
    boss: null,
    projectiles: [
      { x: 320, y: 600, vx: 0, vy: -185, kind: 'bolt', alive: true }, // coming
      { x: 320, y: 600, vx: 0, vy: 185, kind: 'bolt', alive: true }, // leaving
    ],
    things: [],
  };
  expect(offscreenThreats(world)).toEqual([
    { x: 776, y: 300, kind: 'windup' },
    { x: 400, y: 516, kind: 'bolt' }, // held above the action slots
  ]);
  expect(somethingUnder(world, 380, 280, 40, 40)).toBe(true); // the hero
  expect(somethingUnder(world, 10, 538, 420, 54)).toBe(false);
});
