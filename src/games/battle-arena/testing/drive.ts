// Turns the bot's intentions into the keys a player would hold, so it can play
// through the game's own loop.

import type { Intent } from '../sim/types';

export function keysFor(intent: Intent): string[] {
  const keys: string[] = [];
  if (intent.mx < -0.38) keys.push('KeyA');
  if (intent.mx > 0.38) keys.push('KeyD');
  if (intent.my < -0.38) keys.push('KeyW');
  if (intent.my > 0.38) keys.push('KeyS');
  if (intent.attack) keys.push('KeyJ');
  if (intent.heavy || intent.heavyHeld) keys.push('KeyK');
  if (intent.dodge) keys.push('Space');
  if (intent.parry) keys.push('KeyL');
  if (intent.sig) keys.push('KeyE');
  return keys;
}
