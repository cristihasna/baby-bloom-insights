<script lang="ts">
  import type { Snippet } from 'svelte';

  /** A sewn-on label in the middle of the page, for signing in, loading and errors. */
  const { title, children }: { title: string; children: Snippet } = $props();
</script>

<main>
  <div>
    <h1>{title}</h1>
    {@render children()}
  </div>
</main>

<style>
  main {
    display: grid;
    min-height: 100dvh;
    padding: 24px 16px;
    place-items: center;
  }

  div {
    display: grid;
    justify-items: center;
    gap: 14px;
    width: min(420px, 100%);
    padding: 32px 20px;
    border: 2px dashed var(--stitch);
    background: var(--felt-dark);
    text-align: center;
  }

  h1 {
    font-size: 34px;
  }
</style>
