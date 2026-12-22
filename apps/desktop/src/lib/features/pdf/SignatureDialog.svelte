<script lang="ts" module>
  /** The signature that the user asked to keep, only on this computer. */
  const KEY = "nexus-signature";
  export const savedSignature = () => localStorage.getItem(KEY);
  export const forgetSignature = () => localStorage.removeItem(KEY);
</script>

<script lang="ts">
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import Tabs from "$lib/design-system/Tabs.svelte";
  import { inkPath, type Point } from "./model";

  interface Props {
    /** Gets a PNG without background. */
    onsign: (src: string) => void;
    onclose: () => void;
  }
  let { onsign, onclose }: Props = $props();

  type Way = "draw" | "write";
  let way = $state<Way>("draw");
  let color = $state("#1b1c1f");
  let strokes = $state.raw<Point[][]>([]);
  let drawing = false;
  let name = $state("");
  let letters = $state("Dancing Script");
  let keep = $state(false);
  const [W, H] = [372, 160];

  const at = (e: PointerEvent): Point => {
    const box = (e.currentTarget as Element).getBoundingClientRect();
    return [((e.clientX - box.x) * W) / box.width, ((e.clientY - box.y) * H) / box.height];
  };
  const ready = $derived(way === "draw" ? strokes.length > 0 : name.trim().length > 0);

  function sign() {
    const scale = 4;
    const canvas = Object.assign(document.createElement("canvas"), { width: W * scale, height: H * scale });
    const context = canvas.getContext("2d")!;
    context.scale(scale, scale);
    context.strokeStyle = context.fillStyle = color;
    context.lineCap = context.lineJoin = "round";
    context.lineWidth = 2.6;
    if (way === "draw") for (const points of strokes) context.stroke(new Path2D(inkPath(points)));
    else {
      let size = 64;
      do context.font = `${--size}px "${letters}"`;
      while (context.measureText(name).width > W - 40);
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(name.trim(), W / 2, H / 2);
    }
    // Only the part with ink.
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (data[(y * width + x) * 4 + 3]) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
    const cut = Object.assign(document.createElement("canvas"), { width: right - left + 1, height: bottom - top + 1 });
    cut.getContext("2d")!.drawImage(canvas, -left, -top);
    const src = cut.toDataURL("image/png");
    if (keep) localStorage.setItem(KEY, src);
    onsign(src);
  }
</script>

<Dialog title="Tu firma" {onclose}>
  <div class="ways">
    <Tabs label="Cómo firmar" tabs={[{ value: "draw", label: "Dibujarla" }, { value: "write", label: "Escribirla" }] as { value: Way; label: string }[]} bind:value={way} panel="signature" />
    <span>
      {#each ["#1b1c1f", "#1d3f9c"] as c (c)}
        <button class="color" aria-label={c === "#1b1c1f" ? "Tinta negra" : "Tinta azul"} aria-pressed={color === c} style:background={c} onclick={() => (color = c)}></button>
      {/each}
    </span>
  </div>
  <div id="signature">
    {#if way === "draw"}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <svg
        class="pad"
        viewBox="0 0 {W} {H}"
        onpointerdown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing = true;
          strokes = [...strokes, [at(e)]];
        }}
        onpointermove={(e) => drawing && (strokes = [...strokes.slice(0, -1), [...strokes.at(-1)!, at(e)]])}
        onpointerup={() => (drawing = false)}
        onpointercancel={() => (drawing = false)}
      >
        <path class="line" d="M30 {H - 34}H{W - 30}" />
        {#if !strokes.length}<text x={W / 2} y={H / 2 - 6} text-anchor="middle">Firma aquí con el ratón o el dedo</text>{/if}
        {#each strokes as points, i (i)}<path d={inkPath(points)} stroke={color} />{/each}
      </svg>
      <p><button class="again" disabled={!strokes.length} onclick={() => (strokes = [])}>Borrar y empezar otra vez</button></p>
    {:else}
      <!-- svelte-ignore a11y_autofocus -->
      <input class="pad" aria-label="Tu nombre" placeholder="Tu nombre" autofocus maxlength="40" bind:value={name} style:font-family={`"${letters}"`} style:color />
      <p class="letters">
        {#each ["Dancing Script", "Caveat", "Pacifico"] as font (font)}
          <button aria-pressed={letters === font} style:font-family={`"${font}"`} onclick={() => (letters = font)}>{name.trim().slice(0, 14) || "Tu nombre"}</button>
        {/each}
      </p>
    {/if}
  </div>
  <label><input type="checkbox" bind:checked={keep} />Guardarla en este ordenador para la próxima vez</label>
  <p>Es una imagen de tu firma, no una firma digital con certificado.</p>
  <footer>
    <Button onclick={onclose}>Cancelar</Button>
    <Button variant="primary" disabled={!ready} onclick={sign}>Colocar en la página</Button>
  </footer>
</Dialog>

<style>
  .ways {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: var(--space-4) 0 var(--space-3);
  }
  .ways span {
    display: flex;
    gap: 8px;
  }
  .color {
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid rgb(128 128 128 / 0.5);
    border-radius: 50%;
  }
  .color[aria-pressed="true"] {
    box-shadow: 0 0 0 2px var(--bg-raised), 0 0 0 4px var(--focus);
  }
  .pad {
    display: block;
    width: 100%;
    height: 160px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: #fff;
    touch-action: none;
  }
  svg {
    cursor: crosshair;
  }
  path {
    fill: none;
    stroke-width: 2.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .line {
    stroke: #d5d7dc;
    stroke-width: 1;
  }
  text {
    fill: #6b7280;
    font-size: 13px;
  }
  input.pad {
    font-size: 44px;
    text-align: center;
  }
  p {
    margin-top: var(--space-2);
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .again {
    padding: 0;
    border: 0;
    background: none;
    font-size: var(--text-sm);
    text-decoration: underline;
    color: inherit;
  }
  .again:disabled {
    opacity: 0.5;
  }
  .letters {
    display: flex;
    gap: 6px;
  }
  .letters button {
    flex: 1;
    height: 36px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: none;
    font-size: 18px;
    white-space: nowrap;
    overflow: hidden;
  }
  .letters [aria-pressed="true"] {
    border-color: var(--focus);
  }
  label {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: var(--space-4);
    font-size: var(--text-sm);
  }
  footer {
    display: flex;
    justify-content: end;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
</style>
