<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import Button from "$lib/design-system/Button.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import * as ipc from "$lib/ipc";
  import { openItem } from "$lib/open";
  import CreateDialog from "$lib/shell/CreateDialog.svelte";
  import Recents from "$lib/shell/Recents.svelte";

  interface Props {
    title: string;
    kind: ipc.ItemKind;
    /** Label of the button that creates a document, if the app creates them. */
    create?: string;
    actions?: Snippet;
  }
  let { title, kind, create, actions }: Props = $props();

  let recents = $state<ipc.RecentItem[] | null>(null);
  let naming = $state(false);

  const load = async () => {
    recents = (await ipc.listRecents()).filter((r) => r.kind === kind && r.native);
  };
  onMount(() => {
    load().catch(toastError);
  });

  async function run(command: Promise<unknown>) {
    try {
      await command;
    } catch (e) {
      toastError(e);
    }
    await load().catch(toastError);
  }
</script>

<svelte:window onfocus={() => load().catch(toastError)} />

<div class="home">
  <header>
    <h1>{title}</h1>
    {@render actions?.()}
    {#if create}<Button variant="primary" onclick={() => (naming = true)}><Plus size={15} />{create}</Button>{/if}
  </header>
  {#if recents}
    <Recents
      items={recents}
      filters={false}
      onopen={(item) => run(openItem(item))}
      onreveal={(item) => run(ipc.revealRecent(item.id))}
      onremove={(item) => run(ipc.removeRecent(item.id))}
    />
  {/if}
</div>

{#if naming && create}
  <CreateDialog creation={{ kind: kind as ipc.NewItemKind, title: create }} onclose={() => (naming = false)} />
{/if}

<style>
  .home {
    display: grid;
    gap: var(--space-8);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  h1 {
    margin-right: auto;
  }
</style>
