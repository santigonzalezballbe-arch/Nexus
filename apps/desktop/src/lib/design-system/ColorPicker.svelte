<script lang="ts" module>
  /** Colors the user made, newest first. A preference of this computer, so it is not in the database. */
  const RECENT = "nexus-colors";
  const recent = (): string[] => JSON.parse(localStorage.getItem(RECENT) ?? "[]");
</script>

<script lang="ts">
  import { untrack, type Component } from "svelte";
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import Ban from "@lucide/svelte/icons/ban";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import Pipette from "@lucide/svelte/icons/pipette";
  import { fromHsv, palette, parseColor, toHsv, type Hsv, type Swatch } from "$lib/colors";
  import Button from "./Button.svelte";
  import Popover from "./Popover.svelte";

  interface Props {
    label: string;
    icon: Component<{ size?: number }>;
    value: string | null;
    onchange: (color: string | null) => void;
    /** Label of the "no color" choice. Leave out if a color is required. */
    none?: string;
    /** Colors of the document, shown first. */
    own?: Swatch[];
    disabled?: boolean;
    /** Adds a button that uses this color, or the last one chosen, at once. */
    quick?: string;
  }
  let { label, icon: Icon, value, onchange, none, own = [], disabled, quick }: Props = $props();
  let last = $state(untrack(() => quick));

  /** The color being made, or null while choosing from the palette. */
  let custom = $state<Hsv | null>(null);
  let typed = $state("");
  const made = $derived(custom && fromHsv(custom));

  function make(hsv: Hsv) {
    custom = hsv;
    typed = fromHsv(hsv);
  }
  function follow(e: PointerEvent, move: (x: number, y: number) => void) {
    const area = e.currentTarget as HTMLElement;
    const to = ({ clientX, clientY }: PointerEvent) => {
      const { left, top, width, height } = area.getBoundingClientRect();
      const share = (n: number) => Math.max(0, Math.min(1, n));
      move(share((clientX - left) / width), share((clientY - top) / height));
    };
    area.setPointerCapture(e.pointerId);
    area.onpointermove = to;
    area.onpointerup = area.onpointercancel = () => (area.onpointermove = null);
    to(e);
  }
  function adjust(e: KeyboardEvent, [h, s, v]: Hsv) {
    const by = e.shiftKey ? 0.1 : 0.02;
    const [x, y] = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key] ?? [0, 0];
    if (!x && !y) return;
    e.preventDefault();
    make([h, Math.max(0, Math.min(1, s + x)), Math.max(0, Math.min(1, v + y))]);
  }
</script>

{#snippet swatch({ value: color, label: name }: Swatch, pick: (color: string) => void)}
  <button
    type="button"
    class="swatch"
    title={name}
    aria-label={name}
    aria-pressed={color === value}
    style:background={color}
    onclick={() => pick(color)}
  ></button>
{/snippet}

{#if last}
  <button
    type="button"
    class="quick"
    title="{label}: usar este color"
    aria-label="{label}: usar este color"
    {disabled}
    onmousedown={(e) => e.preventDefault()}
    onclick={() => onchange(last!)}
  >
    <span class="trigger"><Icon size={17} /><i style:background={last}></i></span>
  </button>
{/if}
<Popover {label} {disabled} icon={last ? "small" : true}>
  {#snippet trigger()}
    {#if last}<ChevronDown size={13} />
    {:else}<span class="trigger"><Icon size={16} /><i style:background={value ?? "transparent"}></i></span>{/if}
  {/snippet}
  {#snippet children(close)}
    {const pick = (color: string | null) => {
      close();
      custom = null;
      if (last && color) last = color;
      onchange(color);
    }}
    <div class="panel">
      {#if custom && made}
        {const [h, s, v] = $derived(custom)}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            localStorage.setItem(RECENT, JSON.stringify([made, ...recent().filter((c) => c !== made)].slice(0, 9)));
            pick(made);
          }}
        >
          <div
            class="area"
            role="slider"
            tabindex="0"
            aria-label="Intensidad y brillo"
            aria-valuenow={Math.round(v * 100)}
            aria-valuetext={made}
            style:--hue="hsl({h} 100% 50%)"
            onpointerdown={(e) => follow(e, (x, y) => make([custom![0], x, 1 - y]))}
            onkeydown={(e) => adjust(e, [h, s, v])}
          >
            <i style:left="{s * 100}%" style:top="{(1 - v) * 100}%" style:background={made}></i>
          </div>
          <input
            type="range"
            class="hue"
            min="0"
            max="359"
            aria-label="Tono"
            value={h}
            oninput={(e) => make([Number(e.currentTarget.value), s, v])}
          />
          <div class="row">
            <i style:background={made}></i>
            <input
              class="hex"
              aria-label="Código del color"
              spellcheck="false"
              value={typed}
              oninput={(e) => {
                typed = e.currentTarget.value;
                const color = parseColor(typed);
                if (color) custom = toHsv(color);
              }}
            />
            <Button variant="ghost" icon aria-label="Volver a la paleta" title="Volver a la paleta" onclick={() => (custom = null)}>
              <ArrowLeft size={15} />
            </Button>
            <Button variant="primary" type="submit" disabled={!parseColor(typed)}>Usar</Button>
          </div>
        </form>
      {:else}
        {#if own.length}
          <div class="colors">{#each own as color (color.label)}{@render swatch(color, pick)}{/each}</div>
        {/if}
        <div class="colors">
          {#each palette.flat() as color (color.value)}{@render swatch(color, pick)}{/each}
        </div>
        {#if recent().length}
          <div class="colors">
            {#each recent() as color (color)}{@render swatch({ value: color, label: color }, pick)}{/each}
          </div>
        {/if}
        <div class="row">
          {#if none}<button type="button" class="wide" onclick={() => pick(null)}><Ban size={14} />{none}</button>{/if}
          <button type="button" class="wide" onclick={() => make(toHsv(value ?? "#2a5fd0"))}><Pipette size={14} />Otro color</button>
        </div>
      {/if}
    </div>
  {/snippet}
</Popover>

<style>
  .trigger {
    display: grid;
    justify-items: center;
    gap: 2px;
  }
  .trigger i {
    width: 16px;
    height: 3px;
    border-radius: 2px;
  }
  .quick {
    display: grid;
    flex: none;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md) 0 0 var(--radius-md);
    background: none;
  }
  .quick:hover:enabled {
    background: var(--bg-hover);
  }
  .quick i {
    width: 19px;
    height: 5px;
  }
  .panel,
  form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .panel {
    width: 256px;
    padding: 8px;
  }
  .colors {
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    gap: 4px;
  }
  .swatch {
    aspect-ratio: 1;
    padding: 0;
    border: 1px solid light-dark(#0f111420, #ffffff30);
    border-radius: var(--radius-sm);
  }
  .swatch:hover {
    scale: 1.12;
  }
  [aria-pressed="true"] {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .row > i {
    width: 28px;
    height: 28px;
    border-radius: var(--radius-sm);
  }
  .wide {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-xs);
    white-space: nowrap;
  }
  .wide:hover {
    background: var(--bg-hover);
  }
  .area {
    position: relative;
    height: 130px;
    border-radius: var(--radius-md);
    background: linear-gradient(transparent, #000), linear-gradient(90deg, #fff, var(--hue));
    touch-action: none;
  }
  .area i {
    position: absolute;
    width: 14px;
    height: 14px;
    border: 2px solid #fff;
    border-radius: 50%;
    box-shadow: 0 0 0 1px #0006;
    translate: -50% -50%;
    pointer-events: none;
  }
  .hue {
    width: 100%;
    height: 12px;
    margin: 0;
    border-radius: 6px;
    background: linear-gradient(90deg, red, #ff0, lime, cyan, blue, magenta, red);
    appearance: none;
  }
  .hue::-webkit-slider-thumb {
    width: 16px;
    height: 16px;
    border: 2px solid #fff;
    border-radius: 50%;
    background: transparent;
    box-shadow: 0 0 0 1px #0006;
    appearance: none;
  }
  .hex {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    font-size: var(--text-sm);
    user-select: text;
    -webkit-user-select: text;
  }
</style>
