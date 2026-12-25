import { useMemo, useState, type ReactNode } from 'react';
import { SPECIES } from '~/config/tendril';
import { addDays, dayFrom, dayNumber, type Day } from '~/core/dates';
import { readHistory } from '~/core/history';
import { noise } from '~/core/random';
import type { Entry, HabitRecord } from '~/core/types';
import { cn } from '~/lib/utils';
import { PlantSvg } from '../garden/plant-svg';
import { Segmented } from '../ui/segmented';

const DAYS = 180;
const START: Day = '2026-01-05';

const PACES = {
  steady: { label: 'Nearly every day', did: (i: number) => noise(7, i) < 0.95 },
  gaps: { label: 'On and off', did: (i: number) => noise(11, i) < 0.62 },
  back: { label: 'Stopped, then came back', did: (i: number) => noise(5, i) < 0.92 && !(i >= 52 && i < 94) }
} as const;
type Pace = keyof typeof PACES;

function madeUp(pace: Pace): HabitRecord {
  const entries = new Map<Day, Entry>();
  for (let i = 0; i < DAYS; i++) if (PACES[pace].did(i)) entries.set(addDays(START, i), { mark: { t: 'done' }, note: '' });
  return {
    id: pace, name: '', kind: 'check', goal: 1, unit: '', schedules: [{ from: START, schedule: { type: 'daily' } }],
    species: 'heartbine', color: 'poppy', start: START, order: 0, archived: false, reminder: '09:00', entries
  };
}

/** A real plant, grown by the same code as the app, on a slider. */
export function LivePlant({ children }: { children: ReactNode }) {
  const [day, setDay] = useState(96);
  const [pace, setPace] = useState<Pace>('steady');
  const [species, setSpecies] = useState(3);
  const history = useMemo(
    () => readHistory(madeUp(pace), [], { weekStart: 1, dayEnd: 0 }, dayFrom(dayNumber(START) + DAYS - 1)),
    [pace]
  );
  let done = 0;
  for (let i = 0; i < day; i++) if (history.status[i] === 1) done++;
  const chosen = SPECIES[species]!;
  const colors = ['cornflower', 'buttercup', 'clementine', 'poppy', 'beet', 'peony', 'flax', 'iris'];

  return (
    <section>
      <div className='mx-auto grid max-w-6xl md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:px-8'>
      {children}
      <div className='relative flex h-[26rem] items-end justify-center overflow-hidden md:h-[39rem] md:overflow-visible'>
        <PlantSvg
          growth={history}
          species={chosen.id}
          color={colors[species]!}
          upTo={day - 1}
          width={520}
          height={620}
          className='h-full max-w-none md:h-[37rem]'
          label={`${chosen.name} after ${day} days, ${done} of them done`}
        />
        <dl className='numerals absolute top-1 left-5 grid gap-4 md:top-auto md:bottom-10 md:-left-28 md:gap-6'>
          {[
            [String(done), `of ${day} days done`],
            [String(Math.round(history.strength[day - 1]!)), 'strength'],
            [String(history.streak[day - 1]!), 'day streak']
          ].map(([value, label]) => (
            <div key={label} className='flex flex-col-reverse'>
              <dt className='text-sm text-muted-foreground'>{label}</dt>
              <dd className='text-4xl leading-none font-extrabold tracking-tight md:text-5xl'>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      </div>
      <div className='soil'>
      <div className='mx-auto grid max-w-6xl gap-x-16 px-5 pt-5 pb-7 md:grid-cols-[1.2fr_1fr] md:px-8 md:pt-7 md:pb-10'>
      <div>
        <label htmlFor='grow-days' className='flex justify-between font-semibold'>
          Drag to grow it
          <span className='numerals'>Day {day}</span>
        </label>
        <input
          id='grow-days'
          type='range'
          min={1}
          max={DAYS}
          value={day}
          onChange={(event) => setDay(Number(event.target.value))}
          className='grow-range mt-2 w-full'
        />
        <Segmented
          label='How the habit went'
          value={pace}
          onChange={setPace}
          options={(Object.keys(PACES) as Pace[]).map((value) => ({ value, label: PACES[value].label }))}
          className='mt-3 bg-soil-raised [&_[data-state=checked]]:bg-soil-foreground [&_[data-state=checked]]:text-soil [&_[data-state=unchecked]]:text-soil-foreground'
        />
      </div>
        <div className='mt-4 flex flex-wrap content-start gap-x-5 gap-y-1.5 md:mt-0' role='group' aria-label='Species'>
          {SPECIES.map((item, i) => (
            <button
              key={item.id}
              type='button'
              aria-pressed={i === species}
              onClick={() => setSpecies(i)}
              className={cn('latin rounded-sm py-0.5 text-lg text-soil-muted hover:text-soil-foreground', i === species && 'text-soil-foreground underline decoration-1 underline-offset-4')}
            >
              {item.latin}
            </button>
          ))}
        </div>
      </div>
      </div>
    </section>
  );
}
