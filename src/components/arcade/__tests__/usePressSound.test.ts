import { act, renderHook } from '@testing-library/react';
import { usePressSound } from '../usePressSound';

describe('usePressSound', () => {
  const manager = (ready: boolean) => ({
    current: { playSound: jest.fn(), isReady: () => ready },
  });

  it('plays one click for one press, however many handlers it passes', () => {
    const ref = manager(true);
    const { result } = renderHook(() => usePressSound(ref, false));
    act(() => {
      result.current.play('click');
      result.current.play('click');
    });
    expect(ref.current.playSound).toHaveBeenCalledTimes(1);
  });

  it('still plays the click when audio starts just after the press', () => {
    const ref = manager(false);
    const { result } = renderHook(() => usePressSound(ref, false));
    act(() => result.current.play('click'));
    expect(ref.current.playSound).not.toHaveBeenCalled();
    ref.current.isReady = () => true;
    act(() => result.current.play('click'));
    expect(ref.current.playSound).toHaveBeenCalledTimes(1);
  });
});
