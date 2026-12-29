// The Lantern Hall: who walks the road, what they have learned and wear.

import { ELEMENT_INFO } from '../content/elements';
import { CHARMS } from '../content/gear';
import { HEROES, HERO_IDS, NODE_COST, type HeroId } from '../content/heroes';
import { canLearn, equipCharm, forget, freePoints, heroStats, learn, toggleMember } from '../progress/campaign';
import { PARTY_SIZE } from '../progress/save';
import { drawFigure, drawPortrait } from '../render/heroes';
import { brush, circle, darkness, glow, INK, paper, paragraph, tag, text, still, type Ctx } from '../render/paint';
import { glyph } from '../render/runes';
import { Screen, type Button, type Host } from './common';
import { TownScreen } from './town';

const nodeBox = (branch: number, tier: number) => ({
  x: 232 + branch * 204,
  y: 188 + (tier - 1) * 116,
  w: 196,
  h: 100,
});

export class HallScreen extends Screen {
  private who: HeroId = 'wren';

  constructor(host: Host) {
    super(host);
    this.focus('hero:wren');
  }

  buttons(): Button[] {
    const { save } = this.host;
    const hero = save.heroes[this.who];
    const list: Button[] = HERO_IDS.map((id, i) => ({
      id: `hero:${id}`,
      x: 68 + i * 116,
      y: 26,
      w: 84,
      h: 100,
      bare: true,
      disabled: !save.heroes[id].joined,
      run: () => (this.who = id),
    }));
    for (const node of HEROES[this.who].tree) {
      list.push({
        id: `node:${node.id}`,
        ...nodeBox(node.branch, node.tier),
        bare: true,
        run: () => {
          if (learn(save, this.who, node)) {
            this.host.sounds.play('lamp');
            this.host.persist();
          }
        },
      });
    }
    // One button walks through the charms; names and effects show beside it.
    const free = save.charms.filter(id => !Object.entries(save.heroes).some(([who, x]) => who !== this.who && x.charm === id));
    list.push({
      id: 'charm',
      x: 648,
      y: 390,
      w: 140,
      h: 44,
      label: 'Change',
      disabled: !free.length,
      run: () => {
        const at = hero.charm ? free.indexOf(hero.charm) : -1;
        equipCharm(save, this.who, free[at + 1] ?? null);
        this.host.persist();
      },
    });
    const inParty = save.party.includes(this.who);
    if (this.who !== 'wren') {
      list.push({
        id: 'party',
        x: 24,
        y: 548,
        w: 184,
        h: 42,
        label: inParty ? 'Rest' : 'Join road',
        disabled: !inParty && save.party.length >= PARTY_SIZE,
        run: () => {
          toggleMember(save, this.who);
          this.host.persist();
        },
      });
    }
    list.push(
      { id: 'forget', x: 344, y: 548, w: 180, h: 42, label: 'Unlearn all', disabled: !hero.skills.length, run: () => { forget(save, this.who); this.host.persist(); } },
      { id: 'back', x: 660, y: 548, w: 128, h: 42, label: 'Back', run: () => this.host.go(new TownScreen(this.host)) }
    );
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
    const { save } = this.host;
    const key = `hall:${this.who}:${save.xp}:${save.party}:${save.charms}:${JSON.stringify(save.heroes)}`;
    still(ctx, key, g => this.drawPage(g));

    const buttons = this.buttons();
    for (const button of buttons) {
      if (!button.bare || !this.isHot(button)) continue;
      const reach = button.id.startsWith('node:') ? 90 : 56;
      glow(ctx, button.x + button.w / 2, button.y + Math.min(button.h / 2, 40), reach, INK.lamp, 0.28);
    }
    drawFigure(ctx, this.who, 104, 308, 1.02, 'calm', { breath: Math.sin(this.host.clock * 2) });
    this.drawButtons(ctx);
  }

  /** Everything that only changes when a choice is made. */
  private drawPage(ctx: Ctx): void {
    const { save } = this.host;
    const def = HEROES[this.who];
    const hero = save.heroes[this.who];
    ctx.drawImage(paper('hall', '#1a1520', 57), 0, 0, 800, 600);
    darkness(ctx, 0, 0, 800, 600, 0.35, [
      { x: 130, y: 320, r: 260 },
      { x: 400, y: 320, r: 330 },
      { x: 670, y: 320, r: 260 },
      { x: 400, y: 60, r: 420 },
    ]);

    HERO_IDS.forEach((id, i) => {
      const x = 110 + i * 116;
      if (id === this.who) glow(ctx, x, 66, 66, INK.lamp, 0.55);
      if (save.heroes[id].joined) {
        drawPortrait(ctx, id, x, 66, 36, 'calm');
        text(ctx, HEROES[id].name, x, 124, { size: 20, align: 'center' });
        if (save.party.includes(id)) {
          circle(ctx, x + 28, 94, 7, '#ffc477');
          circle(ctx, x + 28, 94, 3, '#4a2a10');
        }
        if (freePoints(save, id) > 0 && HEROES[id].tree.some(n => canLearn(save, id, n))) {
          glow(ctx, x - 29, 40, 13, INK.lampHot, 1);
          circle(ctx, x - 29, 40, 4, INK.lampHot);
        }
      } else {
        circle(ctx, x, 66, 34, 'rgba(10,8,14,0.8)');
        text(ctx, '?', x, 75, { size: 26, align: 'center', color: INK.faint });
      }
    });

    const stats = heroStats(save, this.who);
    glyph(ctx, def.element, 34, 334, 14);
    text(ctx, def.name, 56, 342, { size: 26 });
    text(ctx, def.role, 24, 370, { size: 20, weight: 500, color: ELEMENT_INFO[def.element].color });
    text(ctx, `HP ${stats.hp}  Pow ${stats.power.toFixed(0)}`, 24, 397, { size: 20, mono: true });
    paragraph(ctx, def.verb, 24, 426, 200, { size: 20, leading: 24, weight: 500 });

    const free = freePoints(save, this.who);
    text(ctx, free === 1 ? '1 skill point' : `${free} skill points`, 432, 162, { size: 23, align: 'center', color: free > 0 ? INK.lampHot : INK.paperDim });

    for (const node of def.tree) {
      const box = nodeBox(node.branch, node.tier);
      const known = hero.skills.includes(node.id);
      const open = canLearn(save, this.who, node);
      if (node.tier > 1) {
        brush(
          ctx,
          [
            [box.x + box.w / 2, box.y - 18],
            [box.x + box.w / 2 + 3, box.y + 1],
          ],
          6,
          known ? '#ffc477' : 'rgba(239,230,210,0.25)',
          node.tier * 7 + node.branch,
          0.6
        );
      }
      ctx.save();
      if (!known && !open) ctx.globalAlpha = 0.55;
      tag(ctx, box.x, box.y, box.w, box.h, known ? 'lit' : 'dark');
      text(ctx, node.name, box.x + 10, box.y + 29, { size: 21, color: known ? INK.lampHot : INK.paper });
      paragraph(ctx, node.text, box.x + 10, box.y + 57, box.w - 16, { size: 20, weight: 500, leading: 25, color: known ? INK.paper : INK.paperDim });
      ctx.restore();
      for (let p = 0; p < NODE_COST[node.tier]; p++) {
        circle(ctx, box.x + box.w - 12 - p * 10, box.y + 11, 4, known ? '#ffc477' : open ? INK.paper : INK.faint);
      }
    }

    text(ctx, 'Charm', 718, 178, { size: 23, align: 'center' });
    tag(ctx, 646, 192, 144, 184, 'dark');
    if (hero.charm) {
      const used = paragraph(ctx, CHARMS[hero.charm].name, 656, 222, 130, { size: 20, leading: 24, color: INK.lampHot });
      paragraph(ctx, CHARMS[hero.charm].text, 656, 228 + used, 130, { size: 20, leading: 24, weight: 500 });
    } else {
      paragraph(ctx, save.charms.length ? 'None worn.' : 'None found yet.', 656, 222, 130, { size: 20, leading: 24, weight: 500, color: INK.paperDim });
    }
  }
}
