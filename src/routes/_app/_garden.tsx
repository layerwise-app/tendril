import { createFileRoute, Outlet, useParams } from '@tanstack/react-router';
import { useMemo } from 'react';
import { firstDay, useGarden } from '~/app/store';
import { openSheet } from '~/app/ui';
import { setDevice, useDevice, useViewDay, viewDay } from '~/app/view';
import { FirstRun, WaitingBed } from '~/components/garden/first-run';
import { Bed } from '~/components/garden/bed';
import { Dock } from '~/components/garden/dock';
import { HabitList } from '~/components/garden/habit-list';
import { Tape } from '~/components/garden/tape';
import { Opening } from '~/components/shell';
import { Button } from '~/components/ui/button';
import { Segmented } from '~/components/ui/segmented';
import { dayNumber, formatMonthDay, formatWeekday } from '~/core/dates';
import { Status } from '~/core/history';
import { historyOf } from '~/app/store';
import { isDone } from '~/core/types';
import { cn } from '~/lib/utils';
import { Link } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/_garden')({ component: GardenLayout });

function GardenLayout() {
  const garden = useGarden();
  const id = useParams({ strict: false, select: (params) => (params as { id?: string }).id });
  if (garden.status === 'broken') return <Opening />;
  if (garden.status === 'loading')
    return id ? (
      <Opening />
    ) : (
      <>
        <FirstRun loading />
        <WaitingBed />
      </>
    );
  if (!garden.habits.length) return <FirstRun />;
  return (
    <div className='flex min-h-0 flex-1'>
      <Garden hidden={id !== undefined} selected={id} />
      <aside
        aria-label='Selected habit'
        className={cn(
          'min-h-0 overflow-y-auto overscroll-contain lg:w-[33rem] lg:shrink-0 lg:border-l xl:w-[36rem]',
          id === undefined ? 'max-lg:hidden' : 'max-lg:flex-1'
        )}
      >
        <Outlet />
      </aside>
    </div>
  );
}

function Garden({ hidden, selected }: { hidden: boolean; selected?: string }) {
  const garden = useGarden();
  const { layout } = useDevice();
  const active = useMemo(() => garden.habits.filter((habit) => !habit.archived), [garden.habits]);
  const archived = garden.habits.filter((habit) => habit.archived);
  const first = useMemo(() => firstDay(garden.habits, garden.today), [garden.habits, garden.today]);
  const untouched = active.length > 0 && active.every((habit) => historyOf(habit, garden).total === 0);

  return (
    <section aria-label='Garden' className={cn('flex min-w-0 flex-1 flex-col', hidden && 'max-lg:hidden')}>
      <DayHeader count={active.length} />
      {!active.length ? (
        <div className='m-auto grid max-w-sm justify-items-center gap-4 p-6 text-center'>
          <p className='text-lg'>Every habit is archived. Bring 1 back, or plant something new.</p>
          <Archived habits={archived} />
          <Button onClick={() => openSheet({ type: 'new' })}>New habit</Button>
        </div>
      ) : layout === 'list' ? (
        <>
          <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
            <HabitList habits={active} />
            {archived.length ? (
              <div className='mx-auto max-w-2xl px-6 pb-8'>
                <Archived habits={archived} />
              </div>
            ) : null}
          </div>
          <div className='soil'>
            <Tape first={first} today={garden.today} weekStart={garden.preferences.weekStart} />
          </div>
        </>
      ) : (
        <>
          {untouched ? <p className='px-6 pt-4 text-center text-muted-foreground'>There’s a seed in the ground. Press its bulb when you’ve done it.</p> : null}
          <Bed habits={active} selected={selected} />
          <div className='soil'>
            <Tape first={first} today={garden.today} weekStart={garden.preferences.weekStart} />
            <Dock habits={active} />
          </div>
        </>
      )}
    </section>
  );
}

function Archived({ habits }: { habits: ReturnType<typeof useGarden>['habits'] }) {
  return (
    <div>
      <h2 className='mb-2 text-base'>Archived</h2>
      <ul className='flex flex-wrap gap-x-4 gap-y-1.5'>
        {habits.map((habit) => (
          <li key={habit.id}>
            <Link to='/habit/$id' params={{ id: habit.id }} className='rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground'>
              {habit.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DayHeader({ count }: { count: number }) {
  const garden = useGarden();
  const day = useViewDay();
  const { layout } = useDevice();
  const isToday = day === garden.today;
  let done = 0;
  let asked = 0;
  for (const habit of garden.habits) {
    if (habit.archived) continue;
    const history = historyOf(habit, garden);
    const status = history.status[dayNumber(day) - history.start];
    const did = isDone(habit.entries.get(day)?.mark);
    if (did) done++;
    if (did || status === Status.Open || status === Status.Missed) asked++;
  }
  return (
    <div className='flex flex-wrap items-end justify-between gap-x-3 px-4 pt-1 md:px-8 md:pt-3'>
      <div className='contents md:block'>
        <h1 className='w-full text-[2.375rem] leading-[1] font-extrabold tracking-[-0.04em] md:text-5xl'>
          <span className='block'>{formatWeekday(day)}</span>
          <span className='block text-muted-foreground'>{formatMonthDay(day)}</span>
        </h1>
        <p className='numerals mt-3 flex h-9 items-center text-[0.9375rem] md:mt-1'>
          {isToday ? (
            asked === 0 ? (
              count ? 'Nothing is planned today.' : null
            ) : done === asked ? (
              done === 1 ? 'Done.' : `All ${done} done.`
            ) : (
              `${done} of ${asked} done`
            )
          ) : (
            <Button variant='link' size='text' className='font-semibold' onClick={() => viewDay.set(null)}>
              Back to today
            </Button>
          )}
        </p>
      </div>
      {count ? (
        <Segmented
          label='Layout'
          value={layout}
          onChange={(value) => setDevice({ layout: value })}
          options={[
            { value: 'garden', label: 'Garden' },
            { value: 'list', label: 'List' }
          ]}
          className='mt-2 shrink-0 md:self-start'
        />
      ) : null}
    </div>
  );
}
