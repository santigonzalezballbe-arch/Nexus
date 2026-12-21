<script lang="ts">
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Circle from "@lucide/svelte/icons/circle";
  import Copy from "@lucide/svelte/icons/copy";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import Plus from "@lucide/svelte/icons/plus";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import Popover from "$lib/design-system/Popover.svelte";
  import { icon, icons, type IconName } from "./icons";
  import LinkField from "./LinkField.svelte";
  import { idOf, nameOf, parts, repeated, sectionOf, toHex } from "./page";
  import type { Task } from "./todo";

  interface Props {
    page: Document;
    /** Selected element of the page, and the same one in the preview. */
    target: HTMLElement | null;
    shown: HTMLElement | null;
    /** Grows with each change, because the page is changed in place. */
    revision: number;
    /** Path of the page, and the pages of the site. */
    from: string;
    files: string[];
    tasks: Task[];
    /** Whether the page has the phone and email of the templates. */
    sampleContact: boolean;
    onselect: (e: Element | null) => void;
    /** Runs a change on the page. Changes with the same key in a row are undone together. */
    onchange: (change: () => void, key?: string) => void;
    onmove: (e: HTMLElement, by: 1 | -1) => void;
    onduplicate: (e: HTMLElement) => void;
    ondelete: (e: HTMLElement) => void;
    onreplace: (e: HTMLElement, html: string) => void;
    onreplaceimage: () => void;
    /** Goes to what a task is about. */
    ontask: (task: Task) => void;
    oncontact: () => void;
    /** Uses this header or footer in every page. */
    onshare: (e: HTMLElement) => void;
  }
  let {
    page, target, shown, revision, from, files, tasks, sampleContact,
    onselect, onchange, onmove, onduplicate, ondelete, onreplace, onreplaceimage, ontask, oncontact, onshare,
  }: Props = $props();

  const path = $derived.by(() => {
    void revision;
    const list: Element[] = [];
    for (let e: Element | null = target; e && !e.matches("body, html"); e = e.parentElement) list.unshift(e);
    return list;
  });
  const style = $derived(shown && getComputedStyle(shown));
  /** The section that has the element, if it is one of the content of the page. */
  const section = $derived.by(() => {
    const e = revision >= 0 && target && sectionOf(target);
    return e && e !== target && e.matches("section") ? (e as HTMLElement) : null;
  });
  const shared = $derived(target?.closest<HTMLElement>("body > header, body > footer") ?? null);
  const more = $derived(target && target !== shared ? repeated(target) : null);
  const allParts = $derived(revision >= 0 ? parts(page) : []);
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

  const looks = [
    { name: "", label: "Normal" },
    { name: "suave", label: "Suave" },
    { name: "color", label: "De color" },
    { name: "oscura", label: "Oscuro" },
  ];
  const lookOf = (e: Element) => looks.find((l) => l.name && e.classList.contains(l.name))?.name ?? "";
  const setLook = (e: HTMLElement, name: string) =>
    onchange(() => {
      e.classList.remove(...looks.flatMap((l) => l.name || []));
      if (name) e.classList.add(name);
      if (!e.className) e.removeAttribute("class");
    });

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

{#snippet order(e: HTMLElement, what: string)}
  <div class="row">
    <ToolButton label="Subir{what}" icon={ArrowUp} disabled={revision < 0 || !e.previousElementSibling} onclick={() => onmove(e, -1)} />
    <ToolButton label="Bajar{what}" icon={ArrowDown} disabled={revision < 0 || !e.nextElementSibling} onclick={() => onmove(e, 1)} />
    <ToolButton label="Duplicar{what || " (Ctrl+D)"}" icon={Copy} onclick={() => onduplicate(e)} />
    <ToolButton label="Eliminar{what || " (Supr)"}" icon={Trash2} onclick={() => ondelete(e)} />
  </div>
{/snippet}
{#snippet background(e: HTMLElement)}
  <div class="looks" role="radiogroup" aria-label="Fondo de la sección">
    {#each looks as { name, label } (name)}
      <button role="radio" aria-checked={revision >= 0 && lookOf(e) === name} onclick={() => setLook(e, name)}>{label}</button>
    {/each}
  </div>
{/snippet}

<aside aria-label="Propiedades">
  {#if target}
    <nav aria-label="Elemento">
      <button onclick={() => onselect(null)}>Página</button><span>›</span>
      {#each path as e, i (i)}
        {#if i}<span>›</span>{/if}
        <button aria-current={e === target ? "true" : undefined} onclick={() => onselect(e)}>{nameOf(e)}</button>
      {/each}
    </nav>
    {@render order(target, "")}
    {#if more}
      <Button onclick={() => onduplicate(more)}><Plus size={14} />Añadir otro: {nameOf(more).toLowerCase()}</Button>
    {/if}
    {#if target.matches("svg.icono")}
      <Popover label="Cambiar el icono" icon={false}>
        {#snippet trigger()}Cambiar el icono{/snippet}
        {#snippet children(close)}
          <div class="icons">
            {#each Object.keys(icons) as IconName[] as name (name)}
              <button
                title={name}
                aria-label={name}
                onclick={() => {
                  close();
                  onreplace(target, icon(name));
                }}>{@html icon(name)}</button
              >
            {/each}
          </div>
        {/snippet}
      </Popover>
    {/if}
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
      {#key link}
        <LinkField
          value={link.getAttribute("href") ?? ""}
          {from}
          {files}
          parts={allParts.map((p) => ({ label: p.label, id: p.element.id }))}
          onchange={(href) => onchange(() => link.setAttribute("href", href), "href")}
          onpart={(i) => onchange(() => link.setAttribute("href", `#${idOf(page, allParts[i])}`))}
        />
      {/key}
    {/if}
    <div class="row">
      <ColorPicker label="Color del texto" icon={Baseline} none="Color del sitio" value={style ? toHex(style.color) : null} onchange={(c) => set("color", c)} />
      <ColorPicker label="Color de fondo" icon={PaintBucket} none="Fondo del sitio" value={style ? toHex(style.backgroundColor) : null} onchange={(c) => set("background", c)} />
      <ToolButton label="Alinear a la izquierda" icon={AlignLeft} pressed={align === "left"} onclick={() => set("text-align", "left")} />
      <ToolButton label="Centrar" icon={AlignCenter} pressed={align === "center"} onclick={() => set("text-align", "center")} />
      <ToolButton label="Alinear a la derecha" icon={AlignRight} pressed={align === "right"} onclick={() => set("text-align", "right")} />
    </div>
    {#if target.matches("section")}
      <h3>Fondo</h3>
      {@render background(target)}
    {/if}
    <details>
      <summary>Más ajustes</summary>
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
    </details>
    {#if section}
      <hr />
      <h3>Sección</h3>
      {@render order(section, " la sección")}
      {@render background(section)}
    {:else if shared && files.length > 1}
      <hr />
      <Button onclick={() => onshare(shared)}>Usar {shared.localName === "header" ? "esta cabecera" : "este pie"} en todas las páginas</Button>
    {/if}
  {:else}
    {#if tasks.length}
      <h2>Para terminar esta página</h2>
      {#if sampleContact}<Button variant="primary" onclick={oncontact}>Poner mis datos de contacto</Button>{/if}
      <ul>
        {#each tasks as task, i (i)}
          <li><button onclick={() => ontask(task)}><Circle size={13} /><span>{task.label}</span></button></li>
        {/each}
      </ul>
      <hr />
    {/if}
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
      <textarea class="about" rows="4" value={description?.content ?? ""} oninput={(e) => setDescription(e.currentTarget.value)}></textarea>
    </label>
    <p>Haz clic en algo de la página para cambiarlo, o doble clic en un texto para escribir.</p>
  {/if}
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 252px;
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
  aside :global(label) {
    display: grid;
    gap: 4px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  /* A long list scrolls instead of making them smaller. */
  aside > :global(*) {
    flex: none;
  }
  h3 {
    font-size: var(--text-sm);
  }
  hr {
    width: 100%;
    margin: 0;
    border: 0;
    border-top: 1px solid var(--border);
  }
  ul {
    margin: 0 -6px;
    padding: 0;
    list-style: none;
  }
  li button {
    display: flex;
    gap: 8px;
    width: 100%;
    padding: 5px 6px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--text);
    font-size: var(--text-sm);
    text-align: left;
  }
  li button:hover {
    background: var(--bg-hover);
  }
  li :global(svg) {
    flex: none;
    margin-top: 3px;
    color: var(--text-muted);
  }
  li span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .looks {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
  }
  .looks button {
    height: 28px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: none;
    color: var(--text);
    font-size: var(--text-xs);
  }
  .looks button:hover {
    background: var(--bg-hover);
  }
  .looks [aria-checked="true"] {
    border-color: var(--focus);
    box-shadow: 0 0 0 1px var(--focus);
  }
  .icons {
    display: grid;
    grid-template-columns: repeat(8, 32px);
  }
  .icons button {
    display: grid;
    place-items: center;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--text);
  }
  .icons button:hover {
    background: var(--bg-hover);
  }
  .icons :global(svg) {
    width: 19px;
    height: 19px;
  }
  details {
    display: grid;
    font-size: var(--text-sm);
  }
  summary {
    color: var(--text-muted);
  }
  details .size {
    margin-top: var(--space-2);
  }
  aside .size {
    grid-template-columns: 1fr 64px;
    align-items: center;
  }
  aside :global(:is(input, textarea, select)) {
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
  aside textarea {
    height: auto;
    padding: 6px 8px;
    resize: vertical;
  }
  p {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
</style>
