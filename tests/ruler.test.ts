import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ruler, STEP } from '~/app/ruler';
import { addDays, dayNumber } from '~/core/dates';
import { habitChanges } from '~/core/exchange';
import type { Op } from '~/core/registers';
import { device, habit } from './helpers';

/** Scrolls like a browser: clamps to its content, and reports it afterward. */
class Tape {
  private left = 0;
  private reported = 0;
  private laidOut = 0;
  constructor(public width = 390) {}
  get scrollLeft() {
    return this.left;
  }
  set scrollLeft(value: number) {
    this.left = Math.max(0, Math.min(this.laidOut - this.width, value));
  }
  /** The content's size as the browser sees it, which can lag behind the app. */
  layout(content: number) {
    this.laidOut = content;
    this.scrollLeft = this.left;
  }
  /** Delivers the scroll event, if anything moved. */
  flush(ruler: Ruler) {
    for (let i = 0; i < 5 && this.left !== this.reported; i++) {
      this.reported = this.left;
      ruler.scrolled(this);
    }
  }
}

const TODAY = dayNumber('2026-12-26');

describe('the ruler', () => {
  const setup = (days: number, width = 390) => {
    const chosen: number[] = [];
    const ruler = new Ruler((day) => chosen.push(day));
    const tape = new Tape(width);
    const show = (start: number, day = TODAY, end = TODAY, late = false) => {
      if (!late) tape.layout((end - start) * STEP + tape.width);
      ruler.show(tape, { start, end, day });
      tape.flush(ruler);
    };
    show(TODAY - days);
    return { chosen, ruler, tape, show };
  };

  it.each([390, 864])('a longer range stays on today, even when the new width is laid out late (%i px)', (width) => {
    const { chosen, ruler, tape, show } = setup(0, width);
    // The app sets the position while the browser still has the old size.
    tape.layout(120 * STEP);
    show(TODAY - 120, TODAY, TODAY, true);
    expect(chosen).toEqual([]);
    tape.layout(120 * STEP + width);
    ruler.scrolled(tape);
    expect(tape.scrollLeft).toBe(120 * STEP);
    expect(chosen).toEqual([]);
  });
  it('a shorter range, as after undoing the sample, chooses nothing', () => {
    const { chosen, tape, show } = setup(120);
    show(TODAY - 3);
    expect(tape.scrollLeft).toBe(3 * STEP);
    show(TODAY);
    expect(tape.scrollLeft).toBe(0);
    expect(chosen).toEqual([]);
  });
  it('older history keeps the day that is being viewed', () => {
    const { chosen, tape, show } = setup(30);
    show(TODAY - 30, TODAY - 10);
    show(TODAY - 900, TODAY - 10);
    expect(tape.scrollLeft).toBe(890 * STEP);
    expect(chosen).toEqual([]);
  });
  it('resizing chooses nothing, in either direction', () => {
    const { chosen, ruler, tape, show } = setup(120);
    for (const width of [844, 320, 1440, 390]) {
      // The window changes first and the browser clamps; the app follows.
      tape.width = width;
      tape.scrollLeft += 0;
      tape.flush(ruler);
      show(TODAY - 120);
      expect(tape.scrollLeft).toBe(120 * STEP);
    }
    expect(chosen).toEqual([]);
  });
  it('midnight moves on with today, and leaves a past day alone', () => {
    const { chosen, tape, show } = setup(120);
    show(TODAY - 120, TODAY + 1, TODAY + 1);
    expect(tape.scrollLeft).toBe(121 * STEP);
    show(TODAY - 120, TODAY - 5, TODAY + 1);
    show(TODAY - 120, TODAY - 5, TODAY + 2);
    expect(tape.scrollLeft).toBe(115 * STEP);
    expect(chosen).toEqual([]);
  });
  it('a real drag chooses days until the hand is off', () => {
    const { chosen, ruler, tape } = setup(120);
    ruler.hold();
    tape.scrollLeft -= 34;
    tape.flush(ruler);
    tape.scrollLeft -= 16;
    tape.flush(ruler);
    expect(chosen).toEqual([TODAY - 3, TODAY - 5]);
    ruler.release();
    tape.scrollLeft = 200;
    tape.flush(ruler);
    expect(chosen).toHaveLength(2);
    expect(tape.scrollLeft).toBe(115 * STEP);
  });
  it('older history arriving during a drag keeps the drag on its day', () => {
    const { chosen, ruler, tape, show } = setup(30);
    ruler.hold();
    tape.scrollLeft -= 100;
    tape.flush(ruler);
    show(TODAY - 400, TODAY - 10);
    expect(ruler.held).toBe(true);
    expect(tape.scrollLeft).toBe(390 * STEP);
    tape.scrollLeft -= 10;
    tape.flush(ruler);
    expect(chosen).toEqual([TODAY - 10, TODAY - 11]);
  });
  it('a day chosen another way ends the drag', () => {
    const { ruler, tape, show } = setup(120);
    ruler.hold();
    tape.scrollLeft -= 300;
    tape.flush(ruler);
    show(TODAY - 120, TODAY);
    expect(ruler.held).toBe(false);
    expect(tape.scrollLeft).toBe(120 * STEP);
  });
});

describe('the day being viewed', () => {
  let tabs: { onmessage?: (event: { data: { ops: Op[] } }) => void }[] = [];
  const open = async () => {
    const { garden } = await import('~/app/store');
    const { viewDay } = await import('~/app/view');
    await garden.open();
    return { garden, viewDay };
  };
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ now: new Date(2026, 11, 26, 14, 0) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    tabs = [];
    class Channel {
      onmessage?: (event: { data: { ops: Op[] } }) => void;
      constructor() {
        tabs.push(this);
      }
      postMessage() {}
    }
    vi.stubGlobal('window', { BroadcastChannel: Channel });
    vi.stubGlobal('BroadcastChannel', Channel);
    vi.stubGlobal('document', { addEventListener() {}, visibilityState: 'visible' });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stays on today through loading and undoing the sample', async () => {
    const { garden, viewDay } = await open();
    garden.loadSample();
    expect(viewDay.get()).toBe('2026-12-26');
    expect(viewDay.isToday()).toBe(true);
    garden.undo();
    expect(viewDay.get()).toBe('2026-12-26');
  });
  it('returns to today when the viewed day goes away with the sample', async () => {
    const { garden, viewDay } = await open();
    garden.loadSample();
    viewDay.set('2026-10-01');
    garden.undo();
    expect(viewDay.isToday()).toBe(true);
    garden.loadSample();
    expect(viewDay.get()).toBe('2026-12-26');
  });
  it('doesn’t go before the first day', async () => {
    const { garden, viewDay } = await open();
    garden.loadSample();
    viewDay.set('2020-01-01');
    expect(viewDay.get()).toBe(addDays('2026-12-26', -120));
  });
  it('keeps the viewed day when an import or a sync brings older history', async () => {
    const { garden, viewDay } = await open();
    garden.loadSample();
    const old = (id: string) => habitChanges(habit({ type: 'daily' }, '2024-02-01', undefined, { id, name: id }));
    garden.commit(old('imported'), 'Imported 1 habit');
    expect(viewDay.get()).toBe('2026-12-26');
    viewDay.set('2026-12-20');
    tabs[0]!.onmessage!({ data: { ops: device('other', { now: Date.now() }).ops(old('synced')) } });
    expect(garden.get().habits.some((item) => item.id === 'synced')).toBe(true);
    expect(viewDay.get()).toBe('2026-12-20');
  });
  it('moves on with today at midnight, and leaves a past day alone', async () => {
    const { garden, viewDay } = await open();
    garden.loadSample();
    vi.advanceTimersByTime(11 * 3_600_000);
    expect(garden.get().today).toBe('2026-12-27');
    expect(viewDay.get()).toBe('2026-12-27');
    viewDay.set('2026-12-26');
    vi.advanceTimersByTime(24 * 3_600_000);
    expect(garden.get().today).toBe('2026-12-28');
    expect(viewDay.get()).toBe('2026-12-26');
  });
});
