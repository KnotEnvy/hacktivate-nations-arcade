// What kind of screen the game is on, for wording and type size.

const matches = (query: string): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.(query)?.matches === true;

/** A finger, not a mouse: prompts name taps and swipes instead of keys. */
export const isTouchScreen = (): boolean => matches('(pointer: coarse)');

/**
 * The 800px canvas is shown at about half size on a phone, so the HUD and
 * cards need a layout with type of 20 logical px and up.
 */
export const isSmallScreen = (): boolean =>
  matches('(pointer: coarse), (max-width: 640px)');
