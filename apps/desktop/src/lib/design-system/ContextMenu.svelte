<script lang="ts" module>
  export type ContextItem = { label: string; keys?: string; onselect: () => void; disabled?: boolean; strong?: boolean } | "-";
  export interface ContextMenuState {
    x: number;
    y: number;
    items: ContextItem[];
  }
</script>

<script lang="ts">
  import { tick, untrack } from "svelte";

  interface Props {
    /** Where the menu is open, or null. */
    menu: ContextMenuState | null;
  }
  let { menu = $bindable() }: Props = $props();

  /** Moving the focus makes editors update their state, which must not run this again. */
  function open(panel: HTMLDivElement) {
    if (!menu) return;
    const { x, y } = menu;
    const before = document.activeElement as HTMLElement | null;
    panel.showPopover();
    const { offsetWidth: w, offsetHeight: h } = panel;
    panel.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
    panel.style.top = `${Math.max(8, y + h > innerHeight - 8 ? y - h : y)}px`;
    panel.focus();
    // The editor gets its focus, and so its selection, back.
    return () => before?.focus({ preventScroll: true });
  }

  function onkeydown(e: KeyboardEvent) {
    e.stopPropagation();
    const list = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>("button:enabled")];
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (e.key === "Tab") menu = null;
    if (e.key === "Escape") {
      // Without this, the editor would get the rest of the key press.
      e.preventDefault();
      menu = null;
    }
    if (next === undefined) return;
    e.preventDefault();
    list.at(next % list.length)?.focus();
  }
</script>

<svelte:window
  onpointerdowncapture={(e) => {
    if (menu && !(e.target as Element).closest?.("[data-context-menu]")) menu = null;
  }}
  onblur={() => (menu = null)}
  onresize={() => (menu = null)}
/>

{#if menu}
  {#key menu}
    <!-- Not an automatic popover: where the menu opens on the press, the release would close it. -->
    <div
      popover="manual"
      data-context-menu
      role="menu"
      tabindex="-1"
      {@attach (panel: HTMLDivElement) => untrack(() => open(panel))}
      {onkeydown}
      oncontextmenu={(e) => e.preventDefault()}
    >
      {#each menu.items as item, i (i)}
        {#if item === "-"}
          <hr />
        {:else}
          <button
            role="menuitem"
            tabindex="-1"
            disabled={item.disabled}
            class={{ strong: item.strong }}
            onclick={() => {
              menu = null;
              // Once the focus is back in the editor.
              tick().then(item.onselect);
            }}
          >
            {item.label}{#if item.keys}<kbd>{item.keys}</kbd>{/if}
          </button>
        {/if}
      {/each}
    </div>
  {/key}
{/if}

<style>
  .strong {
    font-weight: 650;
  }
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
  button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 28px;
    width: 100%;
    min-width: 190px;
    height: 28px;
    padding: 0 var(--space-3);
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
  button:disabled {
    opacity: 0.45;
  }
  kbd {
    font: inherit;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  hr {
    margin: 4px 8px;
    border: 0;
    border-top: 1px solid var(--border);
  }
</style>
