import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { AVAILABLE_GAMES } from '@/data/Games';
import { ReadyOverlay } from '../RunOverlays';
import { TITLE_MARQUEES } from '../TitleMarquee';

const titleOf = (id: string) => AVAILABLE_GAMES.find(game => game.id === id)!.title;

// The art spells its game's name, so a rename has to redraw it.
it('has art only for the names it was drawn to spell', () => {
  expect(Object.keys(TITLE_MARQUEES).map(titleOf).sort()).toEqual(['Neon Bricks', 'Rockfall']);
});

it.each(['breakout', 'asteroids'])('still names the %s ready card in words', id => {
  const manifest = AVAILABLE_GAMES.find(game => game.id === id)!;
  render(<ReadyOverlay manifest={manifest} best={0} startRef={createRef()} onStart={() => {}} />);

  expect(screen.getByRole('heading', { level: 3, name: manifest.title })).toBeInTheDocument();
  expect(screen.getByTestId(`marquee-${id}`)).toHaveAttribute('aria-hidden', 'true');
});
