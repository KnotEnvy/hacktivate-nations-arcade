// The story of Crystal Caverns. Dialogue is the game's own, plus lines quoted
// from CRYSTAL_CAVERNS_STORY.md. Don't add new canon here.
import type { GuardType } from '../entities/Guard';
import type { TileType } from '../data/TileTypes';
import type { SeekerChoice } from '../systems/run';

export type Speaker =
    | 'narrator' | 'kael' | 'korrin' | 'shadow' | 'captain' | 'seeker'
    | 'owl' | 'spectral' | 'journal' | 'inscription' | 'item';

export type StoryTrigger =
    | { type: 'level_start' }
    | { type: 'position'; x: number; y: number; radius?: number }
    | { type: 'tile_proximity'; tileType: TileType; radius?: number; index?: number }
    | { type: 'boss_alert'; bossType: GuardType }
    | { type: 'boss_defeat'; bossType: GuardType }
    | { type: 'boss_phase'; bossType: GuardType; phase: number }
    | { type: 'kael_response'; phase: number }
    | { type: 'item_pickup'; itemType: string }
    | { type: 'victory' }
    | { type: 'defeat' };

export interface StoryEvent {
    id: string;
    speaker: Speaker;
    title?: string;
    text: string;
    /** Same line with the on-screen button names. */
    touchText?: string;
    trigger: StoryTrigger;
}

export const STORY_BY_LEVEL: Record<number, StoryEvent[]> = {
    0: [
        {
            id: 'l1-opening', speaker: 'narrator', title: 'The Forgotten Threshold',
            text: '"The air smells of centuries. The crystals remember everyone who came before - their hopes, their failures. They wait to see what you will become."',
            trigger: { type: 'level_start' },
        },
        {
            id: 'l1-fists', speaker: 'inscription', title: 'Worn Inscription',
            text: '"Every warrior begins with their fists. Press Z to strike. The blade awaits beyond the gate."',
            touchText: '"Every warrior begins with their fists. Tap STRIKE to strike. The blade awaits beyond the gate."',
            trigger: { type: 'tile_proximity', tileType: 'inscription', index: 0, radius: 0.7 },
        },
        {
            id: 'l1-journal', speaker: 'journal', title: 'Crumbling Journal',
            text: '"Day 3: The guards here are not alive, yet they walk. They wear the faces of men but move like memories. I think the Caverns create them from those who failed before. Gods help me - I think I see my brother among them."',
            trigger: { type: 'tile_proximity', tileType: 'journal', radius: 1.2 },
        },
        {
            id: 'l1-brave-door', speaker: 'inscription', title: 'Sealed Door',
            text: '"Only the brave may pass."',
            trigger: { type: 'tile_proximity', tileType: 'inscription', index: 1, radius: 1 },
        },
        {
            id: 'l1-item-sword', speaker: 'item', title: 'Ancient Blade',
            text: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Press SHIFT to draw your sword. Press Z to strike. Press X to block."',
            touchText: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Tap STANCE to draw your sword. Tap STRIKE to strike. Hold GUARD to block."',
            trigger: { type: 'item_pickup', itemType: 'item_sword' },
        },
    ],
    1: [
        {
            id: 'l2-opening', speaker: 'narrator', title: 'Hall of Whispers',
            text: '"The crystals speak here. Some say they echo the thoughts of the dead. Others say they echo your own fears back at you. Does it matter which is true?"',
            trigger: { type: 'level_start' },
        },
        {
            id: 'l2-spectral-voice', speaker: 'spectral', title: 'Spectral Voice',
            text: '"You carry death with you, Shadow of the King. Thornhold remembers. DO YOU?"',
            trigger: { type: 'tile_proximity', tileType: 'spectral_crystal', radius: 2.5 },
        },
        {
            id: 'l2-remembrance', speaker: 'inscription', title: 'By the Door',
            text: '"Remembrance is the first step to redemption."',
            trigger: { type: 'tile_proximity', tileType: 'inscription', index: 0, radius: 1 },
        },
        {
            id: 'l2-item-armor', speaker: 'item', title: 'Iron Armor',
            text: '"Forged in the cavern\'s first age, when dwarven smiths still walked these halls. It remembers the shape of warriors. It will remember yours."',
            trigger: { type: 'item_pickup', itemType: 'item_armor' },
        },
        {
            // For a seeker who passed the blade by on the first level.
            id: 'l2-item-sword', speaker: 'item', title: 'Ancient Blade',
            text: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Press SHIFT to draw your sword. Press Z to strike. Press X to block."',
            touchText: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Tap STANCE to draw your sword. Tap STRIKE to strike. Hold GUARD to block."',
            trigger: { type: 'item_pickup', itemType: 'item_sword' },
        },
    ],
    2: [
        {
            id: 'l3-opening', speaker: 'narrator', title: 'Gauntlet of the Fallen',
            text: '"Here walk the echoes of every seeker who came before. They are trapped between memory and dust. They will not let you pass peacefully - they cannot."',
            trigger: { type: 'level_start' },
        },
        {
            id: 'l3-captain-alert', speaker: 'captain', title: 'The Captain',
            text: '"Turn back. The Owl does not forgive those who disturb its slumber. I was once like you - full of hope. Now I guard this door for eternity."',
            trigger: { type: 'boss_alert', bossType: 'captain' },
        },
        {
            id: 'l3-captain-reply', speaker: 'kael', title: 'Kael',
            text: '"I\'ve been living with truth for a year. I can take a little more."',
            trigger: { type: 'boss_alert', bossType: 'captain' },
        },
        {
            id: 'l3-captain-challenge', speaker: 'captain', title: 'The Captain',
            text: '"Brave words. Let us see if they hold."',
            trigger: { type: 'boss_alert', bossType: 'captain' },
        },
        {
            id: 'l3-captain-defeat', speaker: 'captain', title: 'The Captain Falls',
            text: '"I was a seeker too... three hundred years ago. The Caverns took my body, but the Owl... the Owl took something else. Go. Find the truth I could not. But beware the Shadow - it knows your name already."',
            trigger: { type: 'boss_defeat', bossType: 'captain' },
        },
        {
            id: 'l3-item-boots', speaker: 'item', title: 'Dash Boots',
            text: '"The Captain once wore these in life. Enchanted with the speed of wind, they carried him through battles no mortal could survive. Press X (sword sheathed) to dash."',
            touchText: '"The Captain once wore these in life. Enchanted with the speed of wind, they carried him through battles no mortal could survive. Tap GUARD (sword sheathed) to dash."',
            trigger: { type: 'item_pickup', itemType: 'item_boots' },
        },
        {
            id: 'l3-item-sword', speaker: 'item', title: 'Ancient Blade',
            text: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Press SHIFT to draw your sword. Press Z to strike. Press X to block."',
            touchText: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Tap STANCE to draw your sword. Tap STRIKE to strike. Hold GUARD to block."',
            trigger: { type: 'item_pickup', itemType: 'item_sword' },
        },
    ],
    3: [
        {
            id: 'l4-opening', speaker: 'narrator', title: 'Labyrinth of Choices',
            text: '"The path forward is never straight. The Ancients believed that wisdom was proven not by speed, but by the choices made when no one is watching."',
            trigger: { type: 'level_start' },
        },
        {
            id: 'l4-trapped-seeker', speaker: 'seeker', title: 'The Fallen Seeker',
            text: '"Please... my leg is crushed beneath the stone. I cannot go on. But the Owl... I have seen it in my dreams. It is so close now. Take what strength I have left - do not let my failure be meaningless. Just... promise me you will bring the light back. Promise me the darkness ends with you."',
            trigger: { type: 'tile_proximity', tileType: 'fallen_seeker', radius: 1.6 },
        },
        {
            id: 'l4-final-gate', speaker: 'inscription', title: 'The Final Gate',
            text: '"You have walked through memory. You have faced echoes of the fallen. You have made your choices. Now - only the Shadow remains."',
            trigger: { type: 'tile_proximity', tileType: 'inscription', index: 1, radius: 1.5 },
        },
        {
            id: 'l4-item-heart', speaker: 'item', title: 'Crystal Heart',
            text: '"Take it to the Shadow... it is the only thing he fears. The heart of the mountain itself, crystallized into pure will. Your blade will burn with its power."',
            trigger: { type: 'item_pickup', itemType: 'item_heart' },
        },
        {
            id: 'l4-item-sword', speaker: 'item', title: 'Ancient Blade',
            text: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Press SHIFT to draw your sword. Press Z to strike. Press X to block."',
            touchText: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Tap STANCE to draw your sword. Tap STRIKE to strike. Hold GUARD to block."',
            trigger: { type: 'item_pickup', itemType: 'item_sword' },
        },
    ],
    4: [
        {
            id: 'l5-opening', speaker: 'narrator', title: 'Heart of Crystal',
            text: '"At the center of all things, light and dark are the same. The Owl waits on its ancient perch. So does the Shadow. Only one of you will leave this place."',
            trigger: { type: 'level_start' },
        },
        {
            id: 'l5-shadow-alert', speaker: 'shadow', title: 'The Shadow',
            text: '"I am the truth you hide from yourself. Every doubt. Every fear. Every moment you almost gave up. I am what waits at the end of all seekers."',
            trigger: { type: 'boss_alert', bossType: 'shadow' },
        },
        {
            id: 'l5-kael-response-1', speaker: 'kael', title: 'Kael',
            text: '"I know what I did. I carry Thornhold with me every day. But I will NOT let it define my ending."',
            trigger: { type: 'kael_response', phase: 1 },
        },
        {
            id: 'l5-shadow-phase2', speaker: 'shadow', title: 'The Shadow Awakens',
            text: '"You came here seeking redemption? There is none. The Owl shows only what IS - and what is... is darkness."',
            trigger: { type: 'boss_phase', bossType: 'shadow', phase: 2 },
        },
        {
            id: 'l5-kael-response-2', speaker: 'kael', title: 'Kael',
            text: '"I cannot change what happened. But I can change what happens NEXT."',
            trigger: { type: 'kael_response', phase: 2 },
        },
        {
            id: 'l5-shadow-phase3', speaker: 'shadow', title: 'Desperation',
            text: '"Give UP. Fall here, become another Guardian of these halls. It is easier. It is PEACEFUL. Why do you fight what you already know?"',
            trigger: { type: 'boss_phase', bossType: 'shadow', phase: 3 },
        },
        {
            id: 'l5-kael-response-3', speaker: 'kael', title: 'Kael',
            text: '"You are not my guilt - you are my EXCUSE. And I am DONE with excuses."',
            trigger: { type: 'kael_response', phase: 3 },
        },
        {
            id: 'l5-shadow-defeat', speaker: 'shadow', title: 'The Shadow Fades',
            text: '"You have faced yourself... and chosen to continue. The Owl awaits. But know this - I am not destroyed. I am only... waiting. We will meet again, seeker. We always do."',
            trigger: { type: 'boss_defeat', bossType: 'shadow' },
        },
        {
            id: 'l5-item-sword', speaker: 'item', title: 'Ancient Blade',
            text: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Press SHIFT to draw your sword. Press Z to strike. Press X to block."',
            touchText: '"The blade of the First Seeker. It has waited centuries for a hand brave enough to wield it. Tap STANCE to draw your sword. Tap STRIKE to strike. Hold GUARD to block."',
            trigger: { type: 'item_pickup', itemType: 'item_sword' },
        },
        {
            id: 'l5-victory', speaker: 'owl', title: 'The Golden Owl',
            text: '"You have faced yourself and chosen to continue. Not because you are innocent - but because guilt without action is just another kind of hiding. Rise, Seeker. The kingdom awaits its light."',
            trigger: { type: 'victory' },
        },
    ],
};

export const GLOBAL_STORY_EVENTS: StoryEvent[] = [
    {
        id: 'defeat-shadow-taunt', speaker: 'shadow', title: 'The Shadow',
        text: '"Rest now. You can stop fighting. Stop pretending you are worthy. You will make a fine Guardian. Perhaps in another century, you will stop the next seeker... just as I stopped you."',
        trigger: { type: 'defeat' },
    },
];

/** The canon's three answers to the trapped seeker. */
export const SEEKER_CHOICES: Array<{ id: SeekerChoice; label: string; cost: string }> = [
    { id: 'torch', label: 'Give the seeker your last torch', cost: 'You lose your light' },
    { id: 'left', label: 'Leave quickly', cost: 'Their cries follow you' },
    { id: 'carried', label: 'Carry the seeker to a safe alcove', cost: 'Costs 30 seconds. They survive' },
];

/** The seeker's plea, heard behind a Kael who walked away. */
export const SEEKER_CRY = '"...don\'t leave me in the dark."';

/**
 * The choice changes what is said in the last chamber, not the outcome. The
 * canon gives no lines for this, so these are its own unused taunts and replies.
 */
export const CONFRONTATION: Record<SeekerChoice, { taunt: string; reply: string }> = {
    torch: {
        taunt: '"You didn\'t even check the evidence. You were so eager to prove yourself."',
        reply: '"Maybe I don\'t deserve redemption. But Aethermoor deserves to survive."',
    },
    left: {
        taunt: '"Those villagers trusted you. You burned their homes while they slept."',
        reply: '"I know."',
    },
    carried: {
        taunt: '"What will you do when the kingdom sees what you really are?"',
        reply: '"Maybe I don\'t deserve redemption. But Aethermoor deserves to survive."',
    },
};

/** Spoken mid-duel without stopping the fight, by the Shadow's phase. */
export const SHADOW_BARKS: Record<number, string[]> = {
    1: ['"Those villagers trusted you."', '"You were so eager to prove yourself."'],
    2: ['"You\'re not a hero. You\'re a weapon that misfired."', '"The Owl only shows TRUTH."'],
    3: ['"The village is GONE."', '"Nothing you do will bring them back!"'],
};

export const KAEL_BARKS: Record<number, string> = {
    1: '"I know."',
    2: '"I can change what happens next."',
    3: '"I am DONE with excuses."',
};

export const SHADOW_WARNING = '"You cannot take the Owl until you defeat me."';

export interface CutsceneLine {
    scene: 'tower' | 'abbey' | 'title' | 'pedestal' | 'palace' | 'epilogue' | 'dark';
    speaker: Speaker;
    name?: string;
    text: string;
}

export const INTRO_SCENES: CutsceneLine[] = [
    { scene: 'tower', speaker: 'korrin', name: 'Korrin', text: '"Forty-seven days... that is all we have left."' },
    { scene: 'tower', speaker: 'kael', name: 'Kael', text: '"The maps you found. They\'re real?"' },
    { scene: 'tower', speaker: 'korrin', name: 'Korrin', text: '"Real enough to die for. The entrance lies beneath Thornhold."' },
    { scene: 'tower', speaker: 'kael', name: 'Kael', text: '"Of all the places in this kingdom..."' },
    { scene: 'tower', speaker: 'korrin', name: 'Korrin', text: '"Perhaps that is why it must be you."' },
    { scene: 'tower', speaker: 'kael', name: 'Kael', text: '"Tell me everything."' },
    { scene: 'abbey', speaker: 'korrin', name: 'Korrin', text: '"The Caverns were not built to be escaped. They were built to protect the Owl from those unworthy to claim it."' },
    { scene: 'abbey', speaker: 'korrin', name: 'Korrin', text: '"Traps. Guardians. And at the heart of it all... the Shadow."' },
    { scene: 'abbey', speaker: 'kael', name: 'Kael', text: '"The Shadow?"' },
    { scene: 'abbey', speaker: 'korrin', name: 'Korrin', text: '"The Ancients\' final test. A reflection of the seeker\'s own darkness. To claim the Owl, you must first defeat yourself."' },
    { scene: 'abbey', speaker: 'kael', name: 'Kael, whispering', text: '"Then it knows I\'m coming."' },
    { scene: 'title', speaker: 'narrator', text: 'Seek the light. Face the shadow.' },
];

/** Before the Owl speaks. */
export const OWL_APPROACH: CutsceneLine[] = [
    { scene: 'pedestal', speaker: 'kael', name: 'Kael', text: '"For a moment, I was afraid to touch it. Afraid of what truth it might show me. But I\'d already faced the worst truth in the Caverns. My own reflection."' },
];

export const HOMECOMING: CutsceneLine[] = [
    { scene: 'palace', speaker: 'korrin', name: 'Korrin', text: '"You did it... the light returns!"' },
    { scene: 'palace', speaker: 'kael', name: 'Kael', text: '"The light was always there. I just had to stop hiding from it."' },
    { scene: 'palace', speaker: 'korrin', name: 'Korrin', text: '"Where will you go?"' },
    { scene: 'palace', speaker: 'kael', name: 'Kael', text: '"Thornhold. There\'s a boy there who deserves to know what happened to his family. And why."' },
    { scene: 'epilogue', speaker: 'narrator', text: '"The Golden Owl burned in the palace for seven hundred more years. But its greatest gift was not to the kingdom. It was to one person who finally stopped running from their shadow."' },
];

export const DEFEAT_EPILOGUE = 'The flame went dark that night. Aethermoor fell three months later. The Golden Owl still waits.';
