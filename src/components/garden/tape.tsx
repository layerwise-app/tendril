import { useTheme } from 'next-themes';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ruler, STEP } from '~/app/ruler';
import { useViewDay, viewDay } from '~/app/view';
import { dayFrom, dayNumber, formatDate, formatMonthShort, weekdayOf } from '~/core/dates';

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
  const number = dayNumber(day);
  const [ruler] = useState(() => new Ruler((chosen) => viewDay.set(dayFrom(chosen))));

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
    for (let mark = from; mark <= to; mark++) {
      const x = half + (mark - position) * STEP;
      const date = dayFrom(mark);
      const isMonth = date.endsWith('-01');
      const isWeek = weekdayOf(mark) === weekStart;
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
    const measure = new ResizeObserver(() => {
      // Turning the phone ends a drag: the browser may have moved the ruler.
      ruler.release();
      setWidth(element.clientWidth);
    });
    measure.observe(element);
    return () => measure.disconnect();
  }, [ruler]);

  // The range, the size, or the day changed. None of these is a drag.
  useLayoutEffect(() => {
    if (!width) return;
    ruler.show(box.current!, { start, end, day: number });
    draw();
  }, [ruler, number, start, end, width, draw]);

  // The new colors are in place one frame after the theme changes.
  useEffect(() => {
    const next = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(next);
  }, [resolvedTheme, draw]);

  const redraw = useRef(draw);
  redraw.current = draw;

  useEffect(() => {
    const element = box.current!;
    /** A finger or the mouse button is down, or the mouse's pull still glides. */
    let down = false;
    let glide = 0;
    let resting: ReturnType<typeof setTimeout>;
    let seen = 0;
    // A flick goes on after the finger is gone, so the hand is only off once
    // the ruler stands still.
    const rest = () => {
      clearTimeout(resting);
      seen = element.scrollLeft;
      resting = setTimeout(() => {
        if (down || glide || !ruler.held) return;
        if (element.scrollLeft !== seen) return rest();
        ruler.release();
        const line = Math.round(seen / STEP) * STEP;
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (Math.abs(line - seen) > 0.5) element.scrollTo({ left: line, behavior: still ? 'auto' : 'smooth' });
      }, 140);
    };
    const onScroll = () => {
      ruler.scrolled(element);
      redraw.current();
      if (ruler.held) rest();
    };
    const hold = () => {
      cancelAnimationFrame(glide);
      glide = 0;
      ruler.hold();
    };

    const touch = () => {
      down = true;
      hold();
    };
    const lift = () => {
      down = false;
      rest();
    };
    const wheel = (event: WheelEvent) => {
      if (!event.deltaX && !event.shiftKey) return;
      hold();
      rest();
    };

    // Touch scrolls by itself. A mouse gets the same pull, with a little glide.
    let x = 0;
    let speed = 0;
    const press = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      touch();
      x = event.clientX;
      speed = 0;
      element.setPointerCapture(event.pointerId);
      element.dataset.dragging = 'true';
    };
    const pull = (event: PointerEvent) => {
      if (element.dataset.dragging !== 'true' || !ruler.held) return;
      const by = x - event.clientX;
      x = event.clientX;
      speed = speed * 0.6 + by * 0.4;
      element.scrollLeft += by;
    };
    const drop = () => {
      if (element.dataset.dragging !== 'true') return;
      element.dataset.dragging = 'false';
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const step = () => {
        speed *= 0.94;
        glide = 0;
        // A key or a button may have chosen another day meanwhile.
        if (!ruler.held || Math.abs(speed) <= 0.6) return lift();
        element.scrollLeft += speed;
        glide = requestAnimationFrame(step);
      };
      if (still) lift();
      else step();
    };

    const listeners: [string, (event: never) => void][] = [
      ['scroll', onScroll],
      ['touchstart', touch],
      ['touchend', lift],
      ['touchcancel', lift],
      ['wheel', wheel],
      ['pointerdown', press],
      ['pointermove', pull],
      ['pointerup', drop],
      ['pointercancel', drop]
    ];
    for (const [name, listener] of listeners) element.addEventListener(name, listener as EventListener, { passive: true });
    return () => {
      clearTimeout(resting);
      cancelAnimationFrame(glide);
      ruler.release();
      for (const [name, listener] of listeners) element.removeEventListener(name, listener as EventListener);
    };
  }, [ruler]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const jump = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: -30, PageDown: 30, Home: -span, End: span }[event.key];
    if (jump === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    viewDay.set(dayFrom(Math.min(end, Math.max(start, number + jump))));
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
        aria-valuenow={number - start}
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
