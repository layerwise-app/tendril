import { useTheme } from 'next-themes';
import { useEffect, useRef, type CSSProperties } from 'react';
import { speciesById } from '~/config/tendril';
import { viewDay, viewNumber } from '~/app/view';
import { Status, type History } from '~/core/history';
import { drawPlant } from '~/garden/draw';
import { growPlant } from '~/garden/grow';
import { inksFor } from '~/garden/palette';

type Props = {
  history: History;
  species: string;
  color: string;
  /** CSS pixels. */
  width: number;
  height: number;
  /** Where the stem stands, from the left. The middle, unless told otherwise. */
  foot?: number;
  className?: string;
  style?: CSSProperties;
};

type Painter = {
  props: Props & { theme: 'day' | 'night' };
  canvas: HTMLCanvasElement;
  visible: boolean;
  dirty: boolean;
  /** A completed day that is springing in, or sinking back out. */
  spring: { value: number; speed: number; target: number; history: History; index: number } | null;
  /** The older stems, drawn once: only the newest one changes from day to day. */
  older: { key: string; history: History; canvas: HTMLCanvasElement } | null;
};

/* 1 loop draws every plant that changed, so a drag costs 1 frame, not 50. */
const painters = new Set<Painter>();
let frame = 0;
let before = 0;

function schedule() {
  if (!frame) {
    before = 0;
    frame = requestAnimationFrame(tick);
  }
}

function tick(now: number) {
  const elapsed = before ? Math.min(0.034, (now - before) / 1000) : 1 / 60;
  before = now;
  let moving = false;
  for (const painter of painters) {
    const { spring } = painter;
    if (spring) {
      // A light, underdamped spring: about 15 percent past, then home.
      for (let i = 0; i < 2; i++) {
        const dt = elapsed / 2;
        spring.speed += ((spring.target - spring.value) * 190 - spring.speed * 13) * dt;
        spring.value += spring.speed * dt;
      }
      if (Math.abs(spring.target - spring.value) < 0.004 && Math.abs(spring.speed) < 0.05) painter.spring = null;
      else moving = true;
      painter.dirty = true;
    }
    if (painter.dirty && painter.visible) paint(painter);
  }
  if (moving) frame = requestAnimationFrame(tick);
  else frame = 0;
}

const isDone = (history: History, index: number) =>
  history.status[index] === Status.Done || history.status[index] === Status.Extra;

function paint(painter: Painter) {
  painter.dirty = false;
  const { canvas, spring } = painter;
  const { width, height, species, color, theme, foot = width / 2 } = painter.props;
  const history = spring?.history ?? painter.props.history;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  if (!context) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  } else {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, w, h);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const index = spring ? spring.index : viewNumber() - history.start;
  // Before the habit began there is nothing in this spot yet.
  if (index < 0) return;
  const plant = growPlant(history, species, Math.min(index, history.status.length - 1), spring ? Math.max(0, spring.value) : 1);
  const options = {
    x: foot,
    y: height - 2,
    height: height * 0.98,
    inks: inksFor(theme, color, speciesById(species).tint)
  };
  if (spring || plant.stems.length < 2) {
    drawPlant(context, plant, { ...options, sway: spring ? spring.speed * 0.012 : 0 });
    return;
  }
  const key = [plant.stems.length, plant.length, w, h, foot, theme, species, color].join();
  if (painter.older?.key !== key || painter.older.history !== history) {
    const layer = painter.older?.canvas ?? document.createElement('canvas');
    // Setting the size also clears it.
    layer.width = w;
    layer.height = h;
    const pen = layer.getContext('2d');
    if (!pen) return;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawPlant(pen, plant, { ...options, only: 'older' });
    painter.older = { key, history, canvas: layer };
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(painter.older.canvas, 0, 0);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawPlant(context, plant, { ...options, only: 'newest' });
}

viewDay.onMove(() => {
  for (const painter of painters) {
    painter.dirty = true;
    painter.spring = null;
  }
  if (painters.size) schedule();
});

let observer: IntersectionObserver | null = null;
const byCanvas = new WeakMap<Element, Painter>();
const watch = (canvas: Element) => {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const painter = byCanvas.get(entry.target);
        if (!painter) continue;
        painter.visible = entry.isIntersecting;
        if (!painter.visible) painter.older = null;
      }
      schedule();
    },
    { rootMargin: '80px' }
  );
  observer.observe(canvas);
};

export function PlantCanvas(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const painter = useRef<Painter | null>(null);
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === 'dark' ? 'night' : 'day';

  useEffect(() => {
    const canvas = ref.current!;
    const item: Painter = { props: { ...props, theme }, canvas, visible: true, dirty: true, spring: null, older: null };
    painter.current = item;
    painters.add(item);
    byCanvas.set(canvas, item);
    watch(canvas);
    schedule();
    return () => {
      painters.delete(item);
      observer?.unobserve(canvas);
    };
    // The painter lives as long as its canvas; props reach it below.
  }, []);

  useEffect(() => {
    const item = painter.current!;
    const old = item.props;
    item.props = { ...props, theme };
    item.dirty = true;
    if (old.history !== props.history) {
      const index = viewNumber() - props.history.start;
      const was = isDone(old.history, viewNumber() - old.history.start);
      const is = isDone(props.history, index);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (was !== is && !still && old.species === props.species) {
        const from = item.spring;
        item.spring = {
          value: from?.value ?? (is ? 0 : 1),
          speed: from?.speed ?? 0,
          target: is ? 1 : 0,
          // On the way out, the day that is leaving still has to be there.
          history: is ? props.history : old.history,
          index: is ? index : viewNumber() - old.history.start
        };
      } else if (was === is && item.spring) item.spring = null;
    }
    schedule();
  }, [props.history, props.species, props.color, props.width, props.height, props.foot, theme]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={props.className}
      style={{ ...props.style, width: props.width, height: props.height }}
    />
  );
}
