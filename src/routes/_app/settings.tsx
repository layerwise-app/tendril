import { createFileRoute, Link } from '@tanstack/react-router';
import { useTheme } from 'next-themes';
import { useEffect, type ReactNode } from 'react';
import { DEFAULTS } from '~/config/tendril';
import { playCheck } from '~/app/sound';
import { garden as store, useGarden } from '~/app/store';
import { openSheet } from '~/app/ui';
import { setDevice, useDevice } from '~/app/view';
import { BreakForm } from '~/components/habit/habit-panel';
import { AccountSettings } from '~/components/settings/account';
import { DataSettings } from '~/components/settings/data';
import { Opening, Page } from '~/components/shell';
import { Button } from '~/components/ui/button';
import { Field, Label, Select } from '~/components/ui/field';
import { Segmented } from '~/components/ui/segmented';
import { Switch } from '~/components/ui/switch';
import { formatDate, formatHour } from '~/core/dates';
import type { Preferences } from '~/core/types';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_app/settings')({
  head: () => seo({ title: 'Settings · Tendril', noindex: true }),
  component: SettingsPage
});

const Group = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className='scroll-mt-4 border-t py-8 first:border-0 first:pt-0'>
    <h2 className='mb-5 text-2xl'>{title}</h2>
    {children}
  </section>
);

function SettingsPage() {
  const garden = useGarden();
  const { theme, setTheme } = useTheme();
  const { sound } = useDevice();
  const ready = garden.status === 'ready';
  useEffect(() => {
    if (ready && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [ready]);
  if (!ready) return <Opening />;
  const { preferences } = garden;
  const everyone = garden.breaks.filter((item) => item.habitId === null);

  return (
    <Page title='Settings'>
      <Group title='Look and sound'>
        <div className='grid gap-6'>
          <Field label='Theme'>
            <Segmented
              label='Theme'
              value={(theme ?? DEFAULTS.theme) as 'system' | 'light' | 'dark'}
              onChange={setTheme}
              options={[
                { value: 'system', label: 'Match device' },
                { value: 'light', label: 'Day' },
                { value: 'dark', label: 'Night' }
              ]}
            />
          </Field>
          <div className='flex items-center justify-between gap-4'>
            <div>
              <Label htmlFor='sound'>Sound</Label>
              <p className='text-sm text-muted-foreground'>2 soft notes when you check something off.</p>
            </div>
            <Switch
              id='sound'
              checked={sound}
              onCheckedChange={(on) => {
                setDevice({ sound: on });
                playCheck(true);
              }}
            />
          </div>
        </div>
      </Group>

      <Group title='Days and weeks'>
        <div className='grid gap-6'>
          <Field label='The week starts on'>
            <Segmented
              label='The week starts on'
              value={String(preferences.weekStart)}
              onChange={(value) => store.setPreferences({ weekStart: Number(value) as Preferences['weekStart'] }, 'Changed the week start')}
              options={[
                { value: '0', label: 'Sunday' },
                { value: '1', label: 'Monday' },
                { value: '6', label: 'Saturday' }
              ]}
            />
          </Field>
          <Field label='The day ends at' htmlFor='day-end' hint='Up late? With 3:00 AM, a check at 1:30 AM still counts for the evening before.'>
            <Select id='day-end' className='w-48' value={preferences.dayEnd} onChange={(event) => store.setPreferences({ dayEnd: Number(event.target.value) }, 'Changed when the day ends')}>
              {DEFAULTS.dayEndChoices.map((hour) => (
                <option key={hour} value={hour}>
                  {formatHour(hour)}
                </option>
              ))}
            </Select>
          </Field>
          <div>
            <h3 className='mb-1.5 text-base'>A break for the whole garden</h3>
            <p className='mb-4 text-muted-foreground'>For a trip or a rest. No habit loses strength, and streaks wait for you.</p>
            {everyone.length ? (
              <ul className='mb-4 grid gap-2'>
                {everyone.map((item) => (
                  <li key={item.id} className='numerals flex items-center justify-between gap-3'>
                    {formatDate(item.from)} to {formatDate(item.to)}
                    <Button variant='link' size='text' className='text-sm' onClick={() => store.removeBreak(item)} aria-label={`Remove the break from ${formatDate(item.from)}`}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <BreakForm habitId={null} />
          </div>
        </div>
      </Group>

      <Group id='account' title='Account'>
        <AccountSettings />
      </Group>

      <Group title='Your data'>
        <DataSettings />
      </Group>

      <Group title='About Tendril'>
        <ul className='grid justify-items-start gap-3'>
          <li>
            <Link to='/about' className='rounded-sm underline underline-offset-4'>
              How it works, and privacy
            </Link>
          </li>
          <li>
            <Button variant='link' size='text' className='font-normal' onClick={() => openSheet({ type: 'keys' })}>
              Keyboard shortcuts
            </Button>
          </li>
          <li>
            <a href='https://layerwise.app' target='_blank' rel='noopener noreferrer' className='rounded-sm text-muted-foreground underline underline-offset-4'>
              Powered by Layerwise
            </a>
          </li>
        </ul>
      </Group>
    </Page>
  );
}
