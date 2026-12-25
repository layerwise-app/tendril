import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { garden as store, useGarden } from '~/app/store';
import { startSync } from '~/app/sync';
import { isSheetOpen, openSheet, say, useSaid, useSheet } from '~/app/ui';
import { getDevice, setDevice, viewDay } from '~/app/view';
import { addDays } from '~/core/dates';
import { cn } from '~/lib/utils';
import { Wordmark } from './brand';
import { DaySheet } from './habit/day-sheet';
import { HabitForm } from './habit/habit-form';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { SignOutDialog } from './settings/account';

const PAGES = [
  { to: '/', label: 'Today' },
  { to: '/year', label: 'Year' },
  { to: '/reflect', label: 'Reflect' },
  { to: '/settings', label: 'Settings' }
] as const;

export function SyncBadge({ className }: { className?: string }) {
  const { account, sync, keeps, status } = useGarden();
  if (status === 'ready' && !keeps)
    return (
      <Link to='/settings' className={cn('rounded-sm text-sm font-semibold text-destructive underline underline-offset-4', className)}>
        Not being saved
      </Link>
    );
  if (!account) return null;
  const { state } = sync;
  const text =
    state === 'done' ? 'Synced' : state === 'busy' ? 'Syncing' : state === 'failing' ? 'Sync failing' : state === 'signed-out' ? 'Sign in again' : 'Waiting to sync';
  const bad = state === 'failing' || state === 'signed-out';
  return (
    <Link
      to='/settings'
      hash='account'
      className={cn('inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground hover:text-foreground', bad && 'font-semibold text-destructive', className)}
    >
      <span
        aria-hidden
        className={cn(
          'size-2 rounded-full',
          state === 'done' ? 'bg-primary' : bad ? 'bg-destructive' : 'shadow-[inset_0_0_0_2px_currentColor]'
        )}
      />
      {text}
    </Link>
  );
}

function UndoButton() {
  const { undo } = useGarden();
  const [fresh, setFresh] = useState(0);
  useEffect(() => {
    if (!undo) return;
    setFresh(undo.id);
    say(undo.label);
    const id = setTimeout(() => setFresh(0), 4500);
    return () => clearTimeout(id);
  }, [undo]);
  if (!undo) return null;
  return (
    <div className='flex min-w-0 items-center gap-2 text-sm'>
      {fresh === undo.id ? <span className='truncate text-muted-foreground'>{undo.label}</span> : null}
      <Button variant='outline' size='sm' className='h-8 px-3' aria-label={`Undo: ${undo.label}`} title={undo.label} onClick={takeBack}>
        Undo
      </Button>
    </div>
  );
}

function takeBack() {
  const label = store.undo();
  if (label) say(`Undone: ${label}`);
}

export function Shell({ children }: { children: ReactNode }) {
  const said = useSaid();
  useShortcuts();
  useEffect(() => {
    void store.open().then(startSync);
  }, []);
  return (
    <div className='flex h-dvh flex-col overflow-clip'>
      <a href='#main' className='soil sr-only rounded-md px-4 py-2 focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50'>
        Skip to the content
      </a>
      <header className='flex h-12 shrink-0 items-center gap-6 px-4 pt-[env(safe-area-inset-top)] box-content md:h-16 md:px-8'>
        <Link to='/' className='rounded-sm'>
          <Wordmark />
        </Link>
        <nav aria-label='Pages' className='hidden gap-1 md:flex'>
          <Tabs className='h-10 rounded-full px-4 text-foreground/75 hover:bg-foreground/6 hover:text-foreground data-[status=active]:bg-foreground/9 data-[status=active]:text-foreground' />
        </nav>
        <div className='ml-auto flex min-w-0 items-center gap-3 md:gap-4'>
          <UndoButton />
          <SyncBadge className='shrink-0' />
          <Button className='hidden md:inline-flex' size='sm' onClick={() => openSheet({ type: 'new' })}>
            New habit
          </Button>
          <button
            type='button'
            aria-label='Keyboard shortcuts'
            onClick={() => openSheet({ type: 'keys' })}
            className='hidden size-9 place-items-center rounded-full text-base font-bold text-muted-foreground hover:bg-foreground/6 md:grid'
          >
            ?
          </button>
        </div>
      </header>
      <main id='main' tabIndex={-1} className='flex min-h-0 flex-1 flex-col outline-none'>
        {children}
      </main>
      <nav aria-label='Pages' className='soil shrink-0 pb-[env(safe-area-inset-bottom)] md:hidden'>
        <div className='grid h-13 grid-cols-4 border-t border-soil-line'>
          <Tabs className='grid place-items-center text-sm text-soil-muted focus-visible:outline-offset-[-4px] data-[status=active]:text-soil-foreground data-[status=active]:underline data-[status=active]:decoration-2 data-[status=active]:underline-offset-[7px]' />
        </div>
      </nav>
      <p role='status' className='sr-only'>
        {said}
      </p>
      <Sheets />
    </div>
  );
}

function Tabs({ className }: { className: string }) {
  const onHabit = useRouterState({ select: (state) => state.location.pathname.startsWith('/habit') });
  return PAGES.map((page) => (
    <Link
      key={page.to}
      to={page.to}
      activeOptions={{ exact: page.to === '/' }}
      {...(page.to === '/' && onHabit ? { 'data-status': 'active' } : {})}
      className={cn('inline-flex items-center font-semibold transition-colors', className)}
    >
      {page.label}
    </Link>
  ));
}

const KEYS: [string, string][] = [
  ['1 to 9', 'Check that habit'],
  ['←  →', 'Go back or forward a day'],
  ['T', 'Back to today'],
  ['N', 'New habit'],
  ['L', 'Switch between garden and list'],
  ['U', 'Undo'],
  ['G', 'Garden'],
  ['Y', 'Year'],
  ['R', 'Reflect'],
  ['S', 'Settings'],
  ['?', 'This list']
];

function Sheets() {
  const sheet = useSheet();
  const { habits } = useGarden();
  const navigate = useNavigate();
  if (!sheet) return null;
  const close = () => openSheet(null);
  const onOpenChange = (open: boolean) => {
    if (!open) close();
  };
  switch (sheet.type) {
    case 'new':
      return (
        <Dialog open onOpenChange={onOpenChange} title='New habit'>
          <HabitForm
            onDone={() => {
              close();
              viewDay.set(null);
              void navigate({ to: '/' });
            }}
          />
        </Dialog>
      );
    case 'edit': {
      const habit = habits.find((item) => item.id === sheet.habitId);
      return habit ? (
        <Dialog open onOpenChange={onOpenChange} title={`Edit ${habit.name}`}>
          <HabitForm habit={habit} onDone={close} />
        </Dialog>
      ) : null;
    }
    case 'day': {
      const habit = habits.find((item) => item.id === sheet.habitId);
      return habit ? <DaySheet key={`${habit.id}${sheet.day}`} habit={habit} day={sheet.day} onClose={close} /> : null;
    }
    case 'keys':
      return (
        <Dialog open onOpenChange={onOpenChange} title='Keyboard shortcuts'>
          <dl className='grid grid-cols-[6rem_1fr] gap-y-2.5'>
            {KEYS.map(([key, what]) => (
              <div key={key} className='contents'>
                <dt className='font-bold'>{key}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          <p className='mt-5 text-sm text-muted-foreground'>In the list, focus a grip and use the up and down arrow keys to move a habit.</p>
        </Dialog>
      );
    case 'sign-out':
      return <SignOutDialog onClose={close} />;
  }
}

function useShortcuts() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.closest('input:not([type=radio]):not([type=checkbox]), textarea, select, [contenteditable]');
      if (typing || isSheetOpen() || document.querySelector('[role=dialog]')) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        takeBack();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const garden = store.get();
      if (garden.status !== 'ready') return;
      if (key >= '1' && key <= '9' && key.length === 1) {
        // The bulbs as they are on the screen, in the order they're seen.
        document.querySelectorAll<HTMLElement>('[data-dock] .bulb')[Number(key) - 1]?.click();
        return;
      }
      const action: (() => void) | undefined = {
        arrowleft: () => target.closest('[role=radiogroup]') ?? viewDay.set(addDays(viewDay.get(), -1)),
        arrowright: () => target.closest('[role=radiogroup]') ?? viewDay.set(addDays(viewDay.get(), 1)),
        t: () => viewDay.set(null),
        n: () => openSheet({ type: 'new' }),
        l: () => setDevice({ layout: getDevice().layout === 'garden' ? 'list' : 'garden' }),
        u: takeBack,
        g: () => void navigate({ to: '/' }),
        y: () => void navigate({ to: '/year' }),
        r: () => void navigate({ to: '/reflect' }),
        s: () => void navigate({ to: '/settings' }),
        '?': () => openSheet({ type: 'keys' })
      }[key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
}

/** Shown by pages while the garden is being read from the device. */
export function Opening() {
  const { status } = useGarden();
  return status === 'broken' ? (
    <div className='m-auto grid max-w-sm gap-4 p-6 text-center'>
      <h1 className='text-2xl'>Your garden didn’t open</h1>
      <p className='text-muted-foreground'>The browser couldn’t read what is saved here. Nothing was erased. Reloading usually helps.</p>
      <Button className='justify-self-center' onClick={() => location.reload()}>
        Reload
      </Button>
    </div>
  ) : (
    <p className='m-auto text-muted-foreground'>Opening your garden</p>
  );
}

export function Page({ title, lead, children, wide = false }: { title: ReactNode; lead?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
      <div className={cn('mx-auto px-5 pt-4 pb-14 md:px-8 md:pt-8', wide ? 'max-w-[84rem]' : 'max-w-2xl')}>
        <h1 className='text-4xl font-extrabold tracking-[-0.03em] md:text-5xl'>{title}</h1>
        {lead ? <div className='mt-3 text-muted-foreground'>{lead}</div> : null}
        <div className='mt-8'>{children}</div>
      </div>
    </div>
  );
}
