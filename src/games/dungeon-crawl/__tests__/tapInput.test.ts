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
