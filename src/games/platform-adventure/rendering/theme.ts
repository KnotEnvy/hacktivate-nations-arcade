// One palette per chamber, so each reads as its own place.
export interface Theme {
    /** Cavern air, top and bottom of the far background. */
    skyTop: string;
    skyBottom: string;
    farRock: string;
    midRock: string;
    nearRock: string;
    /** The chamber's crystal light, and a second hue to play against it. */
    crystal: string;
    crystal2: string;
    rock: string;
    rockDeep: string;
    rockLip: string;
    moss: string;
    /** Colour of the unlit dark, as r,g,b. */
    dark: string;
    /** 0..1 strength of the dark. */
    gloom: number;
}

export const THEMES: Theme[] = [
    // The Forgotten Threshold: cold aquamarine over old blue stone
    {
        skyTop: '#06131f', skyBottom: '#0d2b3a', farRock: '#0c2230', midRock: '#0a1b27', nearRock: '#07121b',
        crystal: '#5ff2e4', crystal2: '#7aa8ff', rock: '#243847', rockDeep: '#152330', rockLip: '#6f97a6',
        moss: '#3fae94', dark: '3,9,16', gloom: 0.66,
    },
    // Hall of Whispers: violet, the voices' colour
    {
        skyTop: '#100a22', skyBottom: '#251543', farRock: '#1d1238', midRock: '#160e2c', nearRock: '#0f0920',
        crystal: '#c49bff', crystal2: '#6fd7ff', rock: '#332a4d', rockDeep: '#1f1933', rockLip: '#8d7cbb',
        moss: '#7b5fd0', dark: '8,4,18', gloom: 0.68,
    },
    // Gauntlet of the Fallen: rose quartz in iron-dark rock
    {
        skyTop: '#190a14', skyBottom: '#38152a', farRock: '#2a1022', midRock: '#200c1a', nearRock: '#160812',
        crystal: '#ff8fb8', crystal2: '#ffb38a', rock: '#43293a', rockDeep: '#2a1824', rockLip: '#a9738a',
        moss: '#b4547c', dark: '14,4,10', gloom: 0.68,
    },
    // Labyrinth of Choices: jade
    {
        skyTop: '#04160f', skyBottom: '#0e3326', farRock: '#0a271d', midRock: '#081e17', nearRock: '#05140f',
        crystal: '#7dffb0', crystal2: '#d9ff8a', rock: '#23403a', rockDeep: '#142824', rockLip: '#6ea38f',
        moss: '#4fb873', dark: '2,11,8', gloom: 0.7,
    },
    // Heart of Crystal: midnight indigo with the Owl's gold
    {
        skyTop: '#07081c', skyBottom: '#1b1748', farRock: '#15123a', midRock: '#100e2e', nearRock: '#0a0920',
        crystal: '#8fb4ff', crystal2: '#ffd978', rock: '#2b2b52', rockDeep: '#191936', rockLip: '#8a8fd0',
        moss: '#6c74d8', dark: '4,4,16', gloom: 0.7,
    },
];

export const themeFor = (level: number): Theme => THEMES[level] ?? THEMES[0];
