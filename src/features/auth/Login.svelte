<script lang="ts">
  import type { Auth } from '@/state/auth.svelte';
  import Notice from '../Notice.svelte';

  const { auth }: { auth: Auth } = $props();
  let leaving = $state(false);

  async function signIn() {
    leaving = true;
    try {
      await auth.signIn();
    } catch (cause) {
      auth.error = cause instanceof Error ? cause.message : 'Sign-in could not start.';
      leaving = false;
    }
  }
</script>

<!-- Coming back with the browser's Back button restores the page as it was left. -->
<svelte:window onpageshow={(e) => e.persisted && (leaving = false)} />

<Notice title="Baby log">
  <p>Sign in to see the sleeps, feeds and diapers you’ve logged.</p>
  {#if auth.error}<p role="alert"><b>{auth.error}</b></p>{/if}
  <button class="primary" disabled={leaving} onclick={signIn}>{leaving ? 'Opening Google…' : 'Sign in with Google'}</button>
</Notice>
