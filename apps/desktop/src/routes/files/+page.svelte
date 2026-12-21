<script lang="ts">
  import { listen } from "@tauri-apps/api/event";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import FolderInput from "@lucide/svelte/icons/folder-input";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import FolderPlus from "@lucide/svelte/icons/folder-plus";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import X from "@lucide/svelte/icons/x";
  import Button from "$lib/design-system/Button.svelte";
  import ContextMenu, { type ContextMenuState } from "$lib/design-system/ContextMenu.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import MoveDialog from "$lib/features/files/MoveDialog.svelte";
  import { byName, formatSize, join } from "$lib/features/files/paths";
  import * as ipc from "$lib/ipc";
  import { kinds } from "$lib/kinds";
  import { openItem } from "$lib/open";
  import NameDialog from "$lib/shell/NameDialog.svelte";
  import { isTyping } from "$lib/shell/shell.svelte";
  import { timeAgo } from "$lib/time";

  type SortKey = "name" | "modifiedAt" | "size";
  const columns: { key: SortKey; label: string }[] = [
    { key: "name", label: "Nombre" },
    { key: "modifiedAt", label: "Modificado" },
    { key: "size", label: "Tamaño" },
  ];

  const at = $derived<ipc.Location>({
    workspace: Number(page.url.searchParams.get("w") ?? 0),
    path: page.url.searchParams.get("p") ?? "",
  });
  let workspaces = $state<ipc.Workspace[]>([]);
  let entries = $state<ipc.Entry[] | null>(null);
  let error = $state<string | null>(null);
  let query = $state("");
  let filter = $state<HTMLInputElement>();
  let menu = $state.raw<ContextMenuState | null>(null);
  let sort = $state<{ key: SortKey; desc: boolean }>({ key: "name", desc: false });
  let dialog = $state<{ kind: "create" } | { kind: "rename" | "move"; name: string } | null>(null);
  let dragged = $state<ipc.Location | null>(null);
  let dropTarget = $state<string | null>(null);

  const workspace = $derived(workspaces.find((w) => w.id === at.workspace));
  const crumbs = $derived([
    { name: workspace?.name ?? "", path: "" },
    ...at.path
      .split("/")
      .filter(Boolean)
      .map((name, i, all) => ({ name, path: all.slice(0, i + 1).join("/") })),
  ]);
  const shown = $derived.by(() => {
    const needle = query.trim().toLocaleLowerCase("es");
    const list = (entries ?? []).filter((e) => e.name.toLocaleLowerCase("es").includes(needle));
    const { key, desc } = sort;
    // Folders first, as in every file manager.
    return list.sort((a, b) => {
      const folders = Number(b.kind === "folder") - Number(a.kind === "folder");
      if (folders) return folders;
      const order = key === "name" ? byName(a, b) : a[key] - b[key] || byName(a, b);
      return desc ? -order : order;
    });
  });

  const url = (l: ipc.Location) => `/files?${new URLSearchParams({ w: String(l.workspace), p: l.path })}`;

  async function load() {
    const here = at;
    try {
      const list = await ipc.listFolder(here, true);
      if (here !== at) return;
      entries = list;
      error = null;
    } catch (e) {
      if (here !== at) return;
      entries = [];
      error = String(e);
    }
  }
  const loadWorkspaces = async () => {
    workspaces = await ipc.listWorkspaces();
  };

  $effect(() => {
    void at;
    query = "";
    load();
  });

  onMount(() => {
    loadWorkspaces().catch(toastError);
    // One save can cause several events.
    let timer: ReturnType<typeof setTimeout>;
    const stop = listen("folder-changed", () => {
      clearTimeout(timer);
      timer = setTimeout(load, 150);
    });
    return () => {
      clearTimeout(timer);
      stop.then((off) => off());
    };
  });

  async function run(command: Promise<unknown>) {
    try {
      await command;
    } catch (e) {
      toastError(e);
    }
    await load();
  }

  async function open(entry: ipc.Entry) {
    const target = join(at, entry.name);
    if (entry.kind === "folder") await goto(url(target));
    else await openItem(await ipc.rememberItem(target)).catch(toastError);
  }

  async function trash(entry: ipc.Entry) {
    try {
      await ipc.trashItem(join(at, entry.name));
      toast(`«${entry.name}» está en la papelera`);
    } catch (e) {
      toastError(e);
    }
    await load();
  }

  async function addWorkspace() {
    try {
      const id = await ipc.pickWorkspace();
      if (id === null) return;
      await loadWorkspaces();
      await goto(url({ workspace: id, path: "" }));
    } catch (e) {
      toastError(e);
    }
  }

  async function removeWorkspace(id: number) {
    await run(ipc.removeWorkspace(id));
    await loadWorkspaces().catch(toastError);
    await goto(url(ipc.LIBRARY));
  }

  const actionsOf = (entry: ipc.Entry) => [
    { label: "Abrir", icon: ExternalLink, keys: "Intro", onselect: () => open(entry) },
    { label: "Cambiar nombre", icon: Pencil, keys: "F2", onselect: () => (dialog = { kind: "rename", name: entry.name }) },
    { label: "Mover a…", icon: FolderInput, onselect: () => (dialog = { kind: "move", name: entry.name }) },
    {
      label: "Mostrar en su carpeta",
      icon: FolderOpen,
      onselect: () => run(ipc.rememberItem(join(at, entry.name)).then((item) => ipc.revealRecent(item.id))),
    },
    { label: "Mover a la papelera", icon: Trash2, keys: "Supr", onselect: () => trash(entry) },
  ];

  function onkeydown(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && (key === "f" || (e.shiftKey && key === "n"))) {
      e.preventDefault();
      if (key === "f") filter?.focus();
      else dialog = { kind: "create" };
      return;
    }
    if (mod || e.altKey || isTyping(e.target)) return;
    const buttons = [...document.querySelectorAll<HTMLElement>("tbody .open")];
    const row = buttons.indexOf(document.activeElement as HTMLElement);
    const entry = shown[row];
    const actions: Record<string, (() => unknown) | false | undefined> = {
      arrowdown: () => buttons[Math.min(row + 1, buttons.length - 1)]?.focus(),
      arrowup: () => buttons[Math.max(row - 1, 0)]?.focus(),
      home: () => buttons[0]?.focus(),
      end: () => buttons.at(-1)?.focus(),
      backspace: crumbs.length > 1 && (() => goto(url({ workspace: at.workspace, path: crumbs[crumbs.length - 2].path }))),
      f2: entry && (() => (dialog = { kind: "rename", name: entry.name })),
      delete: entry && (() => trash(entry)),
    };
    const action = actions[key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  /** Makes an element accept a dragged entry and move it to `to`. */
  function drop(to: ipc.Location) {
    const key = `${to.workspace}:${to.path}`;
    const accepts = () => dragged && !(dragged.workspace === to.workspace && dragged.path === to.path);
    return {
      ondragover: (e: DragEvent) => {
        if (!accepts()) return;
        e.preventDefault();
        dropTarget = key;
      },
      ondragleave: () => (dropTarget = null),
      ondrop: (e: DragEvent) => {
        e.preventDefault();
        dropTarget = null;
        if (dragged) run(ipc.moveItem(dragged, to));
        dragged = null;
      },
    };
  }
  const isDropTarget = (to: ipc.Location) => dropTarget === `${to.workspace}:${to.path}`;
</script>

<svelte:window {onkeydown} />
<ContextMenu bind:menu />

<div class="files">
  <header>
    <h1>Files</h1>
    <Button onclick={addWorkspace}><FolderOpen size={15} />Añadir carpeta existente</Button>
    <Button variant="primary" onclick={() => (dialog = { kind: "create" })}>
      <FolderPlus size={15} />Nueva carpeta
    </Button>
  </header>

  {#if workspaces.length > 1}
    <nav class="workspaces" aria-label="Tus carpetas">
      {#each workspaces as w (w.id)}
        {const root = $derived({ workspace: w.id, path: "" })}
        <span class={{ current: w.id === at.workspace, target: isDropTarget(root) }} {...drop(root)} role="none">
          <a href={url(root)} title={w.path} draggable="false">{w.name}</a>
          {#if w.id !== 0}
            <button aria-label="Quitar {w.name} de Files" title="Quitar de Files (no borra nada)" onclick={() => removeWorkspace(w.id)}>
              <X size={13} />
            </button>
          {/if}
        </span>
      {/each}
    </nav>
  {/if}

  <div class="bar">
    <nav aria-label="Ruta">
      {#each crumbs as crumb, i (crumb.path)}
        {const to = $derived({ workspace: at.workspace, path: crumb.path })}
        {#if i}<span aria-hidden="true">/</span>{/if}
        <a
          href={url(to)}
          draggable="false"
          class={{ target: isDropTarget(to) }}
          aria-current={i === crumbs.length - 1 ? "page" : undefined}
          {...drop(to)}>{crumb.name}</a
        >
      {/each}
    </nav>
    <input type="search" placeholder="Filtrar esta carpeta" aria-label="Filtrar esta carpeta" bind:value={query} bind:this={filter} />
  </div>

  {#if error}
    <p class="empty" role="alert">{error}</p>
  {:else if entries && !shown.length}
    <p class="empty">{query ? "Nada coincide con el filtro." : "Esta carpeta está vacía."}</p>
  {:else if entries}
    <table>
      <thead>
        <tr>
          {#each columns as { key, label } (key)}
            <th aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
              <button onclick={() => (sort = { key, desc: sort.key === key ? !sort.desc : key !== "name" })}>
                {label}
                {#if sort.key === key}
                  {#if sort.desc}<ArrowDown size={12} />{:else}<ArrowUp size={12} />{/if}
                {/if}
              </button>
            </th>
          {/each}
          <th><span class="hidden">Acciones</span></th>
        </tr>
      </thead>
      <tbody>
        {#each shown as entry (entry.name)}
          {const { icon: Icon, color, label } = $derived(kinds[entry.kind])}
          {const here = $derived(join(at, entry.name))}
          <tr
            draggable="true"
            ondragstart={(e) => {
              dragged = here;
              e.dataTransfer?.setData("text/plain", entry.name);
            }}
            ondragend={() => (dragged = null)}
            oncontextmenu={(e) => {
              e.preventDefault();
              menu = { x: e.clientX, y: e.clientY, items: actionsOf(entry) };
            }}
            class={{ target: isDropTarget(here) }}
            {...entry.kind === "folder" ? drop(here) : {}}
          >
            <td>
              <button class="open" onclick={() => open(entry)}>
                <span class="icon" style:color title={label}><Icon size={18} strokeWidth={1.75} /></span>
                <span class="name">{entry.name}</span>
              </button>
            </td>
            <td>{timeAgo(entry.modifiedAt)}</td>
            <td>{entry.kind === "folder" ? "" : formatSize(entry.size)}</td>
            <td>
              <Menu label="Acciones de {entry.name}" items={actionsOf(entry)} />
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

{#if dialog?.kind === "create"}
  <NameDialog
    title="Nueva carpeta"
    onsubmit={async (name) => {
      await ipc.createItem(at, "folder", name);
      dialog = null;
      await load();
    }}
    onclose={() => (dialog = null)}
  />
{:else if dialog?.kind === "rename"}
  {const name = $derived(dialog.name)}
  <NameDialog
    title="Cambiar nombre"
    initial={name}
    action="Cambiar"
    onsubmit={async (next) => {
      if (next !== name) await ipc.renameItem(join(at, name), next);
      dialog = null;
      await load();
    }}
    onclose={() => (dialog = null)}
  />
{:else if dialog?.kind === "move"}
  {const name = $derived(dialog.name)}
  <MoveDialog
    item={{ ...join(at, name), name }}
    {workspaces}
    onmove={async (to) => {
      await ipc.moveItem(join(at, name), to);
      dialog = null;
      await load();
    }}
    onclose={() => (dialog = null)}
  />
{/if}

<style>
  .files {
    display: grid;
    gap: var(--space-4);
  }
  header,
  .bar,
  .bar nav,
  .workspaces {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  h1 {
    margin-right: auto;
  }
  a {
    color: var(--text-muted);
    text-decoration: none;
    cursor: default;
  }
  a:hover,
  [aria-current] {
    color: var(--text);
  }
  .workspaces span {
    display: flex;
    align-items: center;
    height: 28px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
  }
  .workspaces a {
    padding: 0 10px;
  }
  .workspaces .current {
    background: var(--bg-active);
    border-color: transparent;
  }
  .workspaces button {
    display: flex;
    padding: 6px 7px 6px 0;
    border: 0;
    background: none;
    color: var(--text-muted);
  }
  .bar nav {
    flex: 1;
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: 500;
  }
  .bar nav span {
    color: var(--border-strong);
  }
  .bar nav a {
    padding: 2px 4px;
    border-radius: var(--radius-sm);
  }
  input {
    width: 200px;
    height: 30px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg);
    font-size: var(--text-sm);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: var(--text-sm);
  }
  th {
    border-bottom: 1px solid var(--border);
    font-weight: 500;
    text-align: left;
  }
  th button {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 30px;
    padding: 0 var(--space-2);
    border: 0;
    background: none;
    color: var(--text-muted);
    font-size: var(--text-xs);
  }
  th button:hover {
    color: var(--text);
  }
  th:nth-child(2) {
    width: 130px;
  }
  th:nth-child(3) {
    width: 90px;
  }
  th:nth-child(4) {
    width: 40px;
  }
  td {
    height: 40px;
    padding: 0;
    color: var(--text-muted);
  }
  td:nth-child(2),
  td:nth-child(3) {
    padding-left: var(--space-2);
  }
  tbody tr:hover {
    background: var(--bg-hover);
  }
  .target {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }
  .open {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    height: 40px;
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-md);
    font-weight: 500;
    color: var(--text);
    text-align: left;
  }
  .icon {
    display: flex;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .empty {
    padding: var(--space-8) var(--space-4);
    border: 1px dashed var(--border);
    border-radius: var(--radius-lg);
    color: var(--text-muted);
    text-align: center;
  }
  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  @media (max-width: 760px) {
    th:nth-child(3),
    td:nth-child(3) {
      display: none;
    }
  }
</style>
