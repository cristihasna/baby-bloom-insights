<script lang="ts">
  import DashboardPage from './features/dashboard/DashboardPage.svelte';
  import Login from './features/auth/Login.svelte';
  import Notice from './features/Notice.svelte';
  import type { Auth } from './state/auth.svelte';

  const { auth }: { auth: Auth } = $props();
</script>

{#if auth.status === 'signed-in'}
  <DashboardPage {auth} />
{:else if auth.status === 'signed-out'}
  <Login {auth} />
{:else}
  <Notice title="Baby log"><p role="status">Checking your sign-in…</p></Notice>
{/if}
