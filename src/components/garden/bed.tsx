import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { speciesById } from '~/config/tendril';
import { historyOf, useGarden } from '~/app/store';
import type { HabitRecord } from '~/core/types';
import { cn } from '~/lib/utils';
import { PlantCanvas } from './plant-canvas';

/**
 * The bed: every habit's plant side by side, close enough to overlap like a
 * real border. Neighbors stand a step forward or back, so each stays readable.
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

  const wide = size.width >= 640;
  const count = Math.max(1, habits.length);
  const padding = wide ? 40 : 26;
  const least = wide ? 88 : 50;
  const slot = Math.min(wide ? 260 : 200, Math.max(least, (size.width - padding * 2) / count));
  const labels = wide && slot >= 88;
  const space = size.height - (labels ? 38 : 6);
  // Foliage is about a third as wide as the plant is tall.
  const tallest = Math.max(80, Math.min(space, slot * (wide ? 4.4 : 6.6), 620));
  const plantWidth = Math.ceil(tallest * 1.06);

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
        <ul
          className='flex h-full min-w-full items-end justify-center'
          style={{ width: slot * habits.length + padding * 2, paddingInline: padding }}
        >
          {habits.map((habit, i) => {
            const history = historyOf(habit, garden);
            const back = !labels && slot < 90 && i % 2 === 1;
            const height = Math.round(tallest * (back ? 1 : slot < 90 && !labels ? 0.84 : 1));
            const species = speciesById(habit.species);
            const isSelected = selected === habit.id;
            return (
              <li
                key={habit.id}
                data-habit={habit.id}
                className='relative h-full shrink-0'
                style={{ width: slot, zIndex: back ? 0 : 1 }}
              >
                <Link
                  to='/habit/$id'
                  params={{ id: habit.id }}
                  className='group absolute inset-0 rounded-md focus-visible:outline-offset-[-4px]'
                  aria-label={`${habit.name}, ${species.name}, strength ${Math.round(history.strength.at(-1) ?? 0)} of 100`}
                  aria-current={isSelected ? 'true' : undefined}
                >
                  <PlantCanvas
                    history={history}
                    species={habit.species}
                    color={habit.color}
                    width={Math.round(plantWidth * (height / tallest))}
                    height={height}
                    className={cn('pointer-events-none absolute left-1/2 max-w-none -translate-x-1/2', labels ? 'bottom-8' : 'bottom-0')}
                  />
                  {labels ? (
                    <span
                      className={cn(
                        'latin absolute -inset-x-4 bottom-1 text-center text-[0.9375rem] leading-6 whitespace-nowrap text-muted-foreground transition-colors group-hover:text-foreground',
                        isSelected && 'text-foreground underline decoration-1 underline-offset-4'
                      )}
                    >
                      {/* Tight for space, botanists shorten the genus too. */}
                      {slot < 150 ? species.latin.replace(/^(\w)\w+/, '$1.') : species.latin}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
