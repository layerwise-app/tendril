import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { colorById } from '~/config/tendril';
import { garden } from '~/app/store';
import type { RunningTimer } from '~/app/idb';
import { playCheck } from '~/app/sound';
import { bringForward } from '~/app/ui';
import type { Day } from '~/core/dates';
import { isDone, type HabitRecord, type Mark } from '~/core/types';
import { cn } from '~/lib/utils';
import { InkBlot, PlayMark, TickMark } from '../marks';

/** What 1 press does for each kind of habit. */
export function press(habit: HabitRecord, day: Day, isToday: boolean) {
  const mark = habit.entries.get(day)?.mark ?? null;
  const running = garden.get().timers[habit.id];
  if (running) {
    garden.stopTimer(habit.id);
    return;
  }
  if (isDone(mark)) {
    garden.setMark(habit, day, null, `Cleared ${habit.name}`);
    playCheck(false);
    return;
  }
  if (habit.kind === 'timer' && isToday) {
    garden.startTimer(habit, day, mark?.t === 'amount' ? mark.n : 0);
    playCheck(true);
    return;
  }
  const next: Mark =
    habit.kind === 'number' || habit.kind === 'timer'
      ? { t: 'amount', n: habit.goal, goal: habit.goal }
      : { t: 'done' };
  garden.setMark(habit, day, next, `Checked ${habit.name}`);
  playCheck(true);
}

const useClock = (running: boolean) => {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => redraw((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
};

const clock = (minutes: number) => {
  const seconds = Math.floor(minutes * 60 + 0.001);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export const round = (value: number) => String(Math.round(value * 10) / 10);

/**
 * The check. A quick press marks the day; holding it opens the day for an
 * exact amount, a note, or a skip.
 */
export function Bulb({
  habit,
  day,
  isToday,
  quiet = false,
  timer,
  size = 60,
  onPaper = false,
  onHold,
  shortcut
}: {
  habit: HabitRecord;
  day: Day;
  isToday: boolean;
  /** Not asked for on this day. */
  quiet?: boolean;
  timer?: RunningTimer;
  size?: number;
  onPaper?: boolean;
  onHold?: () => void;
  shortcut?: number;
}) {
  const color = colorById(habit.color);
  const mark = habit.entries.get(day)?.mark ?? null;
  const done = isDone(mark);
  const running = isToday && timer !== undefined;
  useClock(running);
  const elapsed = running ? garden.elapsed(timer) : 0;
  const amount = running ? elapsed : mark?.t === 'amount' ? mark.n : 0;
  const held = useRef(false);
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const level = done ? 0 : Math.min(1, amount / habit.goal);
  const small = size < 52;

  // A finished timer logs itself.
  const complete = running && elapsed >= habit.goal;
  useEffect(() => {
    if (!complete) return;
    garden.stopTimer(habit.id);
    playCheck(true);
  }, [complete, habit.id]);

  const state = running
    ? `running, ${clock(elapsed)} of ${habit.goal} minutes`
    : done
      ? 'done'
      : mark?.t === 'skip'
        ? 'skipped'
        : mark?.t === 'slip'
          ? 'slipped'
          : amount
            ? `${round(amount)} of ${habit.goal} ${habit.kind === 'timer' ? 'minutes' : habit.unit}`
            : 'not done';

  return (
    <button
      type='button'
      className={cn('bulb', onPaper && 'on-paper')}
      aria-pressed={done}
      aria-label={`${habit.name}, ${state}`}
      aria-keyshortcuts={shortcut ? String(shortcut) : undefined}
      data-quiet={quiet}
      data-running={running}
      style={
        {
          '--size': `${size}px`,
          '--flower': `light-dark(${color.day}, ${color.night})`,
          '--on-flower': `light-dark(${color.onDay}, ${color.onNight})`,
          '--level': level
        } as CSSProperties
      }
      onPointerDown={(event) => {
        bringForward(habit.id);
        const box = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty('--x', `${event.clientX - box.left}px`);
        event.currentTarget.style.setProperty('--y', `${event.clientY - box.top}px`);
        held.current = false;
        clearTimeout(hold.current);
        if (onHold)
          hold.current = setTimeout(() => {
            held.current = true;
            onHold();
          }, 480);
      }}
      onPointerUp={() => clearTimeout(hold.current)}
      onPointerLeave={() => clearTimeout(hold.current)}
      onPointerCancel={() => clearTimeout(hold.current)}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (held.current) {
          held.current = false;
          return;
        }
        if (event.detail === 0) {
          // From the keyboard the ink starts in the middle.
          event.currentTarget.style.removeProperty('--x');
          event.currentTarget.style.removeProperty('--y');
        }
        bringForward(habit.id);
        press(habit, day, isToday);
      }}
    >
      <span className='level' />
      <InkBlot />
      <span className='face numerals text-sm font-semibold'>
        {done ? (
          <TickMark size={small ? 22 : 28} />
        ) : running ? (
          <span className={cn('text-soil-foreground', onPaper && 'text-foreground')}>{clock(elapsed)}</span>
        ) : mark?.t === 'skip' ? (
          'Skip'
        ) : mark?.t === 'slip' ? (
          'Slip'
        ) : habit.kind === 'timer' && isToday ? (
          <PlayMark />
        ) : habit.kind === 'number' || habit.kind === 'timer' ? (
          <span className={cn(level > 0.4 && 'text-soil-foreground', level > 0.4 && onPaper && 'text-foreground')}>
            {amount ? round(amount) : habit.goal}
          </span>
        ) : null}
      </span>
    </button>
  );
}
