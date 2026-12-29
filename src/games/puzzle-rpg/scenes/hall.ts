// The Lantern Hall: who walks the road, what they have learned and wear.

import { ELEMENT_INFO } from '../content/elements';
import { CHARMS } from '../content/gear';
import { HEROES, HERO_IDS, NODE_COST, type HeroId } from '../content/heroes';
import { canLearn, equipCharm, forget, freePoints, heroStats, learn, toggleMember } from '../progress/campaign';
import { PARTY_SIZE } from '../progress/save';
import { drawFigure, drawPortrait } from '../render/heroes';
import { brush, circle, darkness, glow, INK, paper, paragraph, tag, text, type Ctx } from '../render/paint';
import { glyph } from '../render/runes';
import { Screen, type Button, type Host } from './common';
import { TownScreen } from './town';

const nodeBox = (branch: number, tier: number) => ({
  x: 262 + branch * 146,
  y: 186 + (tier - 1) * 108,
  w: 138,
  h: 90,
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
    save.charms.forEach((id, i) => {
      list.push({
        id: `charm:${id}`,
        x: 572 + (i % 2) * 106,
        y: 196 + Math.floor(i / 2) * 36,
        w: 100,
        h: 30,
        label: CHARMS[id].name,
        tone: hero.charm === id ? 'lit' : 'dark',
        run: () => {
          equipCharm(save, this.who, hero.charm === id ? null : id);
          this.host.persist();
        },
      });
    });
    const inParty = save.party.includes(this.who);
    if (this.who !== 'wren') {
      list.push({
        id: 'party',
        x: 52,
        y: 500,
        w: 160,
        h: 38,
        label: inParty ? 'Rest at home' : 'Take on the road',
        disabled: !inParty && save.party.length >= PARTY_SIZE,
        run: () => {
          toggleMember(save, this.who);
          this.host.persist();
        },
      });
    }
    list.push(
      { id: 'forget', x: 331, y: 514, w: 144, h: 32, label: 'Unlearn all', disabled: !hero.skills.length, run: () => { forget(save, this.who); this.host.persist(); } },
      { id: 'back', x: 660, y: 552, w: 120, h: 34, label: 'Back', run: () => this.host.go(new TownScreen(this.host)) }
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
      const joined = save.heroes[id].joined;
      const hot = this.buttons().find(b => b.id === `hero:${id}`)!;
      if (id === this.who) glow(ctx, x, 66, 66, INK.lamp, 0.55);
      else if (this.isHot(hot)) glow(ctx, x, 66, 56, INK.lamp, 0.35);
      if (joined) {
        drawPortrait(ctx, id, x, 66, 36, 'calm');
        text(ctx, HEROES[id].name, x, 121, { size: 13, align: 'center' });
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
        text(ctx, 'Unmet', x, 71, { size: 13, align: 'center', color: INK.faint });
      }
    });

    const stats = heroStats(save, this.who);
    drawFigure(ctx, this.who, 122, 300, 1.45, 'calm');
    glyph(ctx, def.element, 40, 326, 15);
    text(ctx, def.name, 62, 334, { size: 22 });
    text(ctx, `${def.calling} · ${def.role}`, 28, 356, { size: 13, weight: 500, color: ELEMENT_INFO[def.element].color });
    text(ctx, `Health ${stats.hp}   Power ${stats.power.toFixed(0)}`, 28, 378, { size: 13, mono: true });
    const used = paragraph(ctx, def.verb, 28, 402, 210, { size: 13, weight: 500 });
    paragraph(ctx, def.greatVerb, 28, 402 + used + 2, 210, { size: 13, weight: 500, color: INK.paperDim });

    const free = freePoints(save, this.who);
    text(ctx, free === 1 ? '1 skill point' : `${free} skill points`, 401, 150, { size: 16, align: 'center', color: free > 0 ? INK.lampHot : INK.paperDim });
    text(ctx, `Skill: ${def.skill.name}`, 401, 171, { size: 13, align: 'center', weight: 500, color: INK.paperDim });

    for (const node of def.tree) {
      const box = nodeBox(node.branch, node.tier);
      const known = hero.skills.includes(node.id);
      const open = canLearn(save, this.who, node);
      if (node.tier > 1) {
        brush(
          ctx,
          [
            [box.x + box.w / 2, box.y - 20],
            [box.x + box.w / 2 + 3, box.y + 1],
          ],
          6,
          known ? '#ffc477' : 'rgba(239,230,210,0.25)',
          node.tier * 7 + node.branch,
          0.6
        );
      }
      const button = this.buttons().find(b => b.id === `node:${node.id}`)!;
      ctx.save();
      if (!known && !open) ctx.globalAlpha = 0.55;
      if (this.isHot(button)) glow(ctx, box.x + box.w / 2, box.y + box.h / 2, 90, INK.lamp, 0.35);
      tag(ctx, box.x, box.y, box.w, box.h, known ? 'lit' : 'dark');
      text(ctx, node.name, box.x + 10, box.y + 21, { size: 14, color: known ? INK.lampHot : INK.paper });
      paragraph(ctx, node.text, box.x + 10, box.y + 40, box.w - 18, { size: 13, weight: 500, leading: 16, color: INK.paperDim });
      ctx.restore();
      for (let p = 0; p < NODE_COST[node.tier]; p++) {
        circle(ctx, box.x + box.w - 12 - p * 9, box.y + 10, 3.2, known ? '#ffc477' : open ? INK.paper : INK.faint);
      }
    }

    text(ctx, 'Charm', 676, 152, { size: 16, align: 'center' });
    text(ctx, save.charms.length ? `${def.name} wears one` : 'None found yet', 676, 173, { size: 13, align: 'center', weight: 500, color: INK.paperDim });
    const focusCharm = save.charms.find(id => {
      const b = this.buttons().find(x => x.id === `charm:${id}`);
      return b && this.isHot(b);
    }) ?? hero.charm;
    if (focusCharm) {
      tag(ctx, 572, 428, 206, 90, 'dark');
      text(ctx, CHARMS[focusCharm].name, 584, 450, { size: 14, color: INK.lampHot });
      paragraph(ctx, CHARMS[focusCharm].text, 584, 471, 184, { size: 13, weight: 500, leading: 17 });
    }
    this.drawButtons(ctx);
  }
}
