import { createFileRoute, Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { colorById } from '~/config/tendril';
import { firstDay, historyOf, useGarden } from '~/app/store';
import { openSheet } from '~/app/ui';
import { BackMark, NextMark } from '~/components/marks';
import { Opening, Page } from '~/components/shell';
import { Button } from '~/components/ui/button';
import { addDays, dayFrom, dayNumber, formatDate, formatShort, formatWeekday, WEEKDAYS, weekdayOf, weekStartOf } from '~/core/dates';
import { Status } from '~/core/history';
import { reflectOn, weekLabel } from '~/core/reflect';
import { cn } from '~/lib/utils';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_app/reflect')({
  head: () => seo({ title: 'Reflect · Tendril', noindex: true }),
  component: ReflectPage
});

function ReflectPage() {
  const garden = useGarden();
  const [back, setBack] = useState(1);
  const { today, preferences } = garden;
  const thisWeek = dayFrom(weekStartOf(dayNumber(today), preferences.weekStart));
  const from = addDays(thisWeek, -7 * back);
  const reflection = useMemo(
    () => reflectOn(garden.habits.filter((habit) => !habit.archived).map((habit) => ({ habit, history: historyOf(habit, garden) })), from),
    [garden, from]
  );
  if (garden.status !== 'ready') return <Opening />;
  const first = firstDay(garden.habits, today);
  const nextReady = addDays(thisWeek, 7);

  if (!garden.habits.length || first >= thisWeek)
    return (
      <Page title='Reflect'>
        <p className='text-lg'>
          {garden.habits.length
            ? `Your first week is still growing. Its summary is ready on ${formatWeekday(nextReady)}, ${formatDate(nextReady)}.`
            : 'Once a week, this page sums up what you did. Plant a habit to begin.'}
        </p>
        {garden.habits.length ? null : (
          <Button className='mt-6' onClick={() => openSheet({ type: 'new' })}>
            New habit
          </Button>
        )}
      </Page>
    );

  const notes = reflection.habits.flatMap((week) => week.notes.map((note) => ({ ...note, habit: week.habit }))).sort((a, b) => (a.day < b.day ? -1 : 1));
  return (
    <Page
      title={back === 1 ? 'Last week' : back === 0 ? 'This week' : `${back} weeks ago`}
      lead={
        <div className='flex items-center justify-between gap-3'>
          <span className='numerals'>{weekLabel(from)}</span>
          <span className='flex'>
            <Button variant='quiet' size='square' aria-label='Week before' disabled={from <= first} onClick={() => setBack(back + 1)}>
              <BackMark />
            </Button>
            <Button variant='quiet' size='square' aria-label='Week after' disabled={back === 1} onClick={() => setBack(back - 1)}>
              <NextMark />
            </Button>
          </span>
        </div>
      }
    >
      <div className='grid gap-3 text-xl leading-snug md:text-2xl' aria-live='polite'>
        {reflection.sentences.map((sentence, i) => (
          <p key={sentence} className={i === 0 ? 'font-bold' : ''}>
            {sentence}
          </p>
        ))}
      </div>

      <div className='mt-10'>
        <div className='grid grid-cols-[1fr_repeat(7,1.5rem)] items-center gap-x-1.5 border-b pb-2 text-[0.8125rem] text-muted-foreground sm:grid-cols-[1fr_repeat(7,2rem)_4.5rem]' aria-hidden>
          <span />
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className='text-center'>{WEEKDAYS[(i + preferences.weekStart) % 7]!.slice(0, 2)}</span>
          ))}
          <span className='hidden text-right sm:block'>strength</span>
        </div>
        <ul>
          {reflection.habits.map((week) => {
            const color = colorById(week.habit.color);
            const change = Math.round(week.after) - Math.round(week.before);
            return (
              <li key={week.habit.id} className='grid grid-cols-[1fr_repeat(7,1.5rem)] items-center gap-x-1.5 border-b py-3 sm:grid-cols-[1fr_repeat(7,2rem)_4.5rem]'>
                <Link to='/habit/$id' params={{ id: week.habit.id }} className='min-w-0 rounded-sm font-semibold [overflow-wrap:anywhere] hover:underline'>
                  {week.habit.name}
                  <span className='sr-only'>
                    , {week.done} of {week.asked} done, strength {Math.round(week.before)} to {Math.round(week.after)}
                  </span>
                </Link>
                {week.days.map((status, i) => {
                  const did = status === Status.Done || status === Status.Extra;
                  return (
                    <span
                      key={i}
                      aria-hidden
                      title={`${WEEKDAYS[weekdayOf(dayNumber(from) + i)]}, ${formatShort(addDays(from, i))}`}
                      className={cn(
                        'mx-auto size-5 rounded-full sm:size-6',
                        !did && status === Status.Missed && 'shadow-[inset_0_0_0_1.5px_var(--input)]',
                        !did && status === Status.Rest && 'outline-[1.5px] -outline-offset-2 outline-input [outline-style:dashed]',
                        !did && (status === Status.Off || status === -1 || status === Status.Open) && 'scale-[0.2] bg-input'
                      )}
                      style={did ? { background: `light-dark(${color.day}, ${color.night})` } : undefined}
                    />
                  );
                })}
                <span className='numerals hidden text-right text-[0.9375rem] sm:block' aria-hidden>
                  {Math.round(week.after)} <span className='text-sm text-muted-foreground'>{change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '±0'}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {notes.length ? (
        <section className='mt-10'>
          <h2 className='mb-4 text-xl'>What you wrote</h2>
          <ul className='grid gap-4'>
            {notes.map((note) => (
              <li key={note.habit.id + note.day}>
                <p className='[overflow-wrap:anywhere]'>{note.text}</p>
                <p className='text-sm text-muted-foreground'>
                  {note.habit.name}, {formatWeekday(note.day)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className='mt-10 text-sm text-muted-foreground'>Counted on this device from your own checks. No AI, and nothing is guessed.</p>
    </Page>
  );
}
