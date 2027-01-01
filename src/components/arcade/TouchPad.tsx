'use client';

import { useEffect, useRef, useState } from 'react';
import type { TouchControls } from '@/games/shared/definition';
import { pressKey, releaseAllKeys, releaseKey } from '@/services/virtualKeys';

const STICK_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;

function Stick({ mode }: { mode: TouchControls['stick'] }) {
  const held = useRef(new Set<string>());
  /** The finger steering; a second one on the pad is ignored. */
  const finger = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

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
  };

  return (
    <div
      aria-hidden
      data-testid="touch-stick"
      className="run-stick relative h-32 w-32 shrink-0 touch-none select-none rounded-full border border-line-strong bg-surface-2/85"
      onPointerDown={e => {
        e.preventDefault();
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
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
        className="absolute left-1/2 top-1/2 h-[44%] w-[44%] rounded-full bg-surface-3 shadow-raised"
        style={{
          transform: `translate(calc(-50% + ${knob.x * 60}%), calc(-50% + ${knob.y * 60}%))`,
        }}
      />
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
      className={`h-16 min-w-16 touch-none select-none rounded-full border border-line-strong px-3 text-xs font-bold text-ink ${
        down ? 'bg-brand' : 'bg-surface-2/85'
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
