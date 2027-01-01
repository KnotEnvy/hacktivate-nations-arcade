// ===== src/data/Games.ts =====
import type { GameManifest } from '@/lib/types';

// `category` and `tagline` drive the arcade library UI: category is the filter
// and the card's shelf label, tagline is the one-line pitch used where the full
// description would not fit. Keep both filled in for every new entry.
export const AVAILABLE_GAMES: GameManifest[] = [
  // Tier 0
  {
    id: 'runner',
    title: 'Endless Runner',
    thumbnail: '/games/runner/runner-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 50,
    tier: 0,
    category: 'Action',
    tagline: 'Run, jump, never stop',
    description: 'Jump, slide and grab coins through changing country, then outlast the boss waiting at the end of each stretch.',
  },
  {
    id: 'snake',
    title: 'Snake',
    thumbnail: '/games/snake/snake-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 60,
    tier: 0,
    category: 'Arcade',
    tagline: 'Grow long, stay alive',
    description:
      'Eat, grow, and never bite yourself. Five pace tiers, seed-pod power-ups, and a second chance when you slip.',
  },
  {
    id: 'minesweeper',
    title: 'Minesweeper',
    thumbnail: '/games/minesweeper/minesweeper-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 60,
    tier: 0,
    category: 'Puzzle',
    tagline: 'Read the board, dodge the boom',
    description:
      'Read the numbers, plant the flags, clear the field. Three board sizes, chording, and a first click that is always safe.',
  },
  {
    id: 'breakout',
    title: 'Neon Bricks',
    thumbnail: '/games/breakout/breakout-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 60,
    tier: 0,
    category: 'Arcade',
    tagline: 'One paddle, one wall',
    description:
      'Serve, rally, and clear the court. Five set layouts, six power-ups, and a streak multiplier for hitting brick after brick without a return.',
  },
  {
    id: 'memory',
    title: 'Memory Match',
    thumbnail: '/games/memory/memory-thumb.svg',
    inputSchema: ['touch', 'keyboard', 'gamepad'],
    assetBudgetKB: 60,
    tier: 0,
    category: 'Puzzle',
    tagline: 'Find every pair',
    description:
      'Five tables, each bigger than the last. Find every pair for the fewest moves, or against the clock.',
  },
  {
    id: 'tapdodge',
    title: 'Tap Dodge',
    thumbnail: '/games/tapdodge/tapdodge-thumb.svg',
    inputSchema: ['touch', 'keyboard', 'gamepad'],
    assetBudgetKB: 60,
    tier: 0,
    category: 'Action',
    tagline: 'Pure reflex, one thumb',
    description:
      'Five lanes down, read the gaps. Hop lanes, jump the low beams, duck the high ones, and ride the fever for a bigger score.',
  },

  // Tier 1
  {
    id: 'puzzle',
    title: 'Block Puzzle',
    thumbnail: '/games/puzzle/puzzle-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 75,
    tier: 1,
    category: 'Puzzle',
    tagline: 'Stack, clear, repeat',
    description:
      'Slot glowing glass pieces together and clear full rows. Climb, race the clock, sprint 40 rows or play the daily.',
  },
  {
    id: 'color-drop',
    title: 'Color Drop',
    thumbnail: '/games/color-drop/color-drop-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 80,
    tier: 1,
    category: 'Puzzle',
    tagline: 'Chain drops into combos',
    description:
      'Swap glossy drops to fill each order before your moves run out. Match four or more to make special drops.',
  },
  {
    id: 'tower-builder',
    title: 'Tower Builder',
    thumbnail: '/games/tower-builder/tower-builder-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 80,
    tier: 1,
    category: 'Arcade',
    tagline: 'Timing is the whole game',
    description:
      'Drop each floor dead centre and climb from a paper street to the stars. Mind the lean, or the whole tower goes.',
  },
  {
    id: 'mini-golf',
    title: 'Mini Golf',
    thumbnail: '/games/mini-golf/mini-golf-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 90,
    tier: 1,
    category: 'Sports',
    tagline: 'Nine holes, one perfect line',
    description:
      'Nine tabletop holes with moving windmills, bridges and a second way round. Pull back, aim and beat par.',
  },
  {
    id: 'bubble',
    title: 'Bubble Pop',
    thumbnail: '/games/bubble/bubble-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 50,
    tier: 1,
    category: 'Puzzle',
    tagline: 'Match three, clear the board',
    description:
      'Bank shots off the walls, match three soap bubbles and drop whole clusters. Clear 12 tanks, then try open water.',
  },

  // Tier 2
  {
    id: 'bowling',
    title: 'Retro Strike',
    thumbnail: '/games/bowling/bowling-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 100,
    tier: 2,
    category: 'Sports',
    tagline: 'Ten frames of pin physics',
    description:
      'Hook the ball through the oil and watch the pins fly. Bowl ten frames, beat six league rivals or clear the trick shots.',
  },
  {
    id: 'space',
    title: 'Space Shooter',
    thumbnail: '/games/space/space-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 100,
    tier: 2,
    category: 'Shooter',
    tagline: 'Hold the line against the waves',
    description:
      'Four stages, four flagships and one small ship in the way. Pick your guns, gather wingmen and hold the line.',
  },
  {
    id: 'asteroids',
    title: 'Rockfall',
    thumbnail: '/games/asteroids/asteroids-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 120,
    tier: 2,
    category: 'Shooter',
    tagline: 'Drift, turn, blast rocks',
    description: 'No brakes, no mercy. Ride your own momentum through ten strange sectors and refit between every fight.',
  },
  {
    id: 'frog-hop',
    title: 'Frog Hop',
    thumbnail: '/games/frog-hop/frog-hop-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 120,
    tier: 2,
    category: 'Arcade',
    tagline: 'Traffic, rivers, hungry crocs',
    description:
      'Five places, one brave frog. Cross the traffic, ride the river, dodge the heron and bring everyone home.',
  },
  {
    id: 'platform-adventure',
    title: 'Crystal Caverns',
    thumbnail: '/games/platform-adventure/platform-adventure-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 130,
    tier: 2,
    category: 'Adventure',
    tagline: 'Swordplay, traps, a golden owl',
    description:
      'Swordplay, deadly traps and caverns full of singing crystal. Race against time to find the legendary Golden Owl!',
  },
  {
    id: 'speed-racer',
    title: 'Coastline Turbo',
    thumbnail: '/games/speed-racer/speed-racer-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 130,
    tier: 2,
    category: 'Racing',
    tagline: 'Vehicular combat at speed',
    description:
      'Seven stretches of coast road, three rivals and a truck full of trouble. Drift, boost and dock on the move.',
  },

  // Tier 3
  {
    id: 'dungeon-crawl',
    title: 'Dungeon Crawl',
    thumbnail: '/games/dungeon-crawl/dungeon-crawl-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 160,
    tier: 3,
    category: 'RPG',
    tagline: 'Descend the Ember Depths',
    description:
      'Descend the Ember Depths! Torchlit procedural dungeons, sword-and-dagger combat, relic drafts, and the Ember Guardian waiting below.',
  },
  {
    id: 'target-shooter',
    title: 'Target Shooter',
    thumbnail: '/games/target-shooter/target-shooter-thumb.jpg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 160,
    tier: 3,
    category: 'Shooter',
    tagline: 'Aim drills against the clock',
    description:
      'Step up to Lantern Row at dusk. Tin, clay, glass and bells: five booths, four rifles and one breath to steady your aim.',
  },
  {
    id: 'puzzle-quest',
    title: 'The Gilded Psalter',
    thumbnail: '/games/puzzle-quest/puzzle-quest-thumb.webp',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 180,
    tier: 3,
    category: 'Puzzle',
    tagline: 'Match tiles, win battles',
    description:
      'Beasts have escaped the margins of the Gilded Psalter. Match the stained glass, charge your spells and bind them back.',
  },
  {
    id: 'ice-hockey',
    title: 'Ice Hockey',
    thumbnail: '/games/ice-hockey/ice-hockey-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 200,
    tier: 3,
    category: 'Sports',
    tagline: 'Fast breaks on thin ice',
    description:
      'Eight harbour clubs, one cup. Skate hard, thread the pass and bury the one-timer under the lights.',
  },
  {
    id: 'block-defense',
    title: 'Block Defense',
    thumbnail: '/games/block-defense/block-defense-thumb.jpg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 200,
    tier: 3,
    category: 'Strategy',
    tagline: 'Build the line, hold the line',
    description:
      'A wooden siege on the drafting table. Lay the blocks, bend the road, fuse the walls and hold the line against the clockwork.',
  },

  // Tier 4
  {
    id: 'side-scroll-action',
    title: 'Side-Scroll Action',
    thumbnail: '/games/side-scroll-action/side-scroll-action-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 250,
    tier: 4,
    category: 'Action',
    tagline: 'Run-and-gun, left to right',
    description:
      'Rustline: run and gun down the last iron road. Four stages, eight bosses, two runners and a workshop full of trouble.',
  },
  {
    id: 'sim-farm',
    title: 'Sim Farm',
    thumbnail: '/games/sim-farm/sim-farm-thumb.jpg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 250,
    tier: 4,
    category: 'Strategy',
    tagline: 'Plant, tend, turn a profit',
    description:
      'Three years to bring a sleepy valley back to life. Read the soil, the sky and the market, and make every bed count.',
  },
  {
    id: 'battle-arena',
    title: 'Battle Arena',
    thumbnail: '/games/battle-arena/battle-arena-thumb.png',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 260,
    tier: 4,
    category: 'Action',
    tagline: 'Last fighter standing',
    description:
      'Six fighters, one ring that keeps closing. Read the rivals, win the crowd and be the last one standing.',
  },
  {
    id: 'puzzle-rpg',
    title: 'Puzzle RPG',
    thumbnail: '/games/puzzle-rpg/puzzle-rpg-thumb.webp',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 260,
    tier: 4,
    category: 'RPG',
    tagline: 'Solve puzzles, level a party',
    description:
      'The Unlit Road: draw one brushstroke through the runes, lead four travellers and relight the lanterns of a darkened land.',
  },
  {
    id: 'rhythm-challenge',
    title: 'Rhythm Challenge',
    thumbnail: '/games/rhythm-challenge/rhythm-challenge-thumb.svg',
    inputSchema: ['keyboard', 'touch', 'gamepad'],
    assetBudgetKB: 280,
    tier: 4,
    category: 'Arcade',
    tagline: 'Hit every beat on time',
    description:
      'Nine original records, three venues and one crowd to win over. Tap, hold and slide on the beat.',
  },
];
