import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dayFrom, dayNumber, formatDate, formatMonthShort, type Day } from '~/core/dates';
import type { History } from '~/core/history';
import { Segmented } from '../ui/segmented';

const H = 190;
const LEFT = 34;
const TOP = 12;
const BOTTOM = 26;

export function StrengthChart({ history, today, color }: { history: History; today: Day; color: string }) {
  const [range, setRange] = useState<'90' | '365' | 'all'>('90');
  const [at, setAt] = useState<number | null>(null);
  // Drawn at its real size, so the labels stay readable on a phone.
  const box = useRef<HTMLDivElement>(null);
  const [W, setWidth] = useState(480);
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = new ResizeObserver(() => setWidth(Math.max(240, element.clientWidth)));
    measure.observe(element);
    return () => measure.disconnect();
  }, []);
  const total = history.strength.length;
  const count = Math.max(2, Math.min(total, range === 'all' ? total : Number(range)));
  const from = Math.max(0, total - count);
  const end = dayNumber(today);
  const x = (index: number) => LEFT + ((index - from) / Math.max(1, total - 1 - from)) * (W - LEFT - 8);
  const y = (value: number) => TOP + (1 - value / 100) * (H - TOP - BOTTOM);
  const stride = Math.max(1, Math.floor(count / 300));
  let path = '';
  for (let i = from; i < total; i += stride) path += `${path ? 'L' : 'M'}${x(i).toFixed(1)} ${y(history.strength[i]!).toFixed(1)}`;
  path += `L${x(total - 1).toFixed(1)} ${y(history.strength[total - 1]!).toFixed(1)}`;

  const months: { x: number; label: string }[] = [];
  for (let i = from; i < total; i++) {
    const day = dayFrom(history.start + i);
    if (day.endsWith('-01') && x(i) - (months.at(-1)?.x ?? -99) > 48 && x(i) < W - 26) months.push({ x: x(i), label: formatMonthShort(day) });
  }
  const shown = at ?? total - 1;
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    setAt(Math.max(from, Math.min(total - 1, Math.round(from + ((px - LEFT) / (W - LEFT - 8)) * (total - 1 - from)))));
  };
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    setAt(Math.max(from, Math.min(total - 1, shown + step)));
  };

  return (
    <div ref={box}>
      <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
        <p className='numerals text-sm text-muted-foreground' aria-live='polite'>
          <span className='font-semibold text-foreground'>{Math.round(history.strength[shown] ?? 0)}</span> on {formatDate(dayFrom(Math.min(end, history.start + shown)))}
        </p>
        <Segmented
          label='Range'
          value={range}
          onChange={(value) => { setRange(value); setAt(null); }}
          options={[{ value: '90', label: '90 days' }, { value: '365', label: '1 year' }, { value: 'all', label: 'All' }]}
        />
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        height={H}
        className='block w-full touch-pan-y rounded-sm'
        role='slider'
        tabIndex={0}
        aria-label='Strength over time'
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(history.strength[shown] ?? 0)}
        aria-valuetext={`${Math.round(history.strength[shown] ?? 0)} of 100 on ${formatDate(dayFrom(history.start + shown))}`}
        onKeyDown={keys}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setAt(null)}
      >
        {[0, 50, 100].map((value) => (
          <g key={value}>
            <line x1={LEFT} x2={W - 8} y1={y(value)} y2={y(value)} stroke='var(--border)' strokeWidth={1.5} />
            <text x={LEFT - 8} y={y(value) + 5} textAnchor='end' fontSize={13} fill='var(--muted-foreground)' className='numerals'>
              {value}
            </text>
          </g>
        ))}
        {months.map((month) => (
          <text key={month.x} x={month.x} y={H - 5} fontSize={13} fill='var(--muted-foreground)'>
            {month.label}
          </text>
        ))}
        <path d={path} fill='none' stroke='var(--primary)' strokeWidth={3} strokeLinejoin='round' strokeLinecap='round' />
        {at !== null ? <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} stroke='var(--foreground)' strokeWidth={1.5} /> : null}
        <circle cx={x(shown)} cy={y(history.strength[shown] ?? 0)} r={6.5} fill={color} stroke='var(--foreground)' strokeWidth={2} />
      </svg>
    </div>
  );
}
