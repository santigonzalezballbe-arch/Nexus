<script lang="ts">
  import ArrowLeftRight from "@lucide/svelte/icons/arrow-left-right";
  import Bold from "@lucide/svelte/icons/bold";
  import Minus from "@lucide/svelte/icons/minus";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import PencilLine from "@lucide/svelte/icons/pencil-line";
  import Plus from "@lucide/svelte/icons/plus";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import { fit, isList, relations, sizeOf, type Diagram, type Item, type Kind, type Link, type Route } from "./diagram";
  import { sample } from "./draw";

  interface Props {
    diagram: Diagram;
    selected: string[];
    onchange: (diagram: Diagram, key?: string) => void;
  }
  let { diagram, selected, onchange }: Props = $props();

  const items = $derived(diagram.items.filter((i) => selected.includes(i.id)));
  const links = $derived(diagram.links.filter((l) => selected.includes(l.id)));
  const item = $derived(items[0] as Item | undefined);
  const link = $derived(links[0] as Link | undefined);

  const setItems = (values: Partial<Item> | ((item: Item) => Partial<Item>)) =>
    onchange({ ...diagram, items: diagram.items.map((i) => (selected.includes(i.id) ? fit({ ...i, ...(typeof values === "function" ? values(i) : values) }) : i)) });
  const setLinks = (values: Partial<Link> | ((link: Link) => Partial<Link>), key?: string) =>
    onchange({ ...diagram, links: diagram.links.map((l) => (selected.includes(l.id) ? { ...l, ...(typeof values === "function" ? values(l) : values) } : l)) }, key);

  const fills = ["#ffffff", "#e8e9ec", "#d9e5fd", "#cdeef1", "#d2f0dc", "#fdf0b5", "#fde0cb", "#fbd9d5", "#fbd9e6", "#e5dcfa", "#1b1c1f", "#2a5fd0", "#0f7f8c", "#1f8a54", "#a87900", "#c2571a", "#c0392b", "#b82f6b", "#6d4bc3", "#6b7280"];

  /** Shapes that can become each other without losing anything. */
  const similar: [Kind, string][] = [["rect", "Rectángulo"], ["round", "Rectángulo redondeado"], ["pill", "Inicio o fin"], ["diamond", "Decisión"], ["io", "Datos"], ["document", "Documento"], ["database", "Base de datos"], ["ellipse", "Elipse"], ["hexagon", "Hexágono"], ["cloud", "Nube"], ["note", "Nota"], ["component", "Componente"], ["text", "Solo texto"]];
  const canChange = $derived(items.length > 0 && items.every((i) => similar.some(([kind]) => kind === i.kind)));
  const stereotypes = ["", "«interfaz»", "«abstracta»", "«enumeración»"];
  function setStereotype(value: string) {
    setItems((i) => {
      const [first = "", second = ""] = i.sections ?? [];
      return { stereotype: value || undefined, sections: value === "«enumeración»" ? [first] : [first, second] };
    });
  }

  const same = (a: Pick<Link, "line" | "start" | "end">, b: Pick<Link, "line" | "start" | "end">) => a.line === b.line && a.start === b.start && a.end === b.end;
  const paths: { route: Route; label: string }[] = [
    { route: "elbow", label: "Con esquinas" },
    { route: "straight", label: "Recta" },
    { route: "curve", label: "Curva" },
  ];
  const turn = (l: Link): Partial<Link> => ({ from: l.to, to: l.from, fromText: l.toText, toText: l.fromText });
</script>

<aside aria-label="Propiedades">
  {#if item}
    <h2>{items.length > 1 ? `${items.length} formas` : "Forma"}</h2>
    {#if canChange}
      <select aria-label="Tipo de forma" value={item.kind} onchange={(e) => setItems({ kind: e.currentTarget.value as Kind })}>
        {#each similar as [kind, label] (kind)}<option value={kind}>{label}</option>{/each}
      </select>
    {:else if item.kind === "class" && items.length === 1}
      <label>
        Tipo de clase
        <select value={item.stereotype ?? ""} onchange={(e) => setStereotype(e.currentTarget.value)}>
          {#each stereotypes.includes(item.stereotype ?? "") ? stereotypes : [...stereotypes, item.stereotype!] as s (s)}
            <option value={s}>{s || "Clase normal"}</option>
          {/each}
        </select>
      </label>
      <p>Una línea por atributo o método. «+» es público, «-» privado y «#» protegido.</p>
    {:else if item.kind === "entity" && items.length === 1}
      <p>Una línea por columna. Empieza con «PK» la clave principal, y con «FK» las que apuntan a otra tabla.</p>
    {:else if item.kind === "lifeline"}
      <p>Tira de su punto hasta otro participante para enviar un mensaje. Arrastra un mensaje para subirlo o bajarlo.</p>
    {:else if item.kind === "frame"}
      <p>Lo que está dentro del marco se mueve con él.</p>
    {/if}

    <h3>Color</h3>
    <div class="fills">
      {#each fills as fill (fill)}
        <button style:background={fill} aria-label="Color {fill}" aria-pressed={item.fill === fill} onclick={() => setItems({ fill })}></button>
      {/each}
    </div>
    <div class="row">
      <ColorPicker label="Otro color" icon={PaintBucket} none="Sin color" value={item.fill} onchange={(fill) => setItems({ fill })} />
      {#if !items.some(isList)}
        <ToolButton label="Negrita" icon={Bold} pressed={!!item.bold} onclick={() => setItems({ bold: !item.bold })} />
        <ToolButton label="Letra más pequeña" icon={Minus} disabled={sizeOf(item) <= 10} onclick={() => setItems((i) => ({ size: Math.max(10, sizeOf(i) - 2) }))} />
        <output aria-label="Tamaño de la letra">{sizeOf(item)}</output>
        <ToolButton label="Letra más grande" icon={Plus} disabled={sizeOf(item) >= 48} onclick={() => setItems((i) => ({ size: Math.min(48, sizeOf(i) + 2) }))} />
      {/if}
    </div>
  {/if}

  {#if link}
    <h2>{links.length > 1 ? `${links.length} líneas` : "Línea"}</h2>
    {#if links.length === 1}
      <label>Texto<input value={link.text} oninput={(e) => setLinks({ text: e.currentTarget.value }, `text ${link.id}`)} /></label>
      <div class="ends">
        <label>Al empezar<input value={link.fromText} placeholder="1" oninput={(e) => setLinks({ fromText: e.currentTarget.value }, `from ${link.id}`)} /></label>
        <label>Al terminar<input value={link.toText} placeholder="0..*" oninput={(e) => setLinks({ toText: e.currentTarget.value }, `to ${link.id}`)} /></label>
      </div>
    {/if}
    {#each relations as { group, relations: kinds } (group)}
      <h3>{group}</h3>
      <div class="kinds">
        {#each kinds as { label, ...style } (label)}
          <button aria-pressed={same(link, style)} onclick={() => setLinks(style)}>{@html sample(style)}{label}</button>
        {/each}
      </div>
    {/each}

    {#if link.from.at === undefined}
      <h3>Recorrido</h3>
      <select aria-label="Recorrido" value={link.route} onchange={(e) => setLinks({ route: e.currentTarget.value as Route })}>
        {#each paths as { route, label } (route)}<option value={route}>{label}</option>{/each}
      </select>
    {/if}
    <div class="row">
      <ColorPicker label="Color de la línea" icon={PencilLine} value={link.color} onchange={(color) => color && setLinks({ color })} />
      <Button onclick={() => setLinks(turn)}><ArrowLeftRight size={14} />Dar la vuelta</Button>
    </div>
  {/if}
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    flex: none;
    width: 244px;
    padding: var(--space-3) var(--space-4) var(--space-4) var(--space-3);
    border-left: 1px solid var(--border);
    font-size: var(--text-sm);
    overflow: hidden auto;
  }
  aside > :global(*) {
    flex: none;
  }
  h2 {
    font-size: var(--text-md);
    font-weight: 600;
    letter-spacing: 0;
  }
  h3 {
    margin-top: var(--space-2);
    font-size: var(--text-xs);
    font-weight: 560;
    color: var(--text-muted);
  }
  p {
    font-size: var(--text-xs);
    line-height: 1.5;
    color: var(--text-muted);
  }
  label {
    display: grid;
    gap: 4px;
    min-width: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  input,
  select {
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: var(--text);
  }
  .fills {
    display: grid;
    grid-template-columns: repeat(10, 1fr);
    gap: 4px;
  }
  .fills button {
    aspect-ratio: 1;
    padding: 0;
    border: 1px solid rgb(128 128 128 / 0.45);
    border-radius: 4px;
  }
  .fills [aria-pressed="true"] {
    box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--focus);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  output {
    min-width: 20px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .kinds {
    display: grid;
    gap: 2px;
  }
  .kinds button {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    padding: 0 6px 0 4px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    text-align: left;
    white-space: nowrap;
  }
  .kinds button:hover {
    background: var(--bg-hover);
  }
  .kinds [aria-pressed="true"] {
    background: var(--bg-active, var(--bg-hover));
    font-weight: 560;
  }
  .kinds :global(svg) {
    flex: none;
    border-radius: 4px;
    background: #fff;
  }
  .ends {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
</style>
