/** Pixels per day. */
export const STEP = 10;

/** The part of a scrolling element the ruler needs. */
export type Scroller = { scrollLeft: number };

export type RulerView = {
  /** Day numbers at both ends, and the one being viewed. */
  start: number;
  end: number;
  day: number;
};

/**
 * Decides whether a scroll of the ruler was the person or the app. A scroll
 * event looks the same for a drag, for a position the app set, and for one the
 * browser clamped because the ruler got shorter. So a scroll only ever changes
 * the day while a hand is known to be on it (`hold`); any other scroll that
 * leaves the day behind is put back.
 */
export class Ruler {
  private view: RulerView = { start: 0, end: 0, day: 0 };
  private holding = false;
  constructor(private readonly choose: (day: number) => void) {}

  get held() {
    return this.holding;
  }

  /** A finger, mouse button, or wheel is on the ruler, or it still glides. */
  hold() {
    this.holding = true;
  }

  release() {
    this.holding = false;
  }

  /** The range or the day changed: show it, without choosing anything. */
  show(scroller: Scroller, next: RulerView) {
    const shift = (this.view.start - next.start) * STEP;
    // Another way of choosing a day, such as a key, wins over the drag.
    if (next.day !== this.view.day) this.release();
    this.view = next;
    if (!this.holding) return this.settle(scroller);
    if (!shift) return;
    // Older days arrived during a drag. Keep the same day under the mark.
    const want = scroller.scrollLeft + shift;
    scroller.scrollLeft = want;
    if (Math.abs(scroller.scrollLeft - want) > 1) this.release();
  }

  scrolled(scroller: Scroller) {
    if (!this.holding) return this.settle(scroller);
    const { start, end } = this.view;
    const day = Math.min(end, Math.max(start, start + Math.round(scroller.scrollLeft / STEP)));
    if (day === this.view.day) return;
    this.view = { ...this.view, day };
    this.choose(day);
  }

  /** Puts the day under the mark, unless it's there within half a step. */
  private settle(scroller: Scroller) {
    const want = (this.view.day - this.view.start) * STEP;
    if (Math.abs(scroller.scrollLeft - want) > STEP / 2 + 1) scroller.scrollLeft = want;
  }
}
