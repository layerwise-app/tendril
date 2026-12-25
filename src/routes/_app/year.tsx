import { createFileRoute } from '@tanstack/react-router';
import { useTheme } from 'next-themes';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { speciesById } from '~/config/tendril';
import { sharePicture } from '~/app/download';
import { vinePicture } from '~/app/picture';
import { firstDay, historyOf, useGarden } from '~/app/store';
import { openSheet } from '~/app/ui';
import { Opening } from '~/components/shell';
import { Button } from '~/components/ui/button';
import { Segmented } from '~/components/ui/segmented';
import { addDays, dayFrom, dayNumber, formatDate, formatMonth, formatMonthShort, type Day } from '~/core/dates';
import { Status, type History } from '~/core/history';
import { monthly } from '~/core/reflect';
import type { HabitRecord } from '~/core/types';
import { inksFor } from '~/garden/palette';
import { drawVine } from '~/garden/vine';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_app/year')({
  head: () => seo({ title: 'Year · Tendril', noindex: true }),
  component: YearPage
});

const ROW = 146;
const AMP = 74;
const TOP = 54;

function YearPage() {
  const garden = useGarden();
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === 'dark' ? 'night' : 'day';
  const [span, setSpan] = useState('recent');
  const [table, setTable] = useState(false);
  const [saving, setSaving] = useState(false);
  const habits = garden.habits.filter((habit) => !habit.archived);
  const { today } = garden;
  const years = useMemo(() => {
    const first = Number(firstDay(garden.habits, today).slice(0, 4));
    const last = Number(today.slice(0, 4));
    return Array.from({ length: last - first + 1 }, (_, i) => String(last - i)).slice(0, 6);
  }, [garden.habits, today]);
  if (garden.status !== 'ready') return <Opening />;

  // A young garden fills the page from its first day instead of starting with
  // months of nothing.
  const age = Math.max(60, dayNumber(today) - dayNumber(firstDay(habits, today)) + 1);
  const recent = Math.min(365, age);
  const from = span === 'recent' ? addDays(today, 1 - recent) : `${span}-01-01`;
  const days = span === 'recent' ? recent : dayNumber(`${Number(span) + 1}-01-01`) - dayNumber(from);
  const to = addDays(from, days - 1);
  const items = habits.map((habit) => ({ habit, history: historyOf(habit, garden) }));

  return (
    <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
      <div className='mx-auto max-w-[90rem] pt-4 pb-14 md:pt-8'>
        <div className='flex flex-wrap items-end justify-between gap-x-6 gap-y-5 px-5 md:px-8'>
          <div>
            <h1 className='text-4xl font-extrabold tracking-[-0.03em] md:text-5xl'>Year</h1>
            <p className='mt-3 max-w-xl text-muted-foreground'>
              A leaf is a day you did it. A bare stretch was missed, a dotted one was a break, and the higher the vine, the stronger the habit.
            </p>
          </div>
          {habits.length ? (
            <div className='flex flex-wrap items-center gap-2.5'>
              <Segmented label='Which year' value={span} onChange={setSpan} options={[{ value: 'recent', label: recent < 365 ? 'So far' : 'Last 365 days' }, ...years.map((year) => ({ value: year, label: year }))]} />
              <Button variant='outline' size='sm' aria-pressed={table} onClick={() => setTable(!table)}>
                {table ? 'Show vines' : 'Show table'}
              </Button>
              <Button
                size='sm'
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    const picture = await vinePicture(items, from, days, theme);
                    if (picture) await sharePicture(`tendril-${span === 'recent' ? today : span}.png`, picture);
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {saving ? 'Drawing' : 'Save as picture'}
              </Button>
            </div>
          ) : null}
        </div>
        {!habits.length ? (
          <div className='mt-12 grid justify-items-start gap-4 px-5 md:px-8'>
            <p className='text-lg'>No vines yet. The first one starts with the first habit.</p>
            <Button onClick={() => openSheet({ type: 'new' })}>New habit</Button>
          </div>
        ) : (
          <>
            {table ? null : <Vines items={items} from={from} days={days} theme={theme} today={today} />}
            <div className={table ? 'mt-8 overflow-x-auto px-5 md:px-8' : 'sr-only'}>
              <DataTable items={items} from={from} to={to < today ? to : today} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

type Item = { habit: HabitRecord; history: History };
const WORD: Record<number, string> = { 0: 'not scheduled', 1: 'done', 2: 'missed', 3: 'day off', 4: 'open today', 5: 'done, extra' };

function Vines({ items, from, days, theme, today }: { items: Item[]; from: Day; days: number; theme: 'day' | 'night'; today: Day }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(0);
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = new ResizeObserver(() => setView(element.clientWidth));
    measure.observe(element);
    return () => measure.disconnect();
  }, []);
  const gutter = view >= 768 ? 32 : 20;
  const width = Math.max(view, days * 3.3 + gutter * 2);
  const start = dayNumber(from);

  // Open at the most recent part.
  useLayoutEffect(() => {
    const element = box.current!;
    if (!view) return;
    const end = Math.min(days, dayNumber(today) - start + 1) / days;
    element.scrollLeft = end * (width - gutter * 2) - view + gutter * 2;
  }, [view, width, gutter, days, start, today]);

  const months: { x: number; label: string }[] = [];
  for (let i = 0; i < days; i++) {
    const day = dayFrom(start + i);
    if (day.endsWith('-01')) months.push({ x: gutter + (i / days) * (width - gutter * 2), label: formatMonthShort(day) });
  }
  return (
    <div ref={box} className='mt-8 overflow-x-auto overscroll-x-contain pb-3' aria-hidden>
      <div className='relative' style={{ width: view ? width : undefined }}>
        {months.map((month) => (
          <span key={month.x} className='absolute inset-y-0 border-l' style={{ left: month.x }}>
            <span className='sticky top-0 block pl-1.5 text-[0.8125rem] font-medium text-muted-foreground'>{month.label}</span>
          </span>
        ))}
        <div className='relative pt-6'>
          {view ? items.map((item) => <VineRow key={item.habit.id} {...item} from={start} days={days} width={width} gutter={gutter} theme={theme} />) : null}
        </div>
      </div>
    </div>
  );
}

function VineRow({ habit, history, from, days, width, gutter, theme }: Item & { from: number; days: number; width: number; gutter: number; theme: 'day' | 'night' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const species = speciesById(habit.species);
  const inner = width - gutter * 2;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), { rootMargin: '300px' });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = ROW * ratio;
    const pen = canvas.getContext('2d');
    if (!pen) return;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawVine(pen, history, habit.species, {
      from, days, x: gutter, y: TOP, width: inner, height: AMP, inks: inksFor(theme, habit.color, species.tint)
    });
  }, [history, habit.species, habit.color, from, days, width, gutter, inner, theme, species.tint]);
  useEffect(() => {
    if (seen) paint();
  }, [seen, paint]);

  const point = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left - gutter) / inner) * days);
    const inside = from + index - history.start;
    setAt(index >= 0 && index < days && inside >= 0 && inside < history.status.length ? index : null);
  };
  const index = at === null ? -1 : from + at - history.start;
  return (
    <div className='relative' style={{ height: ROW }} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
      <div className='pointer-events-none sticky left-0 z-1 w-fit px-5 md:px-8'>
        <span className='numerals inline-block rounded-sm bg-background/85 pr-2 text-[0.9375rem]'>
          <span className='font-bold'>{habit.name}</span>{' '}
          {at === null ? (
            <span className='latin text-base text-muted-foreground'>{species.latin}</span>
          ) : (
            <span className='text-muted-foreground'>
              {formatDate(dayFrom(from + at))}, {WORD[history.status[index] ?? Status.Off]}, strength {Math.round(history.strength[index] ?? 0)}
            </span>
          )}
        </span>
      </div>
      <canvas ref={ref} className='absolute inset-0' style={{ width, height: ROW }} />
      {at !== null ? <span className='pointer-events-none absolute top-7 bottom-2 w-[1.5px] bg-foreground' style={{ left: gutter + ((at + 0.5) / days) * inner }} /> : null}
    </div>
  );
}

function DataTable({ items, from, to }: { items: Item[]; from: Day; to: Day }) {
  const months: string[] = [];
  for (let day = from; day <= to; day = `${addDays(`${day.slice(0, 7)}-01`, 32).slice(0, 7)}-01`) months.push(day.slice(0, 7));
  return (
    <table className='numerals w-full border-collapse text-[0.9375rem]'>
      <caption className='pb-3 text-left text-muted-foreground'>
        Days done and strength at the end of each month, {formatDate(from)} to {formatDate(to)}
      </caption>
      <thead>
        <tr className='border-b text-left'>
          <th scope='col' className='py-2 pr-4'>Habit</th>
          {months.map((month) => (
            <th key={month} scope='col' className='px-2 py-2 text-right font-semibold whitespace-nowrap'>
              <abbr title={formatMonth(`${month}-01`)} className='no-underline'>{formatMonthShort(`${month}-01`)}</abbr>
            </th>
          ))}
          <th scope='col' className='py-2 pl-3 text-right'>Total</th>
        </tr>
      </thead>
      <tbody>
        {items.map(({ habit, history }) => {
          const rows = new Map(monthly(habit, history, from, to).map((row) => [row.month, row]));
          return (
            <tr key={habit.id} className='border-b'>
              <th scope='row' className='py-2.5 pr-4 text-left font-semibold'>{habit.name}</th>
              {months.map((month) => {
                const row = rows.get(month);
                return (
                  <td key={month} className='px-2 py-2.5 text-right align-top'>
                    {row ? (
                      <>
                        {row.done}
                        <span className='sr-only'> days, strength</span>
                        <span className='block text-[0.8125rem] text-muted-foreground'>{row.strength}</span>
                      </>
                    ) : (
                      <span className='text-muted-foreground'>
                        <span aria-hidden>–</span>
                        <span className='sr-only'>not started</span>
                      </span>
                    )}
                  </td>
                );
              })}
              <td className='py-2.5 pl-3 text-right align-top font-bold'>{[...rows.values()].reduce((sum, row) => sum + row.done, 0)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
