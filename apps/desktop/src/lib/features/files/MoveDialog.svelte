<script lang="ts">
  import { untrack } from "svelte";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import CornerLeftUp from "@lucide/svelte/icons/corner-left-up";
  import Folder from "@lucide/svelte/icons/folder";
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import { listFolder, type Location, type Workspace } from "$lib/ipc";
  import { byName, join, parent } from "./paths";

  interface Props {
    item: Location & { name: string };
    workspaces: Workspace[];
    onmove: (to: Location) => Promise<void>;
    onclose: () => void;
  }
  let { item, workspaces, onmove, onclose }: Props = $props();

  /** Null shows the list of workspaces. */
  let at = $state<Location | null>(untrack(() => ({ workspace: item.workspace, path: parent(item.path) })));
  let folders = $state<string[]>([]);
  let error = $state<string | null>(null);

  const isSource = (l: Location) => l.workspace === item.workspace && l.path === item.path;
  const unchanged = $derived(!at || (at.workspace === item.workspace && at.path === parent(item.path)));
  const title = $derived(
    at ? at.path.split("/").pop() || workspaces.find((w) => w.id === at?.workspace)?.name : "Tus carpetas",
  );

  $effect(() => {
    const here = at;
    error = null;
    folders = [];
    if (!here) return;
    listFolder(here, false).then(
      (all) => {
        if (at !== here) return;
        folders = all
          .filter((e) => e.kind === "folder" && !isSource(join(here, e.name)))
          .sort(byName)
          .map((e) => e.name);
      },
      (e) => (error = String(e)),
    );
  });

  async function move() {
    if (!at) return;
    try {
      await onmove(at);
    } catch (e) {
      error = String(e);
    }
  }
</script>

<Dialog title="Mover «{item.name}»" {onclose}>
  <div class="here">
    {#if at}
      <Button
        variant="ghost"
        icon
        aria-label="Subir un nivel"
        onclick={() => (at = at?.path ? { ...at, path: parent(at.path) } : null)}
      >
        <CornerLeftUp size={16} />
      </Button>
    {/if}
    <strong>{title}</strong>
  </div>
  <ul>
    {#if at}
      {#each folders as name (name)}
        <li>
          <button onclick={() => at && (at = join(at, name))}>
            <Folder size={16} /><span>{name}</span><ChevronRight size={14} />
          </button>
        </li>
      {:else}
        <li class="empty">No hay carpetas dentro.</li>
      {/each}
    {:else}
      {#each workspaces.filter((w) => w.exists) as w (w.id)}
        <li>
          <button onclick={() => (at = { workspace: w.id, path: "" })}>
            <Folder size={16} /><span>{w.name}</span><ChevronRight size={14} />
          </button>
        </li>
      {/each}
    {/if}
  </ul>
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="actions">
    <Button onclick={onclose}>Cancelar</Button>
    <Button variant="primary" disabled={unchanged} onclick={move}>Mover aquí</Button>
  </div>
</Dialog>

<style>
  .here {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: 32px;
  }
  strong {
    font-weight: 560;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  ul {
    height: 220px;
    margin: var(--space-2) 0;
    padding: var(--space-1);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    overflow-y: auto;
    list-style: none;
  }
  li button {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    height: 32px;
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    font-size: var(--text-sm);
    text-align: left;
  }
  li button:hover {
    background: var(--bg-hover);
  }
  li span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .empty {
    padding: var(--space-4);
    color: var(--text-muted);
    font-size: var(--text-sm);
    text-align: center;
  }
  [role="alert"] {
    color: var(--danger);
    font-size: var(--text-xs);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
</style>
