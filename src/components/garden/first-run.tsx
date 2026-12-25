import { useState } from 'react';
import { SUGGESTED_HABITS } from '~/config/tendril';
import { garden, useGarden } from '~/app/store';
import { SPECIMEN } from '~/core/grown';
import { PoweredBy } from '../brand';
import { freshLook, plantHabit } from '../habit/habit-form';
import { Button } from '../ui/button';
import { Input } from '../ui/field';
import { PlantSvg } from './plant-svg';
import { Link } from '@tanstack/react-router';

const BORDER = [
  { species: 'paddle-lily', color: 'clementine', upTo: 34, large: true },
  { species: 'heartbine', color: 'poppy', upTo: 68 },
  { species: 'moonpenny', color: 'cornflower', upTo: 40 },
  { species: 'candle-thistle', color: 'iris', upTo: 54 },
  { species: 'lanternwort', color: 'buttercup', upTo: 61 },
  { species: 'fanfoot', color: 'beet', upTo: 27 },
  { species: 'sickleflower', color: 'flax', upTo: 75, large: true },
  { species: 'comb-sedge', color: 'peony', upTo: 47, large: true }
];

/** The first screen: 1 question, and a garden to look forward to. */
export function FirstRun({ loading = false }: { loading?: boolean }) {
  const [name, setName] = useState('');
  const { habits } = useGarden();

  return (
    <div className='first-run flex min-h-0 flex-1 flex-col overflow-y-auto' data-loading={loading}>
      <div className='flex flex-1 flex-col px-5 pt-3 md:px-8 md:pt-8'>
        <div className='mx-auto w-full max-w-3xl md:text-center'>
          <h1 className='text-[2.75rem] leading-[0.98] font-extrabold tracking-[-0.045em] md:text-7xl'>Plant a habit and see it grow.</h1>
          <p className='mt-4 max-w-[34rem] text-lg text-muted-foreground md:mx-auto'>
            Each day you do it adds to the plant. A day you miss never takes anything away.
          </p>
        </div>
        <div className='mt-auto flex justify-center pt-4' aria-hidden>
          {BORDER.map((plant, i) => (
            <PlantSvg
              key={plant.species}
              growth={SPECIMEN}
              species={plant.species}
              color={plant.color}
              upTo={plant.upTo}
              width={220}
              height={300}
              className={`pointer-events-none -mx-[3.1rem] h-[232px] w-[170px] shrink-0 self-end md:-mx-9 md:h-[286px] md:w-[210px] ${plant.large ? 'max-md:hidden' : ''} ${i % 2 ? 'z-0' : 'z-1'}`}
            />
          ))}
        </div>
      </div>
      <div className='soil px-5 pt-5 pb-6 md:pb-7'>
        <form
          className='mx-auto grid max-w-2xl gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            plantHabit({ name, kind: 'check', schedule: { type: 'daily' }, ...freshLook(habits) });
          }}
        >
          <label htmlFor='first-habit' className='text-lg font-semibold'>
            What do you want to do more often?
          </label>
          <div className='flex gap-2'>
            <Input
              id='first-habit'
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              autoComplete='off'
              placeholder='Read before bed'
              className='h-13 bg-soil-raised text-soil-foreground shadow-[inset_0_0_0_1.5px_var(--soil-muted)] placeholder:text-soil-muted'
            />
            <Button type='submit' variant='soil' className='h-13 px-6' disabled={loading || !name.trim()}>
              Plant it
            </Button>
          </div>
          <div className='flex flex-wrap gap-2'>
            {SUGGESTED_HABITS.map((idea) => (
              <button
                key={idea.name}
                type='button'
                disabled={loading}
                onClick={() => plantHabit(idea)}
                className='h-10 rounded-full px-4 text-[0.9375rem] font-medium shadow-[inset_0_0_0_1.5px_var(--soil-line)] transition-colors hover:bg-soil-raised'
              >
                {idea.name}
              </button>
            ))}
          </div>
          <p className='pt-1 text-[0.9375rem] text-soil-muted'>
            No account needed.{' '}
            <button type='button' disabled={loading} className='rounded-sm font-semibold text-soil-foreground underline underline-offset-4' onClick={() => garden.loadSample()}>
              Load a sample garden
            </button>{' '}
            to look around first.
          </p>
        </form>
        <footer className='mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-between gap-x-6 gap-y-4 border-t border-soil-line pt-5 text-[0.9375rem]'>
          <div className='flex gap-5'>
            <Link to='/about' className='rounded-sm underline underline-offset-4'>
              How it works
            </Link>
            <Link to='/sign-in' className='rounded-sm underline underline-offset-4'>
              Sign in
            </Link>
          </div>
          <PoweredBySoil />
        </footer>
      </div>
    </div>
  );
}

/** The soil is dark in both themes, so it always takes the light badge. */
function PoweredBySoil() {
  return (
    <span className='dark'>
      <PoweredBy />
    </span>
  );
}

/** What someone with a garden sees for the moment before it opens. */
export function WaitingBed() {
  return (
    <div className='garden-waiting min-h-0 flex-1 flex-col' aria-hidden>
      <div className='flex-1' />
      <div className='soil h-[20.5rem] md:h-52' />
    </div>
  );
}
