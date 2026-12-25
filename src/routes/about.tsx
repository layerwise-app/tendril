import { createFileRoute, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { speciesById } from '~/config/tendril';
import { LivePlant } from '~/components/about/live-plant';
import { PoweredBy, Wordmark } from '~/components/brand';
import { Button } from '~/components/ui/button';
import { dayNumber } from '~/core/dates';
import { readHistory, STRENGTH_EXPLAINED } from '~/core/history';
import { sampleGarden } from '~/core/sample';
import { inksFor } from '~/garden/palette';
import { SvgPen } from '~/garden/pen';
import { drawVine } from '~/garden/vine';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/about')({
  head: () =>
    seo({
      title: 'How Tendril works, and what stays private',
      description: 'Every completed day adds to a plant drawn from your own history. See one grow on a slider, how strength is counted, and what stays on your device.',
      path: '/about'
    }),
  component: AboutPage
});

const Photo = ({ name, sizes, width, height, alt, className, widths }: { name: string; sizes: string; width: number; height: number; alt: string; className?: string; widths: number[] }) => (
  <img
    src={`/photos/${name}-${widths[1]}.webp`}
    srcSet={widths.map((value) => `/photos/${name}-${value}.webp ${value}w`).join(', ')}
    sizes={sizes}
    width={width}
    height={height}
    alt={alt}
    loading='lazy'
    decoding='async'
    className={className}
  />
);

function AboutPage() {
  return (
    <div className='overflow-x-clip'>
      <header className='mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:h-20 md:px-8'>
        <Link to='/' className='rounded-sm'>
          <Wordmark />
        </Link>
        <Button asChild size='sm'>
          <Link to='/'>Open the app</Link>
        </Button>
      </header>
      <main>
        <LivePlant>
          <div className='px-5 pt-6 pb-8 md:px-0 md:pt-14'>
            <h1 className='text-[2.9rem] leading-[0.98] font-extrabold tracking-[-0.045em] md:text-7xl'>What you did, drawn as a plant</h1>
            <p className='mt-5 max-w-md text-lg text-muted-foreground'>
              Tendril is a habit tracker. Each habit is a plant, and its shape comes from your own history. Nobody else has yours, and it can’t be bought or skipped ahead.
            </p>
          </div>
        </LivePlant>

        <section className='mx-auto max-w-6xl px-5 pt-24 md:px-8 md:pt-36'>
          <h2 className='max-w-3xl text-4xl font-extrabold tracking-[-0.035em] md:text-6xl'>A missed day never wipes out your progress</h2>
          <div className='mt-10 grid gap-10 md:grid-cols-[1.45fr_1fr] md:gap-14'>
            <Photo
              name='tendril-wire'
              widths={[640, 1080, 1620]}
              sizes='(min-width: 768px) 58vw, 100vw'
              width={1620}
              height={1080}
              alt='A tendril wound in tight coils around a garden wire, with soft green leaves behind it'
              className='w-full max-md:-mx-5 max-md:w-screen max-md:max-w-none md:rounded-md'
            />
            <dl className='grid content-start gap-7'>
              <Rule term='A day'>Each day you complete adds 1 part to this week’s leaf: a leaflet, a lobe, a pleat, or a vein.</Rule>
              <Rule term='A steady week'>Do 80 percent of what you planned, 2 weeks running, and a flower opens.</Rule>
              <Rule term='A gap'>The next leaf grows closer to the last one. You can see it was a hard month, and you can see what grew after.</Rule>
              <Rule term='A break'>Set the dates when you’re away. The plant waits, and nothing counts against you.</Rule>
            </dl>
          </div>
        </section>

        <section className='pt-24 md:pt-36'>
          <div className='mx-auto max-w-6xl px-5 md:px-8'>
            <h2 className='max-w-2xl text-4xl font-extrabold tracking-[-0.035em] md:text-6xl'>Strength, from 0 to 100</h2>
            <p className='mt-6 max-w-2xl text-lg'>{STRENGTH_EXPLAINED}</p>
          </div>
          <SampleVine />
          <p className='mx-auto max-w-6xl px-5 text-muted-foreground md:px-8'>
            120 days of a sample habit, as the year view draws it. The vine climbs with strength, and the dotted stretch is a holiday.
          </p>
        </section>

        <section className='mx-auto grid max-w-6xl gap-10 px-5 pt-24 pb-24 md:grid-cols-[1fr_1.45fr] md:gap-16 md:px-8 md:pt-36 md:pb-36'>
          <Photo
            name='coil-flower'
            widths={[480, 800, 1240]}
            sizes='(min-width: 768px) 38vw, 100vw'
            width={1240}
            height={1240}
            alt='A pale flower with 5 striped petals beside a thin tendril coiled like a spring'
            className='w-full md:rounded-md'
          />
          <div>
            <h2 className='text-4xl font-extrabold tracking-[-0.035em] md:text-6xl'>Private, in plain words</h2>
            <div className='mt-7 grid max-w-xl gap-4 text-lg'>
              <p>Without an account, your habits, checks, and notes stay in this browser on this device. Tendril sends none of them anywhere.</p>
              <p>That also means nobody can bring them back for you. If you clear this site’s data, the garden is gone, so export a copy now and then.</p>
              <p>With an account, your garden and your email address are stored on our server so your devices can share them. Only your account can read them through the app. You can delete the account in Settings, and its data goes with it.</p>
              <p>When you delete a habit, its details are erased from the server after 30 days. Until then, a device that was offline can still catch up.</p>
              <p>The email you get from Tendril is the 6‑digit code you ask for. Reminders come from your own calendar. The hosting service may count page visits, as most do, and it never sees what you track.</p>
            </div>
            <Button asChild size='lg' className='mt-9'>
              <Link to='/'>Plant a first habit</Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className='soil py-8'>
        <div className='mx-auto flex max-w-6xl px-5 md:px-8 flex-wrap items-center justify-between gap-x-8 gap-y-5'>
          <nav aria-label='Footer' className='flex gap-6'>
            <Link to='/' className='rounded-sm underline underline-offset-4'>
              Open the app
            </Link>
            <Link to='/sign-in' className='rounded-sm underline underline-offset-4'>
              Sign in
            </Link>
          </nav>
          <span className='dark'>
            <PoweredBy />
          </span>
        </div>
      </footer>
    </div>
  );
}

const Rule = ({ term, children }: { term: string; children: ReactNode }) => (
  <div>
    <dt className='text-xl font-bold'>{term}</dt>
    <dd className='mt-1 text-muted-foreground'>{children}</dd>
  </div>
);

/** The 4th sample habit, drawn on the server. A fixed date keeps both renders equal. */
function SampleVine() {
  const today = '2026-05-14';
  const { habits, breaks } = sampleGarden(today);
  const shown = habits[3] ?? habits[0]!;
  const history = readHistory(shown, breaks, { weekStart: 0, dayEnd: 0 }, today);
  const [day, night] = (['day', 'night'] as const).map((theme) => {
    const pen = new SvgPen();
    drawVine(pen, history, shown.species, {
      from: dayNumber(today) - 120,
      days: 121,
      x: 0,
      y: 40,
      width: 1200,
      height: 170,
      inks: inksFor(theme, shown.color, speciesById(shown.species).tint)
    });
    return pen.toString();
  });
  return (
    <div className='my-8 overflow-x-auto [scrollbar-width:none]' tabIndex={0} role='img' aria-label='A long vine that climbs from strength 0 to about 90, with a leaf for each completed day and flowers in steady weeks'>
      <svg viewBox='-10 0 1230 240' className='mx-auto block w-[72rem] max-w-none px-5 md:w-full md:max-w-7xl' aria-hidden>
        <g className='dark:hidden' dangerouslySetInnerHTML={{ __html: day! }} />
        <g className='hidden dark:block' dangerouslySetInnerHTML={{ __html: night! }} />
      </svg>
    </div>
  );
}
