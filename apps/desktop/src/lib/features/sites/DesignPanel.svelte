<script lang="ts">
  import X from "@lucide/svelte/icons/x";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import { parseColor } from "$lib/colors";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import { appFonts } from "$lib/typefaces";
  import { corners, isAdjustable, isLetters, letters, lettersFiles, palettes, read, setCorners, setLetters, setMain, setPalette, type Letters } from "./design";

  interface Props {
    /** The style sheet of the site. */
    css: string;
    onchange: (css: string, fonts?: Letters) => void;
    onclose: () => void;
  }
  let { css, onchange, onclose }: Props = $props();
  const main = $derived(parseColor(read(css, "principal") ?? ""));
  const background = $derived(parseColor(read(css, "fondo") ?? ""));
  const faces = appFonts([...new Map(letters.flatMap(lettersFiles).map((t) => [t.name, t])).values()]);
</script>

<svelte:head>{@html `<style>${faces}</style>`}</svelte:head>

<aside aria-label="Estilo del sitio">
  <header>
    <h2>Estilo del sitio</h2>
    <Button variant="ghost" icon aria-label="Cerrar" onclick={onclose}><X size={15} /></Button>
  </header>
  {#if isAdjustable(css)}
    <p>Cambia todas las páginas a la vez.</p>
    <h3>Colores</h3>
    <div class="palettes">
      {#each palettes as p (p.label)}
        <button
          title={p.label}
          aria-label={p.label}
          aria-pressed={p.main === main && p.background === background}
          style:background={p.background}
          style:color={p.text}
          onclick={() => onchange(setPalette(css, p))}
        >
          <b>Aa</b><i style:background={p.main}></i><i style:background={p.soft}></i>
        </button>
      {/each}
    </div>
    <div class="own">
      <span>Color principal</span>
      <ColorPicker label="Color principal" icon={PaintBucket} value={main} onchange={(c) => c && onchange(setMain(css, c))} />
    </div>
    <h3>Letras</h3>
    <div class="letters">
      {#each letters as l (l.label)}
        <button aria-pressed={isLetters(css, l)} onclick={() => onchange(setLetters(css, l), l)}>
          <strong style:font-family={l.titles?.css}>{l.label}</strong>
          <span style:font-family={l.text?.css}>{l.titles ? (l.titles === l.text ? l.titles.name : `${l.titles.name} y ${l.text!.name}`) : "Las de cada ordenador"}</span>
        </button>
      {/each}
    </div>
    <h3>Esquinas</h3>
    <div class="corners">
      {#each corners as c (c.value)}
        <button aria-pressed={read(css, "radio") === c.value} onclick={() => onchange(setCorners(css, c.value))}>
          <i style:border-top-left-radius={c.value}></i>{c.label}
        </button>
      {/each}
    </div>
  {:else}
    <p>Este sitio tiene su propia hoja de estilos, y aquí no se puede cambiar. Ábrela en la lista de la izquierda.</p>
  {/if}
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 252px;
    padding: var(--space-3);
    border-left: 1px solid var(--border);
    overflow-y: auto;
  }
  aside > :global(*) {
    flex: none;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    /* The scroll bar shows over the panel, and it would cover the button. */
    padding-right: 10px;
    background: var(--bg);
  }
  header,
  .own {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    font-size: var(--text-md);
  }
  h3 {
    margin-top: var(--space-3);
    font-size: var(--text-sm);
  }
  p,
  .own {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  button {
    font: inherit;
  }
  aside > div > button {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg);
    color: var(--text);
  }
  aside > div > button:hover {
    border-color: var(--border-strong);
  }
  aside > div > button[aria-pressed="true"] {
    border-color: var(--focus);
    box-shadow: 0 0 0 1px var(--focus);
  }
  .palettes {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .palettes button {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 38px;
    padding: 0 8px;
  }
  .palettes b {
    flex: 1;
    text-align: left;
  }
  .palettes i {
    width: 13px;
    height: 13px;
    border-radius: 50%;
  }
  .letters {
    display: grid;
    gap: 6px;
  }
  .letters button {
    display: grid;
    padding: 7px 10px;
    text-align: left;
  }
  .letters strong {
    font-size: 17px;
    line-height: 1.3;
  }
  .letters span {
    font-size: 12px;
    color: var(--text-muted);
  }
  .corners {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .corners button {
    display: grid;
    gap: 6px;
    justify-items: center;
    padding: 10px 4px 6px;
    font-size: var(--text-xs);
  }
  .corners i {
    width: 26px;
    height: 20px;
    border: solid var(--text-muted);
    border-width: 2px 0 0 2px;
  }
</style>
