// What the front page downloads before anybody scrolls: nothing that is mostly
// or wholly below the fold.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { FrontStage } from '../FrontStage';
import { GamePreview } from '../GamePreview';
import { NearImage } from '../NearImage';

type Seen = (entries: Array<Partial<IntersectionObserverEntry>>) => void;

describe('front page pictures', () => {
  const real = window.IntersectionObserver;
  let observers: Seen[] = [];
  const see = (entry: Partial<IntersectionObserverEntry>) =>
    act(() => observers.forEach(callback => callback([entry])));

  beforeEach(() => {
    observers = [];
    window.IntersectionObserver = class {
      constructor(callback: Seen) {
        observers.push(callback);
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
    jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });
  afterEach(() => {
    window.IntersectionObserver = real;
    jest.restoreAllMocks();
  });

  test('a preview loop is fetched only once half of it is on screen', () => {
    const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    render(<GamePreview gameId="snake" moving="play" />);

    see({ isIntersecting: true, intersectionRatio: 0.1 });
    expect(play).not.toHaveBeenCalled();

    see({ isIntersecting: true, intersectionRatio: 0.6 });
    expect(play).toHaveBeenCalled();
  });

  test('the stage fetches one loop, takes turns, and shows the game a mouse rests on', () => {
    jest.useFakeTimers();
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const onPlay = jest.fn();
    const { container } = render(<FrontStage onPlay={onPlay} />);
    const loops = () =>
      Array.from(container.querySelectorAll('video')).map(video => video.getAttribute('src'));
    const shown = () => screen.getByTestId('stage-play');
    expect(loops()).toEqual(['/previews/breakout.webm']);

    // Nothing turns until it is looked at.
    act(() => void jest.advanceTimersByTime(13000));
    expect(shown()).toHaveAccessibleName('Play Neon Bricks free');
    see({ isIntersecting: true, intersectionRatio: 1 });
    act(() => void jest.advanceTimersByTime(11000));
    expect(shown()).toHaveAccessibleName('Play Neon Bricks free');
    act(() => void jest.advanceTimersByTime(1000));
    expect(shown()).toHaveAccessibleName('Play Endless Runner free');
    expect(loops()).toEqual(['/previews/runner.webm']);

    // jsdom has no PointerEvent, so the kind of pointer is set by hand.
    const point = (gameId: string, pointerType: string) => {
      const event = new MouseEvent('pointerover', { bubbles: true });
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      fireEvent(screen.getByTestId(`stage-play-${gameId}`), event);
    };
    // Passing over one fetches nothing; resting on it shows it, and it stays.
    point('memory', 'mouse');
    act(() => void jest.advanceTimersByTime(50));
    point('snake', 'mouse');
    act(() => void jest.advanceTimersByTime(200));
    expect(loops()).toEqual(['/previews/snake.webm']);
    act(() => void jest.advanceTimersByTime(30000));
    expect(shown()).toHaveAccessibleName('Play Snake free');
    expect(onPlay).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  test('a press on the stage, its button or a small picture plays that game, once', () => {
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const onPlay = jest.fn();
    const { container, rerender } = render(<FrontStage onPlay={onPlay} />);
    fireEvent.click(container.querySelector('video')!);
    expect(onPlay.mock.calls).toEqual([['breakout']]);
    fireEvent.click(screen.getByTestId('stage-play'));
    expect(onPlay.mock.calls).toEqual([['breakout'], ['breakout']]);
    fireEvent.click(screen.getByTestId('stage-play-snake'));
    expect(onPlay).toHaveBeenLastCalledWith('snake');

    // While it opens, a second press asks for nothing.
    rerender(<FrontStage onPlay={onPlay} opening="snake" />);
    fireEvent.click(container.querySelector('video')!);
    fireEvent.click(screen.getByTestId('stage-play-memory'));
    expect(onPlay).toHaveBeenCalledTimes(3);
  });

  test('a picture below the fold is asked for only as it comes near', () => {
    render(<NearImage src="/games/x.png" alt="art" width={10} height={10} />);
    see({ isIntersecting: false });
    expect(screen.queryByAltText('art')).toBeNull();

    see({ isIntersecting: true });
    expect(screen.getByAltText('art')).toBeInTheDocument();
  });
});
