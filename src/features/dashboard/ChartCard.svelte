<script lang="ts">
  import { devicePixelRatio } from 'svelte/reactivity/window';
  import { dayMonth, weekdayShort } from '@/domain/dates';
  import type { Day } from '@/domain/day-model';
  import { CHART_PAD, drawChart } from '@/knit/chart';
  import { fonts } from '@/state/fonts.svelte';
  import type { Chart, StillChart } from './chart-specs';
  import { SidewaysDrag } from './drag';
  import Icon from './Icon.svelte';

  interface Props {
    chart: Chart | StillChart;
    day: Day;
    onpick: (num: number) => void;
    /** Shows a button that opens the chart full size. */
    onexpand?: () => void;
    /** Fill the height of the parent instead of the chart's own height. */
    fill?: boolean;
  }
  const { chart, day, onpick, onexpand, fill = false }: Props = $props();

  const isStill = (c: Chart | StillChart): c is StillChart => 'still' in c;
  let canvas = $state<HTMLCanvasElement>();
  let width = $state(0);
  let plotHeight = $state(0);
  let near = $state(false);
  const drag = new SidewaysDrag();

  const spec = $derived(chart.spec);
  const height = $derived(fill ? plotHeight : (spec?.height ?? 0));
  const readings = $derived(isStill(chart) ? chart.legend : chart.readings(day));
  const position = $derived(isStill(chart) || !chart.spec ? null : (day.num - chart.spec.items[0].num + 0.5) / chart.spec.items.length);

  $effect(() => {
    if (!canvas) return;
    const observer = new IntersectionObserver(([entry]) => (near = entry.isIntersecting), { rootMargin: '500px' });
    observer.observe(canvas);
    return () => observer.disconnect();
  });
  $effect(() => {
    void fonts.ready;
    void devicePixelRatio.current;
    if (canvas && spec && near && width && height) drawChart(canvas, width, { ...spec, height } as Parameters<typeof drawChart>[2]);
  });

  function pin(e: MouseEvent & { currentTarget: HTMLElement }) {
    if (isStill(chart) || !chart.spec) return;
    const { items } = chart.spec;
    const box = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - box.left - CHART_PAD.left) / (box.width - CHART_PAD.left - CHART_PAD.right);
    const num = items[Math.max(0, Math.min(items.length - 1, Math.floor(share * items.length)))].num;
    if (num !== day.num) onpick(num);
  }

  function key(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    onpick(day.num + (e.key === 'ArrowRight' ? 1 : -1));
  }
</script>

<article class={{ fill }}>
  <div class="head">
    <h3>{chart.title}</h3>
    <strong class="figure">{chart.value}</strong>
    {#if onexpand && spec}<button class="icon-button" aria-label="Show {chart.title} full size" onclick={onexpand}><Icon name="expand" /></button>{/if}
  </div>
  <p>{chart.text}</p>
  {#if spec}
    <div class="plot" bind:clientWidth={width} bind:clientHeight={plotHeight} style:min-height="{spec.height}px">
      {#if isStill(chart)}
        <div class="drawing" role="img" aria-label={chart.alt}><canvas bind:this={canvas} style:height="{height}px"></canvas></div>
      {:else}
        <button
          class="drawing"
          aria-label="{chart.title}. Tap to pin a day, or use the left and right arrows."
          onclick={(e) => e.detail && pin(e)}
          onpointerdown={(e) => drag.start(e)}
          onpointermove={(e) => (e.pointerType === 'touch' ? drag.includes(e) : e.buttons) && pin(e)}
          onkeydown={key}
        >
          <canvas bind:this={canvas} style:height="{height}px"></canvas>
        </button>
        <svg
          width="14"
          height={Math.max(0, height - 14)}
          style:left="calc({CHART_PAD.left}px + (100% - {CHART_PAD.left + CHART_PAD.right}px) * {position?.toFixed(5)})"
          aria-hidden="true"
        >
          <path d="M7 6V{Math.max(6, height - 14)}" stroke="#1D2A54" stroke-width="1.6" /><circle cx="7" cy="6" r="5" fill="#FF7A62" stroke="#1D2A54" stroke-width="1.5" />
        </svg>
      {/if}
    </div>
    <div class="readings">
      {#if !isStill(chart)}<b>{weekdayShort(day.num)} {dayMonth(day.num)}</b>{/if}
      {#each readings as { name, value, color, round } (name)}
        <span><span class="swatch" style:background={color} style:border-radius={round ? '6px' : null}></span>{name} <b>{value}</b></span>
      {/each}
    </div>
  {/if}
</article>

<style>
  article {
    min-width: 0;
  }

  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  h3 {
    flex: 1;
    font-size: 22px;
  }

  .head .icon-button {
    align-self: center;
    margin: -10px -12px -10px -8px;
  }

  strong {
    font-size: 24px;
    white-space: nowrap;
  }

  p {
    margin: 3px 0 8px;
    text-wrap: pretty;
  }

  .plot {
    position: relative;
  }

  .drawing {
    display: block;
    width: 100%;
    touch-action: pan-y;
  }

  /* The drawing must not hold the plot open, or the plot could not shrink with the window. */
  .fill,
  .fill .plot {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .fill .drawing {
    position: absolute;
    inset: 0;
  }

  .fill .head {
    padding-right: 44px;
  }

  canvas {
    display: block;
    width: 100%;
    background: var(--cloth);
  }

  svg {
    position: absolute;
    top: -5px;
    margin-left: -7px;
    pointer-events: none;
  }

  .readings {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 14px;
    padding-top: 7px;
    font-size: 15px;
  }

  .readings > span {
    white-space: nowrap;
  }
</style>
