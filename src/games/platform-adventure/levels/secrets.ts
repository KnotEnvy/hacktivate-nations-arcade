// Hidden alcoves behind false rock. The last cell of each holds the cache.
// The story document asks for "hidden alcoves with healing crystals".
export interface SecretDefinition {
    cells: Array<[number, number]>;
    reward: 'potion_hp' | 'time';
}

export const SECRETS: SecretDefinition[][] = [
    // Behind the two gems on the high ledge
    [{ cells: [[49, 1]], reward: 'potion_hp' }],
    // Off the side of the unexplained pit
    [{ cells: [[29, 14], [28, 14]], reward: 'potion_hp' }],
    [
        { cells: [[0, 15]], reward: 'potion_hp' },
        { cells: [[54, 16], [55, 16]], reward: 'time' },
    ],
    [
        { cells: [[0, 17]], reward: 'potion_hp' },
        { cells: [[10, 18], [11, 18]], reward: 'time' },
    ],
    [
        { cells: [[0, 19]], reward: 'potion_hp' },
        { cells: [[79, 14]], reward: 'potion_hp' },
    ],
];
