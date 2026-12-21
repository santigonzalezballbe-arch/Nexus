<script lang="ts" module>
  import type { Component } from "svelte";

  export interface Command {
    label: string;
    detail?: string;
    keys?: string;
    icon: Component<{ size?: number }>;
    color?: string;
    run: () => unknown;
  }
</script>

<script lang="ts">
  import { tick } from "svelte";
  import { keysHere } from "./shortcuts";

  interface Props {
    commands: Command[];
    placeholder: string;
    onclose: () => void;
  }
  let { commands, placeholder, onclose }: Props = $props();

  let query = $state("");
  let marked = $state(0);
  const id = $props.id();

  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const shown = $derived.by(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return commands.filter((c) => words.every((w) => plain(`${c.label} ${c.detail ?? ""}`).includes(w))).slice(0, 60);
  });
  const current = $derived(Math.min(marked, shown.length - 1));

  function modal(node: HTMLDialogElement) {
    node.showModal();
    return () => node.close();
  }
  function choose(command: Command | undefined) {
    if (!command) return;
    onclose();
    // Once this dialog is gone, so that the focus goes to what the command opens.
    tick().then(() => command.run());
  }
  function onkeydown(e: KeyboardEvent) {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (by && shown.length) marked = (current + by + shown.length) % shown.length;
    else if (e.key === "Enter") choose(shown[current]);
    else return;
    e.preventDefault();
    requestAnimationFrame(() => document.getElementById(`${id}-${marked}`)?.scrollIntoView({ block: "nearest" }));
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions: Escape closes it too -->
<dialog {@attach modal} {onclose} aria-label={placeholder} onclick={(e) => e.target === e.currentTarget && onclose()}>
  <input
    role="combobox"
    aria-expanded="true"
    aria-controls={id}
    aria-activedescendant="{id}-{current}"
    aria-label={placeholder}
    {placeholder}
    bind:value={query}
    oninput={() => (marked = 0)}
    {onkeydown}
  />
  <ul {id} role="listbox" aria-label="Resultados">
    {#each shown as command, i (command)}
      {const { icon: Icon } = $derived(command)}
      <!-- svelte-ignore a11y_click_events_have_key_events: the keys go to the field -->
      <li
        id="{id}-{i}"
        role="option"
        aria-selected={i === current}
        onpointermove={() => (marked = i)}
        onclick={() => choose(command)}
      >
        <span class="icon" style:color={command.color}><Icon size={16} /></span>
        <span class="label">{command.label}</span>
        <small>{command.keys ? keysHere(command.keys) : command.detail}</small>
      </li>
    {:else}
      <li class="empty">Nada coincide con «{query}».</li>
    {/each}
  </ul>
</dialog>

<style>
  dialog {
    top: 14vh;
    width: min(560px, calc(100vw - 32px));
    margin-top: 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: var(--shadow-overlay);
    overflow: hidden;
  }
  dialog::backdrop {
    background: #0a0b0d4d;
  }
  input {
    width: 100%;
    height: 48px;
    padding: 0 var(--space-4);
    border: 0;
    border-bottom: 1px solid var(--border);
    background: none;
    font-size: var(--text-lg);
    outline: none;
  }
  ul {
    max-height: min(400px, 60vh);
    margin: 0;
    padding: var(--space-1);
    list-style: none;
    overflow-y: auto;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    height: 36px;
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
  }
  [aria-selected="true"] {
    background: var(--bg-active);
  }
  .icon {
    display: flex;
    color: var(--text-muted);
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .empty {
    color: var(--text-muted);
  }
</style>
