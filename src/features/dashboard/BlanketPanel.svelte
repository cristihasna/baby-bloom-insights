<script lang="ts">
  import { untrack } from 'svelte';
  import { devicePixelRatio } from 'svelte/reactivity/window';
  import { blanketSpec } from '@/domain/blanket';
  import type { Day } from '@/domain/day-model';
  import { eventAt } from '@/domain/events';
  import { Fabric } from '@/knit/fabric';
  import { COLOR } from '@/knit/palette';
  import { dayRow } from '@/knit/stitches';
  import type { Dashboard } from '@/state/dashboard.svelte';
  import { fonts } from '@/state/fonts.svelte';
  import { SidewaysDrag } from './drag';
  import Readout from './Readout.svelte';

  /** `height` reports the drawn height, so the day card beside it can match. */
  let { view, height = $bindable(0) }: { view: Dashboard; height?: number } = $props();

  const LOOP = 10.84;
  const STILL = 4;
  let canvas: HTMLCanvasElement;
  let fabric = $state.raw<Fabric | null>(null);
  let width = $state(0);
  const drag = new SidewaysDrag();
  /** Where the mouse was when it last chose a row, and which day that was. */
  let anchor: { y: number; num: number } | null = null;

  const spec = $derived(width && view.range.n ? blanketSpec(view.range, view.settings.hidden, width, view.birth) : null);
  const lastNum = $derived(view.range.rows.at(-1)?.num ?? 0);
  const open = $derived({ row: lastNum - (view.shown.day?.num ?? lastNum), event: view.shown.event });

  /** Loops on the needle continue the colours of the newest row. */
  const loops = $derived.by(() => {
    if (!spec) return [];
    const top = dayRow(spec.rows[0], 72, view.hidden);
    return Array.from({ length: Math.floor((spec.clothWidth - 12) / LOOP) }, (_, i) => {
      const x = 4 + i * LOOP;
      const yarn = top[Math.min(71, Math.floor((x / spec.clothWidth) * 72))];
      return { d: `M${x} 35C${x - 3} 14 ${x - 1} 3 ${x + 3} 3C${x + 7} 3 ${x + 7} 14 ${x + 5} 35`, color: yarn ? COLOR[yarn] : 'var(--stitch)' };
    });
  });
  const needle = $derived(Math.max(300, width));

  $effect(() => {
    const created = new Fabric(canvas);
    fabric = created;
    return () => created.destroy();
  });
  $effect(() => {
    void devicePixelRatio.current;
    if (!fabric || !spec) return;
    height = spec.height;
    const { row, event } = untrack(() => open);
    fabric.update(spec, row, event);
  });
  $effect(() => {
    if (fabric && untrack(() => spec)) fabric.open(open.row, open.event);
  });
  $effect(() => {
    if (fonts.ready) fabric?.repaint();
  });

  function locate(e: MouseEvent): { day: Day; minute: number; tolerance: number } | null {
    if (!fabric || !spec) return null;
    const box = canvas.getBoundingClientRect();
    const y = e.clientY - box.top;
    const hit = fabric.hit(e.clientX - box.left, y);
    // Opening a row moves it from under the mouse. Until the mouse moves up or down, it still means that row.
    const { day } = view.shown;
    if (anchor && day?.num === anchor.num && Math.abs(y - anchor.y) <= STILL) return { ...hit, day };
    const under = spec.rows[hit.row];
    if (anchor || (e instanceof PointerEvent && e.type === 'pointermove' && e.pointerType !== 'touch')) anchor = { y, num: under.num };
    return { ...hit, day: under };
  }

  function press(e: PointerEvent) {
    drag.start(e);
    if (e.pointerType === 'touch') anchor = null;
  }

  function leave(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    anchor = null;
    view.selection.leave();
  }

  function move(e: PointerEvent) {
    const at = locate(e);
    if (!at) return;
    const event = () => eventAt(at.day, at.minute, at.tolerance);
    if (e.pointerType !== 'touch') view.selection.hover({ num: at.day.num, event: event() });
    else if (drag.includes(e) && at.day === view.shown.day) view.selection.scrub(event());
  }

  function tap(e: MouseEvent) {
    // Keyboard clicks have no position. Arrow keys do the work there.
    const at = e.detail ? locate(e) : null;
    if (!at || !spec) return;
    // The first tap on a thin row opens it, the next one picks an event.
    const precise = at.day === view.shown.day || spec.base >= 20;
    view.open(at.day.num, precise ? eventAt(at.day, at.minute, at.tolerance) : null);
  }

  function key(e: KeyboardEvent) {
    const num = view.shown.day?.num;
    if (num === undefined) return;
    if (e.key === 'ArrowUp') view.open(num + 1, null);
    else if (e.key === 'ArrowDown') view.open(num - 1, null);
    else if (e.key === 'ArrowLeft') view.step(-1);
    else if (e.key === 'ArrowRight') view.step(1);
    else return;
    e.preventDefault();
  }
</script>

<div class="panel" bind:clientWidth={width}>
  <Readout {view} big={width > 700} />
  <svg viewBox="0 0 {needle} 34" preserveAspectRatio="xMinYMid slice" aria-hidden="true">
    <path d="M0 6H{needle - 34}L{needle - 2} 15L{needle - 34} 24H0Z" fill="#C98B4E" />
    <path d="M0 6H{needle - 34}L{needle - 2} 15H0Z" fill="#EBBF8A" />
    {#each loops as loop, i (i)}<path d={loop.d} stroke={loop.color} stroke-width="4" fill="none" stroke-linecap="round" />{/each}
  </svg>
  <button
    aria-label="Blanket of days, newest at the top. Tap a row to stretch it open. Up and down arrows change the day, left and right step through its events."
    onpointermove={move}
    onpointerdown={press}
    onpointerleave={leave}
    onclick={tap}
    onkeydown={key}
  >
    <canvas bind:this={canvas} style:height="{spec?.height ?? 0}px"></canvas>
  </button>
  <div class="hours" style:padding-right="{width > 700 ? 34 : 26}px" aria-hidden="true">
    <span>midnight</span><span>06:00</span><span>noon</span><span>18:00</span><span>midnight</span>
  </div>
</div>

<style>
  svg {
    display: block;
    width: 100%;
    height: 34px;
  }

  button {
    display: block;
    width: 100%;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  canvas {
    display: block;
    width: 100%;
  }

  .hours {
    display: flex;
    justify-content: space-between;
    padding: 5px 0 4px;
    font-size: 14px;
  }
</style>
