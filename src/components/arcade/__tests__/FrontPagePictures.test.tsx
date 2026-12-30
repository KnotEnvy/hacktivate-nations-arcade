// What the front page downloads before anybody scrolls: nothing that is mostly
// or wholly below the fold.
import { act, render, screen } from '@testing-library/react';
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

  test('a picture below the fold is asked for only as it comes near', () => {
    render(<NearImage src="/games/x.png" alt="art" width={10} height={10} />);
    see({ isIntersecting: false });
    expect(screen.queryByAltText('art')).toBeNull();

    see({ isIntersecting: true });
    expect(screen.getByAltText('art')).toBeInTheDocument();
  });
});
