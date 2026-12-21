<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    wide?: boolean;
    onclose: () => void;
    children: Snippet;
  }
  let { title, wide = false, onclose, children }: Props = $props();
  const id = $props.id();

  // The native modal dialog provides the focus trap, Escape and focus restore.
  function modal(node: HTMLDialogElement) {
    node.showModal();
    return () => node.close();
  }
</script>

<dialog class={{ wide }} {@attach modal} {onclose} aria-labelledby={id}>
  <h2 {id}>{title}</h2>
  {@render children()}
</dialog>

<style>
  dialog {
    width: min(420px, calc(100vw - 32px));
    padding: var(--space-6);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: var(--shadow-overlay);
    outline: none;
  }
  .wide {
    width: min(820px, calc(100vw - 32px));
  }
  dialog::backdrop {
    background: #0a0b0d66;
  }
  h2 {
    margin-bottom: var(--space-4);
    font-size: var(--text-lg);
  }
</style>
