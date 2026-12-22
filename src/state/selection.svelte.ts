import type { DayEvent } from '@/domain/events';

export interface Target {
  num: number;
  event: DayEvent | null;
}

const same = (a: Target | null, b: Target | null) => a?.num === b?.num && a?.event?.key === b?.event?.key;

/** The cloth moves first. The day card and charts follow once it has settled. */
export const SETTLE_MS = 430;

/**
 * Which day is open. `selected` drives the day card and charts. `peek` is what the blanket and the readout
 * show instead, while a mouse is over the blanket or until a tap has settled.
 */
export class Selection {
  selected = $state.raw<Target>({ num: 0, event: null });
  peek = $state.raw<Target | null>(null);
  /** A tap that hasn't settled yet. */
  pending: Target | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  get target(): Target {
    return this.peek ?? this.selected;
  }

  /** A mouse moving over the blanket. Nothing is committed. */
  hover(target: Target) {
    if (!same(this.target, target)) this.peek = target;
  }

  /** A finger moving along the open row. */
  scrub(event: DayEvent | null) {
    const target = { num: this.target.num, event };
    if (same(this.target, target)) return;
    if (this.pending) this.peek = this.pending = target;
    else this.selected = target;
  }

  /** The mouse left the blanket: finish a pending tap, otherwise go back to the selected day. */
  leave() {
    if (this.pending) this.settle();
    this.peek = null;
  }

  /** A tap or key on the blanket: move the cloth now, commit the day when it has settled. */
  open(target: Target) {
    clearTimeout(this.timer);
    this.peek = this.pending = target;
    this.timer = setTimeout(() => this.settle(), SETTLE_MS);
  }

  /** A choice made elsewhere: commit at once and drop a pending tap. */
  pick(num: number) {
    this.cancel();
    this.selected = { num, event: null };
  }

  cancel() {
    clearTimeout(this.timer);
    this.pending = null;
    this.peek = null;
  }

  private settle() {
    const target = this.pending;
    if (!target) return;
    clearTimeout(this.timer);
    this.pending = null;
    this.selected = target;
    // Keep a hover that has already moved on to another day.
    if (same(this.peek, target)) this.peek = null;
  }
}
