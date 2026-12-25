import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { LIMITS } from '~/config/tendril';
import { garden, useGarden } from '~/app/store';
import type { Day } from '~/core/dates';
import { formatDate, formatWeekday } from '~/core/dates';
import { isDone, type HabitRecord, type Mark } from '~/core/types';
import { cn } from '~/lib/utils';
import { round } from '../garden/bulb';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field, Textarea } from '../ui/field';
import { Stepper } from './habit-form';

/** 1 day of 1 habit: what happened, how much, and a note. */
export function DaySheet({ habit, day, onClose }: { habit: HabitRecord; day: Day; onClose: () => void }) {
  const { today } = useGarden();
  const entry = habit.entries.get(day);
  const mark = entry?.mark ?? null;
  const [note, setNote] = useState(entry?.note ?? '');
  const latest = useRef({ note, habit, day });
  latest.current = { note, habit, day };
  const counted = habit.kind === 'number' || habit.kind === 'timer';
  const amount = mark?.t === 'amount' ? mark.n : isDone(mark) ? habit.goal : 0;
  const unit = habit.kind === 'timer' ? 'minutes' : habit.unit;

  const saveNote = () => {
    const { note: text, habit: current, day: when } = latest.current;
    if (text.trim() !== (current.entries.get(when)?.note ?? '')) garden.setNote(current, when, text.trim());
  };
  // A note is kept however the sheet closes.
  useEffect(() => saveNote, []);

  const choose = (next: Mark | null, label: string) => garden.setMark(habit, day, next, label);
  const full: Mark = counted ? { t: 'amount', n: habit.goal, goal: habit.goal } : { t: 'done' };
  const options: { label: string; on: boolean; mark: Mark | null; said: string }[] = [
    { label: habit.kind === 'avoid' ? 'Stayed clear' : 'Done', on: isDone(mark), mark: full, said: `Checked ${habit.name}` },
    ...(habit.kind === 'avoid' ? [{ label: 'Slipped', on: mark?.t === 'slip', mark: { t: 'slip' } as Mark, said: `Marked a slip for ${habit.name}` }] : []),
    { label: 'Skip', on: mark?.t === 'skip', mark: { t: 'skip' }, said: `Skipped ${habit.name}` },
    { label: 'Empty', on: !mark, mark: null, said: `Cleared ${habit.name}` }
  ];

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={habit.name}
      description={day === today ? `Today, ${formatDate(day)}` : `${formatWeekday(day)}, ${formatDate(day)}`}
    >
      <div className='grid gap-6'>
        <div className='flex flex-wrap gap-2' role='group' aria-label='What happened'>
          {options.map((option) => (
            <button
              key={option.label}
              type='button'
              aria-pressed={option.on}
              onClick={() => choose(option.mark, option.said)}
              className={cn(
                'h-11 rounded-full px-4.5 text-[0.9375rem] font-semibold transition-colors',
                option.on ? 'bg-primary text-primary-foreground' : 'shadow-[inset_0_0_0_1.5px_var(--input)] hover:bg-foreground/6'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {mark?.t === 'skip' ? <p className='-mt-2 text-sm text-muted-foreground'>A skipped day costs no strength and keeps the streak.</p> : null}

        {counted ? (
          <Field label='How much?' htmlFor='day-amount'>
            <div className='flex flex-wrap items-center gap-3'>
              <Stepper
                id='day-amount'
                label={unit || 'amount'}
                value={amount}
                min={0}
                max={LIMITS.amount}
                step={habit.goal >= 20 ? 5 : 1}
                onChange={(n) =>
                  choose(n ? { t: 'amount', n, goal: mark?.t === 'amount' ? mark.goal : habit.goal } : null, `Set ${habit.name} to ${round(n)}`)
                }
              />
              <span className='text-muted-foreground'>
                of {round(mark?.t === 'amount' ? mark.goal : habit.goal)} {unit}
              </span>
            </div>
          </Field>
        ) : null}

        <Field label='Note' htmlFor='day-note'>
          <Textarea id='day-note' maxLength={LIMITS.note} value={note} onChange={(event) => setNote(event.target.value)} onBlur={saveNote} placeholder='Anything worth remembering' />
          <p className={cn('numerals text-right text-sm text-muted-foreground', note.length >= LIMITS.note && 'font-semibold text-foreground')}>
            {note.length} of {LIMITS.note}
          </p>
        </Field>

        <div className='flex items-center justify-between gap-3'>
          <Button asChild variant='link' size='text'>
            <Link to='/habit/$id' params={{ id: habit.id }} onClick={onClose}>
              Open {habit.name}
            </Link>
          </Button>
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </Dialog>
  );
}
