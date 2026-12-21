<script lang="ts">
  import "$lib/design-system/tokens.css";
  import { onMount } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import { goto } from "$app/navigation";
  import { saveOnClose } from "$lib/documents/session.svelte";
  import { toastError, toastReminder } from "$lib/design-system/toast.svelte";
  import Toaster from "$lib/design-system/Toaster.svelte";
  import type { Occurrence } from "$lib/features/calendar/api";
  import Panels from "$lib/shell/Panels.svelte";
  import Sidebar from "$lib/shell/Sidebar.svelte";
  import { syncTheme } from "$lib/theme.svelte";

  let { children } = $props();
  onMount(() => {
    syncTheme().catch(toastError);
    const stops = [
      saveOnClose(),
      listen<[when: string, Occurrence]>("reminder", ({ payload: [when, { event, start }] }) =>
        toastReminder(`${event.title}. ${when}`, {
          label: "Ver",
          run: () => goto(`/calendar?view=day&day=${start.slice(0, 10)}`),
        }),
      ),
    ];
    return () => stops.forEach((stop) => stop.then((off) => off()));
  });
</script>

<div class="app">
  <Sidebar />
  <main>{@render children()}</main>
</div>
<Panels />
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
  /* Pages read best at this width. Editors use the whole window. */
  main > :global(:not(.editor)) {
    max-width: 860px;
    margin-inline: auto;
  }
  main:has(> :global(.editor)) {
    padding: 0;
    overflow: hidden;
  }
  @media (max-width: 760px) {
    main {
      padding: var(--space-6);
    }
  }
</style>
