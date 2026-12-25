import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { historyOf, useGarden } from '~/app/store';
import { openSheet } from '~/app/ui';
import { viewDay } from '~/app/view';
import { dayNumber, type Day } from '~/core/dates';
import { Status } from '~/core/history';
import type { HabitRecord } from '~/core/types';
import { cn } from '~/lib/utils';
import { PlusMark } from '../marks';
import { Bulb } from './bulb';

/** Whether the day asks for this habit, or already has something on it. */
export function asksFor(habit: HabitRecord, status: number | undefined, day: Day): boolean {
  if (habit.entries.get(day)?.mark) return true;
  return status === Status.Open || status === Status.Missed;
}

/** The day's habits first, then the ones that are resting. */
export function dayOrder(habits: HabitRecord[], garden: ReturnType<typeof useGarden>, day: Day) {
  const asked: HabitRecord[] = [];
  const quiet: HabitRecord[] = [];
  for (const habit of habits) {
    const history = historyOf(habit, garden);
    (asksFor(habit, history.status[dayNumber(day) - history.start], day) ? asked : quiet).push(habit);
  }
  return { asked, quiet };
}

/** While the tape is moving the plants come first; the dock follows 8 times a second. */
function useCalmDay(): Day {
  const [day, setDay] = useState(viewDay.get);
  useEffect(() => {
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      clearTimeout(timer);
      const wait = last + 125 - performance.now();
      if (wait > 0) timer = setTimeout(follow, wait);
      else {
        last = performance.now();
        setDay(viewDay.get());
      }
    };
    follow();
    const stop = viewDay.subscribe(follow);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);
  return day;
}

export function Dock({ habits }: { habits: HabitRecord[] }) {
  const garden = useGarden();
  const day = useDeferredValue(useCalmDay());
  const isToday = day === garden.today;
  const { asked, quiet } = dayOrder(habits, garden, day);
  const list = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = list.current!;
    const measure = new ResizeObserver(() => setWidth(element.clientWidth));
    measure.observe(element);
    return () => measure.disconnect();
  }, []);
  // With room for everyone, each bulb sits right under its own plant.
  const aligned = width >= 640 && (width - 80) / habits.length >= 88;
  const shown = aligned ? habits : [...asked, ...quiet];
  const resting = new Set(quiet);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
    if (!step || !(event.target instanceof HTMLElement) || !event.target.matches('.bulb')) return;
    const bulbs = [...(list.current?.querySelectorAll<HTMLElement>('.bulb') ?? [])];
    const next = bulbs[bulbs.indexOf(event.target) + step];
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    next.focus();
  };

  return (
    <ul
      ref={list}
      onKeyDown={onKeyDown}
      aria-label={isToday ? 'Habits today' : 'Habits on this day'}
      data-dock
      style={aligned ? { gridTemplateColumns: `repeat(${habits.length}, minmax(88px, 260px))` } : undefined}
      className={cn(
        'grid max-h-[max(9rem,min(42dvh,100dvh-28rem))] w-full justify-center gap-y-3 overflow-y-auto overscroll-contain pt-2 pb-3 [scrollbar-width:none]',
        aligned ? 'px-10 pb-6' : 'mx-auto max-w-md grid-cols-4 gap-x-1 px-3 sm:max-w-none sm:grid-cols-[repeat(auto-fill,6rem)]'
      )}
    >
      {shown.map((habit, index) => {
        const isQuiet = resting.has(habit);
        return (
          <li key={habit.id} className='grid content-start justify-items-center gap-1.5'>
            <Bulb
              habit={habit}
              day={day}
              isToday={isToday}
              quiet={isQuiet}
              timer={garden.timers[habit.id]}
              onHold={() => openSheet({ type: 'day', habitId: habit.id, day })}
              shortcut={index < 9 ? index + 1 : undefined}
            />
            <button
              type='button'
              onClick={() => openSheet({ type: 'day', habitId: habit.id, day })}
              aria-label={`Open the day for ${habit.name}`}
              className={cn(
                'line-clamp-2 min-h-8 w-full max-w-28 rounded-sm px-0.5 text-center text-[0.8125rem] leading-[1.2] font-medium hyphens-auto [overflow-wrap:anywhere] hover:underline',
                isQuiet && 'text-soil-muted'
              )}
            >
              {habit.name}
            </button>
          </li>
        );
      })}
      <li className='grid content-start justify-items-center gap-1.5 md:hidden'>
        <button
          type='button'
          aria-label='New habit'
          onClick={() => openSheet({ type: 'new' })}
          className='grid size-15 place-items-center rounded-full text-soil-muted outline-[1.5px] -outline-offset-2 outline-soil-line transition-colors hover:text-soil-foreground'
          style={{ outlineStyle: 'dashed' }}
        >
          <PlusMark />
        </button>
        <span aria-hidden className='text-[0.8125rem] leading-[1.2] font-medium text-soil-muted'>
          New
        </span>
      </li>
    </ul>
  );
}
