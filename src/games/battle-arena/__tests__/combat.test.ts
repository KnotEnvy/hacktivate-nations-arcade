import { duel } from '../testing/duel';
import { KITS } from '../content/fighters';
import { startGuard } from '../sim/fighter';
import { STEP } from '../sim/tuning';

describe('the attack string', () => {
  it('starts on the frame it is pressed and lands after its wind-up', () => {
    const d = duel();
    d.step({ attack: true });
    expect(d.me.state).toBe('attack');
    expect(d.foe.hp).toBe(d.foe.maxHp);
    const frames = d.until(() => d.foe.hp < d.foe.maxHp);
    expect(frames * STEP).toBeLessThan(0.16);
    expect(d.foe.state).toBe('hurt');
    // Both freeze for an instant: the hit has weight.
    expect(d.foe.freeze).toBeGreaterThan(0);
    expect(d.me.freeze).toBeGreaterThan(0);
  });

  it('chains three hits from buffered presses and throws the last one far', () => {
    const d = duel();
    for (let i = 0; i < 90; i++) d.step({ attack: i < 40 && i % 8 === 0 });
    const hits = d.events.filter(e => e.t === 'hit');
    expect(hits).toHaveLength(3);
    expect(d.foe.x).toBeGreaterThan(90);
  });

  it('lets a dodge cut a landed light short, but not a whiff or a heavy', () => {
    // The same press, the same number of frames in: only the landed one goes.
    const press = (gap: number) => {
      const d = duel('vela', 'vela', gap);
      d.step({ attack: true });
      d.step({}, 11);
      d.step({ dodge: true });
      d.step({}, 4);
      return d.me.state;
    };
    expect(press(46)).toBe('dodge');
    expect(press(300)).toBe('attack');

    const heavy = duel('vela', 'vela', 300);
    heavy.step({ heavy: true });
    heavy.step({}, 11);
    heavy.step({ dodge: true });
    expect(heavy.me.state).toBe('attack');
  });
});

describe('what stops a masher', () => {
  it('a guard turns lights away and folds to a heavy', () => {
    const d = duel();
    startGuard(d.foe, Math.PI, 3);
    d.step({ attack: true });
    d.until(() => d.count('block') > 0);
    // A scratch gets through, and the swinger is thrown off balance.
    expect(d.foe.maxHp - d.foe.hp).toBeLessThan(2);
    expect(d.me.state).toBe('hurt');

    d.step({}, 40);
    d.foe.x = d.me.x + 46;
    startGuard(d.foe, Math.PI, 3);
    d.step({ heavy: true });
    d.until(() => d.count('break') > 0);
    expect(d.foe.state).toBe('stagger');
  });

  it('a whiffed blow takes longer to get back from', () => {
    const hit = duel();
    const miss = duel('vela', 'vela', 300);
    const free = (d: ReturnType<typeof duel>) => {
      d.step({ attack: true });
      return d.until(() => d.me.state === 'free');
    };
    expect(free(miss)).toBeGreaterThan(free(hit));
  });
});

describe('defence', () => {
  it('a timed dodge passes through the blow and is called perfect', () => {
    const d = duel();
    d.foeSwings();
    d.step({}, 4);
    d.step({ dodge: true, my: 0, mx: -1 });
    d.step({}, 20);
    expect(d.me.hp).toBe(d.me.maxHp);
    expect(d.count('perfect')).toBe(1);
    expect(d.world.favour).toBeGreaterThan(20);
  });

  it('a timed parry staggers the attacker and arms a riposte', () => {
    const d = duel();
    d.foeSwings();
    d.step({}, 2);
    d.step({ parry: true });
    d.until(() => d.count('parry') > 0);
    expect(d.me.hp).toBe(d.me.maxHp);
    expect(d.foe.state).toBe('stagger');
    expect(d.me.riposte).toBeGreaterThan(0);
    d.step({}, 10);
    const before = d.foe.hp;
    d.step({ attack: true });
    d.until(() => d.foe.hp < before);
    // Doubled, and more again for hitting a staggered foe.
    expect(before - d.foe.hp).toBeGreaterThan(KITS.vela.lights[0].dmg * 2);
  });

  it('a parry pressed far too early is punished', () => {
    const d = duel('vela', 'vela', 40);
    d.step({ parry: true });
    d.step({}, 18);
    d.foeSwings(true);
    d.step({}, 40);
    expect(d.count('parry')).toBe(0);
    expect(d.me.hp).toBeLessThan(d.me.maxHp);
  });
});

describe('weight', () => {
  it('a heavy knocks down, and the downed cannot be hit again', () => {
    const d = duel();
    d.step({ heavy: true });
    d.until(() => d.foe.state === 'down');
    const hp = d.foe.hp;
    d.step({}, 30);
    d.step({ attack: true });
    d.step({}, 12);
    expect(d.foe.hp).toBe(hp);
  });

  it('enough punishment breaks poise into a stagger', () => {
    const d = duel();
    d.foe.poise = 10;
    d.step({ attack: true });
    d.until(() => d.foe.hp < d.foe.maxHp);
    expect(d.foe.state).toBe('stagger');
    expect(d.count('stagger')).toBe(1);
  });

  it('being driven into the wall costs extra', () => {
    const d = duel();
    d.me.x = 244;
    d.foe.x = 290;
    d.step({ heavy: true });
    d.step({}, 60);
    expect(d.count('wall')).toBeGreaterThan(0);
    expect(d.foe.maxHp - d.foe.hp).toBeGreaterThan(KITS.vela.heavy.dmg);
  });
});

describe('the closing ring', () => {
  it('shrinks after its delay and scorches whoever stays outside', () => {
    const d = duel('vela', 'vela', 40);
    d.world.ringDelay = 1;
    d.me.x = -300;
    d.foe.x = -260;
    d.step({}, 60 * 12);
    expect(d.world.ringRadius).toBeLessThan(d.world.radius);
    expect(d.me.hp).toBeLessThan(d.me.maxHp);
  });
});
