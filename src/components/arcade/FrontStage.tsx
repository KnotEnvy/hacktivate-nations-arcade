'use client';

// The front page's one large picture: a free game in play, with the other free
// games under it. A tap on any of them plays it, as a card in the library does
// for somebody signed in. A mouse resting on one, or the keyboard, shows it here.
//
// Only the game on show has its loop fetched. Reduced motion and data saver get
// stills, and the stage then changes only when somebody points at a game.

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { STARTER_GAMES } from '@/lib/unlocks';
import { cn } from '@/lib/utils';
import { GamePreview } from './GamePreview';
import { usePreviewMotion } from './usePreviewMotion';

/**
 * Three turns of a four-second loop, so a change lands where a loop ends. Each
 * change fetches a clip of about 200 KB, so they are not hurried.
 */
const TURN_MS = 12000;
/** A mouse on its way past the row does not fetch a clip for each game it crosses. */
const REST_MS = 150;

/** The liveliest opens, and a quick game follows a quiet one. */
const ORDER = ['breakout', 'runner', 'snake', 'tapdodge', 'memory', 'minesweeper'];
const place = (gameId: string) => (ORDER.indexOf(gameId) + 1 || ORDER.length + 1);
const GAMES = [...STARTER_GAMES].sort((a, b) => place(a.id) - place(b.id));

const still = (gameId: string) => `/previews/${gameId}.jpg`;

/** Asked for a little early, so the stage never changes to a blank. */
const fetchStill = (gameId: string) => {
  new window.Image().src = still(gameId);
};

export function FrontStage({
  onPlay,
  opening = null,
  className,
}: {
  onPlay: (gameId: string) => void;
  /** The game now being opened. */
  opening?: string | null;
  className?: string;
}) {
  const { motion, toggle } = usePreviewMotion();
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const rest = useRef<number | undefined>(undefined);
  const game = GAMES[at];
  // It takes turns by itself only while it plays, is looked at, and nobody has pointed at one.
  const turning = motion === 'play' && !picked && onScreen && GAMES.length > 1;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(entry.isIntersecting && entry.intersectionRatio >= 0.5),
      { threshold: [0, 0.5] }
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!turning) return;
    const next = (at + 1) % GAMES.length;
    const ahead = window.setTimeout(() => fetchStill(GAMES[next].id), TURN_MS / 2);
    const turn = window.setTimeout(() => setAt(next), TURN_MS);
    return () => {
      window.clearTimeout(ahead);
      window.clearTimeout(turn);
    };
  }, [turning, at]);

  useEffect(() => () => window.clearTimeout(rest.current), []);

  const show = (index: number) => {
    window.clearTimeout(rest.current);
    setPicked(true);
    setAt(index);
  };
  const play = (index: number) => {
    if (opening !== null) return;
    show(index);
    onPlay(GAMES[index].id);
  };

  if (!game) return null;
  return (
    <section aria-label="Free first games" className={className}>
      <div
        ref={stageRef}
        // The whole card is pressed; the button in it is for the keyboard and a
        // screen reader, and its press arrives here too. The card holds still under
        // a mouse, so a turn never swaps the game being pressed.
        onClick={() => play(at)}
        onPointerEnter={event => event.pointerType === 'mouse' && setPicked(true)}
        className="cursor-pointer overflow-hidden rounded-panel border border-line-strong bg-surface shadow-panel transition-colors hover:border-brand-bright"
      >
        <GamePreview
          key={game.id}
          gameId={game.id}
          moving={motion}
          large
          className="animate-[appear_0.3s_ease-out]"
        />
        <div className="flex items-center gap-3 border-t border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-lg font-bold leading-tight text-ink md:text-xl">
              {game.title}
            </h3>
            <p className="mt-0.5 truncate text-sm text-ink-muted">
              {game.tagline ?? game.description}
            </p>
          </div>
          <Button
            data-testid="stage-play"
            aria-label={`Play ${game.title} free`}
            disabled={opening !== null}
          >
            <Icon name="play" size={14} />
            {opening ? 'Opening…' : 'Play free'}
          </Button>
        </div>
      </div>

      <ul className="mt-2 grid grid-cols-6 gap-1 sm:mt-3 sm:gap-2">
        {GAMES.map((entry, index) => {
          const shown = index === at;
          return (
            <li key={entry.id} className="min-w-0">
              <button
                type="button"
                aria-label={`Play ${entry.title} free`}
                data-shown={shown}
                data-testid={`stage-play-${entry.id}`}
                disabled={opening !== null}
                onClick={() => play(index)}
                onPointerEnter={event => {
                  if (event.pointerType !== 'mouse') return;
                  fetchStill(entry.id);
                  window.clearTimeout(rest.current);
                  rest.current = window.setTimeout(() => show(index), REST_MS);
                }}
                onPointerLeave={() => window.clearTimeout(rest.current)}
                onFocus={event => event.currentTarget.matches(':focus-visible') && show(index)}
                className="stage-pick group block w-full text-left"
              >
                <span
                  className={cn(
                    'relative block h-11 overflow-hidden rounded-control border-2 sm:h-auto sm:aspect-[4/3]',
                    shown ? 'border-brand-bright' : 'border-line'
                  )}
                >
                  <Image
                    src={still(entry.id)}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 16vw, 110px"
                    className="stage-pick-art object-cover"
                  />
                  {shown && turning && (
                    <span
                      key={at}
                      aria-hidden
                      className="stage-timer absolute inset-x-0 bottom-0 h-[3px] bg-brand-bright"
                      style={{ animationDuration: `${TURN_MS}ms` }}
                    />
                  )}
                </span>
                <span
                  className={cn(
                    'mt-1 block truncate text-[11px] font-semibold leading-tight max-sm:sr-only',
                    shown ? 'text-ink' : 'text-ink-muted group-hover:text-ink'
                  )}
                >
                  {entry.title}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {toggle && <div className="mt-1 flex justify-end">{toggle}</div>}
    </section>
  );
}
