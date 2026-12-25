import { useNavigate } from '@tanstack/react-router';
import { useRef, useState, type ReactNode } from 'react';
import { colorById, speciesById } from '~/config/tendril';
import { download, fileName, sharePicture } from '~/app/download';
import { vinePicture } from '~/app/picture';
import { garden as store, historyOf, useGarden } from '~/app/store';
import { openSheet } from '~/app/ui';
import { useViewDay } from '~/app/view';
import { addDays, dayNumber, formatDate, WEEKDAYS } from '~/core/dates';
import { currentSchedule, describeSchedule, scheduleInText, STRENGTH_EXPLAINED, streakUnit } from '~/core/history';
import { habitCalendar } from '~/core/ics';
import { weekdayRates } from '~/core/reflect';
import type { HabitRecord } from '~/core/types';
import { Bulb, round } from '../garden/bulb';
import { PlantCanvas } from '../garden/plant-canvas';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field, FormError, Input } from '../ui/field';
import { HabitCalendar } from './calendar';
import { StrengthChart } from './strength-chart';
import { useTheme } from 'next-themes';

const Section = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <section className='border-t py-7'>
    <div className='mb-4 flex items-baseline justify-between gap-3'>
      <h2 className='text-xl'>{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

export function goalText(habit: HabitRecord): string {
  const schedule = currentSchedule(habit);
  if (habit.kind === 'number') return `${round(habit.goal)} ${habit.unit}, ${scheduleInText(schedule)}`;
  if (habit.kind === 'timer') return `${round(habit.goal)} minutes, ${scheduleInText(schedule)}`;
  return describeSchedule(schedule);
}

export function HabitPanel({ habit, heading: Heading = 'h1' }: { habit: HabitRecord; heading?: 'h1' | 'h2' }) {
  const garden = useGarden();
  const day = useViewDay();
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const history = historyOf(habit, garden);
  const species = speciesById(habit.species);
  const color = colorById(habit.color);
  const flower = `light-dark(${color.day}, ${color.night})`;
  const at = dayNumber(day) - history.start;
  const streak = history.streak[at] ?? 0;
  const unit = streakUnit(currentSchedule(habit));
  const [asking, setAsking] = useState(false);
  const breaks = garden.breaks.filter((item) => item.habitId === habit.id || item.habitId === null);
  const notes = [...habit.entries].filter(([, entry]) => entry.note).sort(([a], [b]) => (a < b ? 1 : -1));
  const [allNotes, setAllNotes] = useState(false);
  const rates = weekdayRates(habit, history);
  const best = Math.max(0, ...rates.map((item) => item.rate ?? 0));
  const order = Array.from({ length: 7 }, (_, i) => (i + garden.preferences.weekStart) % 7);

  return (
    <article className='mx-auto w-full max-w-xl px-5 pb-10 md:px-8'>
      <header className='grid grid-cols-[1fr_auto] items-end gap-3 pt-3 pb-6'>
        <div className='relative z-1 min-w-0 self-start pt-3'>
          <Heading className='text-[2rem] [overflow-wrap:anywhere] md:text-4xl'>{habit.name}</Heading>
          <p className='mt-2'>
            <span className='latin text-lg'>{species.latin}</span>
          </p>
          <p className='numerals max-w-36 text-[0.9375rem] text-muted-foreground sm:max-w-none'>{goalText(habit)}</p>
          <dl className='numerals mt-6 flex gap-7'>
            <div className='flex flex-col-reverse'>
              <dt className='text-sm text-muted-foreground'>strength</dt>
              <dd className='text-5xl leading-none font-extrabold tracking-tight'>{Math.round(history.strength[at] ?? 0)}</dd>
            </div>
            <div className='flex flex-col-reverse'>
              <dt className='text-sm text-muted-foreground'>{unit === 'time' ? 'in a row' : `${unit} streak`}</dt>
              <dd className='text-5xl leading-none font-extrabold tracking-tight'>{streak}</dd>
            </div>
          </dl>
          <div className='mt-6 flex items-center gap-3'>
            <Bulb
              habit={habit}
              day={day}
              isToday={day === garden.today}
              timer={garden.timers[habit.id]}
              onPaper
              onHold={() => openSheet({ type: 'day', habitId: habit.id, day })}
            />
            <Button variant='outline' size='sm' onClick={() => openSheet({ type: 'day', habitId: habit.id, day })}>
              Edit day
            </Button>
          </div>
        </div>
        <PlantCanvas history={history} species={habit.species} color={habit.color} width={350} height={330} className='pointer-events-none -mr-16 -ml-38' />
      </header>

      <Section title='Strength'>
        <StrengthChart history={history} today={garden.today} color={flower} />
        <p className='mt-4 text-[0.9375rem] text-muted-foreground'>{STRENGTH_EXPLAINED}</p>
        <p className='numerals mt-3 text-[0.9375rem]'>
          Longest streak: {history.longest} {history.longest === 1 ? unit : `${unit}s`}. Done {history.total} {history.total === 1 ? 'time' : 'times'} since {formatDate(habit.start)}.
        </p>
      </Section>

      <Section title='Calendar'>
        <HabitCalendar habit={habit} history={history} today={garden.today} weekStart={garden.preferences.weekStart} />
      </Section>

      <Section title='Best weekdays'>
        {history.total ? (
          <ul className='numerals grid gap-2.5'>
            {order.map((weekday) => {
              const { rate, done, asked } = rates[weekday]!;
              return (
                <li key={weekday} className='grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 text-[0.9375rem]'>
                  <span className={rate !== null && rate === best ? 'font-bold' : ''}>{WEEKDAYS[weekday]}</span>
                  <span className='h-3 overflow-hidden rounded-full bg-muted'>
                    <span className='block h-full rounded-full' style={{ width: `${(rate ?? 0) * 100}%`, background: rate === best ? flower : 'var(--chart-2)' }} />
                  </span>
                  <span className='text-right text-muted-foreground'>
                    {rate === null ? 'off' : `${Math.round(rate * 100)}%`}
                    <span className='sr-only'>{rate === null ? '' : `, ${done} of ${asked}`}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className='text-muted-foreground'>After the first few checks, this shows which days work best.</p>
        )}
      </Section>

      <Section title='Notes'>
        {notes.length ? (
          <>
            <ul className='grid gap-4'>
              {(allNotes ? notes : notes.slice(0, 5)).map(([when, entry]) => (
                <li key={when}>
                  <button type='button' onClick={() => openSheet({ type: 'day', habitId: habit.id, day: when })} className='w-full rounded-sm text-left hover:underline'>
                    <span className='block text-sm text-muted-foreground'>{formatDate(when)}</span>
                    <span className='[overflow-wrap:anywhere]'>{entry.note}</span>
                  </button>
                </li>
              ))}
            </ul>
            {notes.length > 5 && !allNotes ? (
              <Button variant='link' size='text' className='mt-4' onClick={() => setAllNotes(true)}>
                Show all {notes.length} notes
              </Button>
            ) : null}
          </>
        ) : (
          <p className='text-muted-foreground'>No notes yet. Add 1 to any day from the calendar.</p>
        )}
      </Section>

      <Section title='Breaks'>
        <p className='mb-4 text-[0.9375rem] text-muted-foreground'>Going away or not well? Days in a break count neither for nor against.</p>
        {breaks.length ? (
          <ul className='mb-5 grid gap-2'>
            {breaks.map((item) => (
              <li key={item.id} className='flex items-center justify-between gap-3'>
                <span className='numerals'>
                  {formatDate(item.from)} to {formatDate(item.to)}
                  {item.habitId === null ? <span className='text-muted-foreground'>, all habits</span> : null}
                </span>
                <Button variant='link' size='text' className='text-sm' onClick={() => store.removeBreak(item)} aria-label={`Remove the break from ${formatDate(item.from)}`}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <BreakForm habitId={habit.id} />
      </Section>

      <Section title='Reminder'>
        <p className='mb-4 text-[0.9375rem] text-muted-foreground'>
          Adds a repeating event to your own calendar, and your calendar does the reminding. Tendril never sends notifications. If you change the schedule, add it again.
        </p>
        <div className='flex flex-wrap items-end gap-3'>
          <Field label='Time' htmlFor='reminder-time'>
            <Input id='reminder-time' type='time' className='w-36' value={habit.reminder} onChange={(event) => event.target.value && store.editHabit(habit.id, { reminder: event.target.value }, 'Changed the reminder time')} />
          </Field>
          <Button
            variant='outline'
            className='h-12'
            onClick={() => download(`${fileName(habit.name)}.ics`, habitCalendar(habit, garden.today, new Date()), 'text/calendar;charset=utf-8')}
          >
            Add to calendar
          </Button>
        </div>
      </Section>

      <Section title='This habit'>
        <div className='flex flex-wrap gap-2.5'>
          <Button variant='outline' onClick={() => openSheet({ type: 'edit', habitId: habit.id })}>
            Edit
          </Button>
          <Button
            variant='outline'
            onClick={async () => {
              const picture = await vinePicture([{ habit, history }], addDays(garden.today, -364), 365, resolvedTheme === 'dark' ? 'night' : 'day');
              if (picture) await sharePicture(`tendril-${fileName(habit.name)}.png`, picture);
            }}
          >
            Save its vine as a picture
          </Button>
          <Button variant='outline' onClick={() => store.editHabit(habit.id, { archived: !habit.archived }, `${habit.archived ? 'Brought back' : 'Archived'} ${habit.name}`)}>
            {habit.archived ? 'Bring back' : 'Archive'}
          </Button>
          <Button variant='danger' onClick={() => setAsking(true)}>
            Delete
          </Button>
        </div>
        <p className='mt-4 text-sm text-muted-foreground'>Archiving takes the plant out of the garden and keeps its whole history.</p>
      </Section>

      <Dialog open={asking} onOpenChange={setAsking} title={`Delete ${habit.name}?`} description={`This removes the plant, its ${history.total} ${history.total === 1 ? 'check' : 'checks'}, and its notes on every device. Undo works until you close the app.`}>
        <div className='flex flex-wrap justify-end gap-2.5'>
          <Button variant='outline' onClick={() => { setAsking(false); store.editHabit(habit.id, { archived: true }, `Archived ${habit.name}`); }}>
            Archive instead
          </Button>
          <Button
            variant='danger'
            onClick={() => {
              setAsking(false);
              store.deleteHabit(habit);
              void navigate({ to: '/' });
            }}
          >
            Delete
          </Button>
        </div>
      </Dialog>
    </article>
  );
}

export function BreakForm({ habitId }: { habitId: string | null }) {
  const { today } = useGarden();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 6));
  const [wrong, setWrong] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const id = habitId ? 'habit-break' : 'all-break';
  return (
    <form
      ref={form}
      className='flex flex-wrap items-end gap-3'
      onSubmit={(event) => {
        event.preventDefault();
        if (!from || !to || to < from) return setWrong(true);
        setWrong(false);
        store.addBreak(habitId, from, to);
      }}
    >
      <Field label='First day' htmlFor={`${id}-from`}>
        <Input id={`${id}-from`} type='date' className='w-40' value={from} onChange={(event) => setFrom(event.target.value)} required />
      </Field>
      <Field label='Last day' htmlFor={`${id}-to`}>
        <Input id={`${id}-to`} type='date' className='w-40' value={to} min={from} onChange={(event) => setTo(event.target.value)} required />
      </Field>
      <Button type='submit' variant='outline' className='h-12'>
        Set break
      </Button>
      {wrong ? <FormError>The last day has to come after the first.</FormError> : null}
    </form>
  );
}
