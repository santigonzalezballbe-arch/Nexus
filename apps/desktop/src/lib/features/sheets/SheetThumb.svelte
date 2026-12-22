<script lang="ts" module>
  import { buildBook, type Built } from "./api";
  import { templates } from "./templates";

  /** What fits in the picture. */
  const SHOWN = { top: 0, left: 0, bottom: 27, right: 11 };
  const [WIDTH, HEIGHT] = [900, 640];
  const built = new Map<string, Promise<Built>>();
  export function build(id: string): Promise<Built> {
    const { edits } = templates.find((t) => t.id === id)!;
    if (!built.has(id)) built.set(id, buildBook(edits(), SHOWN));
    return built.get(id)!;
  }
</script>

<script lang="ts">
  import { inkOn } from "$lib/colors";
  import { display } from "./cells";
  import ChartView from "./ChartView.svelte";
  import { Geometry } from "./geometry";

  let { id }: { id: string } = $props();
  let shown = $state(0);
</script>

<div class="thumb" bind:clientWidth={shown} style:aspect-ratio="{WIDTH} / {HEIGHT}">
  {#await build(id) then { sheet, cells, tables }}
    {const g = new Geometry(sheet)}
    <div class="sheet" style:transform="scale({shown / WIDTH})" style:width="{WIDTH}px" style:height="{HEIGHT}px">
      {#each Array.from({ length: SHOWN.right + 1 }, (_, i) => i) as col (col)}<i style:left="{g.x(col + 1) - 1}px"></i>{/each}
      {#each Array.from({ length: SHOWN.bottom + 1 }, (_, i) => i) as row (row)}<i class="across" style:top="{g.y(row + 1) - 1}px"></i>{/each}
      {#each cells as { row, col, value, format: f } (`${row}-${col}`)}
        <span
          style:left="{g.x(col)}px"
          style:top="{g.y(row)}px"
          style:min-width="{g.width(col) - 1}px"
          style:height="{g.height(row) - 1}px"
          style:line-height="{g.height(row) - 1}px"
          style:font-size={f.size ? `${f.size}px` : undefined}
          style:font-weight={f.bold ? 650 : undefined}
          style:text-align={f.align ?? (typeof value === "number" ? "right" : undefined)}
          style:color={f.color ?? (f.fill ? inkOn(f.fill) : undefined)}
          style:background={f.fill}>{display(value, f)}</span
        >
      {/each}
      {#each sheet.charts as chart, i (chart.id)}
        <div class="chart" style:left="{chart.x}px" style:top="{chart.y}px">
          <ChartView kind={chart.kind} title={chart.title} data={tables[i]} width={chart.width} height={chart.height} />
        </div>
      {/each}
    </div>
  {/await}
</div>

<style>
  .thumb {
    position: relative;
    width: 100%;
    overflow: hidden;
    /* Files have the colors of paper, in both themes. */
    color-scheme: light;
    background: #fff;
    color: #1b1c1f;
    pointer-events: none;
  }
  .sheet {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
  }
  i {
    position: absolute;
    top: 0;
    width: 1px;
    height: 100%;
    background: #e8e9ec;
  }
  .across {
    left: 0;
    width: 100%;
    height: 1px;
  }
  span {
    position: absolute;
    padding: 0 6px;
    font-size: 13px;
    white-space: nowrap;
  }
  .chart {
    position: absolute;
    border: 1px solid #e2e4e8;
    border-radius: 8px;
    background: #fff;
  }
</style>
