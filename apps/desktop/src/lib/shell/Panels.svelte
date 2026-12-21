<script lang="ts">
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import CalendarPlus from "@lucide/svelte/icons/calendar-plus";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Keyboard from "@lucide/svelte/icons/keyboard";
  import Moon from "@lucide/svelte/icons/moon";
  import Sun from "@lucide/svelte/icons/sun";
  import type { Component } from "svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import * as ipc from "$lib/ipc";
  import { kinds } from "$lib/kinds";
  import { openItem } from "$lib/open";
  import { changeTheme } from "$lib/theme.svelte";
  import CommandPalette, { type Command } from "./CommandPalette.svelte";
  import NameDialog from "./NameDialog.svelte";
  import { openFile, shell, shellKeys } from "./shell.svelte";
  import { keysHere, shortcuts } from "./shortcuts";
  import { creations, views } from "./views";

  let recents = $state.raw<ipc.RecentItem[]>([]);
  let creating = $state.raw<(typeof creations)[number] | null>(null);

  $effect(() => {
    if (shell.panel !== "commands") return;
    ipc.listRecents().then((list) => (recents = list), toastError);
  });

  type Icon = Component<{ size?: number }>;
  const create = $derived<Command[]>([
    ...creations.map((c) => ({
      label: c.title,
      detail: c.detail,
      icon: kinds[c.kind].icon as Icon,
      color: kinds[c.kind].color,
      run: () => (creating = c),
    })),
    { label: "Nuevo evento", detail: "Nexus Calendar", icon: CalendarPlus, color: "var(--app-calendar)", run: () => goto("/calendar?new") },
  ]);
  const commands = $derived<Command[]>([
    ...recents.slice(0, 40).map((r) => ({
      label: ipc.displayName(r),
      detail: kinds[r.kind].label,
      icon: kinds[r.kind].icon as Icon,
      color: kinds[r.kind].color,
      run: () => openItem(r).catch(toastError),
    })),
    ...create,
    { label: "Abrir un archivo", keys: "Ctrl+O", icon: FolderOpen, run: openFile },
    ...views.map((v, i) => ({
      label: `Ir a ${v.label}`,
      keys: `Ctrl+${i + 1}`,
      icon: v.icon as Icon,
      color: v.color,
      run: () => goto(v.href),
    })),
    { label: "Usar el tema claro", icon: Sun, run: () => changeTheme("light").catch(toastError) },
    { label: "Usar el tema oscuro", icon: Moon, run: () => changeTheme("dark").catch(toastError) },
    { label: "Atajos de teclado", keys: "F1", icon: Keyboard, run: () => (shell.panel = "shortcuts") },
  ]);
  // The list starts with the app that is open.
  const groups = $derived([...shortcuts].sort((a, b) => Number(b.href === page.url.pathname) - Number(a.href === page.url.pathname)));
</script>

<svelte:window onkeydown={shellKeys} />

{#if shell.panel === "commands" || shell.panel === "new"}
  <CommandPalette
    commands={shell.panel === "new" ? create : commands}
    placeholder={shell.panel === "new" ? "¿Qué quieres crear?" : "Busca un archivo o una acción"}
    onclose={() => (shell.panel = null)}
  />
{:else if shell.panel === "shortcuts"}
  <Dialog title="Atajos de teclado" wide onclose={() => (shell.panel = null)}>
    <div class="groups">
      {#each groups as group (group.title)}
        <section>
          <h3>{group.title}</h3>
          <dl>
            {#each group.keys as [keys, action] (action)}
              <div><dt>{action}</dt><dd>{keysHere(keys)}</dd></div>
            {/each}
          </dl>
        </section>
      {/each}
    </div>
  </Dialog>
{/if}

{#if creating}
  {const { kind, title } = $derived(creating)}
  <NameDialog
    {title}
    onsubmit={async (name) => {
      const item = await ipc.createItem(ipc.LIBRARY, kind, name);
      creating = null;
      if (item.native) await openItem(item);
      else toast(`«${item.name}» creado`, { label: "Abrir", run: () => openItem(item).catch(toastError) });
    }}
    onclose={() => (creating = null)}
  />
{/if}

<style>
  .groups {
    columns: 2 300px;
    column-gap: var(--space-8);
  }
  section {
    display: inline-block;
    width: 100%;
    margin-bottom: var(--space-6);
  }
  h3 {
    margin-bottom: var(--space-1);
    font-size: var(--text-sm);
    font-weight: 600;
  }
  dl {
    margin: 0;
    font-size: var(--text-sm);
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    padding: 5px 0;
    border-bottom: 1px solid var(--border);
  }
  dt {
    color: var(--text-muted);
  }
  dd {
    flex: none;
    max-width: 55%;
    margin: 0;
    font-weight: 500;
    text-align: right;
  }
</style>
