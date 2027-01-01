import { resetPlayerSettingsCache, updatePlayerSettings } from '@/lib/playerSettings';
import { drawParty, PARTY_TIME } from '../render/juice';
import { WIDE } from '../render/view';
import type { Ctx } from '../render/camera';

/** Every fill colour the strike lamps are given over the whole show. */
function lampColours(): string[] {
  const frames: string[] = [];
  for (let age = 0; age < PARTY_TIME; age += 1 / 60) {
    const fills: string[] = [];
    const target: Record<string, unknown> = {};
    const ctx = new Proxy(target, {
      get: (t, key: string) =>
        key in t ? t[key] : () => ({ addColorStop: () => undefined }),
      set: (t, key: string, value) => {
        if (key === 'fillStyle') fills.push(String(value));
        t[key] = value;
        return true;
      },
    }) as unknown as Ctx;
    drawParty(ctx, age, WIDE);
    frames.push(fills.slice(0, 20).join());
  }
  return [...new Set(frames)];
}

describe('strike lamps', () => {
  afterEach(() => resetPlayerSettingsCache());

  it('chase along the wall for everyone else', () => {
    expect(lampColours().length).toBeGreaterThan(1);
  });

  it('hold one colour each with flashes off', () => {
    updatePlayerSettings({ flashes: false });
    expect(lampColours()).toHaveLength(1);
  });
});
