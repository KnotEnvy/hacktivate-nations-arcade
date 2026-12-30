// A browser set to refuse storage throws on the property itself. The sound
// service still has to load, or no game opens for a guest there.

describe('AudioManager with storage refused', () => {
  const own = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
  afterEach(() => Object.defineProperty(window, 'localStorage', own));

  test('loads, is made, and keeps its defaults', async () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
    const { AudioManager } = await import('../AudioManager');
    const audio = new AudioManager();
    expect(audio.isMutedState()).toBe(false);
    expect(() => audio.toggleMute()).not.toThrow();
  });
});
