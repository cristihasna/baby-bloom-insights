<script lang="ts">
  const { links }: { links: Array<{ id: string; title: string }> } = $props();
</script>

<nav aria-label="Jump to">
  <div>{#each links as { id, title } (id)}<a href="#{id}">{title}</a>{/each}</div>
</nav>

<style>
  nav {
    position: sticky;
    z-index: 2;
    top: 0;
    margin-top: 8px;
    padding: 0 12px;
    background: var(--felt-dark);
  }

  div {
    display: flex;
    justify-content: space-between;
    max-width: 560px;
    overflow-x: auto;
  }

  a {
    padding: 12px 4px;
    font-weight: 600;
  }

  a:focus-visible {
    outline-offset: -3px;
  }
</style>
