/** A press that lands just before its cooldown ends is still owed for this long. */
export const BUFFER_SECONDS = 0.15;

export type BufferedAction = 'attack' | 'dagger' | 'dash' | 'ability';

/**
 * Combat presses, remembered briefly. Tick it with sim time, so a press made
 * during a hit-stop freeze is still there when the world moves again.
 */
export class InputBuffer {
  private owed = new Map<BufferedAction, number>();

  /** True while the action was pressed this frame or a moment ago. */
  want(action: BufferedAction, pressed: boolean, dt: number): boolean {
    const left = pressed ? BUFFER_SECONDS : (this.owed.get(action) ?? 0) - dt;
    this.owed.set(action, left);
    return left > 0;
  }

  /** The action happened; one press buys one. */
  spend(action: BufferedAction): void {
    this.owed.delete(action);
  }

  clear(): void {
    this.owed.clear();
  }
}
