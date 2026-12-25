import type { Schedule } from '~/config/tendril';
import { dayFrom, dayNumber, weekdayOf, type Day } from './dates';
import { currentSchedule } from './history';
import type { HabitRecord } from './types';

const CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** Evenly spaced weekdays for "times a week", starting on Monday. */
export const spreadDays = (times: number): number[] =>
  Array.from({ length: times }, (_, i) => (1 + Math.floor((i * 7) / times)) % 7).sort();

function rule(schedule: Schedule): string {
  switch (schedule.type) {
    case 'daily':
      return 'FREQ=DAILY';
    case 'interval':
      return `FREQ=DAILY;INTERVAL=${schedule.days}`;
    case 'weekdays':
      return `FREQ=WEEKLY;BYDAY=${[...schedule.days].sort().map((day) => CODES[day]).join()}`;
    case 'perWeek':
      return schedule.times === 7
        ? 'FREQ=DAILY'
        : `FREQ=WEEKLY;BYDAY=${spreadDays(schedule.times).map((day) => CODES[day]).join()}`;
  }
}

function firstDay(schedule: Schedule, today: Day): Day {
  const days = schedule.type === 'weekdays' ? schedule.days : schedule.type === 'perWeek' ? spreadDays(schedule.times) : null;
  if (!days) return today;
  let number = dayNumber(today);
  while (!days.includes(weekdayOf(number))) number++;
  return dayFrom(number);
}

const escape = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

/** Lines hold at most 75 bytes; longer ones continue after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = '';
      size = 0;
    }
    part += char;
    size += bytes;
  }
  return [...parts, part].join('\r\n ');
}

/**
 * A repeating event for the person's own calendar. Times have no zone, so
 * 9:00 AM stays 9:00 AM wherever they are.
 */
export function habitCalendar(habit: HabitRecord, today: Day, now: Date): string {
  const schedule = currentSchedule(habit);
  const day = firstDay(schedule, today).replaceAll('-', '');
  const [hour, minute] = habit.reminder.split(':') as [string, string];
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const goal =
    habit.kind === 'number' ? `${habit.goal} ${habit.unit}`.trim() : habit.kind === 'timer' ? `${habit.goal} minutes` : '';
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Tendril//Habit reminder//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${habit.id}@tendril.invalid`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${day}T${hour}${minute}00`,
      'DURATION:PT10M',
      `RRULE:${rule(schedule)}`,
      `SUMMARY:${escape(habit.name)}`,
      ...(goal ? [`DESCRIPTION:${escape(`Goal: ${goal}`)}`] : []),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escape(habit.name)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
