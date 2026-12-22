<script lang="ts">
  import { ageOn, ageText } from '@/domain/age';
  import { clock, longDate } from '@/domain/dates';
  import { diaperCount, sleepText, usualText } from '@/domain/summary';
  import { COLOR } from '@/knit/palette';
  import type { Dashboard } from '@/state/dashboard.svelte';
  import Icon from './Icon.svelte';

  const { view, big }: { view: Dashboard; big: boolean } = $props();

  const day = $derived(view.shown.day);
  const event = $derived(view.shown.event);
  const many = (value: number, one: string) => `${value} ${one}${value === 1 ? '' : 's'}`;
  const counts = $derived(
    day ? [many(day.feedCount, 'feed'), many(diaperCount(day), 'diaper'), ...(day.notes.length ? [many(day.notes.length, 'note')] : [])].join(', ') : '',
  );
</script>

<div class={['readout', { big }]} aria-live="polite">
  <button class="step" aria-label="Earlier event" onclick={() => view.step(-1)}><Icon name="back" /></button>
  {#if day}
    <div class="text">
      <div class="top"><b>{longDate(day.num)}</b><span>{ageText(ageOn(day.num, view.birth))}</span></div>
      {#if event}
        <div class="line"><span class="swatch" style:background={COLOR[event.yarn]}></span><b>{event.name}{event.detail && `, ${event.detail}`}</b> {event.when}</div>
        <div class="small">{event.messages.join('\n')}</div>
      {:else if day.status === 'empty'}
        <div class="line"><b>Nothing logged</b></div>
      {:else}
        <div class="line">
          <b>{sleepText(day)} asleep{day.status === 'partial' ? ' so far' : ''}</b>
          {[day.up === null ? '' : `up ${clock(day.up)}`, day.bed === null ? '' : `bed ${clock(day.bed)}`].filter(Boolean).join(', ')}
        </div>
        <div class="small">{counts}<br />{usualText(day)}</div>
      {/if}
    </div>
  {/if}
  <button class="step" aria-label="Later event" onclick={() => view.step(1)}><Icon name="forward" /></button>
</div>

<style>
  .readout {
    position: sticky;
    z-index: 3;
    top: 0;
    display: flex;
    height: 128px;
    overflow: hidden;
    background: var(--felt-dark);
  }

  .readout.big {
    height: 92px;
  }

  /* Narrow phones wrap one more line. */
  @media (max-width: 374px) {
    .readout {
      height: 150px;
    }
  }

  .big .small {
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .step {
    display: grid;
    flex: none;
    width: 44px;
    height: 100%;
    place-items: center;
  }

  .text {
    flex: 1;
    min-width: 0;
    padding: 8px 0;
    line-height: 1.3;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 10px;
    font-size: 14px;
    white-space: nowrap;
  }

  .line {
    font-size: 15px;
  }

  .line b {
    font-size: 18px;
  }

  .small {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    font-size: 14px;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
</style>
