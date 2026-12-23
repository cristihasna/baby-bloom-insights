<script lang="ts">
  import { kpis } from '@/domain/summary';
  import type { Dashboard } from '@/state/dashboard.svelte';

  const { view }: { view: Dashboard } = $props();
  const TITLES = { week: 'These 7 days', '2weeks': 'These 2 weeks', month: 'This month', '3months': 'These 3 months' };

  const title = $derived.by(() => {
    const { choice, n } = view.range;
    if (choice.preset === 'custom') return n === 1 ? 'This day' : `These ${n} days`;
    return choice.preset === 'all' ? `All ${n} days` : TITLES[choice.preset];
  });
  const items = $derived(kpis(view.range, view.comparePending));
</script>

<section>
  <h2>{title}</h2>
  <dl>
    {#each items as { name, value, note } (name)}
      <div><dt>{name}</dt><dd class="figure">{value}</dd><dd class="note">{note}</dd></div>
    {/each}
  </dl>
</section>

<style>
  section {
    padding: 30px 16px 0;
  }

  h2 {
    margin-bottom: 10px;
    font-size: 26px;
  }

  dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 20px;
  }

  @media (min-width: 760px) {
    dl {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  div {
    padding: 10px 0 14px;
    border-top: 2px dashed var(--stitch);
  }

  .figure {
    font-size: 30px;
  }

  .note {
    margin-top: 2px;
    font-size: 15px;
  }
</style>
