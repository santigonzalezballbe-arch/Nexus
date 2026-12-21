<script lang="ts">
  import type { Component } from "svelte";

  interface Props {
    label: string;
    icon: Component<{ size?: number }>;
    onclick: () => void;
    /** Set for toggles only. */
    pressed?: boolean;
    disabled?: boolean;
  }
  let { label, icon: Icon, onclick, pressed, disabled }: Props = $props();
</script>

<!-- Keeps the focus, and so the selection, in the editor. -->
<button
  type="button"
  title={label}
  aria-label={label}
  aria-pressed={pressed}
  {disabled}
  onmousedown={(e) => e.preventDefault()}
  {onclick}
>
  <Icon size={16} />
</button>

<style>
  button {
    display: grid;
    flex: none;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--text-muted);
  }
  button:hover:enabled {
    background: var(--bg-hover);
    color: var(--text);
  }
  [aria-pressed="true"] {
    background: var(--bg-active);
    color: var(--text);
  }
  button:disabled {
    opacity: 0.4;
  }
</style>
