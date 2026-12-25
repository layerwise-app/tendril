import { useTheme } from 'next-themes';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { garden } from '~/app/store';
import { useViewDay, viewDay } from '~/app/view';
import { dayFrom, dayNumber, formatDate, formatMonthShort, weekdayOf } from '~/core/dates';

const STEP = 10;

/**
 * The ground line is a ruler with a mark for every day. Pull it to the right
 * and the garden goes back in time. It scrolls natively, so a flick carries on
 * and settles like anything else on the phone.
 */
export function Tape({ first, today, weekStart }: { first: string; today: string; weekStart: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const day = useViewDay();
  const { resolvedTheme } = useTheme();
  const start = dayNumber(first);
  const end = dayNumber(today);
  const span = end - start;
  /** The scroll position we set ourselves, which must not move the day. */
  const placed = useRef(-1);

  const look = useRef<{ theme: string; ink: string; strong: string; font: string } | null>(null);

  const draw = useCallback(() => {
    const surface = canvas.current;
    const scroller = box.current;
    if (!surface || !scroller || !width) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const height = 44;
    if (surface.width !== Math.round(width * ratio)) {
      surface.width = Math.round(width * ratio);
      surface.height = height * ratio;
    }
    const pen = surface.getContext('2d')!;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    // Reading styles makes the browser lay the page out again, so once per theme.
    const theme = document.documentElement.className;
    if (look.current?.theme !== theme) {
      const style = getComputedStyle(surface);
      look.current = { theme, ink: style.color, strong: style.getPropertyValue('--soil-foreground'), font: style.fontFamily };
    }
    const { ink, strong, font } = look.current;
    const position = scroller.scrollLeft / STEP + start;
    const half = width / 2;
    pen.font = `600 11.5px ${font}`;
    pen.textBaseline = 'alphabetic';
    pen.lineWidth = 1.5;
    pen.lineCap = 'round';
    const from = Math.max(start, Math.floor(position - half / STEP) - 4);
    const to = Math.min(end, Math.ceil(position + half / STEP) + 1);
    for (let number = from; number <= to; number++) {
      const x = half + (number - position) * STEP;
      const date = dayFrom(number);
      const isMonth = date.endsWith('-01');
      const isWeek = weekdayOf(number) === weekStart;
      pen.globalAlpha = isMonth ? 1 : isWeek ? 0.9 : 0.5;
      pen.strokeStyle = isMonth ? strong : ink;
      pen.beginPath();
      pen.moveTo(x, 1);
      pen.lineTo(x, isMonth ? 17 : isWeek ? 12 : 7);
      pen.stroke();
      // Leave room around the mark, where the date sits.
      if (isMonth && Math.abs(x + 10 - half) > 34) {
        pen.globalAlpha = 1;
        pen.fillStyle = ink;
        pen.fillText(formatMonthShort(date), x - 1, 32);
      }
    }
    pen.globalAlpha = 1;
  }, [width, start, end, weekStart]);

  useLayoutEffect(() => {
    const element = box.current!;
    const measure = new ResizeObserver(() => setWidth(element.clientWidth));
    measure.observe(element);
    return () => measure.disconnect();
  }, []);

  // Follow a day that was chosen elsewhere, by key or by the Today button.
  useLayoutEffect(() => {
    const element = box.current!;
    if (!width) return;
    const want = (dayNumber(day) - start) * STEP;
    if (Math.abs(element.scrollLeft - want) >= STEP / 2 + 1) {
      placed.current = want;
      element.scrollLeft = want;
    }
    draw();
  }, [day, width, start, draw]);

  // The new colors are in place one frame after the theme changes.
  useEffect(() => {
    const next = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(next);
  }, [resolvedTheme, draw]);

  useEffect(() => {
    const element = box.current!;
    let settle: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      draw();
      if (Math.abs(element.scrollLeft - placed.current) < 1.5) {
        placed.current = -1;
        return;
      }
      placed.current = -1;
      const number = Math.min(end, Math.max(start, start + Math.round(element.scrollLeft / STEP)));
      viewDay.set(number >= dayNumber(garden.get().today) ? null : dayFrom(number));
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (element.dataset.dragging === 'true') return;
        const rest = Math.round(element.scrollLeft / STEP) * STEP;
        if (Math.abs(rest - element.scrollLeft) > 0.5) element.scrollTo({ left: rest, behavior: 'smooth' });
      }, 140);
    };
    element.addEventListener('scroll', onScroll, { passive: true });

    // Touch scrolls by itself. A mouse gets the same pull, with a little glide.
    let grabbed: { x: number; left: number; id: number } | null = null;
    let speed = 0;
    let glide = 0;
    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      cancelAnimationFrame(glide);
      grabbed = { x: event.clientX, left: element.scrollLeft, id: event.pointerId };
      speed = 0;
      element.setPointerCapture(event.pointerId);
      element.dataset.dragging = 'true';
    };
    const move = (event: PointerEvent) => {
      if (!grabbed) return;
      const left = grabbed.left - (event.clientX - grabbed.x);
      speed = speed * 0.6 + (left - element.scrollLeft) * 0.4;
      element.scrollLeft = left;
    };
    const up = () => {
      if (!grabbed) return;
      grabbed = null;
      element.dataset.dragging = 'false';
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const step = () => {
        speed *= 0.94;
        element.scrollLeft += speed;
        if (Math.abs(speed) > 0.6) glide = requestAnimationFrame(step);
        else onScroll();
      };
      if (!still) step();
      else onScroll();
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    return () => {
      clearTimeout(settle);
      cancelAnimationFrame(glide);
      element.removeEventListener('scroll', onScroll);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
    };
  }, [draw, start, end]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const jump = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: -30, PageDown: 30, Home: -span, End: span }[event.key];
    if (jump === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    viewDay.set(dayFrom(Math.min(end, Math.max(start, dayNumber(day) + jump))));
  };

  return (
    <div className='relative h-11 text-soil-muted'>
      <canvas ref={canvas} aria-hidden className='pointer-events-none absolute inset-0 h-11 w-full' />
      <div
        ref={box}
        className='tape absolute inset-0 rounded-sm focus-visible:outline-offset-[-3px]'
        role='slider'
        tabIndex={0}
        aria-label='Day shown in the garden'
        aria-valuemin={0}
        aria-valuemax={span}
        aria-valuenow={dayNumber(day) - start}
        aria-valuetext={formatDate(day)}
        onKeyDown={onKeyDown}
      >
        <div style={{ width: span * STEP + width, height: 44 }} />
      </div>
      <span
        aria-hidden
        className='pointer-events-none absolute top-0 left-1/2 h-6 w-[3px] -translate-x-1/2 rounded-b-full bg-soil-foreground'
      />
    </div>
  );
}
