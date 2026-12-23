<script lang="ts">
  import { ageOn, ageText } from '@/domain/age';
  import { clock, duration, longDate, NONE } from '@/domain/dates';
  import type { Day } from '@/domain/day-model';
  import { eventsOf } from '@/domain/events';
  import { diaperCount, sleepText } from '@/domain/summary';
  import { COLOR, SHADE } from '@/knit/palette';
  import type { Dashboard } from '@/state/dashboard.svelte';
  import Icon from './Icon.svelte';

  const { view, day, wide, listHeight }: { view: Dashboard; day: Day; wide: boolean; listHeight: number } = $props();

  let chosen = $state<boolean | null>(null);
  const listed = $derived(chosen ?? (wide && view.range.n > 14));
  const events = $derived(eventsOf(day));
  const rows = $derived(view.range.rows);
  const counted = $derived((value: number) => (day.status === 'empty' ? NONE : String(value)));
  const facts = $derived([
    [day.sleep === null && day.status !== 'empty' ? 'So far' : 'Asleep', sleepText(day)],
    ['Up at', clock(day.up)],
    ['Bed at', clock(day.bed)],
    ['Naps', counted(day.napCount)],
    ['Awake', duration(day.wake)],
    ['Feeds', counted(day.feedCount)],
    ['Diapers', counted(diaperCount(day))],
    ['Woke', day.wakeups === null ? NONE : `${day.wakeups}×`],
  ]);
</script>

<section aria-label="Selected day">
  <div class="inner">
    <div class="head">
      <button class="icon-button" aria-label="Day before" disabled={day.num <= rows[0].num} onclick={() => view.pick(day.num - 1)}><Icon name="back" /></button>
      <h2>{longDate(day.num)}<span>{ageText(ageOn(day.num, view.birth))}</span></h2>
      <button class="icon-button" aria-label="Day after" disabled={day.num >= rows[rows.length - 1].num} onclick={() => view.pick(day.num + 1)}><Icon name="forward" /></button>
    </div>
    <dl>
      {#each facts as [name, value] (name)}<div><dt>{name}</dt><dd class="figure">{value}</dd></div>{/each}
    </dl>
    {#each day.notes as note, i (i)}<p><b>{clock(note.at)}</b> {note.text}</p>{/each}
    {#if events.length}
      <button class="text-button" aria-expanded={listed} onclick={() => (chosen = !listed)}>
        {listed ? 'Hide events' : events.length === 1 ? 'Show the event' : `Show all ${events.length} events`}
      </button>
    {:else}
      <p class="nothing">Nothing logged on this day.</p>
    {/if}
    {#if listed && events.length}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard users need to scroll the list) -->
      <ol tabindex="0" aria-label="Events" style:max-height={wide ? `${Math.max(260, listHeight)}px` : 'none'}>
        {#each events as event, i (i)}
          <li>
            <b>{event.time}</b>
            <span class="dot" style:background={COLOR[event.yarn]} style:box-shadow="0 0 0 1px {SHADE[event.yarn]}"></span>
            <span>{event.name}</span>
            <span>{event.detail}</span>
            {#each event.messages as message, j (j)}<span class="raw">{message}</span>{/each}
          </li>
        {/each}
      </ol>
    {/if}
  </div>
</section>

<style>
  section {
    padding: 8px 6px;
    background: var(--label);
    color: var(--ink);
  }

  .inner {
    padding: 8px 12px 6px;
    border-block: 2px dashed var(--thread);
  }

  section :focus-visible {
    outline-color: var(--ink);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0 -10px;
  }

  h2 {
    font-size: 23px;
    text-align: center;
  }

  h2 span {
    display: block;
    padding-top: 3px;
    font: 400 15px/1.1 var(--body);
  }

  dl {
    display: grid;
    grid-template-columns: repeat(4, auto);
    justify-content: space-between;
    gap: 6px 10px;
    margin-top: 8px;
  }

  dt {
    font-size: 14px;
  }

  dd {
    font-size: 20px;
  }

  p {
    margin-top: 8px;
    overflow-wrap: anywhere;
  }

  .nothing {
    padding-bottom: 8px;
  }

  ol {
    overflow-y: auto;
  }

  li {
    display: grid;
    grid-template-columns: 48px 14px 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    border-top: 1px solid #d8d3c2;
  }

  .dot {
    width: 12px;
    height: 12px;
    border-radius: 6px;
  }

  .raw {
    grid-column: 3 / 5;
    margin-top: -5px;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
</style>
