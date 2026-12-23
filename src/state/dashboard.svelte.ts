import { hiddenYarns } from '@/domain/blanket';
import { dayNumber, todayNumber } from '@/domain/dates';
import { buildModel, type Day } from '@/domain/day-model';
import { eventsOf, type DayEvent } from '@/domain/events';
import { lookback, newestLogged, PRESET_DAYS, rangeBounds, selectRange, type RangeChoice } from '@/domain/range';
import type { Logs } from './logs.svelte';
import { Selection, type Target } from './selection.svelte';
import type { SettingsStore } from './settings.svelte';

/** Without a birth date there is no natural start, so older days load only when asked for. */
const HISTORY_WITHOUT_BIRTH = PRESET_DAYS['3months'];
const OLDEST_WITHOUT_BIRTH = 5 * 366;

/** What the dashboard shows: the range, the days in it and the open day. */
export class Dashboard {
  readonly selection = new Selection();
  today = $state(todayNumber());
  /** The newest day shown. Today isn't finished, so it is loaded, to complete last night, but never shown. */
  readonly yesterday = $derived(this.today - 1);
  /** The range the viewer asked for. It becomes `choice` once its days are loaded. */
  requested = $state.raw<RangeChoice>({ preset: 'week' });
  choice = $state.raw<RangeChoice>({ preset: 'week' });
  ready = $state(false);

  readonly birth = $derived.by(() => {
    const date = this.settings.current.birthDate;
    return date ? dayNumber(date) : null;
  });
  readonly historyStart = $derived(this.birth === null ? this.yesterday - HISTORY_WITHOUT_BIRTH + 1 : Math.min(this.birth, this.yesterday));
  /** The earliest date that can be picked. */
  readonly earliest = $derived(this.birth === null ? this.yesterday - OLDEST_WITHOUT_BIRTH : Math.min(this.birth, this.yesterday));
  readonly model = $derived.by(() => buildModel(this.logs.days, this.settings.current, this.today));
  readonly range = $derived.by(() => selectRange(this.model, this.choice, this.yesterday, this.historyStart));
  readonly hidden = $derived.by(() => hiddenYarns(this.settings.hidden, this.range.n));
  readonly waiting = $derived(this.requested !== this.choice);
  readonly historyPending = $derived.by(() => this.logs.loading && this.logs.loadedFrom > this.historyStart);
  readonly comparePending = $derived.by(
    () => this.logs.loading && this.range.n > 0 && this.range.rows[0].num - this.range.n < this.logs.loadedFrom,
  );

  /** The committed day: the day card and charts show it. */
  readonly day = $derived.by(() => this.resolve(this.selection.selected).day);
  /** The day and event the blanket and readout show, which may be a hover. */
  readonly shown = $derived.by(() => this.resolve(this.selection.target));

  constructor(
    readonly settings: SettingsStore,
    readonly logs: Logs,
  ) {}

  /** Loads the visible days, then the rest of the history in the background. */
  async start() {
    await this.show(this.requested);
    if (this.ready) await this.loadHistory();
  }

  loadHistory() {
    return this.logs.ensure(this.historyStart, this.today);
  }

  /** Switches range. The current blanket stays until the days of the new one are loaded. */
  async show(choice: RangeChoice) {
    this.requested = choice;
    // The page can stay open past midnight.
    if (todayNumber() !== this.today) return this.resume();
    const [from, to] = rangeBounds(choice, this.yesterday, this.historyStart);
    if (from < this.logs.loadedFrom) {
      await this.logs.ensure(choice.preset === 'all' ? from : from - lookback(to - from + 1), this.today);
    }
    if (this.requested !== choice || from < this.logs.loadedFrom) return;
    this.choice = choice;
    this.ready = true;
    this.selection.pick(newestLogged(this.range.rows)?.num ?? this.yesterday);
  }

  /** Called when the viewer returns to the page, perhaps on another day. Also finishes a load that failed. */
  async resume(): Promise<void> {
    const { selected } = this.selection;
    const newest = newestLogged(this.range.rows)?.num;
    this.today = todayNumber();
    await this.logs.refresh(this.today);
    if (this.logs.failed) {
      // Days that are already here can still be shown.
      const [from] = rangeBounds(this.requested, this.yesterday, this.historyStart);
      if (this.waiting && from >= this.logs.loadedFrom) await this.show(this.requested);
      return;
    }
    if (!this.ready || this.waiting) {
      await this.show(this.requested);
    } else {
      // Follow the newest day, unless the viewer was looking at another one or picked one meanwhile.
      const latest = newestLogged(this.range.rows)?.num;
      if (!this.selection.pending && this.selection.selected === selected && selected.num === newest && latest !== undefined && latest !== newest) this.selection.pick(latest);
    }
    if (this.ready) await this.loadHistory();
  }

  /** Opens a day on the blanket, animated. */
  open(num: number, event: DayEvent | null) {
    this.selection.open({ num: this.clamp(num), event });
  }

  /** Shows a day at once. */
  pick(num: number) {
    this.selection.pick(this.clamp(num));
  }

  /** Moves to the next or previous event of the open day. */
  step(direction: 1 | -1) {
    const { day, event } = this.shown;
    if (!day) return;
    const events = eventsOf(day);
    let index = direction > 0 ? 0 : events.length - 1;
    if (event) {
      const at = events.findIndex((e) => e.key === event.key);
      // Time awake is not in the list, so step from where it falls between events.
      const from = at >= 0 ? at : events.filter((e) => e.from <= event.from).length - (direction > 0 ? 1 : 0);
      index = from + direction;
    }
    this.open(day.num, events[index] ?? null);
  }

  private clamp(num: number) {
    const { rows } = this.range;
    return rows.length ? Math.max(rows[0].num, Math.min(rows[rows.length - 1].num, num)) : num;
  }

  private resolve(target: Target): { day: Day | null; event: DayEvent | null } {
    const { rows } = this.range;
    const day = rows.length ? rows[target.num - rows[0].num] : undefined;
    return day ? { day, event: target.event } : { day: newestLogged(rows), event: null };
  }
}
