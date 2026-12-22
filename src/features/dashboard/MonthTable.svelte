<script lang="ts">
  import { MONTH_COLUMNS, months } from '@/domain/summary';
  import type { Dashboard } from '@/state/dashboard.svelte';

  const { view }: { view: Dashboard } = $props();
  const rows = $derived(months(view.range, view.birth));
  const aged = $derived(view.birth !== null);
</script>

<section>
  <h2 id="months">Month by month</h2>
  <p>Daily averages by {aged ? 'month of age' : 'month'}. A dash means it wasn’t logged.</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard users need to scroll the table) -->
  <div tabindex="0" role="region" aria-labelledby="months">
    <table>
      <thead>
        <tr><th scope="col">{aged ? 'Age' : 'Month'}</th>{#each MONTH_COLUMNS as name (name)}<th scope="col">{name}</th>{/each}</tr>
      </thead>
      <tbody>
        {#each rows as { label, cells } (label)}
          <tr><th scope="row">{label}</th>{#each cells as cell, i (i)}<td>{cell}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  section {
    padding: 34px 16px 0;
  }

  h2,
  p {
    margin-bottom: 6px;
  }

  h2 {
    font-size: 26px;
  }

  div {
    overflow-x: auto;
  }

  table {
    width: 100%;
    min-width: 640px;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 15px;
  }

  th,
  td {
    padding: 9px 8px;
    border-bottom: 1px dashed var(--stitch);
    text-align: right;
    white-space: nowrap;
  }

  th:first-child {
    padding-left: 0;
    text-align: left;
  }
</style>
