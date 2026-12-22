<script lang="ts">
  import { clock, isoDate } from '@/domain/dates';
  import type { Dashboard } from '@/state/dashboard.svelte';

  const { view, onclose }: { view: Dashboard; onclose: () => void } = $props();
  const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
  const settings = $derived(view.settings.current);
  let dialog: HTMLDialogElement;

  $effect(() => dialog.showModal());

  function setBirthDate(input: HTMLInputElement) {
    if (!input.validity.valid) return;
    view.settings.update({ birthDate: input.value || null });
    void view.loadHistory();
  }
</script>

<dialog bind:this={dialog} {onclose} onclick={(e) => e.target === dialog && dialog.close()} aria-labelledby="settings-title">
  <div class="sheet">
    <h2 id="settings-title">Settings</h2>
    <label>
      Birth date
      <input class="field" type="date" value={settings.birthDate ?? ''} min="2000-01-01" max={isoDate(view.today)} onchange={(e) => setBirthDate(e.currentTarget)} />
    </label>
    <p>Used for ages, recommended ranges and how far back to load.</p>
    <div class="pair">
      <label>
        Night starts
        <select class="field" value={settings.nightStartHour} onchange={(e) => view.settings.update({ nightStartHour: Number(e.currentTarget.value) })}>
          {#each HOURS as hour (hour)}<option value={hour}>{clock(hour * 60)}</option>{/each}
        </select>
      </label>
      <label>
        Night ends
        <select class="field" value={settings.nightEndHour} onchange={(e) => view.settings.update({ nightEndHour: Number(e.currentTarget.value) })}>
          {#each HOURS as hour (hour)}<option value={hour}>{clock(hour * 60)}</option>{/each}
        </select>
      </label>
    </div>
    <p>Helps tell night sleep from naps. The dashed threads on the blanket use real bedtimes once there are three days of them.</p>
    <p>Changes are saved on this device.</p>
    <button class="primary" onclick={() => dialog.close()}>Done</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(420px, calc(100vw - 32px));
    max-width: none;
    padding: 0;
    border: 0;
    background: var(--felt);
    color: var(--cream);
  }

  dialog::backdrop {
    background: rgb(8 28 24 / 70%);
  }

  .sheet {
    display: grid;
    gap: 12px;
    padding: 18px;
    border: 2px dashed var(--stitch);
  }

  h2 {
    font-size: 26px;
  }

  p {
    margin-top: -6px;
    font-size: 15px;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .primary {
    justify-self: start;
    margin-top: 4px;
  }
</style>
