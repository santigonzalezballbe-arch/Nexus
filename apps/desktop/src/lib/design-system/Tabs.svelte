<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    tabs: { value: T; label: string }[];
    value: T;
    /** id of the element with role="tabpanel" that the tabs control. */
    panel: string;
  }
  let { label, tabs, value = $bindable(), panel }: Props = $props();
  let list: HTMLDivElement;

  function onkeydown(e: KeyboardEvent) {
    const at = tabs.findIndex((t) => t.value === value);
    const next = {
      ArrowRight: (at + 1) % tabs.length,
      ArrowLeft: (at - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    value = tabs[next].value;
    (list.children[next] as HTMLElement).focus();
  }
</script>

<div bind:this={list} role="tablist" tabindex="-1" aria-label={label} {onkeydown}>
  {#each tabs as tab (tab.value)}
    <button
      role="tab"
      aria-selected={tab.value === value}
      aria-controls={panel}
      tabindex={tab.value === value ? 0 : -1}
      onclick={() => (value = tab.value)}
    >
      {tab.label}
    </button>
  {/each}
</div>

<style>
  div {
    display: flex;
    gap: 2px;
  }
  button {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
  }
  button:hover {
    color: var(--text);
  }
  [aria-selected="true"] {
    background: var(--bg-active);
    color: var(--text);
  }
</style>
