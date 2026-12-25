import { Link } from '@tanstack/react-router';
import { useDeferredValue, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { garden as store, historyOf, useGarden } from '~/app/store';
import { openSheet, say } from '~/app/ui';
import { useViewDay } from '~/app/view';
import { dayNumber } from '~/core/dates';
import { currentSchedule, describeSchedule, scheduleInText, streakUnit } from '~/core/history';
import type { HabitRecord } from '~/core/types';
import { cn } from '~/lib/utils';
import { GripMark } from '../marks';
import { Bulb } from './bulb';
import { asksFor } from './dock';

const streakText = (habit: HabitRecord, streak: number) =>
  `${streak} ${streakUnit(currentSchedule(habit))}${streak === 1 ? '' : 's'}`;

/** The same day as a plain list. Drag the grip, or use the arrow keys on it. */
export function HabitList({ habits }: { habits: HabitRecord[] }) {
  const garden = useGarden();
  const day = useDeferredValue(useViewDay());
  const isToday = day === garden.today;
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; offset: number; height: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const origin = useRef(0);

  const move = (id: string, to: number) => {
    const ids = habits.map((habit) => habit.id);
    const from = ids.indexOf(id);
    if (to < 0 || to >= ids.length || to === from) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    const habit = habits[from]!;
    store.reorder(ids, `Moved ${habit.name}`);
    say(`${habit.name}, position ${to + 1} of ${ids.length}`);
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    move(habits[index]!.id, index + step);
    const grip = event.currentTarget as HTMLElement;
    requestAnimationFrame(() => grip.focus());
  };
  const onDown = (event: PointerEvent, index: number) => {
    if (event.button !== 0) return;
    const row = (event.currentTarget as HTMLElement).closest('li')!;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    origin.current = event.clientY;
    setDrag({ id: habits[index]!.id, from: index, to: index, offset: 0, height: row.offsetHeight });
  };
  const onMove = (event: PointerEvent) => {
    if (!drag) return;
    const offset = event.clientY - origin.current;
    const to = Math.max(0, Math.min(habits.length - 1, drag.from + Math.round(offset / drag.height)));
    setDrag({ ...drag, offset, to });
  };
  const onUp = () => {
    if (!drag) return;
    move(drag.id, drag.to);
    setDrag(null);
  };

  return (
    <ul ref={list} data-dock className='mx-auto w-full max-w-2xl px-3 pb-6 md:px-6' aria-label='Habits'>
      {habits.map((habit, index) => {
        const history = historyOf(habit, garden);
        const at = Math.max(0, dayNumber(day) - history.start);
        const lifted = drag?.id === habit.id;
        const shift =
          drag && !lifted
            ? index > drag.from && index <= drag.to
              ? -drag.height
              : index < drag.from && index >= drag.to
                ? drag.height
                : 0
            : 0;
        const asked = asksFor(habit, history.status[dayNumber(day) - history.start], day);
        return (
          <li
            key={habit.id}
            style={{ transform: `translateY(${lifted ? drag.offset : shift}px)` }}
            className={cn(
              'relative flex items-center gap-2 border-b py-2.5',
              drag && !lifted && 'transition-transform duration-200',
              lifted && 'z-10 rounded-md border-transparent bg-card shadow-lg'
            )}
          >
            <button
              type='button'
              aria-label={`Move ${habit.name}. Use the up and down arrow keys.`}
              onKeyDown={(event) => onKeyDown(event, index)}
              onPointerDown={(event) => onDown(event, index)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => setDrag(null)}
              className='grid h-12 w-9 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground active:cursor-grabbing'
            >
              <GripMark />
            </button>
            <Link to='/habit/$id' params={{ id: habit.id }} className='min-w-0 flex-1 rounded-md py-0.5 hover:underline'>
              <span className='block truncate font-semibold'>{habit.name}</span>
              <span className='numerals block truncate text-sm text-muted-foreground'>
                {asked ? describeSchedule(currentSchedule(habit)) : `Resting, ${scheduleInText(currentSchedule(habit))}`}
              </span>
            </Link>
            <span className='numerals w-20 shrink-0 text-right text-[0.8125rem] leading-snug text-muted-foreground'>
              <span className='block text-sm font-semibold text-foreground'>{streakText(habit, history.streak[at] ?? 0)}</span>
              strength {Math.round(history.strength[at] ?? 0)}
            </span>
            <Bulb
              habit={habit}
              day={day}
              isToday={isToday}
              timer={garden.timers[habit.id]}
              size={48}
              onPaper
              onHold={() => openSheet({ type: 'day', habitId: habit.id, day })}
            />
          </li>
        );
      })}
    </ul>
  );
}
