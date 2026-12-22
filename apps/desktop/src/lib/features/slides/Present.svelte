<script lang="ts">
  import { onMount } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { HEIGHT, WIDTH, type Deck } from "./deck";
  import SlideView from "./SlideView.svelte";

  interface Props {
    deck: Deck;
    start: number;
    onclose: (index: number) => void;
  }
  let { deck, start, onclose }: Props = $props();

  // One past the last slide is the end screen.
  // svelte-ignore state_referenced_locally
  let index = $state(start);
  let size = $state({ width: innerWidth, height: innerHeight });
  const last = $derived(deck.slides.length - 1);
  const width = $derived(Math.min(size.width, (size.height * WIDTH) / HEIGHT));

  onMount(() => {
    const window = getCurrentWindow();
    window.setFullscreen(true);
    return () => window.setFullscreen(false);
  });

  const close = () => onclose(Math.min(index, last));
  const next = () => (index > last ? close() : index++);
  const back = () => (index = Math.max(0, index - 1));
  const keys: Record<string, () => void> = {
    ArrowRight: next,
    ArrowDown: next,
    PageDown: next,
    " ": next,
    Enter: next,
    ArrowLeft: back,
    ArrowUp: back,
    PageUp: back,
    Backspace: back,
    Home: () => (index = 0),
    End: () => (index = last),
    Escape: close,
  };
  function onkeydown(e: KeyboardEvent) {
    e.preventDefault();
    e.stopPropagation();
    keys[e.key]?.();
  }
</script>

<svelte:window onkeydowncapture={onkeydown} onresize={() => (size = { width: innerWidth, height: innerHeight })} />

<!-- svelte-ignore a11y_click_events_have_key_events: the keys are handled on the window -->
<div class="present" role="presentation" onclick={next}>
  {#if index <= last}
    <SlideView slide={deck.slides[index]} theme={deck.theme} {width} />
  {:else}
    <p>Fin de la presentación. Haz clic para salir.</p>
  {/if}
  <span class="position" role="status">{index <= last ? `Diapositiva ${index + 1} de ${last + 1}` : ""}</span>
</div>

<style>
  .present {
    position: fixed;
    z-index: 100;
    inset: 0;
    display: grid;
    place-items: center;
    background: #000;
    cursor: none;
  }
  p {
    color: #a3a5ab;
  }
  .position {
    position: absolute;
    clip-path: inset(50%);
  }
</style>
