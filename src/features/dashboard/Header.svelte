<script lang="ts">
  import { dayNumber, isoDate, longDate, parts } from '@/domain/dates';
  import { PRESETS, rangeBounds } from '@/domain/range';
  import type { Dashboard } from '@/state/dashboard.svelte';
  import Icon from './Icon.svelte';

  const { view, wide, onsettings }: { view: Dashboard; wide: boolean; onsettings: () => void } = $props();

  let picking = $state(false);

  // What the fields say. While someone types, that can be a date they don't mean yet, so it is applied only
  // when the two make sense together, and the fields are never changed under their hands.
  let from = $state('');
  let to = $state('');
  const problem = $derived.by(() => {
    const [a, b] = [dayNumber(from), dayNumber(to)];
    if (Math.min(a, b) < view.earliest || Math.max(a, b) > view.yesterday) return `Pick dates from ${longDate(view.earliest)} ${parts(view.earliest).year} to yesterday.`;
    return a > b ? 'The first date is after the last one.' : '';
  });

  function toggle() {
    picking = !picking;
    // The range asked for, which may still be loading.
    const [first, last] = rangeBounds(view.requested, view.yesterday, view.historyStart);
    from = isoDate(Math.max(first, view.earliest));
    to = isoDate(last);
  }

  function change(edge: 'from' | 'to', { value }: HTMLInputElement) {
    if (!value) return;
    if (edge === 'from') from = value;
    else to = value;
    if (!problem) void view.show({ preset: 'custom', from: dayNumber(from), to: dayNumber(to) });
  }
</script>

<header>
  <h1>Baby log</h1>
  <div class={['icons', { wide }]}>
    <button class="icon-button" aria-label="Pick dates" aria-expanded={picking} onclick={toggle}><Icon name="calendar" /></button>
    <button class="icon-button" aria-label="Settings" onclick={onsettings}><Icon name="settings" /></button>
  </div>
  <nav aria-label="Date range">
    {#each PRESETS as { value, label } (value)}
      <button
        aria-pressed={view.requested.preset === value}
        onclick={() => {
          picking = false;
          void view.show({ preset: value });
        }}>{label}</button>
    {/each}
  </nav>
</header>
{#if picking}
  <div class="dates">
    <label>From<input class="field" type="date" value={from} min={isoDate(view.earliest)} max={isoDate(view.yesterday)} onchange={(e) => change('from', e.currentTarget)} /></label>
    <label>To<input class="field" type="date" value={to} min={isoDate(view.earliest)} max={isoDate(view.yesterday)} onchange={(e) => change('to', e.currentTarget)} /></label>
    <p role="status">{problem}</p>
  </div>
{/if}

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 24px;
    padding: 12px 16px 0;
  }

  h1 {
    font-size: 30px;
    line-height: 1;
  }

  .icons {
    display: flex;
    order: 1;
    margin-right: -10px;
  }

  .icons.wide {
    order: 3;
  }

  nav {
    display: flex;
    flex: 1 1 340px;
    order: 2;
    justify-content: space-between;
    max-width: 460px;
    margin: 0 -8px;
  }

  nav button {
    min-height: 44px;
    padding: 0 7px;
    white-space: nowrap;
  }

  nav button[aria-pressed='true'] {
    font-weight: 700;
    text-decoration: underline var(--accent) 3px;
    text-underline-offset: 7px;
  }

  .dates {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 8px 16px 12px;
  }

  .dates p {
    flex-basis: 100%;
  }

  .dates p:empty {
    display: none;
  }

  label {
    flex: 1 1 140px;
    max-width: 220px;
  }
</style>
