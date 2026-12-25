import { useEffect, useRef, useState } from 'react';
import { LIMITS } from '~/config/tendril';
import { download } from '~/app/download';
import { garden as store, useGarden } from '~/app/store';
import { dayAt, formatDate } from '~/core/dates';
import { exportCsv, exportJson, ImportError, planJson, type ImportPlan } from '~/core/exchange';
import { planLoop, unzipCsv, type NamedFile } from '~/core/loop';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { FormError } from '../ui/field';

export function DataSettings() {
  const garden = useGarden();
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [error, setError] = useState('');
  const [erasing, setErasing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const empty = garden.habits.length === 0;
  const stamp = dayAt(new Date());

  const read = async (files: File[]) => {
    setError('');
    try {
      if (!files.length) return;
      if (files.reduce((sum, file) => sum + file.size, 0) > LIMITS.importBytes) throw new ImportError('This file is too large to import. The limit is 20 MB.');
      const json = files.find((file) => /\.json$/i.test(file.name));
      if (json) return setPlan(planJson(await json.text(), garden));
      const named: NamedFile[] = [];
      for (const file of files)
        if (/\.zip$/i.test(file.name)) named.push(...(await unzipCsv(await file.arrayBuffer())));
        else named.push({ name: file.webkitRelativePath || file.name, text: await file.text() });
      setPlan(planLoop(named, garden, garden.today));
    } catch (failed) {
      setError(failed instanceof ImportError ? failed.message : 'This file couldn’t be read.');
    }
  };

  return (
    <div className='grid gap-7'>
      <Keeping />
      <div>
        <h3 className='mb-1.5 text-base'>Export</h3>
        <p className='mb-3 text-muted-foreground'>JSON restores the whole garden, in Tendril, exactly as it is. CSV opens in a spreadsheet.</p>
        <div className='flex flex-wrap gap-2.5'>
          <Button variant='outline' disabled={empty} onClick={() => download(`tendril-${stamp}.json`, JSON.stringify(exportJson(garden, new Date().toISOString()), null, 1), 'application/json')}>
            Export JSON
          </Button>
          <Button variant='outline' disabled={empty} onClick={() => download(`tendril-${stamp}.csv`, `\uFEFF${exportCsv(garden)}`, 'text/csv;charset=utf-8')}>
            Export CSV
          </Button>
        </div>
      </div>
      <div>
        <h3 className='mb-1.5 text-base'>Import</h3>
        <p className='mb-3 text-muted-foreground'>Reads a Tendril JSON file, or the zip or CSV files that Loop Habit Tracker exports. You see what’s in it before anything changes.</p>
        <input
          ref={picker}
          id='import-file'
          type='file'
          multiple
          accept='.json,.csv,.zip'
          className='sr-only'
          tabIndex={-1}
          aria-label='File to import'
          onChange={(event) => {
            void read([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
        <Button variant='outline' onClick={() => picker.current?.click()}>
          Choose a file
        </Button>
        <div className='mt-3'>
          <FormError>{error}</FormError>
        </div>
      </div>
      <div>
        <h3 className='mb-1.5 text-base'>Sample garden</h3>
        <p className='mb-3 text-muted-foreground'>Adds 7 habits with 120 days of made-up history. Undo takes them out again.</p>
        <Button variant='outline' disabled={garden.habits.length + 7 > LIMITS.habits} onClick={() => store.loadSample()}>
          Load the sample garden
        </Button>
      </div>
      <div>
        <h3 className='mb-1.5 text-base'>Erase this device</h3>
        <p className='mb-3 text-muted-foreground'>
          {garden.account ? 'Removes the garden from this device only. Your account keeps its copy.' : 'Removes every habit, check, and note. Without an account or an export, there is no other copy.'}
        </p>
        <Button variant='danger' disabled={empty && !garden.account} onClick={() => setErasing(true)}>
          Erase the garden here
        </Button>
      </div>

      {plan ? <ImportPreview plan={plan} onClose={() => setPlan(null)} /> : null}
      <Dialog
        open={erasing}
        onOpenChange={setErasing}
        title='Erase the garden on this device?'
        description={garden.account ? 'You’ll be signed out here. Your account and your other devices keep everything.' : 'This can’t be undone. Export it first if you might want it back.'}
      >
        <div className='flex flex-wrap justify-end gap-2.5'>
          <Button variant='outline' onClick={() => setErasing(false)}>
            Keep it
          </Button>
          <Button
            variant='danger'
            onClick={async () => {
              if (garden.account) await (await import('~/lib/auth-client')).authClient.signOut().catch(() => undefined);
              await store.clearDevice();
              setErasing(false);
            }}
          >
            Erase
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function Keeping() {
  const { keeps } = useGarden();
  const [state, setState] = useState<'unknown' | 'kept' | 'not-promised'>('unknown');
  const check = async () => {
    try {
      if (navigator.storage?.persisted) setState((await navigator.storage.persisted()) ? 'kept' : 'not-promised');
    } catch {
      setState('unknown');
    }
  };
  useEffect(() => void check(), []);
  return (
    <div>
      <h3 className='mb-1.5 text-base'>Where it’s kept</h3>
      {keeps ? (
        <>
          <p>
            Your garden is stored by this browser, on this device. If you clear this site’s data or remove the browser, the garden goes with it, unless you have an account or an export.
          </p>
          <p className='mt-2 text-muted-foreground'>
            {state === 'kept'
              ? 'The browser has agreed not to clear it on its own.'
              : 'The browser hasn’t promised to keep it if the device runs out of space. Adding Tendril to your home screen helps.'}
          </p>
          {state === 'not-promised' ? (
            <Button variant='outline' className='mt-3' onClick={async () => { await navigator.storage.persist().catch(() => false); await check(); }}>
              Ask the browser to keep it
            </Button>
          ) : null}
        </>
      ) : (
        <p className='font-medium text-destructive'>This browser isn’t saving anything, which is common in private windows and when storage is full. Export your garden before you close the page.</p>
      )}
    </div>
  );
}

function ImportPreview({ plan, onClose }: { plan: ImportPlan; onClose: () => void }) {
  const days = plan.habits.reduce((sum, habit) => sum + habit.days, 0);
  const known = plan.habits.filter((habit) => habit.exists).length;
  const plural = (count: number, one: string) => `${count.toLocaleString('en-US')} ${count === 1 ? one : `${one}s`}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title='Before you import' description={`This ${plan.source} file has ${plural(plan.habits.length, 'habit')} and ${plural(days, 'day')} of history${plan.breaks ? `, with ${plural(plan.breaks, 'break')}` : ''}.`}>
      <div className='grid gap-5'>
        <ul className='numerals max-h-[40dvh] overflow-y-auto border-y'>
          {plan.habits.map((habit) => (
            <li key={habit.id} className='flex justify-between gap-4 border-b py-2.5 last:border-0'>
              <span className='min-w-0'>
                <span className='block truncate font-semibold'>{habit.name}</span>
                <span className='block text-sm text-muted-foreground'>
                  {habit.from ? `${formatDate(habit.from)} to ${formatDate(habit.to!)}` : 'No days yet'}
                </span>
              </span>
              <span className='shrink-0 text-right text-sm'>
                {plural(habit.days, 'day')}
                <span className='block text-muted-foreground'>{habit.exists ? 'updates yours' : 'new'}</span>
              </span>
            </li>
          ))}
        </ul>
        {known ? <p className='text-sm'>{plural(known, 'habit')} in this file {known === 1 ? 'is' : 'are'} already in your garden. The file’s version wins on the days it has, and your other days stay.</p> : null}
        {plan.remarks.map((remark) => <p key={remark} className='text-sm'>{remark}</p>)}
        {plan.dropped ? <p className='text-sm'>{plural(plan.dropped, 'value')} didn’t make sense and will be left out.</p> : null}
        <div className='flex justify-end gap-2.5'>
          <Button variant='outline' onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              store.commit(plan.changes, `Imported ${plural(plan.habits.length, 'habit')}`);
              onClose();
            }}
          >
            Import
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
