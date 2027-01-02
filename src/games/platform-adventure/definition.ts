import type { GameDefinition } from '@/games/shared/definition';

export const definition: GameDefinition = {
    id: 'platform-adventure',
    ownTitle: true,
    // An upright phone sees the same width of chamber and more of its height
    upright: true,
    controls: [
        { action: 'Move', keys: 'Arrows or A / D', touch: 'Stick' },
        { action: 'Jump and climb', keys: 'Up, W or C', touch: 'JUMP, or push up' },
        { action: 'Strike', keys: 'Z, Space or click', touch: 'STRIKE' },
        { action: 'Draw or sheathe', keys: 'Shift', touch: 'STANCE' },
        { action: 'Parry (drawn) / dash (sheathed, with boots)', keys: 'X', touch: 'GUARD' },
        { action: 'Drop through a ledge', keys: 'Down', touch: 'Pull down' },
        { action: 'Menu', keys: 'Esc (P pauses)', touch: 'Pause button' },
    ],
    touch: {
        stick: 'full',
        buttons: [
            { code: 'ShiftLeft', label: 'STANCE' },
            { code: 'KeyX', label: 'GUARD' },
            { code: 'KeyZ', label: 'STRIKE' },
            { code: 'KeyC', label: 'JUMP' },
        ],
    },
    showsScore: true,
    pauseKeys: ['KeyP'],
    // A jumps, X strikes, B guards, Y draws
    gamepad: { 0: 'KeyC', 1: 'KeyX', 2: 'KeyZ', 3: 'ShiftLeft' },
    payout: { scorePerCoin: 3, coinsPerPickup: 10, maxCoinsPerMinute: 640 },
    // A bot full clear scores about 36,000; the ceiling is well under this
    scoring: { maxScore: 200000, maxScorePerSecond: 500, scoreGrace: 25000, maxPickups: 100 },
    save: true,
};
