'use client';

// Changing the name other players see. The database decides whether a name can
// be used (supabase/010_account_fixes.sql), so no word list is sent to browsers.

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { RenameOutcome } from '@/hooks/useArcadeSupabaseSync';

const PROBLEMS = {
  refused: 'That name can’t be used here. Please pick another one.',
  failed: 'Your name could not be saved just now. Please try again.',
};

export function UsernameForm({
  current,
  onRename,
}: {
  current: string;
  onRename: (name: string) => Promise<RenameOutcome>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [saved, setSaved] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const wanted = name.trim();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!wanted || saving) return;
    if (wanted === current) {
      setOpen(false);
      return;
    }
    setSaving(true);
    setProblem(null);
    const outcome = await onRename(wanted);
    setSaving(false);
    if (outcome === 'saved') {
      setSaved(true);
      setOpen(false);
      return;
    }
    setProblem(outcome);
    input.current?.focus();
  };

  if (!open) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            setName(current);
            setProblem(null);
            setSaved(false);
            setOpen(true);
          }}
        >
          Change name
        </Button>
        <span role="status" className="text-sm text-ink-muted">
          {saved && 'Your name was changed.'}
        </span>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="animate-rise-in mt-3 space-y-3 rounded-card border border-line bg-surface-2 p-3"
    >
      <label className="block text-sm font-semibold text-ink">
        Username
        <input
          ref={input}
          type="text"
          autoFocus
          value={name}
          onChange={event => {
            setName(event.target.value);
            setProblem(null);
          }}
          autoComplete="off"
          maxLength={32}
          aria-invalid={problem !== null}
          aria-describedby={problem ? 'username-problem' : undefined}
          className="mt-1.5 h-10 w-full rounded-control border border-line bg-surface px-3 text-ink transition-colors hover:border-line-strong focus:border-brand/60 focus:outline-none"
        />
      </label>
      {problem && (
        <p
          id="username-problem"
          role="alert"
          className="rounded-control border border-bad/30 bg-bad-dim px-3 py-2 text-sm text-bad"
        >
          {PROBLEMS[problem]}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={!wanted || saving}>
          {saving ? 'Saving...' : 'Save name'}
        </Button>
        <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
