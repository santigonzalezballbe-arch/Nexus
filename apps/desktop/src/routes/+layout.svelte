<script lang="ts">
  import "$lib/design-system/tokens.css";
  import { onMount } from "svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import Toaster from "$lib/design-system/Toaster.svelte";
  import Sidebar from "$lib/shell/Sidebar.svelte";
  import { syncTheme } from "$lib/theme.svelte";

  let { children } = $props();
  onMount(() => {
    syncTheme().catch(toastError);
  });
</script>

<div class="app">
  <Sidebar />
  <main>{@render children()}</main>
</div>
<Toaster />

<style>
  .app {
    display: flex;
    height: 100vh;
  }
  main {
    flex: 1;
    min-width: 0;
    padding: var(--space-10) var(--space-8);
    overflow-y: auto;
  }
  main > :global(*) {
    max-width: 860px;
    margin-inline: auto;
  }
  @media (max-width: 760px) {
    main {
      padding: var(--space-6);
    }
  }
</style>
