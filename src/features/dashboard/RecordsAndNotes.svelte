<script lang="ts">
  import { notes, records } from '@/domain/summary';
  import type { Dashboard } from '@/state/dashboard.svelte';

  const { view }: { view: Dashboard } = $props();
  const FEW = 6;
  let all = $state(false);
  const best = $derived(records(view.range));
  const written = $derived(notes(view.range));
</script>

<div class="columns" id="more">
  <section>
    <h2>Records in these dates</h2>
    {#if best.length}
      <ul>
        {#each best as { name, value, when, num } (name)}
          <li><button class="record" onclick={() => view.pick(num)}><span>{name}<small>{when}</small></span><b class="figure">{value}</b></button></li>
        {/each}
      </ul>
    {:else}
      <p>Nothing logged in these dates.</p>
    {/if}
  </section>
  <section>
    <h2>Notes</h2>
    {#if written.length}
      <ul>
        {#each all ? written : written.slice(0, FEW) as note, i (i)}
          <li><button class="note" onclick={() => view.pick(note.num)}><b>{note.day}</b><span>{note.time}</span><span>{note.text}</span></button></li>
        {/each}
      </ul>
      {#if written.length > FEW}
        <button class="text-button" aria-expanded={all} onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${written.length} notes`}</button>
      {/if}
    {:else}
      <p>No notes logged in these dates.</p>
    {/if}
  </section>
</div>

<style>
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
    gap: 30px 28px;
    padding: 56px 16px 0;
  }

  section {
    min-width: 0;
  }

  h2 {
    margin-bottom: 8px;
    font-size: 26px;
  }

  li button {
    display: grid;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 9px 0;
    border-top: 1px dashed var(--stitch);
    text-align: left;
  }

  .record {
    grid-template-columns: 1fr auto;
    align-items: baseline;
    gap: 12px;
    padding: 6px 0;
  }

  .record .figure {
    font-size: 21px;
  }

  .note {
    grid-template-columns: 64px 46px minmax(0, 1fr);
    overflow-wrap: anywhere;
  }

  small {
    display: block;
    font-size: 14px;
  }
</style>
