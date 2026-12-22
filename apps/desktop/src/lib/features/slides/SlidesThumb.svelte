<script lang="ts">
  import { layouts, newSlide, type Deck } from "./deck";
  import SlideView from "./SlideView.svelte";
  import { templates } from "./templates";

  let { id }: { id: string } = $props();
  let width = $state(0);
  const deck = $derived.by((): Deck => {
    const deck = templates.find((t) => t.id === id)!.deck();
    return deck.slides.length ? deck : { ...deck, slides: [newSlide(layouts[0].elements())] };
  });
  const small = $derived((width - 4) / 3);
</script>

<!-- The cover, and the next three. -->
<div class="thumb" bind:clientWidth={width}>
  {#if width}
    <SlideView slide={deck.slides[0]} theme={deck.theme} {width} placeholders />
    <div class="row">
      {#each deck.slides.slice(1, 4) as slide (slide.id)}<SlideView {slide} theme={deck.theme} width={small} />{/each}
    </div>
  {/if}
</div>

<style>
  .thumb {
    aspect-ratio: 1 / 0.76;
    background: var(--border);
    overflow: hidden;
    pointer-events: none;
  }
  .row {
    display: flex;
    gap: 2px;
    margin-top: 2px;
  }
</style>
