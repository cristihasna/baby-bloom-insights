<script lang="ts">
  import type { Day } from '@/domain/day-model';
  import type { Chart, StillChart } from './chart-specs';
  import ChartCard from './ChartCard.svelte';
  import Icon from './Icon.svelte';

  const { chart, day, onpick, onclose }: { chart: Chart | StillChart; day: Day; onpick: (num: number) => void; onclose: () => void } = $props();
  let dialog: HTMLDialogElement;

  $effect(() => dialog.showModal());
</script>

<dialog bind:this={dialog} {onclose} onclick={(e) => e.target === dialog && dialog.close()} aria-label={chart.title}>
  <div class="sheet">
    <button class="icon-button" aria-label="Close" onclick={() => dialog.close()}><Icon name="close" /></button>
    <ChartCard {chart} {day} {onpick} fill />
  </div>
</dialog>

<style>
  /* The size limit keeps the canvas of a long range within what browsers can draw. */
  dialog {
    width: min(1600px, calc(100vw - 24px));
    max-width: none;
    height: min(1000px, calc(100dvh - 24px));
    max-height: none;
    padding: 0;
    border: 0;
    background: var(--felt);
    color: var(--cream);
    overscroll-behavior: contain;
  }

  dialog::backdrop {
    background: rgb(8 28 24 / 70%);
  }

  .sheet {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 100%;
    padding: 18px;
    border: 2px dashed var(--stitch);
  }

  .icon-button {
    position: absolute;
    z-index: 1;
    top: 8px;
    right: 8px;
  }

  /* The text beside it runs close. */
  .icon-button:focus-visible {
    outline-offset: -5px;
  }
</style>
