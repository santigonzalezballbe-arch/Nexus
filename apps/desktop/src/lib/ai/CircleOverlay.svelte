<script lang="ts">
  import { tick } from "svelte";
  import type { Assistant } from "./assistant.svelte";
  import type { Box, Point } from "./circle";

  interface Props {
    assistant: Assistant;
    /** For content that this layer does not scroll with. */
    onwheel?: (e: WheelEvent) => void;
  }
  let { assistant, onwheel }: Props = $props();

  let layer: HTMLDivElement;
  /** In coordinates of the layer. */
  let line = $state.raw<Point[]>([]);
  let marks = $state.raw<Box[]>([]);
  let drawing = $state(false);
  /** Where the first mark was when the line was drawn, to move the line with the content. */
  let start = $state.raw<Point | null>(null);

  const shift = $derived(start && marks[0] ? { x: marks[0].x - start.x, y: marks[0].y - start.y } : { x: 0, y: 0 });
  const showsLine = $derived(line.length > 1 && (drawing || (assistant.picked && !assistant.proposal)));
  const path = $derived(line.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(""));

  function measure() {
    const { x, y } = layer.getBoundingClientRect();
    const boxes = assistant.picked?.boxes() ?? [];
    marks = boxes.map((b) => ({ x: b.x - x, y: b.y - y, width: b.width, height: b.height }));
    start ??= marks[0] ?? null;
  }
  $effect(() => {
    // What is marked can move when any of these change.
    void [assistant.picked, assistant.proposal, assistant.moved];
    tick().then(() => layer && measure());
  });

  function local(e: PointerEvent): Point {
    const { x, y } = layer.getBoundingClientRect();
    return { x: e.clientX - x, y: e.clientY - y };
  }
  function onpointerdown(e: PointerEvent) {
    // A proposal waits for an answer before anything else.
    if (e.button !== 0 || assistant.asking || assistant.proposal) return;
    e.preventDefault();
    layer.setPointerCapture(e.pointerId);
    assistant.reset();
    drawing = true;
    line = [local(e)];
  }
  function onpointermove(e: PointerEvent) {
    if (!drawing) return;
    const next = local(e);
    const last = line[line.length - 1];
    if (Math.hypot(next.x - last.x, next.y - last.y) > 2) line = [...line, next];
  }
  function onpointerup() {
    if (!drawing) return;
    drawing = false;
    start = null;
    const { x, y } = layer.getBoundingClientRect();
    assistant.circle(line.map((p) => ({ x: p.x + x, y: p.y + y })));
  }
</script>

<svelte:window onresize={measure} />

<div
  class={["layer", { busy: assistant.asking || assistant.proposal }]}
  role="application"
  aria-label="Rodea lo que quieras cambiar"
  bind:this={layer}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  onpointercancel={() => {
    drawing = false;
    line = [];
  }}
  onwheel={(e) => {
    onwheel?.(e);
    if (onwheel) requestAnimationFrame(measure);
  }}
>
  <!-- Nothing over a proposal, to see it as it will be. -->
  {#if !drawing && !assistant.proposal}
    {#each marks as { x, y, width, height }, i (i)}
      <i
        class={{ asking: assistant.asking }}
        style:left="{x - 4}px"
        style:top="{y - 4}px"
        style:width="{width + 8}px"
        style:height="{height + 8}px"
      ></i>
    {/each}
  {/if}
  {#if showsLine}
    <svg aria-hidden="true">
      <path d="{path}{drawing ? '' : 'Z'}" transform="translate({shift.x} {shift.y})" />
    </svg>
  {/if}
</div>

<style>
  .layer {
    position: absolute;
    inset: 0;
    z-index: 5;
    overflow: hidden;
    cursor: crosshair;
  }
  .busy {
    cursor: default;
  }
  svg {
    position: absolute;
    width: 100%;
    height: 100%;
  }
  path {
    fill: color-mix(in srgb, var(--ai) 7%, transparent);
    stroke: var(--ai);
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  i {
    position: absolute;
    border: 1.5px solid var(--ai);
    border-radius: var(--radius-sm);
    pointer-events: none;
  }
  .asking {
    animation: wait 1.2s ease-in-out infinite alternate;
  }
  @keyframes wait {
    to {
      background: color-mix(in srgb, var(--ai) 16%, transparent);
    }
  }
</style>
