<script lang="ts">
  import { flushSync, type Snippet } from "svelte";
  import Button from "./Button.svelte";

  interface Props {
    /** Accessible name of the trigger, also its tooltip. */
    label: string;
    trigger: Snippet;
    children: Snippet<[close: () => void]>;
    role?: "menu" | "dialog";
    /** The trigger only holds an icon. A small one goes next to another button. */
    icon?: boolean | "small";
    variant?: "ghost" | "secondary";
    disabled?: boolean;
    onkeydown?: (e: KeyboardEvent, panel: HTMLElement) => void;
  }
  let {
    label,
    trigger,
    children,
    role = "dialog",
    icon = false,
    variant = "ghost",
    disabled,
    onkeydown,
  }: Props = $props();
  const id = $props.id();
  let panel: HTMLDivElement;
  let open = $state(false);

  function toggle(e: MouseEvent) {
    // The browser would toggle too, because of popovertarget.
    e.preventDefault();
    if (open) return panel.hidePopover();
    const anchor = (e.currentTarget as HTMLElement).getBoundingClientRect();
    // Render the contents first: their size decides the position.
    flushSync(() => (open = true));
    panel.showPopover();
    const { offsetWidth: w, offsetHeight: h } = panel;
    const left = anchor.left + w > innerWidth - 8 ? anchor.right - w : anchor.left;
    const below = anchor.bottom + 4;
    panel.style.left = `${Math.max(8, left)}px`;
    panel.style.top = `${below + h > innerHeight - 8 ? Math.max(8, anchor.top - h - 4) : below}px`;
    panel.querySelector<HTMLElement>("button:enabled, input")?.focus();
  }
</script>

<!-- popovertarget marks this button as the invoker, so clicking it while open does not close and reopen. -->
<Button
  {variant}
  {icon}
  {disabled}
  title={label}
  aria-label={label}
  aria-haspopup={role}
  aria-expanded={open}
  popovertarget={id}
  onclick={toggle}
>
  {@render trigger()}
</Button>
<div
  bind:this={panel}
  {id}
  popover="auto"
  {role}
  tabindex="-1"
  aria-label={label}
  onkeydown={(e) => onkeydown?.(e, panel)}
  ontoggle={(e) => (open = e.newState === "open")}
>
  {#if open}{@render children(() => panel.hidePopover())}{/if}
</div>

<style>
  div {
    position: fixed;
    inset: auto;
    margin: 0;
    max-height: calc(100vh - 16px);
    padding: var(--space-1);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: var(--shadow-overlay);
    outline: none;
    overflow-y: auto;
  }
</style>
