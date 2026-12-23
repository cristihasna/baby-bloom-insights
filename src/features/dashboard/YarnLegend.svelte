<script lang="ts">
  import { clock, DAY } from '@/domain/dates';
  import type { Day } from '@/domain/day-model';
  import { sumOf } from '@/domain/math';
  import { count } from '@/domain/summary';
  import { COLOR, SHADE, type Yarn } from '@/knit/palette';
  import type { Dashboard } from '@/state/dashboard.svelte';

  const { view, day }: { view: Dashboard; day: Day } = $props();

  const SMALL = 17;
  const FULL = 35;
  const rows = $derived(view.range.rows);
  const hours = (minutes: number) => `${Math.round(minutes / 60).toLocaleString('en-US')}h`;
  /** A ball of yarn grows with the share of the blanket it covers. */
  const ball = (minutes: number) => Math.min(FULL, Math.max(SMALL, FULL * Math.sqrt(minutes / (rows.length * DAY) / 0.45)));

  const yarns = $derived.by((): Array<{ key: Yarn | 'usual'; name: string; amount: string; radius: number }> => {
    const timed = (key: Yarn, name: string, minutes: number) => ({ key, name, amount: hours(minutes), radius: ball(minutes) });
    const counted = (key: Yarn, name: string, total: number) => ({ key, name, amount: count(total), radius: SMALL });
    return [
      timed('night', 'Night', sumOf(rows, (d) => d.nightLogged)),
      timed('nap', 'Naps', sumOf(rows, (d) => d.napLogged)),
      timed('feed', 'Feeds', sumOf(rows, (d) => d.feedMinutes)),
      counted('wet', 'Wet', sumOf(rows, (d) => d.wetOnly + d.both)),
      counted('dirty', 'Dirty', sumOf(rows, (d) => d.dirtyOnly + d.both)),
      counted('note', 'Notes', sumOf(rows, (d) => d.notes.length)),
      { key: 'usual', name: 'Usual night', amount: `${clock(day.usualBed)} to ${clock(day.usualUp)}`, radius: SMALL },
    ];
  });
</script>

<section>
  <h2>Yarn used</h2>
  <p>Cream is time awake. The dashed threads mark the usual night, averaged over the 30 days before. Tap a colour to hide it.</p>
  <div class="yarns">
    {#each yarns as { key, name, amount, radius } (key)}
      <button aria-pressed={!view.hidden[key]} onclick={() => view.settings.hide(key, !view.hidden[key])}>
        <svg width="52" height="52" viewBox="-36 -36 72 72" aria-hidden="true">
          <circle r={radius} fill={key === 'usual' ? 'none' : COLOR[key]} stroke="var(--stitch)" stroke-width="1.5" />
          <g transform="scale({key === 'usual' ? 0.5 : radius / FULL})" fill="none" stroke={key === 'usual' ? 'var(--cream)' : SHADE[key]} stroke-width="2.4">
            <path d="M-30-14C-10-30 14-28 28-12M-34 0C-12-18 16-16 34 2M-32 12C-12-4 12-2 28 18M-10 32C-4 12 10 2 33 8" />
          </g>
        </svg>
        <b>{name}</b><span>{amount}</span>
      </button>
    {/each}
  </div>
</section>

<style>
  h2 {
    margin: 22px 0 2px;
    font-size: 22px;
  }

  p {
    margin-bottom: 8px;
  }

  .yarns {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px 4px;
  }

  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    min-height: 44px;
    font-size: 15px;
    line-height: 1.2;
  }

  button[aria-pressed='false'] svg {
    opacity: 0.42;
  }

  button[aria-pressed='false'] b {
    text-decoration: line-through;
  }
</style>
