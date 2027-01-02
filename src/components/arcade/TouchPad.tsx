'use client';

import { useEffect, useRef, useState } from 'react';
import type { TouchControls } from '@/games/shared/definition';
import { pressKey, releaseAllKeys, releaseKey } from '@/services/virtualKeys';

const STICK_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;

/** The arrows on the ring, in STICK_KEYS order, drawn in a 100 by 100 box. */
const ARROWS = [
  'M7 50 L19 41 L19 59 Z',
  'M93 50 L81 41 L81 59 Z',
  'M50 7 L41 19 L59 19 Z',
  'M50 93 L41 81 L59 81 Z',
];

function Stick({ mode }: { mode: TouchControls['stick'] }) {
  const held = useRef(new Set<string>());
  /** The finger steering; a second one on the pad is ignored. */
  const finger = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [down, setDown] = useState(false);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const radius = rect.width / 2;
    let x = (e.clientX - rect.left - radius) / radius;
    let y = (e.clientY - rect.top - radius) / radius;
    if (mode === 'horizontal') y = 0;
    if (mode === 'vertical') x = 0;
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    setKnob({ x, y });
    const wanted = [x < -0.35, x > 0.35, y < -0.35, y > 0.35];
    STICK_KEYS.forEach((code, i) => {
      if (wanted[i] && !held.current.has(code)) {
        held.current.add(code);
        pressKey(code);
      } else if (!wanted[i] && held.current.delete(code)) {
        releaseKey(code);
      }
    });
  };
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== finger.current) return;
    finger.current = null;
    held.current.forEach(releaseKey);
    held.current.clear();
    setKnob({ x: 0, y: 0 });
    setDown(false);
  };
  // The same thresholds that press the keys light the arrows.
  const lit = [knob.x < -0.35, knob.x > 0.35, knob.y < -0.35, knob.y > 0.35];
  const shown = [
    mode !== 'vertical',
    mode !== 'vertical',
    mode !== 'horizontal',
    mode !== 'horizontal',
  ];

  return (
    <div
      aria-hidden
      data-testid="touch-stick"
      // As plain to see as the buttons: a bright ring in a dished well.
      className={`run-stick relative h-32 w-32 shrink-0 touch-none select-none rounded-full border-2 bg-surface-3 shadow-[inset_0_3px_12px_rgba(0,0,0,0.6)] ${
        down ? 'border-brand-bright' : 'border-white/40'
      }`}
      onPointerDown={e => {
        e.preventDefault();
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDown(true);
        move(e);
      }}
      onPointerMove={e => {
        if (e.pointerId === finger.current) move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={e => e.preventDefault()}
    >
      <span
        className={`absolute left-1/2 top-1/2 h-[44%] w-[44%] rounded-full border shadow-raised ${
          down
            ? 'border-white/70 bg-gradient-to-b from-brand-bright to-brand'
            : 'border-white/50 bg-gradient-to-b from-[#b4bbcb] to-[#767e92]'
        }`}
        style={{
          transform: `translate(calc(-50% + ${knob.x * 60}%), calc(-50% + ${knob.y * 60}%))`,
        }}
      />
      {/* Over the knob, so the way it is pushed stays in view. */}
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full">
        {ARROWS.map(
          (path, i) =>
            shown[i] && (
              <path
                key={path}
                d={path}
                fill={lit[i] ? '#ffffff' : 'rgba(255,255,255,0.62)'}
                stroke="rgba(6,7,10,0.55)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            )
        )}
      </svg>
    </div>
  );
}

function PadButton({ code, label }: { code: string; label: string }) {
  const fingers = useRef(new Set<number>());
  const [down, setDown] = useState(false);
  const end = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId) || fingers.current.size) return;
    releaseKey(code);
    setDown(false);
  };
  return (
    <button
      type="button"
      tabIndex={-1}
      // Raised at rest, sunk and lit while a finger is on it.
      className={`h-16 min-w-16 touch-none select-none rounded-full border-2 px-3 text-xs font-bold ${
        down
          ? 'border-brand-bright bg-brand text-white shadow-[inset_0_3px_8px_rgba(0,0,0,0.45)]'
          : 'border-white/40 bg-surface-3 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_2px_6px_rgba(0,0,0,0.5)]'
      }`}
      onPointerDown={e => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        if (fingers.current.size === 0) {
          pressKey(code);
          setDown(true);
        }
        fingers.current.add(e.pointerId);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={e => e.preventDefault()}
    >
      {label}
    </button>
  );
}

/** On-screen controls for keyboard games, shown only on touch devices. */
export function TouchPad({
  controls,
  compact = false,
}: {
  controls: TouchControls;
  /** Two rows of buttons on an upright phone, leaving the picture more room. */
  compact?: boolean;
}) {
  useEffect(() => releaseAllKeys, []);
  return (
    <div
      data-testid="touch-pad"
      className={`run-pad ${compact ? 'is-compact ' : ''}hidden items-center justify-between gap-4 border-t border-line px-4 py-4 [@media(pointer:coarse)]:flex`}
    >
      {controls.stick === 'none' ? <span /> : <Stick mode={controls.stick} />}
      <div className="run-buttons flex max-w-[60%] flex-wrap justify-end gap-3">
        {controls.buttons.map(button => (
          <PadButton key={button.code} {...button} />
        ))}
      </div>
    </div>
  );
}
