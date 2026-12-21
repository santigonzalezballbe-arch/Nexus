<script lang="ts">
  import { onMount } from "svelte";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Button from "$lib/design-system/Button.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import * as ipc from "$lib/ipc";
  import { kinds } from "$lib/kinds";
  import CreateDialog from "$lib/shell/CreateDialog.svelte";
  import Recents from "$lib/shell/Recents.svelte";
  import { greeting } from "$lib/time";

  const tiles: { kind: ipc.NewItemKind; label: string; format: string; title: string }[] = [
    { kind: "document", label: "Documento", format: "Texto .txt", title: "Nuevo documento" },
    { kind: "sheet", label: "Hoja de cálculo", format: "Tabla .csv", title: "Nueva hoja de cálculo" },
    { kind: "folder", label: "Carpeta", format: "En tus documentos", title: "Nueva carpeta" },
  ];

  let recents = $state<ipc.RecentItem[] | null>(null);
  let libraryDir = $state("");
  let creating = $state<(typeof tiles)[number] | null>(null);

  const load = async () => {
    recents = await ipc.listRecents();
  };

  /** Runs a command, reports failures, and refreshes the list either way. */
  async function run(command: Promise<unknown>) {
    try {
      await command;
    } catch (e) {
      toastError(e);
    }
    await load().catch(toastError);
  }

  const open = (item: ipc.RecentItem) => run(ipc.openRecent(item.id));

  function created(item: ipc.RecentItem) {
    creating = null;
    toast(`«${item.name}» creado`, { label: "Abrir", run: () => open(item) });
    load().catch(toastError);
  }

  onMount(() => {
    load().catch(toastError);
    ipc.getLibraryDir().then((dir) => (libraryDir = dir), toastError);
  });
</script>

<!-- Files can be moved or deleted while another program is in front. -->
<svelte:window onfocus={() => load().catch(toastError)} />

<div class="home">
  <header>
    <div>
      <h1>{greeting()}</h1>
      <p>Crea algo nuevo o sigue donde lo dejaste.</p>
    </div>
    <Button onclick={() => run(ipc.pickAndOpenFile())}><FolderOpen size={15} />Abrir archivo</Button>
  </header>

  <section class="tiles" aria-label="Crear">
    {#each tiles as tile (tile.kind)}
      {const { icon: Icon, color } = $derived(kinds[tile.kind])}
      <button style:--tile={color} onclick={() => (creating = tile)}>
        <span class="icon"><Icon size={22} strokeWidth={1.75} /></span>
        <span><strong>{tile.label}</strong><small>{tile.format}</small></span>
      </button>
    {/each}
  </section>

  {#if recents}
    <Recents
      items={recents}
      onopen={open}
      onreveal={(item) => run(ipc.revealRecent(item.id))}
      onremove={(item) => run(ipc.removeRecent(item.id))}
    />
  {/if}
</div>

{#if creating}
  <CreateDialog
    kind={creating.kind}
    title={creating.title}
    hint="Se guarda en {libraryDir}"
    oncreated={created}
    onclose={() => (creating = null)}
  />
{/if}

<style>
  .home {
    display: grid;
    gap: var(--space-8);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  header p {
    margin-top: var(--space-1);
    color: var(--text-muted);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: var(--space-3);
  }
  .tiles button {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    text-align: left;
    transition:
      border-color var(--speed),
      background var(--speed);
  }
  .tiles button:hover {
    border-color: var(--tile);
    background: color-mix(in srgb, var(--tile) 5%, var(--bg-raised));
  }
  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--tile) 13%, transparent);
    color: var(--tile);
  }
  strong,
  small {
    display: block;
  }
  strong {
    font-weight: 560;
  }
  small {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
</style>
