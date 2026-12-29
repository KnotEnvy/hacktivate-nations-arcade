'use client';

import { useEffect, useRef, useState } from 'react';
import type { TouchControls } from '@/games/shared/definition';
import { pressKey, releaseAllKeys, releaseKey } from '@/services/virtualKeys';

const STICK_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;

function Stick({ mode }: { mode: TouchControls['stick'] }) {
  const held = useRef(new Set<string>());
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
  const end = () => {
    held.current.forEach(releaseKey);
    held.current.clear();
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      aria-hidden
      className="relative h-32 w-32 touch-none select-none rounded-full border border-line-strong bg-surface-2"
      onPointerDown={e => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span
        className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-surface-3 shadow-raised"
        style={{
          transform: `translate(calc(-50% + ${knob.x * 34}px), calc(-50% + ${knob.y * 34}px))`,
        }}
      />
    </div>
  );
}

function PadButton({ code, label }: { code: string; label: string }) {
  const [down, setDown] = useState(false);
  const end = () => {
    if (down) releaseKey(code);
    setDown(false);
  };
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`h-16 min-w-16 touch-none select-none rounded-full border border-line-strong px-3 text-xs font-bold text-ink ${
        down ? 'bg-brand' : 'bg-surface-2'
      }`}
      onPointerDown={e => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!down) pressKey(code);
        setDown(true);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onContextMenu={e => e.preventDefault()}
    >
      {label}
    </button>
  );
}

/** On-screen controls for keyboard games, shown only on touch devices. */
export function TouchPad({ controls }: { controls: TouchControls }) {
  useEffect(() => releaseAllKeys, []);
  return (
    <div
      data-testid="touch-pad"
      className="hidden items-center justify-between gap-4 border-t border-line px-4 py-4 [@media(pointer:coarse)]:flex"
    >
      {controls.stick === 'none' ? <span /> : <Stick mode={controls.stick} />}
      <div className="flex max-w-[60%] flex-wrap justify-end gap-3">
        {controls.buttons.map(button => (
          <PadButton key={button.code} {...button} />
        ))}
      </div>
    </div>
  );
}
