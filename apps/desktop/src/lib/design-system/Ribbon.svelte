<script lang="ts" module>
  import type { Snippet } from "svelte";

  export interface RibbonTab {
    label: string;
    tools: Snippet;
    /** Belongs to what is selected, so it comes and goes. */
    contextual?: boolean;
  }
</script>

<script lang="ts">
  interface Props {
    tabs: RibbonTab[];
    /** Always visible, before the tools of any tab. */
    fixed: Snippet;
    accent: string;
  }
  let { tabs, fixed, accent }: Props = $props();
  let chosen = $state(0);
  // A contextual tab can go away while it is open.
  const current = $derived(tabs[chosen] ? chosen : 0);
  const id = $props.id();

  function onkeydown(e: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    chosen = (current + by + tabs.length) % tabs.length;
    (e.currentTarget as HTMLElement).querySelectorAll("button")[chosen]?.focus();
  }
</script>

<div class="ribbon" style:--accent={accent}>
  <div class="tabs" role="tablist" tabindex="-1" aria-label="Herramientas" {onkeydown}>
    {#each tabs as tab, i (tab.label)}
      <!-- Keeps the focus, and so the selection, in the editor. -->
      <button
        role="tab"
        class={{ contextual: tab.contextual }}
        aria-selected={i === current}
        aria-controls={id}
        tabindex={i === current ? 0 : -1}
        onmousedown={(e) => e.preventDefault()}
        onclick={() => (chosen = i)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
  <div class="toolbar" {id} role="tabpanel" aria-label={tabs[current].label}>
    {@render fixed()}
    <i></i>
    {@render tabs[current].tools()}
  </div>
</div>

<style>
  .ribbon {
    border-bottom: 1px solid var(--border);
  }
  .tabs {
    display: flex;
    gap: 2px;
    padding: 4px var(--space-3) 0;
  }
  .tabs button {
    position: relative;
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
  }
  .tabs button:hover {
    background: var(--bg-hover);
    color: var(--text);
  }
  .tabs .contextual {
    color: var(--accent);
  }
  .tabs [aria-selected="true"] {
    color: var(--text);
  }
  .tabs [aria-selected="true"]::after {
    position: absolute;
    right: 10px;
    bottom: 0;
    left: 10px;
    height: 2px;
    border-radius: 1px;
    background: var(--accent);
    content: "";
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    min-height: 40px;
    padding: 4px var(--space-3);
  }
  .toolbar > :global(i) {
    width: 1px;
    height: 18px;
    margin: 0 5px;
    background: var(--border);
  }
  .toolbar > :global(select) {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: inherit;
  }
</style>
