import type { RelicDef } from './types';

export const RELICS: RelicDef[] = [
  { id: 'bookmark', name: 'Gilded Bookmark', text: 'Matching 4 or more restores 4.', price: 60 },
  { id: 'bone-quill', name: 'Bone Quill', text: 'Skull matches also give 1 of each of your colours.', price: 75 },
  { id: 'scales', name: 'Moneylender’s Scales', text: 'Every florin match strikes for 3.', price: 65 },
  { id: 'rose-shard', name: 'Rose Shard', text: 'Battles open with 3 bursting panes on the board.', price: 60 },
  { id: 'hollow-candle', name: 'Hollow Candle', text: 'Spells cost 2 less per colour. Max health −10.', price: 80 },
  { id: 'hair-shirt', name: 'Hair Shirt', text: 'When struck, gain 2 of each of your colours.', price: 70 },
  { id: 'vellum-aegis', name: 'Vellum Aegis', text: 'Begin each battle with 10 ward.', price: 65 },
  { id: 'hourglass', name: 'Abbot’s Hourglass', text: 'Every 4th turn you move twice.', price: 90 },
  { id: 'black-letter', name: 'Black Letter', text: 'Your skulls strike +3. Theirs strike +1.', price: 60 },
  { id: 'capital', name: 'Illuminated Capital', text: 'Your first spell each battle is free.', price: 70 },
  { id: 'weathercock', name: 'Weathercock', text: 'Each cascade gives 2 of each of your colours.', price: 65 },
  { id: 'pilgrim-shell', name: 'Pilgrim’s Shell', text: 'Restore 10 after every victory.', price: 70 },
  { id: 'phoenix-gall', name: 'Phoenix Gall', text: 'Once, survive a killing blow with 25 health.', price: 95 },
  { id: 'salamander-skin', name: 'Salamander Skin', text: 'Burns and venom on you are halved.', price: 55 },
  { id: 'quicksilver', name: 'Quicksilver', text: 'Once a battle, swap without matching, for free.', price: 55 },
  { id: 'thorn-binding', name: 'Thorned Binding', text: 'While you hold ward, strikers take 3.', price: 60 },
  { id: 'gall-flask', name: 'Gall Flask', text: 'Enemies begin each battle with Venom 3.', price: 75 },
  { id: 'lapis', name: 'Lapis Grinder', text: 'Matching 4 or more gives 4 extra mana of it.', price: 60 },
  { id: 'inkwell', name: 'Second Inkwell', text: 'Begin with 4 of each of your colours. Cap +6.', price: 75 },
  { id: 'guild-seal', name: 'Guild Seal', text: 'Merchants charge a third less.', price: 40 },
];

export const RELIC_BY_ID: Record<string, RelicDef> = Object.fromEntries(
  RELICS.map(relic => [relic.id, relic])
);
