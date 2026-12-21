<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import CalendarPlus from "@lucide/svelte/icons/calendar-plus";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Button from "$lib/design-system/Button.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import { addDays, at, today } from "$lib/dates";
  import { listEvents, listTasks, type Occurrence, type Task } from "$lib/features/calendar/api";
  import * as ipc from "$lib/ipc";
  import { kinds } from "$lib/kinds";
  import { openItem } from "$lib/open";
  import NameDialog from "$lib/shell/NameDialog.svelte";
  import Agenda from "$lib/shell/Agenda.svelte";
  import Recents from "$lib/shell/Recents.svelte";
  import { greeting } from "$lib/time";

  const tiles: { kind: ipc.NewItemKind; label: string; detail: string; title: string }[] = [
    { kind: "document", label: "Documento", detail: "Nexus Writer", title: "Nuevo documento" },
    { kind: "sheet", label: "Hoja de cálculo", detail: "Nexus Sheets", title: "Nueva hoja de cálculo" },
    { kind: "slides", label: "Presentación", detail: "Nexus Slides", title: "Nueva presentación" },
    { kind: "site", label: "Sitio web", detail: "Nexus Sites", title: "Nuevo sitio web" },
    { kind: "folder", label: "Carpeta", detail: "En tus documentos", title: "Nueva carpeta" },
  ];

  let recents = $state<ipc.RecentItem[] | null>(null);
  let agenda = $state.raw<{ events: Occurrence[]; tasks: Task[] }>({ events: [], tasks: [] });
  let libraryDir = $state("");
  let creating = $state<(typeof tiles)[number] | null>(null);

  const load = async () => {
    const day = today();
    const [items, events, tasks] = await Promise.all([
      ipc.listRecents(),
      listEvents(at(day), at(addDays(day, 1))),
      listTasks(),
    ]);
    recents = items;
    agenda = { events, tasks: tasks.filter((t) => !t.done && t.due && t.due <= day) };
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

  const open = (item: ipc.RecentItem) => run(openItem(item));
  const pick = () => run(ipc.pickFile().then((item) => item && openItem(item)));

  async function create(kind: ipc.NewItemKind, name: string) {
    const item = await ipc.createItem(ipc.LIBRARY, kind, name);
    creating = null;
    if (item.native) return openItem(item);
    toast(`«${item.name}» creado`, { label: "Abrir", run: () => open(item) });
    await load();
  }

  onMount(() => {
    load().catch(toastError);
    ipc.listWorkspaces().then(([library]) => (libraryDir = library.path), toastError);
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
    <Button onclick={pick}><FolderOpen size={15} />Abrir archivo</Button>
  </header>

  <section class="tiles" aria-label="Crear">
    {#each tiles as tile (tile.kind)}
      {const { icon: Icon, color } = $derived(kinds[tile.kind])}
      <button style:--tile={color} onclick={() => (creating = tile)}>
        <span class="icon"><Icon size={22} strokeWidth={1.75} /></span>
        <span><strong>{tile.label}</strong><small>{tile.detail}</small></span>
      </button>
    {/each}
    <button style:--tile="var(--app-calendar)" onclick={() => goto("/calendar?new")}>
      <span class="icon"><CalendarPlus size={22} strokeWidth={1.75} /></span>
      <span><strong>Evento</strong><small>Nexus Calendar</small></span>
    </button>
  </section>

  {#if agenda.events.length || agenda.tasks.length}<Agenda {...agenda} />{/if}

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
  {const { kind, title } = $derived(creating)}
  <NameDialog
    {title}
    hint="Se guarda en {libraryDir}"
    onsubmit={(name) => create(kind, name)}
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
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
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
