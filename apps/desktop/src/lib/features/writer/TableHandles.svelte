<script lang="ts">
  import type { Editor } from "@tiptap/core";
  import Plus from "@lucide/svelte/icons/plus";
  import { activeTable, grow, selectCells } from "./table";

  interface Props {
    editor: Editor;
    /** Grows with each change of the editor. */
    revision: number;
    /** Element that the handles are placed in. */
    page: HTMLElement;
    /** How much the page is enlarged. */
    zoom: number;
    onmenu: (e: MouseEvent, axis: "row" | "column") => void;
  }
  let { editor, revision, page, zoom, onmenu }: Props = $props();

  interface Span {
    at: number;
    size: number;
    on: boolean;
  }
  let place = $state.raw<{ x: number; y: number; w: number; h: number; rows: Span[]; cols: Span[] } | null>(null);

  function measure() {
    const rect = activeTable(editor);
    const wrapper = rect && (editor.view.nodeDOM(rect.tableStart - 1) as HTMLElement | null);
    const table = wrapper?.querySelector("table");
    if (!rect || !table) return void (place = null);
    // On screen, everything is as big as the zoom says. Inside the page, positions do not count it.
    const rectOf = (e: Element) => {
      const { left, top, width, height } = e.getBoundingClientRect();
      return { left: left / zoom, top: top / zoom, width: width / zoom, height: height / zoom };
    };
    const origin = rectOf(page);
    const box = rectOf(table);
    // Merged cells hide some edges, so columns are measured from <col> widths, which are always there.
    const cols = [...table.querySelectorAll("colgroup > col")].map((c) => rectOf(c).width);
    const widths = cols.length === rect.map.width && cols.every(Boolean) ? cols : Array(rect.map.width).fill(box.width / rect.map.width);
    let x = 0;
    place = {
      x: box.left - origin.left,
      y: box.top - origin.top,
      w: box.width,
      h: box.height,
      rows: [...table.rows].map((row, i) => {
        const { top, height } = rectOf(row);
        return { at: top - box.top, size: height, on: i >= rect.top && i < rect.bottom };
      }),
      cols: widths.map((size: number, i: number) => {
        const at = x;
        x += size;
        return { at, size, on: i >= rect.left && i < rect.right };
      }),
    };
  }
  $effect(() => {
    void [revision, zoom];
    measure();
  });
  const inside = $derived(!!place);
  $effect(() => {
    if (!inside) return;
    // Images load and columns are dragged without a change in the editor.
    const observer = new ResizeObserver(measure);
    observer.observe(editor.view.dom);
    for (const table of editor.view.dom.querySelectorAll("table")) observer.observe(table);
    return () => observer.disconnect();
  });
</script>

{#if place}
  {const p = $derived(place)}
  {#each p.cols as col, i (i)}
    <button
      class={["grip", { on: col.on }]}
      title="Columna {i + 1}. Clic para seleccionarla y ver opciones"
      aria-label="Columna {i + 1}"
      style="left:{p.x + col.at + 1}px;top:{p.y - 15}px;width:{col.size - 2}px;height:11px"
      onmousedown={(e) => e.preventDefault()}
      onclick={(e) => {
        selectCells(editor, "column", i);
        onmenu(e, "column");
      }}
    ></button>
  {/each}
  {#each p.rows as row, i (i)}
    <button
      class={["grip", { on: row.on }]}
      title="Fila {i + 1}. Clic para seleccionarla y ver opciones"
      aria-label="Fila {i + 1}"
      style="left:{p.x - 15}px;top:{p.y + row.at + 1}px;width:11px;height:{row.size - 2}px"
      onmousedown={(e) => e.preventDefault()}
      onclick={(e) => {
        selectCells(editor, "row", i);
        onmenu(e, "row");
      }}
    ></button>
  {/each}
  <button
    class="add"
    title="Añadir columna al final"
    aria-label="Añadir columna al final"
    style="left:{p.x + p.w + 4}px;top:{p.y}px;width:16px;height:{p.h}px"
    onmousedown={(e) => e.preventDefault()}
    onclick={() => grow(editor, "column")}
  >
    <Plus size={12} />
  </button>
  <button
    class="add"
    title="Añadir fila al final"
    aria-label="Añadir fila al final"
    style="left:{p.x}px;top:{p.y + p.h + 4}px;width:{p.w}px;height:16px"
    onmousedown={(e) => e.preventDefault()}
    onclick={() => grow(editor, "row")}
  >
    <Plus size={12} />
  </button>
{/if}

<style>
  button {
    position: absolute;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: var(--text-muted);
  }
  .grip {
    background: var(--bg-active);
  }
  .add {
    background: var(--bg-hover);
    opacity: 0.7;
  }
  button:hover {
    background: color-mix(in srgb, var(--app-writer) 40%, transparent);
    opacity: 1;
  }
  .on {
    background: var(--app-writer);
  }
</style>
