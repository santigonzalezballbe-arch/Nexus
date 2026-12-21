<script lang="ts">
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Copy from "@lucide/svelte/icons/copy";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker, { palette, softPalette } from "$lib/design-system/ColorPicker.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import { nameOf, toHex } from "./page";

  interface Props {
    page: Document;
    /** Selected element of the page, and the same one in the preview. */
    target: HTMLElement | null;
    shown: HTMLElement | null;
    /** Grows with each change, because the page is changed in place. */
    revision: number;
    onselect: (e: Element) => void;
    /** Runs a change on the page. Changes with the same key in a row are undone together. */
    onchange: (change: () => void, key?: string) => void;
    onmove: (by: 1 | -1) => void;
    onduplicate: () => void;
    ondelete: () => void;
    onreplaceimage: () => void;
  }
  let { page, target, shown, revision, onselect, onchange, onmove, onduplicate, ondelete, onreplaceimage }: Props = $props();

  const path = $derived.by(() => {
    void revision;
    const list: Element[] = [];
    for (let e: Element | null = target; e && !e.matches("body, html"); e = e.parentElement) list.unshift(e);
    return list;
  });
  const style = $derived(shown && getComputedStyle(shown));
  const first = $derived(revision >= 0 && !target?.previousElementSibling);
  const last = $derived(revision >= 0 && !target?.nextElementSibling);
  const colors = [...palette, ...softPalette];
  const number = (value: string | undefined) => Math.round(parseFloat(value ?? "0") || 0);
  const align = $derived(style?.textAlign.replace("start", "left") ?? "left");
  const link = $derived(target?.closest("a") ?? null);

  const set = (property: string, value: string | null, key?: string) =>
    onchange(() => {
      if (!target) return;
      if (value === null) target.style.removeProperty(property);
      else target.style.setProperty(property, value);
      if (!target.getAttribute("style")) target.removeAttribute("style");
    }, key);

  const sizes = [
    { property: "font-size", label: "Tamaño del texto", min: 8 },
    { property: "padding", label: "Espacio interior", min: 0 },
    { property: "margin-top", label: "Espacio encima", min: 0 },
    { property: "margin-bottom", label: "Espacio debajo", min: 0 },
    { property: "border-radius", label: "Esquinas", min: 0 },
  ];
  /** An empty field goes back to the style of the site. */
  function setSize(property: string, input: HTMLInputElement, min: number) {
    const value = Number(input.value);
    if (input.value.trim() === "") set(property, null);
    else if (Number.isFinite(value)) set(property, `${Math.max(min, value)}px`);
  }

  const description = $derived(page.querySelector<HTMLMetaElement>("meta[name=description]"));
  function setDescription(text: string) {
    onchange(() => {
      let meta = page.querySelector<HTMLMetaElement>("meta[name=description]");
      if (!meta) {
        meta = page.createElement("meta");
        meta.name = "description";
        page.head.append(meta, "\n");
      }
      meta.content = text;
    }, "description");
  }
</script>

<aside aria-label="Propiedades">
  {#if target}
    <nav aria-label="Elemento">
      {#each path as e, i (i)}
        {#if i}<span>›</span>{/if}
        <button aria-current={e === target ? "true" : undefined} onclick={() => onselect(e)}>{nameOf(e)}</button>
      {/each}
    </nav>
    <div class="row">
      <ToolButton label="Subir" icon={ArrowUp} disabled={first} onclick={() => onmove(-1)} />
      <ToolButton label="Bajar" icon={ArrowDown} disabled={last} onclick={() => onmove(1)} />
      <ToolButton label="Duplicar (Ctrl+D)" icon={Copy} onclick={onduplicate} />
      <ToolButton label="Eliminar (Supr)" icon={Trash2} onclick={ondelete} />
    </div>
    {#if target.localName === "img"}
      <Button onclick={onreplaceimage}>Cambiar imagen</Button>
      <label>
        Descripción de la imagen
        <input
          value={target.getAttribute("alt") ?? ""}
          oninput={(e) => {
            const { value } = e.currentTarget;
            onchange(() => target.setAttribute("alt", value), "alt");
          }}
        />
      </label>
      <label>
        Ancho en píxeles
        <input
          inputmode="numeric"
          value={number(style?.width)}
          onchange={(e) => setSize("width", e.currentTarget, 16)}
        />
      </label>
    {/if}
    {#if link}
      <label>
        Dirección del enlace
        <input
          class="href"
          value={link.getAttribute("href") ?? ""}
          placeholder="https://ejemplo.com"
          oninput={(e) => {
            const { value } = e.currentTarget;
            onchange(() => link.setAttribute("href", value.trim()), "href");
          }}
        />
      </label>
    {/if}
    <div class="row">
      <ColorPicker label="Color del texto" icon={Baseline} {colors} none="Color del sitio" value={style ? toHex(style.color) : null} onchange={(c) => set("color", c)} />
      <ColorPicker label="Color de fondo" icon={PaintBucket} {colors} none="Fondo del sitio" value={style ? toHex(style.backgroundColor) : null} onchange={(c) => set("background", c)} />
      <ToolButton label="Alinear a la izquierda" icon={AlignLeft} pressed={align === "left"} onclick={() => set("text-align", "left")} />
      <ToolButton label="Centrar" icon={AlignCenter} pressed={align === "center"} onclick={() => set("text-align", "center")} />
      <ToolButton label="Alinear a la derecha" icon={AlignRight} pressed={align === "right"} onclick={() => set("text-align", "right")} />
    </div>
    {#each sizes as { property, label, min } (property)}
      <label class="size">
        {label}
        <input
          inputmode="numeric"
          value={number(style?.getPropertyValue(property === "padding" ? "padding-top" : property === "border-radius" ? "border-top-left-radius" : property))}
          onchange={(e) => setSize(property, e.currentTarget, min)}
        />
      </label>
    {/each}
  {:else}
    <h2>Página</h2>
    <label>
      Título en el navegador
      <input
        value={page.title}
        oninput={(e) => {
          const { value } = e.currentTarget;
          onchange(() => (page.title = value), "title");
        }}
      />
    </label>
    <label>
      Descripción para los buscadores
      <textarea rows="4" value={description?.content ?? ""} oninput={(e) => setDescription(e.currentTarget.value)}></textarea>
    </label>
    <p>Haz clic en algo de la página para cambiarlo, o doble clic en un texto para escribir.</p>
  {/if}
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 232px;
    padding: var(--space-3);
    border-left: 1px solid var(--border);
    overflow-y: auto;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  nav button {
    padding: 2px 4px;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: inherit;
  }
  nav button:hover {
    background: var(--bg-hover);
  }
  nav [aria-current] {
    color: var(--text);
    font-weight: 600;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .size {
    grid-template-columns: 1fr 64px;
    align-items: center;
  }
  input,
  textarea {
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-size: var(--text-sm);
    user-select: text;
    -webkit-user-select: text;
  }
  textarea {
    height: auto;
    padding: 6px 8px;
    resize: vertical;
  }
  p {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
</style>
