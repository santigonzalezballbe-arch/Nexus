<script lang="ts" module>
  import type { Component } from "svelte";

  export interface MenuItem {
    label: string;
    icon: Component<{ size?: number }>;
    onselect: () => void;
    disabled?: boolean;
  }
</script>

<script lang="ts">
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import Button from "./Button.svelte";

  let { label, items }: { label: string; items: MenuItem[] } = $props();
  const id = $props.id();
  let menu: HTMLDivElement;
  let open = $state(false);

  const enabled = () => [...menu.querySelectorAll<HTMLButtonElement>("button:enabled")];

  function toggle(e: MouseEvent) {
    if (open) return menu.hidePopover();
    const anchor = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu.showPopover();
    const { offsetWidth: w, offsetHeight: h } = menu;
    const below = anchor.bottom + 4;
    menu.style.left = `${Math.max(8, anchor.right - w)}px`;
    menu.style.top = `${below + h > innerHeight - 8 ? Math.max(8, anchor.top - h - 4) : below}px`;
    enabled()[0]?.focus();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Tab") return menu.hidePopover();
    const list = enabled();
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

  function select(item: MenuItem) {
    menu.hidePopover();
    item.onselect();
  }
</script>

<!-- popovertarget makes the browser treat this button as the invoker, so light dismiss does not reopen it. -->
<Button
  variant="ghost"
  icon
  aria-label={label}
  aria-haspopup="menu"
  aria-expanded={open}
  popovertarget={id}
  onclick={(e: MouseEvent) => {
    e.preventDefault();
    toggle(e);
  }}
>
  <Ellipsis size={16} />
</Button>
<div
  bind:this={menu}
  {id}
  popover="auto"
  role="menu"
  tabindex="-1"
  aria-label={label}
  {onkeydown}
  ontoggle={(e) => (open = e.newState === "open")}
>
  {#each items as item (item.label)}
    <button role="menuitem" tabindex="-1" disabled={item.disabled} onclick={() => select(item)}>
      <item.icon size={15} />{item.label}
    </button>
  {/each}
</div>

<style>
  div {
    position: fixed;
    inset: auto;
    margin: 0;
    min-width: 190px;
    padding: var(--space-1);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: var(--shadow-overlay);
  }
  button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    height: 30px;
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    text-align: left;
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
