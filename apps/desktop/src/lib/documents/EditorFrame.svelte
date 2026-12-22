<script lang="ts">
  import type { Snippet } from "svelte";
  import { beforeNavigate, goto } from "$app/navigation";
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import { renameRecent } from "$lib/ipc";
  import NameDialog from "$lib/shell/NameDialog.svelte";
  import type { OpenFile } from "./session.svelte";

  interface Props {
    session: OpenFile;
    /** Route of the app's start page. */
    home: string;
    /** Shown instead of the file name, which then cannot be changed. */
    title?: string;
    actions?: Snippet;
    children: Snippet;
  }
  let { session, home, title, actions, children }: Props = $props();

  const labels = { saved: "Guardado", pending: "Sin guardar", saving: "Guardando…", error: "No se pudo guardar" };
  const dot = $derived(session.item.name.lastIndexOf("."));
  let renaming = $state(false);

  beforeNavigate(async (nav) => {
    if (session.status === "saved" || nav.willUnload || !nav.to) return;
    nav.cancel();
    const { href } = nav.to.url;
    if (session.leave) session.leave(() => goto(href));
    else if (await session.save()) await goto(href);
  });

  function onkeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      session.save();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="editor">
  <header>
    <a href={home} title="Volver" aria-label="Volver"><ArrowLeft size={16} /></a>
    <h1>
      {#if title}{title}
      {:else}<button title="Cambiar nombre" onclick={() => (renaming = true)}>{session.item.name.slice(0, dot)}</button>{/if}
    </h1>
    <span class={session.status} role="status">{labels[session.status]}</span>
    <div class="actions">{@render actions?.()}</div>
  </header>
  {@render children()}
</div>

{#if renaming}
  <NameDialog
    title="Cambiar nombre"
    action="Cambiar"
    initial={session.item.name}
    onsubmit={async (name) => {
      const extension = session.item.name.slice(dot);
      const full = name.trim().endsWith(extension) ? name : name.trim() + extension;
      if (full !== session.item.name) session.item = await renameRecent(session.item.id, full);
      renaming = false;
    }}
    onclose={() => (renaming = false)}
  />
{/if}

<style>
  .editor {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 48px;
    padding: 0 var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  a {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-md);
    color: var(--text-muted);
    cursor: default;
  }
  a:hover,
  h1 button:hover {
    background: var(--bg-hover);
  }
  h1 {
    min-width: 0;
    font-size: var(--text-md);
    font-weight: 600;
    letter-spacing: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  h1 button {
    max-width: 100%;
    height: 28px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    font-weight: inherit;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  span {
    flex: none;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .error {
    color: var(--danger);
  }
  .actions {
    display: flex;
    gap: var(--space-2);
    margin-left: auto;
  }
</style>
