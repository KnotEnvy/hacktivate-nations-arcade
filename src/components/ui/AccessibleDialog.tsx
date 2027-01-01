'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

interface AccessibleDialogProps {
  children: ReactNode;
  titleId: string;
  onClose: () => void;
  className?: string;
  overlayClassName?: string;
  testId?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AccessibleDialog({
  children,
  titleId,
  onClose,
  className = '',
  overlayClassName = '',
  testId,
}: AccessibleDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  // Read while rendering: a field with autoFocus takes focus before effects run,
  // and focus would then be "restored" to something inside the closed dialog.
  const [previousFocus] = useState(() =>
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  );
  // Parents pass a new function each render; focus must not jump back for it.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    const firstFocusable = dialog?.querySelector<HTMLElement>(FOCUSABLE);
    (firstFocusable ?? dialog)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [previousFocus]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 ${overlayClassName}`}
      data-testid={testId}
      onMouseDown={event => {
        if (event.target !== event.currentTarget) return;
        // Otherwise the press itself moves focus to the page, after it was
        // given back to whatever opened the dialog.
        event.preventDefault();
        onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={className}
      >
        {children}
      </div>
    </div>
  );
}
