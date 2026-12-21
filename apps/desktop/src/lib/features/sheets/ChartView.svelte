<script lang="ts">
  import type { ChartKind, Value } from "./api";
  import { display } from "./cells";

  interface Props {
    kind: ChartKind;
    title: string;
    /** First row: series names. First column: category names. */
    data: Value[][];
    width: number;
    height: number;
  }
  let { kind, title, data, width, height }: Props = $props();

  const MAX_SERIES = 8;
  const MAX_SLICES = 6;
  const color = (i: number) => `var(--series-${i + 1})`;
  const number = (v: Value) => (typeof v === "number" ? v : null);
  const text = (n: number) => display(n, { number: Number.isInteger(n) ? "general" : "number" });
  const compact = new Intl.NumberFormat("es", { notation: "compact", maximumFractionDigits: 1 });
  const tick = (n: number) => (Math.abs(n) >= 10_000 ? compact.format(n) : n.toLocaleString("es"));

  const categories = $derived(data.slice(1).map((row) => display(row[0])));
  const series = $derived(
    (data[0] ?? []).slice(1, MAX_SERIES + 1).map((name, i) => ({
      name: display(name) || `Serie ${i + 1}`,
      values: data.slice(1).map((row) => number(row[i + 1])),
    })),
  );
  const values = $derived(series.flatMap((s) => s.values).filter((v) => v !== null));
  let hover = $state<number | null>(null);

  /** Round axis steps: 1, 2 or 5 times a power of ten. */
  const scale = $derived.by(() => {
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values) || (low ? 0 : 1);
    const rough = (high - low) / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = ([1, 2, 5, 10].find((m) => m * power >= rough) ?? 10) * power;
    const min = Math.floor(low / step) * step;
    const max = Math.ceil(high / step) * step;
    const count = Math.round((max - min) / step);
    return { min, max, ticks: Array.from({ length: count + 1 }, (_, i) => Number((min + i * step).toPrecision(12))) };
  });

  const horizontal = $derived(kind === "bar");
  const legend = $derived(kind !== "pie" && series.length > 1);
  const box = $derived.by(() => {
    const longest = horizontal
      ? Math.max(0, ...categories.map((c) => Math.min(c.length, 16)))
      : Math.max(0, ...scale.ticks.map((t) => tick(t).length));
    const left = 14 + longest * 6.4;
    const top = 40 + (legend ? 20 : 0);
    return { left, top, width: Math.max(10, width - left - 18), height: Math.max(10, height - top - 28) };
  });
  /** Position of a value along its axis, in pixels. */
  const along = (v: number) => {
    const share = (v - scale.min) / (scale.max - scale.min);
    return horizontal ? box.left + share * box.width : box.top + (1 - share) * box.height;
  };
  const band = $derived((horizontal ? box.height : box.width) / Math.max(1, categories.length));
  const bandStart = (i: number) => (horizontal ? box.top : box.left) + i * band;

  const bars = $derived.by(() => {
    const thick = Math.min(24, Math.max(1, (band * 0.75) / Math.max(1, series.length) - 2));
    const group = (thick + 2) * series.length - 2;
    return series.flatMap((s, si) =>
      s.values.flatMap((v, ci) => {
        if (v === null || v === 0) return [];
        const across = bandStart(ci) + (band - group) / 2 + si * (thick + 2);
        return [{ key: `${si}-${ci}`, si, ci, d: barPath(across, thick, along(0), along(v)) }];
      }),
    );
  });

  /** A bar from the baseline to its value, with only the far end rounded. */
  function barPath(across: number, thick: number, from: number, to: number): string {
    const r = Math.min(4, thick / 2, Math.abs(to - from));
    const back = to + (to > from ? -r : r);
    const point = (a: number, b: number) => (horizontal ? `${b},${a}` : `${a},${b}`);
    return `M${point(across, from)}L${point(across, back)}Q${point(across, to)} ${point(across + r, to)}L${point(across + thick - r, to)}Q${point(across + thick, to)} ${point(across + thick, back)}L${point(across + thick, from)}Z`;
  }

  const lines = $derived(
    series.map((s) => {
      let d = "";
      let gap = true;
      const points = s.values.flatMap((v, i) => {
        if (v === null) {
          gap = true;
          return [];
        }
        const [x, y] = [bandStart(i) + band / 2, along(v)];
        d += `${gap ? "M" : "L"}${x},${y}`;
        gap = false;
        return [{ i, x, y }];
      });
      return { d, points };
    }),
  );

  const slices = $derived.by(() => {
    const all = categories
      .map((name, i) => ({ name, value: Math.max(0, series[0]?.values[i] ?? 0) }))
      .filter((s) => s.value > 0);
    const rest = all.slice(MAX_SLICES - 1);
    const shown =
      all.length > MAX_SLICES
        ? [...all.slice(0, MAX_SLICES - 1), { name: "Otros", value: rest.reduce((n, s) => n + s.value, 0) }]
        : all;
    const total = shown.reduce((n, s) => n + s.value, 0);
    let angle = -Math.PI / 2;
    return shown.map((s) => {
      const from = angle;
      angle += (s.value / total) * 2 * Math.PI;
      return { ...s, share: s.value / total, from, to: angle };
    });
  });
  const radius = $derived(Math.max(10, Math.min((height - 64) / 2, width / 4)));
  function slicePath(from: number, to: number) {
    const at = (a: number) => `${radius * Math.cos(a)},${radius * Math.sin(a)}`;
    if (to - from > 2 * Math.PI - 1e-6) return `M${at(0)}A${radius},${radius} 0 1 1 ${at(Math.PI)}A${radius},${radius} 0 1 1 ${at(0)}Z`;
    return `M0,0L${at(from)}A${radius},${radius} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to)}Z`;
  }

  /** Labels are skipped rather than overlapped. */
  const every = $derived(
    horizontal
      ? Math.ceil(16 / band)
      : Math.ceil((Math.min(12, Math.max(1, ...categories.map((c) => c.length))) * 6.6 + 8) / band),
  );
  const short = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
  const description = $derived(
    `${title || "Gráfico"}. ${kind === "pie" ? slices.map((s) => `${s.name}: ${text(s.value)}`).join(", ") : series.map((s) => s.name).join(", ")}`,
  );
  const tooltip = $derived.by(() => {
    if (hover === null) return null;
    if (kind === "pie") {
      const s = slices[hover];
      return s && { title: s.name, rows: [{ color: color(hover), name: display(s.share, { number: "percent", decimals: 1 }), value: text(s.value) }], x: width / 2, y: 40 };
    }
    const at = hover;
    const rows = series.map((s, i) => ({ color: color(i), name: s.name, value: s.values[at] === null ? "" : text(s.values[at] as number) }));
    const middle = bandStart(at) + band / 2;
    return { title: categories[at], rows, x: horizontal ? box.left + box.width / 2 : middle, y: horizontal ? middle : box.top };
  });
</script>

<div class="chart" style:width="{width}px" style:height="{height}px">
  <svg {width} {height} role="img" aria-label={description}>
    <text class="title" x="14" y="24">{short(title, Math.floor(width / 8))}</text>
    {#if !values.length}
      <text class="label" x={width / 2} y={height / 2} text-anchor="middle">No hay números en {data.length ? "ese rango" : "la selección"}</text>
    {:else if kind === "pie"}
      <g transform="translate({14 + radius + 6},{40 + (height - 52) / 2})">
        {#each slices as s, i (i)}
          <path
            class="slice"
            d={slicePath(s.from, s.to)}
            fill={color(i)}
            opacity={hover === null || hover === i ? 1 : 0.45}
            role="presentation"
            onpointerenter={() => (hover = i)}
            onpointerleave={() => (hover = null)}
          />
        {/each}
      </g>
      <g transform="translate({2 * radius + 44},{Math.max(44, 40 + (height - 52) / 2 - slices.length * 10)})">
        {#each slices as s, i (i)}
          <rect x="0" y={i * 20} width="10" height="10" rx="2" fill={color(i)} />
          <text class="label strong" x="16" y={i * 20 + 9}>
            {short(s.name, Math.max(4, Math.floor((width - 2 * radius - 110) / 7)))}
            <tspan class="label" dx="4">{display(s.share, { number: "percent" })}</tspan>
          </text>
        {/each}
      </g>
    {:else}
      {#if legend}
        {const step = $derived((width - 28) / series.length)}
        {#each series as s, i (i)}
          <rect x={14 + i * Math.min(step, 130)} y="38" width="10" height="10" rx="2" fill={color(i)} />
          <text class="label strong" x={30 + i * Math.min(step, 130)} y="47">{short(s.name, Math.floor((Math.min(step, 130) - 24) / 6.5))}</text>
        {/each}
      {/if}
      {#each scale.ticks as t (t)}
        {#if horizontal}
          <line class={["grid", { zero: t === 0 }]} x1={along(t)} x2={along(t)} y1={box.top} y2={box.top + box.height} />
          <text class="label" x={along(t)} y={box.top + box.height + 17} text-anchor="middle">{tick(t)}</text>
        {:else}
          <line class={["grid", { zero: t === 0 }]} x1={box.left} x2={box.left + box.width} y1={along(t)} y2={along(t)} />
          <text class="label" x={box.left - 7} y={along(t) + 4} text-anchor="end">{tick(t)}</text>
        {/if}
      {/each}
      {#each categories as c, i (i)}
        {#if i % every === 0}
          {#if horizontal}
            <text class="label" x={box.left - 7} y={bandStart(i) + band / 2 + 4} text-anchor="end">{short(c, 16)}</text>
          {:else}
            <text class="label" x={bandStart(i) + band / 2} y={box.top + box.height + 17} text-anchor="middle">{short(c, 12)}</text>
          {/if}
        {/if}
      {/each}
      {#if kind === "line"}
        {#if hover !== null}
          <line class="crosshair" x1={bandStart(hover) + band / 2} x2={bandStart(hover) + band / 2} y1={box.top} y2={box.top + box.height} />
        {/if}
        {#each lines as line, i (i)}
          <path d={line.d} fill="none" stroke={color(i)} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
          {#each line.points as p (p.i)}
            {#if hover === p.i || line.points.length === 1}
              <circle cx={p.x} cy={p.y} r="4.5" fill={color(i)} class="dot" />
            {/if}
          {/each}
        {/each}
      {:else}
        {#each bars as b (b.key)}
          <path d={b.d} fill={color(b.si)} opacity={hover === null || hover === b.ci ? 1 : 0.45} />
        {/each}
      {/if}
      {#each categories as _, i (i)}
        <rect
          class="hit"
          x={horizontal ? box.left : bandStart(i)}
          y={horizontal ? bandStart(i) : box.top}
          width={horizontal ? box.width : band}
          height={horizontal ? band : box.height}
          role="presentation"
          onpointerenter={() => (hover = i)}
          onpointerleave={() => (hover = null)}
        />
      {/each}
    {/if}
  </svg>
  {#if tooltip}
    <div class="tooltip" style:left="{Math.min(Math.max(tooltip.x, 80), width - 80)}px" style:top="{tooltip.y}px">
      <strong>{tooltip.title}</strong>
      {#each tooltip.rows as row, i (i)}
        <span><i style:background={row.color}></i>{row.name}<b>{row.value}</b></span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .chart {
    position: relative;
  }
  svg {
    display: block;
  }
  text {
    font-size: 11px;
    fill: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .title {
    font-size: 13px;
    font-weight: 600;
    fill: var(--text);
  }
  .strong {
    fill: var(--text);
  }
  .grid {
    stroke: var(--border);
  }
  .zero,
  .crosshair {
    stroke: var(--border-strong);
  }
  .slice,
  .dot {
    stroke: var(--bg);
    stroke-width: 2;
  }
  .hit {
    fill: transparent;
  }
  .tooltip {
    position: absolute;
    z-index: 1;
    display: grid;
    gap: 2px;
    padding: 7px 10px;
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    box-shadow: var(--shadow-overlay);
    font-size: var(--text-xs);
    transform: translateX(-50%);
    pointer-events: none;
    white-space: nowrap;
  }
  .tooltip span {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--text-muted);
  }
  .tooltip i {
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }
  .tooltip b {
    margin-left: auto;
    padding-left: 10px;
    color: var(--text);
    font-weight: 600;
  }
</style>
