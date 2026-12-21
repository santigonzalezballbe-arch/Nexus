<script lang="ts" module>
  import type { Component, Snippet } from "svelte";

  export interface MenuItem {
    label: string;
    icon?: Component<{ size?: number }>;
    onselect: () => void;
    disabled?: boolean;
  }
</script>

<script lang="ts">
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import Popover from "./Popover.svelte";

  interface Props {
    label: string;
    items: MenuItem[];
    /** Contents of the button. Defaults to three dots. */
    trigger?: Snippet;
    variant?: "ghost" | "secondary";
    disabled?: boolean;
  }
  let { label, items, trigger, variant, disabled }: Props = $props();

  function onkeydown(e: KeyboardEvent, panel: HTMLElement) {
    if (e.key === "Tab") return panel.hidePopover();
    const list = [...panel.querySelectorAll<HTMLButtonElement>("button:enabled")];
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = {
      ArrowDown: (at + 1) % list.length,
      ArrowUp: (at - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    list[next]?.focus();
  }
</script>

{#snippet dots()}<Ellipsis size={16} />{/snippet}

<Popover {label} {variant} {disabled} {onkeydown} role="menu" icon={!trigger} trigger={trigger ?? dots}>
  {#snippet children(close)}
    {#each items as item (item.label)}
      <button
        role="menuitem"
        tabindex="-1"
        disabled={item.disabled}
        onclick={() => {
          close();
          item.onselect();
        }}
      >
        {#if item.icon}<item.icon size={15} />{/if}{item.label}
      </button>
    {/each}
  {/snippet}
</Popover>

<style>
  button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-width: 170px;
    height: 30px;
    padding: 0 var(--space-3) 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    text-align: left;
    white-space: nowrap;
  }
  button:hover:enabled,
  button:focus-visible {
    background: var(--bg-hover);
    outline: none;
  }
  button:focus-visible {
    box-shadow: inset 0 0 0 2px var(--focus);
  }
  button:disabled {
    color: var(--text-muted);
    opacity: 0.6;
  }
</style>
