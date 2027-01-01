// A cabinet's name drawn in its own game's materials, shown on its ready card.
// The art spells the title, so it is hidden from screen readers and the heading
// around it carries the words. A game renamed in the registry needs its art
// redrawn here.

import { useId } from 'react';
import { glyph } from '@/games/asteroids/render/vectorFont';
import { INK } from '@/games/asteroids/render/palette';
import { BRICK_RAMP, COURT } from '@/games/breakout/constants';

const FRAME = 'mx-auto block h-auto w-full max-w-[20rem] [@media(max-height:540px)]:max-w-[15rem]';

// ---- Neon Bricks: a neon tube over a word built of the court's bricks ------

const NEON = [
  'M86 44V8l26 36V8',
  'M150 8h-24v36h24M126 26h18',
  'M176 8h2a13 13 0 0 1 13 13v10a13 13 0 0 1-13 13h-2a13 13 0 0 1-13-13V21a13 13 0 0 1 13-13z',
  'M204 44V8l26 36V8',
];

/** BRICKS in block capitals, each 52 tall, with its advance. */
const BLOCKS: Array<[number, string]> = [
  [48, 'M0 0H28L38 9V20L31 26L40 33V43L30 52H0ZM12 10V21H24L27 18V13L24 10ZM12 31V42H25L28 39V34L25 31Z'],
  [49, 'M0 0H30L40 10V23L31 31L41 52H27L19 34H12V52H0ZM12 11V23H25L28 20V14L25 11Z'],
  [22, 'M0 0H14V52H0Z'],
  [46, 'M10 0H38V13H16L13 16V36L16 39H38V52H10L0 42V10Z'],
  [51, 'M0 0H13V19L27 0H43L23 25L44 52H28L13 31V52H0Z'],
  [40, 'M9 0H38V12H15L12 15V18L15 21H31L40 30V43L31 52H1V40H25L28 37V34L25 31H9L0 22V9Z'],
];

/** Four courses laid in running bond, each a step along the court's ramp. */
const COURSES = [0, 2, 5, 7].map((shade, row) => ({
  y: row * 13,
  colour: BRICK_RAMP[shade],
  from: row % 2 ? -10 : 0,
}));

const BRICK = 20;

function NeonBricks() {
  const id = useId();
  let cursor = 0;
  const word = BLOCKS.map(([advance, d]) => {
    const x = cursor;
    cursor += advance;
    return { x, d };
  });
  return (
    <svg viewBox="0 0 320 140" className={FRAME} aria-hidden="true" data-testid="marquee-breakout">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[
          { stroke: COURT.mint, width: 11, opacity: 0.18 },
          { stroke: COURT.mint, width: 5, opacity: 1 },
          { stroke: COURT.mintBright, width: 1.8, opacity: 1 },
        ].map(tube => (
          <g key={tube.width} stroke={tube.stroke} strokeWidth={tube.width} opacity={tube.opacity}>
            {NEON.map(d => (
              <path key={d} d={d} />
            ))}
          </g>
        ))}
        <path d="M14 18h52M30 34h36M254 18h52M254 34h36" stroke={COURT.pink} strokeWidth="3" />
      </g>
      <g transform="translate(10 56) scale(1.18)">
        <clipPath id={id}>
          {word.map(({ x, d }) => (
            <path key={x} d={d} transform={`translate(${x})`} clipRule="evenodd" />
          ))}
        </clipPath>
        <g clipPath={`url(#${id})`}>
          {COURSES.map(course =>
            Array.from({ length: 14 }, (_, i) => {
              const x = course.from + i * BRICK;
              return (
                <g key={`${course.y}:${i}`}>
                  <rect x={x} y={course.y} width={BRICK - 1.4} height="11.8" fill={course.colour} />
                  <rect x={x} y={course.y} width={BRICK - 1.4} height="2.4" fill="#ffffff" opacity="0.4" />
                </g>
              );
            })
          )}
        </g>
        {word.map(({ x, d }) => (
          <path key={x} d={d} transform={`translate(${x})`} fill="none" stroke="#dfe6ff" strokeWidth="1" opacity="0.7" />
        ))}
      </g>
      {/* The serve, on its way up off the paddle. */}
      <path d="M150 131L190 125" stroke={COURT.mint} strokeWidth="3" strokeLinecap="round" opacity="0.35" />
      <circle cx="194" cy="124.5" r="8" fill={COURT.mint} opacity="0.25" />
      <circle cx="194" cy="124.5" r="4" fill="#ffffff" />
      <rect x="108" y="131" width="74" height="8" rx="4" fill={COURT.pink} />
      <rect x="126" y="133.5" width="38" height="3" rx="1.5" fill={COURT.mintBright} />
    </svg>
  );
}

// ---- Rockfall: the vector monitor's own letters, the last four coming down --

const UNIT = 6.6;
const ADVANCE = UNIT * 5.5;
/** Drop and lean of each letter: ROCK holds, FALL does. */
const FALL = [
  [0, 0], [0, 0], [0, 0], [0, 0],
  [4, 5], [12, 10], [22, 16], [34, 23],
];

const letters = Array.from('ROCKFALL', (char, i) => {
  const x = 19 + i * ADVANCE;
  const [drop, lean] = FALL[i];
  const y = 20 + drop;
  const d = glyph(char)
    .map(run => run.map(([gx, gy], p) => `${p ? 'L' : 'M'}${x + gx * UNIT} ${y + gy * UNIT}`).join(''))
    .join('');
  return { d, lean: `rotate(${lean} ${x + 2 * UNIT} ${y + 3 * UNIT})` };
});

const ROCKS = [
  'M279 4l17 3 11 13-6 15-17 4-9-9 5-9-6-9z',
  'M52 74l14 2 7 11-8 12-15-2-6-11z',
  'M112 78l8 3 1 8-8 4-6-6z',
  'M9 6l9-2 5 7-5 8-9-2-3-6z',
];

/** Streaks left behind by what is falling. */
const STREAKS = 'M188 4v10M212 2v18M240 12v14M262 3v12M318 42v16';

function Rockfall() {
  return (
    <svg viewBox="0 0 320 112" className={FRAME} aria-hidden="true" data-testid="marquee-asteroids">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={STREAKS} stroke={INK.dim} strokeWidth="1.6" strokeDasharray="5 4" />
        {[
          { width: 7, opacity: 0.2 },
          { width: 2, opacity: 1 },
        ].map(beam => (
          <g key={beam.width} strokeWidth={beam.width} opacity={beam.opacity}>
            {ROCKS.map(d => (
              <path key={d} d={d} stroke={INK.rock} />
            ))}
          </g>
        ))}
        {[
          { stroke: INK.rock, width: 10, opacity: 0.22 },
          { stroke: INK.text, width: 3.4, opacity: 1 },
        ].map(beam => (
          <g key={beam.width} stroke={beam.stroke} strokeWidth={beam.width} opacity={beam.opacity}>
            {letters.map((letter, i) => (
              <path key={i} d={letter.d} transform={letter.lean} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}

/** By game id; a game without art shows its name in the shell's type. */
export const TITLE_MARQUEES: Partial<Record<string, () => React.JSX.Element>> = {
  breakout: NeonBricks,
  asteroids: Rockfall,
};
