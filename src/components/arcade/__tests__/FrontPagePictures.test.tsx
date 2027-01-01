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

  test('the stage fetches one loop, takes turns, and a pick shows a game without starting it', () => {
    jest.useFakeTimers();
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const { container } = render(<FrontStage />);
    const loops = () =>
      Array.from(container.querySelectorAll('video')).map(video => video.getAttribute('src'));
    const shown = () => screen.getByRole('button', { pressed: true });
    expect(loops()).toEqual(['/previews/breakout.webm']);

    // Nothing turns until it is looked at.
    act(() => void jest.advanceTimersByTime(13000));
    expect(shown()).toHaveAccessibleName('Neon Bricks');
    see({ isIntersecting: true, intersectionRatio: 1 });
    act(() => void jest.advanceTimersByTime(11000));
    expect(shown()).toHaveAccessibleName('Neon Bricks');
    act(() => void jest.advanceTimersByTime(1000));
    expect(shown()).toHaveAccessibleName('Endless Runner');
    expect(loops()).toEqual(['/previews/runner.webm']);

    fireEvent.click(screen.getByRole('button', { name: 'Snake' }));
    expect(loops()).toEqual(['/previews/snake.webm']);
    // A pick stays put.
    act(() => void jest.advanceTimersByTime(30000));
    expect(shown()).toHaveAccessibleName('Snake');
    jest.useRealTimers();
  });

  test('a picture below the fold is asked for only as it comes near', () => {
    render(<NearImage src="/games/x.png" alt="art" width={10} height={10} />);
    see({ isIntersecting: false });
    expect(screen.queryByAltText('art')).toBeNull();

    see({ isIntersecting: true });
    expect(screen.getByAltText('art')).toBeInTheDocument();
  });
});
