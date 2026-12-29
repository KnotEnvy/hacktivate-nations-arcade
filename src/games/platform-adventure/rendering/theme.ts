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
        skyTop: '#081a2a', skyBottom: '#13394b', farRock: '#112f40', midRock: '#0d2331', nearRock: '#07121b',
        crystal: '#5ff2e4', crystal2: '#7aa8ff', rock: '#243847', rockDeep: '#152330', rockLip: '#6f97a6',
        moss: '#3fae94', dark: '3,9,16', gloom: 0.5,
    },
    // Hall of Whispers: violet, the voices' colour
    {
        skyTop: '#170f31', skyBottom: '#352060', farRock: '#2a1b50', midRock: '#1f143d', nearRock: '#0f0920',
        crystal: '#c49bff', crystal2: '#6fd7ff', rock: '#41356a', rockDeep: '#271f44', rockLip: '#b7a2ee',
        moss: '#7b5fd0', dark: '8,4,18', gloom: 0.46,
    },
    // Gauntlet of the Fallen: rose quartz in iron-dark rock
    {
        skyTop: '#260f1f', skyBottom: '#56213f', farRock: '#401a33', midRock: '#2e1225', nearRock: '#160812',
        crystal: '#ff8fb8', crystal2: '#ffb38a', rock: '#58364c', rockDeep: '#351e2d', rockLip: '#dc97b4',
        moss: '#b4547c', dark: '14,4,10', gloom: 0.46,
    },
    // Labyrinth of Choices: jade
    {
        skyTop: '#08231a', skyBottom: '#175240', farRock: '#113d2e', midRock: '#0c2d22', nearRock: '#05140f',
        crystal: '#7dffb0', crystal2: '#d9ff8a', rock: '#2e574d', rockDeep: '#193530', rockLip: '#92d8bc',
        moss: '#4fb873', dark: '2,11,8', gloom: 0.46,
    },
    // Heart of Crystal: midnight indigo with the Owl's gold
    {
        skyTop: '#10123a', skyBottom: '#332b80', farRock: '#272163', midRock: '#1b1850', nearRock: '#0a0920',
        crystal: '#8fb4ff', crystal2: '#ffd978', rock: '#3c3c74', rockDeep: '#22224a', rockLip: '#b0b6ff',
        moss: '#6c74d8', dark: '4,4,16', gloom: 0.46,
    },
];

export const themeFor = (level: number): Theme => THEMES[level] ?? THEMES[0];
