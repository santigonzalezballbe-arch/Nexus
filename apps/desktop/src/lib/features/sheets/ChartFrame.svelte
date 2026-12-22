<script lang="ts">
  import Pencil from "@lucide/svelte/icons/pencil";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Menu from "$lib/design-system/Menu.svelte";
  import { table, type Chart, type Value } from "./api";
  import ChartView from "./ChartView.svelte";

  interface Props {
    chart: Chart;
    sheet: number;
    /** Changes when the workbook does, to read the data again. */
    revision: number;
    onchange: (chart: Chart) => void;
    onedit: () => void;
    ondelete: () => void;
  }
  let { chart, sheet, revision, onchange, onedit, ondelete }: Props = $props();

  let data = $state.raw<Value[][]>([]);
  /** Position and size while dragging. */
  let draft = $state<Pick<Chart, "x" | "y" | "width" | "height"> | null>(null);
  const box = $derived(draft ?? chart);

  $effect(() => {
    void revision;
    let current = true;
    table(sheet, chart.range).then((rows) => {
      if (current) data = rows;
    });
    return () => (current = false);
  });

  function drag(e: PointerEvent, resize: boolean) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    const { x, y, width, height } = chart;
    target.setPointerCapture(e.pointerId);
    target.onpointermove = (move) => {
      const [dx, dy] = [move.clientX - e.clientX, move.clientY - e.clientY];
      draft = resize
        ? { x, y, width: Math.max(240, width + dx), height: Math.max(180, height + dy) }
        : { x: Math.max(0, x + dx), y: Math.max(0, y + dy), width, height };
    };
    target.onpointerup = target.onpointercancel = () => {
      target.onpointermove = target.onpointerup = target.onpointercancel = null;
      if (draft) onchange({ ...chart, ...draft });
      draft = null;
    };
  }
</script>

<div
  class="frame"
  style:left="{box.x}px"
  style:top="{box.y}px"
  onpointerdown={(e) => {
    if (!(e.target as Element).closest("button, [popover]")) drag(e, false);
  }}
  role="group"
  aria-label={chart.title || "Gráfico"}
>
  <ChartView kind={chart.kind} title={chart.title} {data} width={box.width} height={box.height} />
  <div class="menu">
    <Menu
      label="Acciones del gráfico"
      items={[
        { label: "Editar", icon: Pencil, onselect: onedit },
        { label: "Eliminar", icon: Trash2, onselect: ondelete },
      ]}
    />
  </div>
  <div class="resize" role="presentation" onpointerdown={(e) => drag(e, true)}></div>
</div>

<style>
  .frame {
    position: absolute;
    z-index: 1;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--bg);
    box-shadow: 0 2px 10px light-dark(#1b1c1f14, #00000040);
  }
  .menu {
    position: absolute;
    top: 4px;
    right: 4px;
  }
  .resize {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 16px;
    height: 16px;
    cursor: nwse-resize;
  }
</style>
