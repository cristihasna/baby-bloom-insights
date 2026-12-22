<script lang="ts">
  import { dayMonth, parts } from '@/domain/dates';
  import type { Auth } from '@/state/auth.svelte';
  import { Dashboard } from '@/state/dashboard.svelte';
  import { Logs } from '@/state/logs.svelte';
  import { SettingsStore } from '@/state/settings.svelte';
  import Notice from '../Notice.svelte';
  import BlanketPanel from './BlanketPanel.svelte';
  import { buildSections } from './chart-specs';
  import ChartCard from './ChartCard.svelte';
  import ChartDialog from './ChartDialog.svelte';
  import DayCard from './DayCard.svelte';
  import Header from './Header.svelte';
  import JumpNav from './JumpNav.svelte';
  import Kpis from './Kpis.svelte';
  import MonthTable from './MonthTable.svelte';
  import RecordsAndNotes from './RecordsAndNotes.svelte';
  import SettingsDialog from './SettingsDialog.svelte';
  import YarnLegend from './YarnLegend.svelte';

  const { auth }: { auth: Auth } = $props();
  // svelte-ignore state_referenced_locally (there is one Auth for the life of the page)
  const logs = new Logs(auth);
  const view = new Dashboard(new SettingsStore(), logs);
  void view.start();

  let width = $state(0);
  let blanketHeight = $state(0);
  let settingsOpen = $state(false);
  let expandedId = $state<string | null>(null);
  const wide = $derived(width >= 900);
  const range = $derived(view.range);
  const day = $derived(view.day);
  const sections = $derived(buildSections(range, view.model, view.birth, view.historyPending));
  const expanded = $derived(sections.flatMap((s) => s.charts).find((c) => c.id === expandedId));

  const explain = $derived.by(() => {
    const { n, rows } = range;
    const how = `${n <= 14 ? 'Each stripe is one day' : 'Each thin row is one day'}, newest on top. ${wide ? 'Move over a row to stretch it open.' : 'Tap a row to stretch it open.'} Today appears once it’s over.`;
    if (n <= 14) return how;
    const date = (num: number) => `${dayMonth(num)} ${parts(num).year}`;
    return `${how} ${n} days, ${date(rows[0].num)} to ${date(rows[n - 1].num)}.`;
  });

  function visible() {
    if (document.visibilityState === 'visible' && !logs.loading) void view.resume();
  }
</script>

<svelte:document onvisibilitychange={visible} />
<svelte:window onfocus={visible} />

{#if !view.ready}
  {#if logs.failed}
    <Notice title="The logs didn’t load">
      <p>Check your connection and try again.</p>
      <button class="primary" onclick={() => view.resume()}>Try again</button>
      <button class="text-button" onclick={() => auth.signOut()}>Sign out</button>
    </Notice>
  {:else}
    <Notice title="Baby log"><p role="status">Loading the last few days…</p></Notice>
  {/if}
{:else}
  <main bind:clientWidth={width} class={{ wide }}>
    <Header {view} {wide} onsettings={() => (settingsOpen = true)} />
    {#if logs.failed}
      <p class="status" role="alert">Some days didn’t load. <button class="text-button" onclick={() => view.resume()}>Try again</button></p>
    {:else if view.waiting}
      <p class="status" role="status">Loading those dates…</p>
    {/if}
    {#if view.birth === null}
      <p class="status">Add a birth date to see ages and recommended ranges. <button class="text-button" onclick={() => (settingsOpen = true)}>Open settings</button></p>
    {/if}

    {#if day}
      <p class="explain">{explain}</p>
      <div class="top">
        <div class="blanket"><BlanketPanel {view} bind:height={blanketHeight} /></div>
        <div class="side">
          <DayCard {view} {day} {wide} listHeight={Math.round(blanketHeight - 520)} />
          <YarnLegend {view} {day} />
        </div>
      </div>
      <Kpis {view} />
      <JumpNav links={[...sections, { id: 'more', title: 'Records' }]} />
      <p class="hint">Tap any chart to pin a day. The values under each chart, and the blanket, follow it. The arrows beside a title open that chart full size.</p>
      {#each sections as section (section.id)}
        <section id={section.id}>
          <h2>{section.title}</h2>
          <div class="charts">
            {#each section.charts as chart (chart.id)}<ChartCard {chart} {day} onpick={(num) => view.pick(num)} onexpand={() => (expandedId = chart.id)} />{/each}
          </div>
        </section>
      {/each}
      <RecordsAndNotes {view} />
      {#if range.n > 45}<MonthTable {view} />{/if}
    {:else}
      <p class="empty">Nothing is logged in these dates. Pick others above.</p>
    {/if}
    <p class="out"><button class="text-button" onclick={() => auth.signOut()}>Sign out</button></p>
  </main>
  {#if settingsOpen}<SettingsDialog {view} onclose={() => (settingsOpen = false)} />{/if}
  {#if expanded && day}<ChartDialog chart={expanded} {day} onpick={(num) => view.pick(num)} onclose={() => (expandedId = null)} />{/if}
{/if}

<style>
  main {
    max-width: 1280px;
    margin: 0 auto;
    padding-bottom: 32px;
  }

  .status,
  .explain,
  .hint,
  .empty {
    padding: 4px 16px 10px;
  }

  .status {
    padding-block: 4px 0;
  }

  .hint {
    padding: 14px 16px 0;
  }

  .empty {
    padding-block: 40px;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 20px;
  }

  .wide .top {
    padding: 0 16px;
  }

  .blanket {
    flex: 999 1 560px;
    min-width: 0;
  }

  .side {
    flex: 1 1 320px;
    min-width: 0;
    padding: 0 16px;
  }

  .wide .side {
    padding: 0;
  }

  section {
    padding: 54px 16px 0;
  }

  section h2 {
    margin-bottom: 14px;
    font-size: 32px;
    line-height: 1;
  }

  .charts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
    align-items: start;
    gap: 30px 28px;
  }

  .out {
    padding: 22px 16px 0;
  }
</style>
