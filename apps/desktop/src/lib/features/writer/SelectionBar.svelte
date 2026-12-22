<script lang="ts">
  import type { Editor } from "@tiptap/core";
  import { CellSelection } from "@tiptap/pm/tables";
  import type { Snippet } from "svelte";

  interface Props {
    editor: Editor;
    /** Grows with each change of the editor. */
    revision: number;
    /** Element that scrolls, where the bar is placed. */
    scroller: HTMLElement;
    children: Snippet;
  }
  let { editor, revision, scroller, children }: Props = $props();

  let bar = $state<HTMLDivElement>();
  let dragging = $state(false);
  let place = $state.raw<{ x: number; y: number } | null>(null);

  const wanted = $derived.by(() => {
    if (revision < 0 || dragging) return false;
    const { selection, doc } = editor.state;
    return !selection.empty && !(selection instanceof CellSelection) && !!doc.textBetween(selection.from, selection.to).trim();
  });
  $effect(() => {
    void revision;
    if (!wanted || !bar) return void (place = null);
    const { from, to } = editor.state.selection;
    const start = editor.view.coordsAtPos(from);
    const end = editor.view.coordsAtPos(to, -1);
    const view = scroller.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = bar;
    // Above the text. If it would be out of sight, below it.
    const above = start.top - height - 8;
    const y = above > view.top ? above : end.bottom + 8;
    const x = Math.max(view.left + 8, Math.min(start.left, view.right - width - 24));
    place = { x: x - view.left, y: y - view.top + scroller.scrollTop };
  });
</script>

<svelte:window
  onpointerdown={(e) => (dragging = !!(e.target as Element).closest?.(".tiptap"))}
  onpointerup={() => (dragging = false)}
/>

{#if wanted}
  <div
    bind:this={bar}
    role="toolbar"
    aria-label="Formato del texto seleccionado"
    style:left="{place?.x ?? 0}px"
    style:top="{place?.y ?? 0}px"
    style:visibility={place ? "visible" : "hidden"}
  >
    {@render children()}
  </div>
{/if}

<style>
  div {
    position: absolute;
    z-index: 4;
    display: flex;
    align-items: center;
    padding: 3px;
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    box-shadow: var(--shadow-overlay);
  }
  div > :global(i) {
    width: 1px;
    height: 18px;
    margin: 0 4px;
    background: var(--border);
  }
</style>
