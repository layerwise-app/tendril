import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { GROWTH, speciesById } from '~/config/tendril';
import { historyOf, useGarden } from '~/app/store';
import { bringForward, useFront } from '~/app/ui';
import { bankAt, planBed, reachOf } from '~/garden/bed-plan';
import type { HabitRecord } from '~/core/types';
import { cn } from '~/lib/utils';
import { PlantCanvas } from './plant-canvas';

/** Room on the canvas for the tip to swing when a check springs in. */
const SWAY = 12;

/**
 * The bed: every habit's plant in its own place, fully on the screen. The one
 * pressed last stands in front.
 */
export function Bed({ habits, selected }: { habits: HabitRecord[]; selected?: string }) {
  const garden = useGarden();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    measure.observe(element);
    return () => measure.disconnect();
  }, []);

  const front = useFront();
  const histories = habits.map((habit) => historyOf(habit, garden));
  const plan = planBed(size, habits.map((habit, i) => reachOf(habit.species, histories[i]!.status.length / 7, GROWTH.weeksPerStem)));

  // Bring a plant that was picked by key or in the list into view.
  useLayoutEffect(() => {
    if (!selected || !size.width) return;
    const element = box.current?.querySelector<HTMLElement>(`[data-habit="${selected}"]`);
    if (!element) return;
    const { offsetLeft, offsetWidth } = element;
    const { scrollLeft, clientWidth } = box.current!;
    if (offsetLeft < scrollLeft || offsetLeft + offsetWidth > scrollLeft + clientWidth)
      box.current!.scrollTo({ left: offsetLeft - clientWidth / 2 });
  }, [selected, size.width]);

  return (
    <div
      ref={box}
      className='relative min-h-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none]'
    >
      {size.width > 0 ? (
        <>
          {plan.bank ? <Bank width={plan.width} height={plan.bank} /> : null}
          <ul className='relative isolate h-full' style={{ width: plan.width }}>
            {habits.map((habit, i) => {
              const spot = plan.spots[i]!;
              const { area } = spot;
              const species = speciesById(habit.species);
              const isSelected = selected === habit.id;
              return (
                <li
                  key={habit.id}
                  data-habit={habit.id}
                  data-front={front === habit.id}
                  className='absolute has-focus-visible:z-2 data-[front=true]:z-3'
                  style={{ left: area.x, bottom: area.y, width: area.width, height: area.height, zIndex: front === habit.id ? undefined : spot.back ? 0 : 1 }}
                >
                  <Link
                    to='/habit/$id'
                    params={{ id: habit.id }}
                    onPointerDown={() => bringForward(habit.id)}
                    onClick={() => bringForward(habit.id)}
                    className='group absolute inset-0 rounded-md focus-visible:outline-offset-[-4px]'
                    aria-label={`${habit.name}, ${species.name}, strength ${Math.round(histories[i]!.strength.at(-1) ?? 0)} of 100`}
                    aria-current={isSelected ? 'true' : undefined}
                  >
                    <PlantCanvas
                      history={histories[i]!}
                      species={habit.species}
                      color={habit.color}
                      width={Math.ceil(spot.left + spot.right) + SWAY * 2}
                      height={spot.height}
                      foot={spot.left + SWAY}
                      className='pointer-events-none absolute max-w-none'
                      style={{ left: spot.x - spot.left - SWAY - area.x, bottom: spot.y - area.y }}
                    />
                    {plan.labels ? (
                      <span
                        className={cn(
                          'latin absolute -inset-x-4 bottom-1 text-center text-[0.9375rem] leading-6 whitespace-nowrap text-muted-foreground transition-colors group-hover:text-foreground',
                          isSelected && 'text-foreground underline decoration-1 underline-offset-4'
                        )}
                      >
                        {/* Tight for space, botanists shorten the genus too. */}
                        {plan.slot < 150 ? species.latin.replace(/^(\w)\w+/, '$1.') : species.latin}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** Low ground behind the first row, for the second one to stand on. */
function Bank({ width, height }: { width: number; height: number }) {
  let path = `M0 ${height + 8}`;
  for (let x = 0; x <= width + 12; x += 12) path += `L${x} ${(height + 8 - bankAt(x, height)).toFixed(1)}`;
  return (
    <svg aria-hidden width={width} height={height + 8} className='pointer-events-none absolute bottom-0 left-0 text-bank'>
      <path d={`${path}V${height + 8}Z`} fill='currentColor' />
    </svg>
  );
}
