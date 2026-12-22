<script lang="ts">
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import X from "@lucide/svelte/icons/x";
  import Menu from "$lib/design-system/Menu.svelte";
  import Tabs from "$lib/design-system/Tabs.svelte";
  import { displayName, type ItemKind, type RecentItem } from "$lib/ipc";
  import { kinds } from "$lib/kinds";
  import { timeAgo } from "$lib/time";

  interface Props {
    items: RecentItem[];
    /** Offers tabs by kind. */
    filters?: boolean;
    onopen: (item: RecentItem) => void;
    onreveal: (item: RecentItem) => void;
    onremove: (item: RecentItem) => void;
  }
  let { items, filters = true, onopen, onreveal, onremove }: Props = $props();

  const tabs: { value: "all" | ItemKind; label: string }[] = [
    { value: "all", label: "Todo" },
    { value: "document", label: "Documentos" },
    { value: "sheet", label: "Hojas" },
    { value: "slides", label: "Presentaciones" },
    { value: "diagram", label: "Diagramas" },
    { value: "pdf", label: "PDF" },
    { value: "site", label: "Webs" },
    { value: "folder", label: "Carpetas" },
  ];
  let filter = $state<"all" | ItemKind>("all");
  const shown = $derived(filter === "all" ? items : items.filter((i) => i.kind === filter));
</script>

<section aria-labelledby="recents-title">
  <header>
    <h2 id="recents-title">Recientes</h2>
    {#if filters && items.length}
      <Tabs label="Filtrar recientes" {tabs} bind:value={filter} panel="recents" />
    {/if}
  </header>

  <div id="recents" role={filters && items.length ? "tabpanel" : undefined} aria-labelledby="recents-title">
    {#if shown.length}
      <ul>
        {#each shown as item (item.id)}
          {const { icon: Icon, color, label } = $derived(kinds[item.kind])}
          <li class={{ missing: !item.exists }}>
            <button class="open" disabled={!item.exists} onclick={() => onopen(item)}>
              <span class="icon" style:color title={label}><Icon size={18} strokeWidth={1.75} /></span>
              <span class="name">{displayName(item)}</span>
              <span class="location" title={item.location}>
                {item.exists ? item.location : "Ya no está en su carpeta"}
              </span>
              <time datetime={new Date(item.usedAt).toISOString()}>{timeAgo(item.usedAt)}</time>
            </button>
            <Menu
              label="Acciones de {displayName(item)}"
              items={[
                { label: "Abrir", icon: ExternalLink, onselect: () => onopen(item), disabled: !item.exists },
                { label: "Mostrar en su carpeta", icon: FolderOpen, onselect: () => onreveal(item), disabled: !item.exists },
                { label: "Quitar de recientes", icon: X, onselect: () => onremove(item) },
              ]}
            />
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">
        {items.length
          ? "No hay nada reciente de este tipo."
          : "Aquí aparecerá lo que crees o abras desde Nexus Office."}
      </p>
    {/if}
  </div>
</section>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: 28px;
    margin-bottom: var(--space-2);
  }
  ul {
    margin: 0 calc(-1 * var(--space-2));
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    border-radius: var(--radius-md);
  }
  li:hover {
    background: var(--bg-hover);
  }
  .open {
    flex: 1;
    display: grid;
    grid-template-columns: 18px minmax(0, 3fr) minmax(0, 3fr) 108px;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    height: 42px;
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    text-align: left;
  }
  .icon {
    display: flex;
  }
  .name,
  .location {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name {
    font-weight: 500;
  }
  .location,
  time {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  time {
    text-align: right;
    white-space: nowrap;
  }
  .missing .name {
    color: var(--text-muted);
    text-decoration: line-through;
  }
  .missing .icon {
    opacity: 0.5;
  }
  .empty {
    padding: var(--space-8) var(--space-4);
    border: 1px dashed var(--border);
    border-radius: var(--radius-lg);
    color: var(--text-muted);
    text-align: center;
  }
  @media (max-width: 760px) {
    .open {
      grid-template-columns: 18px minmax(0, 1fr) auto;
    }
    .open .location {
      display: none;
    }
  }
</style>
