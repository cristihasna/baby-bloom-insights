<script lang="ts">
  import { dayNumber, isoDate } from '@/domain/dates';
  import { PRESETS } from '@/domain/range';
  import type { Dashboard } from '@/state/dashboard.svelte';
  import Icon from './Icon.svelte';

  const { view, wide, onsettings }: { view: Dashboard; wide: boolean; onsettings: () => void } = $props();

  let picking = $state(false);
  const rows = $derived(view.range.rows);
  const from = $derived(rows.length ? rows[0].num : view.today);
  const to = $derived(rows.length ? rows[rows.length - 1].num : view.today);

  function change(edge: 'from' | 'to', input: HTMLInputElement) {
    const num = input.value ? dayNumber(input.value) : NaN;
    // Half-typed years are valid dates too, so ignore anything out of bounds.
    if (!(num >= view.earliest && num <= view.today)) return;
    void view.show({ preset: 'custom', from: edge === 'from' ? num : from, to: edge === 'to' ? num : to });
  }
</script>

<header>
  <h1>Baby log</h1>
  <div class={['icons', { wide }]}>
    <button class="icon-button" aria-label="Pick dates" aria-expanded={picking} onclick={() => (picking = !picking)}><Icon name="calendar" /></button>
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
    <label>From<input class="field" type="date" value={isoDate(from)} min={isoDate(view.earliest)} max={isoDate(view.today)} onchange={(e) => change('from', e.currentTarget)} /></label>
    <label>To<input class="field" type="date" value={isoDate(to)} min={isoDate(view.earliest)} max={isoDate(view.today)} onchange={(e) => change('to', e.currentTarget)} /></label>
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

  label {
    flex: 1 1 140px;
    max-width: 220px;
  }
</style>
