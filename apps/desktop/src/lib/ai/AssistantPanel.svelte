<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Check from "@lucide/svelte/icons/check";
  import Lasso from "@lucide/svelte/icons/lasso";
  import PencilLine from "@lucide/svelte/icons/pencil-line";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import X from "@lucide/svelte/icons/x";
  import { goto } from "$app/navigation";
  import Button from "$lib/design-system/Button.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import * as api from "./api";
  import type { Assistant } from "./assistant.svelte";

  let { assistant, onclose }: { assistant: Assistant; onclose: () => void } = $props();

  const ideas = {
    writer: ["Más corto", "Más claro", "Más formal", "Corrige la ortografía"],
    slides: ["Menos texto", "Más visual", "Ordena los elementos", "Corrige la ortografía"],
    sites: ["Más llamativo", "Más sencillo", "Texto más corto", "Corrige la ortografía"],
  };

  /** Undefined until it is known. */
  let connection = $state.raw<api.Connection | null>();
  let instruction = $state("");
  let reason = $state("");
  const { picked, proposal } = $derived(assistant);
  const name = $derived(connection ? api.nameOf(connection.provider) : "");

  onMount(() => {
    api.connection().then((c) => (connection = c), toastError);
  });
  onDestroy(() => assistant.cancel());

  function ask(text: string) {
    instruction = text;
    reason = "";
    assistant.ask(text);
  }
  const run = (work: Promise<void>) => {
    reason = "";
    work.catch(toastError);
  };

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open], [popover]:popover-open")) return;
    e.preventDefault();
    if (assistant.asking) assistant.cancel();
    else if (picked) assistant.reset();
    else onclose();
  }
</script>

<svelte:window {onkeydown} />

<aside class="assistant" aria-label="Rodear y editar">
  <header>
    <h2>Rodear y editar</h2>
    <ToolButton label="Cerrar (Esc)" icon={X} onclick={onclose} />
  </header>

  {#if !picked}
    <div class="hint">
      <Lasso size={22} />
      <p>{assistant.missed ? "Ahí no hay nada que cambiar. Rodea un texto, una imagen o un bloque." : "Rodea con el ratón lo que quieras cambiar. Con un clic eliges solo una cosa."}</p>
    </div>
  {:else}
    <p class="picked">{picked.label}</p>
    {#if assistant.asking}
      <p role="status">{name} está pensando un cambio…</p>
      <Button onclick={() => assistant.cancel()}>Cancelar</Button>
    {:else if proposal}
      <p class="summary" role="status">{proposal.summary}</p>
      {#if picked.compare}
        <label class="compare">
          <input type="checkbox" checked={assistant.original} onchange={(e) => assistant.compare(e.currentTarget.checked)} />
          Ver cómo estaba
        </label>
      {/if}
      <Button variant="primary" onclick={() => run(assistant.accept())}><Check size={15} />Aceptar</Button>
      <form
        onsubmit={(e) => {
          e.preventDefault();
          run(assistant.retry(reason));
        }}
      >
        <TextField label="¿Qué no te convence?" bind:value={reason} placeholder="Opcional. Lo tendrá en cuenta" />
        <div class="pair">
          <Button type="submit"><RotateCcw size={14} />Otra vez</Button>
          <Button onclick={() => run(assistant.discard(reason))}><Trash2 size={14} />Descartar</Button>
        </div>
      </form>
    {:else}
      {#if connection}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            ask(instruction);
          }}
        >
          <textarea
            aria-label="Qué quieres cambiar"
            placeholder="¿Qué quieres cambiar?"
            rows="3"
            bind:value={instruction}
            onkeydown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
              e.preventDefault();
              ask(instruction);
            }}
            {@attach (box) => box.focus()}
          ></textarea>
          <Button variant="primary" type="submit" disabled={!instruction.trim()}>Pedir a {name}</Button>
        </form>
        {#if assistant.error}<p class="error" role="alert">{assistant.error}</p>{/if}
        <div class="ideas">
          {#each ideas[picked.app] as idea (idea)}<button onclick={() => ask(idea)}>{idea}</button>{/each}
        </div>
      {:else if connection === null}
        <p>Para pedir el cambio en lugar de hacerlo tú, conecta Claude, OpenAI o Gemini.</p>
        <Button variant="primary" onclick={() => goto("/settings")}>Conectar una IA</Button>
      {/if}
      <hr />
      <Button onclick={() => picked.edit()}><PencilLine size={14} />Editar a mano</Button>
      {#if connection}
        <small>Se envía a {name} lo que has rodeado y lo justo de alrededor para entenderlo.</small>
      {/if}
    {/if}
  {/if}
</aside>

<style>
  aside {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--space-3);
    width: 272px;
    padding: var(--space-3) var(--space-4) var(--space-4);
    border-left: 1px solid var(--border);
    background: var(--bg);
    overflow-y: auto;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-right: -6px;
  }
  .hint {
    display: grid;
    gap: var(--space-3);
    justify-items: center;
    padding: var(--space-8) var(--space-2);
    color: var(--text-muted);
    text-align: center;
  }
  p {
    font-size: var(--text-sm);
    color: var(--text-muted);
    overflow-wrap: anywhere;
  }
  .picked {
    padding: 6px 10px;
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--ai) 12%, transparent);
    font-weight: 520;
    color: var(--text);
  }
  .summary {
    font-size: var(--text-md);
    color: var(--text);
    user-select: text;
    -webkit-user-select: text;
  }
  .error {
    color: var(--danger);
  }
  form {
    display: grid;
    gap: var(--space-2);
  }
  textarea {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    font: inherit;
    color: inherit;
    resize: vertical;
  }
  textarea:focus {
    outline: 2px solid var(--focus);
    outline-offset: -1px;
    border-color: transparent;
  }
  .compare {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-sm);
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
  }
  .ideas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ideas button {
    height: 26px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 13px;
    background: none;
    font-size: var(--text-xs);
  }
  .ideas button:hover {
    background: var(--bg-hover);
  }
  hr {
    width: 100%;
    margin: 0;
    border: 0;
    border-top: 1px solid var(--border);
  }
  small {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
</style>
