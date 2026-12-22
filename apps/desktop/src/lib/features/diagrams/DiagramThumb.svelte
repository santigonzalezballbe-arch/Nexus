<script lang="ts">
  import { toSvg } from "./draw";
  import { templates } from "./templates";

  let { id }: { id: string } = $props();
  const { svg } = $derived(toSvg(templates.find((t) => t.id === id)!.diagram()));
</script>

<div>{#if id !== "blank"}{@html svg}{/if}</div>

<style>
  div {
    position: relative;
    aspect-ratio: 1.4;
    background: #fff;
    pointer-events: none;
  }
  div :global(svg) {
    position: absolute;
    inset: 6px;
    width: calc(100% - 12px);
    height: calc(100% - 12px);
  }
</style>
