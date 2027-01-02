// ===== src/components/arcade/HubNotifications.tsx =====
'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';

export type HubNotificationType = 'achievement' | 'challenge' | 'levelup';

export interface HubNotification {
  id: string;
  type: HubNotificationType;
  title: string;
  message: string;
  timestamp: Date;
}

const STYLES: Record<
  HubNotificationType,
  { icon: IconName; accent: string; ring: string }
> = {
  achievement: {
    icon: 'medal',
    accent: 'bg-coin-dim text-coin',
    ring: 'border-coin/30',
  },
  challenge: { icon: 'target', accent: 'bg-good-dim text-good', ring: 'border-good/30' },
  levelup: {
    icon: 'sparkle',
    accent: 'bg-brand-dim text-brand-bright',
    ring: 'border-brand/40',
  },
};

interface HubNotificationsProps {
  /** Oldest first. The ones that do not fit wait their turn. */
  notifications: HubNotification[];
  onDismiss: (id: string) => void;
  /** `page` sits at the foot of the hub. `bar` takes the place of a running
   *  game's title, so that it covers neither the screen nor a button. */
  place?: 'page' | 'bar';
}

/** One notice. Its time starts when it comes on screen, not when it was raised. */
function Notice({
  notification,
  waiting,
  bar,
  onDismiss,
}: {
  notification: HubNotification;
  waiting: number;
  bar: boolean;
  onDismiss: (id: string) => void;
}) {
  const style = STYLES[notification.type];
  const [life] = useState(bar && waiting > 0 ? 3000 : 5000);
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss.current(notification.id), life);
    return () => window.clearTimeout(timer);
  }, [life, notification.id]);

  return (
    <div
      className={cn(
        'animate-slide-in-right pointer-events-auto flex w-full items-center border bg-surface-2',
        !bar && 'sheen',
        style.ring,
        bar ? 'gap-2 rounded-lg px-2 py-0.5' : 'gap-3 rounded-card p-3 shadow-pop'
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg',
          style.accent,
          bar ? 'h-6 w-6 max-sm:hidden' : 'h-10 w-10'
        )}
      >
        <Icon name={style.icon} size={bar ? 13 : 20} />
      </span>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'font-bold leading-tight text-ink',
            bar ? 'truncate text-xs' : 'text-sm'
          )}
        >
          {notification.title}
        </div>
        <div
          className={cn(
            'text-ink-muted',
            bar ? 'truncate text-[11px] leading-tight' : 'mt-0.5 text-xs leading-relaxed'
          )}
        >
          {notification.message}
        </div>
      </div>
      {bar && waiting > 0 && (
        <span className="shrink-0 text-[10px] font-bold text-ink-muted">+{waiting}</span>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(notification.id)}
        className={cn(
          '-mr-1 shrink-0 self-start rounded-lg p-1 text-ink-faint transition-colors hover:text-ink',
          // In a phone's title bar the words need the room; it leaves by itself.
          bar && 'max-sm:sr-only'
        )}
      >
        <Icon name="close" size={bar ? 12 : 14} />
      </button>
    </div>
  );
}

export function HubNotifications({
  notifications,
  onDismiss,
  place = 'page',
}: HubNotificationsProps) {
  if (notifications.length === 0) return null;

  const bar = place === 'bar';
  const shown = notifications.slice(0, bar ? 1 : 2);

  return (
    <div
      aria-live="polite"
      className={cn(
        'pointer-events-none flex flex-col gap-2',
        bar
          ? 'w-full min-w-0'
          : 'fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 sm:left-auto sm:right-4 sm:w-80'
      )}
    >
      {shown.map(notification => (
        <Notice
          key={notification.id}
          notification={notification}
          waiting={notifications.length - shown.length}
          bar={bar}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
