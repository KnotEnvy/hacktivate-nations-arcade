import type { RelicDef } from './types';

export const RELICS: RelicDef[] = [
  { id: 'bookmark', name: 'Gilded Bookmark', text: 'Match 4+: heal 4.', price: 60 },
  { id: 'bone-quill', name: 'Bone Quill', text: 'Skull matches give mana.', price: 75 },
  { id: 'scales', name: 'Moneylender’s Scales', text: 'Florin matches deal 3.', price: 65 },
  { id: 'rose-shard', name: 'Rose Shard', text: 'Start with 3 burst panes.', price: 60 },
  { id: 'hollow-candle', name: 'Hollow Candle', text: 'Spells cost 2 less. −10 health.', price: 80 },
  { id: 'hair-shirt', name: 'Hair Shirt', text: 'When struck, gain 2 mana.', price: 70 },
  { id: 'vellum-aegis', name: 'Vellum Aegis', text: 'Start with 10 ward.', price: 65 },
  { id: 'hourglass', name: 'Abbot’s Hourglass', text: 'Every 4th turn, move twice.', price: 90 },
  { id: 'black-letter', name: 'Black Letter', text: 'Your skulls +3, theirs +1.', price: 60 },
  { id: 'capital', name: 'Illuminated Capital', text: 'First spell each fight is free.', price: 70 },
  { id: 'weathercock', name: 'Weathercock', text: 'Cascades give 2 mana.', price: 65 },
  { id: 'pilgrim-shell', name: 'Pilgrim’s Shell', text: 'Heal 10 after each win.', price: 70 },
  { id: 'phoenix-gall', name: 'Phoenix Gall', text: 'Survive death once, with 25.', price: 95 },
  { id: 'salamander-skin', name: 'Salamander Skin', text: 'Burns and venom halved.', price: 55 },
  { id: 'quicksilver', name: 'Quicksilver', text: 'One free swap each fight.', price: 55 },
  { id: 'thorn-binding', name: 'Thorned Binding', text: 'While warded, attackers take 3.', price: 60 },
  { id: 'gall-flask', name: 'Gall Flask', text: 'Enemies start with Venom 3.', price: 75 },
  { id: 'lapis', name: 'Lapis Grinder', text: 'Match 4+: 4 extra mana.', price: 60 },
  { id: 'inkwell', name: 'Second Inkwell', text: 'Start with 4 mana. Cap +6.', price: 75 },
  { id: 'guild-seal', name: 'Guild Seal', text: 'Shops cost a third less.', price: 40 },
];

export const RELIC_BY_ID: Record<string, RelicDef> = Object.fromEntries(
  RELICS.map(relic => [relic.id, relic])
);
