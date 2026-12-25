import { useState, type KeyboardEvent } from 'react';
import { colorById } from '~/config/tendril';
import { addDays, dayFrom, dayNumber, formatDate, formatMonth, WEEKDAYS, weekdayOf, type Day } from '~/core/dates';
import { Status, type History } from '~/core/history';
import { isDone, type HabitRecord } from '~/core/types';
import { cn } from '~/lib/utils';
import { openSheet } from '~/app/ui';
import { BackMark, NextMark } from '../marks';
import { Button } from '../ui/button';

const WORDS: Record<number, string> = {
  [Status.Off]: 'not scheduled',
  [Status.Done]: 'done',
  [Status.Missed]: 'missed',
  [Status.Rest]: 'day off',
  [Status.Open]: 'open',
  [Status.Extra]: 'done, extra'
};

/** A month at a time. Every day opens, so the past can be put right. */
export function HabitCalendar({ habit, history, today, weekStart }: { habit: HabitRecord; history: History; today: Day; weekStart: number }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [focus, setFocus] = useState<Day | null>(null);
  const first = `${month}-01`;
  const lead = (weekdayOf(dayNumber(first)) - weekStart + 7) % 7;
  const next = addDays(first, 32).slice(0, 7);
  const count = dayNumber(`${next}-01`) - dayNumber(first);
  const color = colorById(habit.color);
  const tab = focus?.startsWith(month) ? focus : today.startsWith(month) ? today : first;

  const keys = (event: KeyboardEvent, day: Day) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const target = addDays(day, step);
    if (target > today) return;
    setFocus(target);
    setMonth(target.slice(0, 7));
    const table = (event.currentTarget as HTMLElement).closest('[data-calendar]');
    requestAnimationFrame(() => table?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus());
  };

  return (
    <div data-calendar>
      <div className='mb-3 flex items-center justify-between'>
        <h3 className='text-lg' aria-live='polite'>{formatMonth(first)}</h3>
        <div className='flex'>
          <Button variant='quiet' size='square' aria-label='Month before' onClick={() => setMonth(addDays(first, -1).slice(0, 7))}>
            <BackMark />
          </Button>
          <Button variant='quiet' size='square' aria-label='Month after' disabled={next > today.slice(0, 7)} onClick={() => setMonth(next)}>
            <NextMark />
          </Button>
        </div>
      </div>
      <div className='numerals grid grid-cols-7 justify-items-center gap-y-1'>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className='pb-1 text-[0.8125rem] font-medium text-muted-foreground' aria-hidden>
            {WEEKDAYS[(i + weekStart) % 7]!.slice(0, 3)}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => <span key={`gap-${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const day = dayFrom(dayNumber(first) + i);
          const status = history.status[dayNumber(day) - history.start];
          const entry = habit.entries.get(day);
          const done = isDone(entry?.mark);
          const partial = entry?.mark?.t === 'amount' && !done;
          const future = day > today;
          return (
            <button
              key={day}
              type='button'
              data-day={day}
              disabled={future}
              tabIndex={day === tab ? 0 : -1}
              onKeyDown={(event) => keys(event, day)}
              onClick={() => openSheet({ type: 'day', habitId: habit.id, day })}
              aria-label={`${formatDate(day)}, ${status === undefined ? 'before this habit' : WORDS[status]}${entry?.note ? ', has a note' : ''}`}
              className={cn(
                'relative grid size-10 place-items-center rounded-full text-[0.9375rem] transition-[scale] active:scale-90',
                future && 'text-muted-foreground/45',
                !done && !future && 'hover:bg-foreground/8',
                status === Status.Missed && 'text-foreground shadow-[inset_0_0_0_1.5px_var(--input)]',
                status === Status.Rest && 'outline-[1.5px] -outline-offset-2 outline-input [outline-style:dashed]',
                (status === Status.Off || status === undefined) && !done && 'text-muted-foreground',
                day === today && 'font-bold underline decoration-2 underline-offset-3'
              )}
              style={done ? { background: `light-dark(${color.day}, ${color.night})`, color: `light-dark(${color.onDay}, ${color.onNight})` } : undefined}
            >
              {i + 1}
              {partial ? <span className='absolute bottom-1 h-[3px] w-4 rounded-full' style={{ background: `light-dark(${color.day}, ${color.night})` }} /> : null}
              {entry?.note ? <span className='absolute top-0.5 right-0.5 size-2 rounded-full bg-foreground ring-2 ring-background' /> : null}
            </button>
          );
        })}
      </div>
      <p className='mt-3 text-sm text-muted-foreground'>Filled days are done, ringed days were missed, and dashed days were off. Choose any day to change it.</p>
    </div>
  );
}
