import type { CSSProperties, ReactNode } from 'react';
import type { GameCategory } from '@/lib/types';

const HUES: Record<GameCategory, number> = {
  Action: 14,
  Arcade: 188,
  Puzzle: 262,
  Shooter: 330,
  Sports: 145,
  Adventure: 36,
  Racing: 300,
  Strategy: 95,
  RPG: 222,
};

/**
 * A title card in the category's colour. It is what shows before a thumbnail
 * has loaded, and the artwork for a game that has none yet.
 */
export function CardArt({
  title,
  category,
  children,
}: {
  title: string;
  category?: GameCategory;
  children?: ReactNode;
}) {
  const style = { '--art-hue': category ? HUES[category] : 252 } as CSSProperties;
  return (
    <div aria-hidden style={style} className="card-art">
      <span className="card-art-title">{title}</span>
      {children}
    </div>
  );
}
