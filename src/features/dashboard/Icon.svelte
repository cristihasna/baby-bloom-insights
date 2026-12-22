<script lang="ts">
  const PATHS = { back: 'M13 3 6 10l7 7', forward: 'm7 3 7 7-7 7', expand: 'M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6', close: 'm4 4 12 12M16 4 4 16' };
  const { name }: { name: keyof typeof PATHS | 'calendar' | 'settings' } = $props();
</script>

{#if name in PATHS}
  <svg width="20" height="20" viewBox="0 0 20 20" stroke-width="2.6" aria-hidden="true"><path d={PATHS[name as keyof typeof PATHS]} /></svg>
{:else if name === 'calendar'}
  <svg width="24" height="24" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true"><path d="M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4" /></svg>
{:else}
  <svg width="24" height="24" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true">
    <path d="M3 7h8M17 7h4M3 17h3M12 17h9" /><circle cx="14" cy="7" r="3" /><circle cx="9" cy="17" r="3" />
  </svg>
{/if}

<style>
  svg {
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
