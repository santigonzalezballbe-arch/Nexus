<script lang="ts">
  import { tick } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import FilePlus from "@lucide/svelte/icons/file-plus";
  import Highlighter from "@lucide/svelte/icons/highlighter";
  import ImageIcon from "@lucide/svelte/icons/image";
  import Minus from "@lucide/svelte/icons/minus";
  import MousePointer2 from "@lucide/svelte/icons/mouse-pointer-2";
  import Palette from "@lucide/svelte/icons/palette";
  import PanelLeft from "@lucide/svelte/icons/panel-left";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import RotateCw from "@lucide/svelte/icons/rotate-cw";
  import Search from "@lucide/svelte/icons/search";
  import Signature from "@lucide/svelte/icons/signature";
  import Strikethrough from "@lucide/svelte/icons/strikethrough";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Type from "@lucide/svelte/icons/type";
  import Underline from "@lucide/svelte/icons/underline";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import X from "@lucide/svelte/icons/x";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import ContextMenu, { type ContextItem, type ContextMenuState } from "$lib/design-system/ContextMenu.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import Tabs from "$lib/design-system/Tabs.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import { pickImage, toDataUrl } from "$lib/documents/images";
  import { exportFile, openRecent } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { isTyping } from "$lib/shell/shell.svelte";
  import { appFonts } from "$lib/typefaces";
  import { pdfOpenLink } from "./api";
  import { joinFiles, pickFiles } from "./files";
  import { newId, sizeOf, turnOf, type Mark, type Page, type Point, type TextMark, type Turn } from "./model";
  import PageView, { type Match, type Tool } from "./PageView.svelte";
  import { openPdf, type PdfDocument } from "./pdfjs";
  import { find, hasText } from "./search";
  import { pagesOf, type PdfSession } from "./session.svelte";
  import SignatureDialog, { forgetSignature, savedSignature } from "./SignatureDialog.svelte";

  let { session }: { session: PdfSession } = $props();
  const pages = $derived(session.state.pages);
  const marksOf = (page: Page) => session.state.marks[page.id] ?? [];
  const docOf = (page: Page): PdfDocument | undefined => session.sources[page.source]?.doc;

  // ---- View

  let area = $state<HTMLElement>();
  let size = $state({ w: 0, h: 0 });
  let side = $state(true);
  let tab = $state<"pages" | "index">("pages");
  type Zoom = "width" | "page" | number;
  let zoom = $state<Zoom>("width");
  /** A point of the page is bigger than a pixel, like in other readers. */
  const PX = 96 / 72;
  const widest = $derived(Math.max(1, ...pages.map((p) => sizeOf(p).w)));
  const tallest = $derived(Math.max(1, ...pages.map((p) => sizeOf(p).h)));
  const scale = $derived.by(() => {
    if (typeof zoom === "number") return zoom * PX;
    const fit = (size.w - 48) / widest;
    return Math.max(0.1, zoom === "page" ? Math.min(fit, (size.h - 32) / tallest) : Math.min(fit, 1.5 * PX));
  });
  let current = $state(0);
  const page = $derived(pages[Math.min(current, pages.length - 1)] as Page | undefined);

  const element = (i: number) => area?.querySelectorAll<HTMLElement>("[data-page]")[i];
  function goTo(i: number) {
    current = Math.max(0, Math.min(pages.length - 1, i));
    const target = element(current);
    if (area && target) area.scrollTop = target.offsetTop - 16;
  }
  function onscroll() {
    if (!area) return;
    const middle = area.scrollTop + area.clientHeight / 3;
    const all = [...area.querySelectorAll<HTMLElement>("[data-page]")];
    const at = all.findLastIndex((e) => e.offsetTop <= middle);
    if (at >= 0 && at !== current) {
      current = at;
      document.querySelector(`.thumbs [data-thumb="${at}"]`)?.scrollIntoView({ block: "nearest" });
    }
  }
  /** Changes the size, and keeps the same place of the page in view. */
  async function setZoom(next: Zoom, y = size.h / 3) {
    const target = element(current);
    const before = target ? (area!.scrollTop + y - target.offsetTop) / target.offsetHeight : 0;
    zoom = typeof next === "number" ? Math.min(5, Math.max(0.1, next)) : next;
    await tick();
    if (target) area!.scrollTop = target.offsetTop + before * target.offsetHeight - y;
  }
  const zoomBy = (factor: number, y?: number) => setZoom((scale / PX) * factor, y);
  const onwheel = (node: HTMLElement) => {
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 300), e.clientY - node.getBoundingClientRect().y);
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  };

  // ---- Index and links

  interface Entry { title: string; dest: unknown; level: number }
  let index = $state.raw<Entry[]>([]);
  // svelte-ignore state_referenced_locally
  session.sources[0].doc.getOutline().then((outline) => {
    const walk = (items: typeof outline, level: number): Entry[] => (items ?? []).flatMap((i) => [{ title: i.title, dest: i.dest, level }, ...walk(i.items, level + 1)]);
    index = walk(outline, 0);
  }, console.error);
  async function follow({ url, dest }: { url?: string; dest?: unknown }, source = 0) {
    try {
      if (url) return await pdfOpenLink(url);
      const { doc } = session.sources[source];
      const place = typeof dest === "string" ? await doc.getDestination(dest) : (dest as unknown[] | null);
      if (!place) return;
      const at = typeof place[0] === "number" ? place[0] : await doc.getPageIndex(place[0] as Parameters<PdfDocument["getPageIndex"]>[0]);
      const i = pages.findIndex((p) => p.source === source && p.index === at);
      if (i >= 0) goTo(i);
    } catch (e) {
      toastError(e);
    }
  }

  // ---- Search

  let searching = $state(false);
  let words = $state("");
  let results = $state.raw<{ page: string; match: Match }[]>([]);
  let result = $state(-1);
  let scanned = $state(false);
  let field = $state<HTMLInputElement>();
  const matches = $derived(Map.groupBy(results, (r) => r.page));
  function openSearch() {
    searching = true;
    const chosen = getSelection()?.toString().trim();
    if (chosen && chosen.length < 80 && !chosen.includes("\n")) words = chosen;
    tick().then(() => field?.select());
  }
  $effect(() => {
    if (!searching) return;
    const [wanted, list, sources] = [words, pages, session.sources];
    let gone = false;
    const timer = setTimeout(async () => {
      const found: typeof results = [];
      for (const p of list) {
        const doc = sources[p.source]?.doc;
        if (doc) for (const match of await find(doc, p.index, wanted)) found.push({ page: p.id, match });
        if (gone) return;
      }
      scanned = !found.length && !!wanted.trim() && !(await hasText(sources[0].doc));
      if (gone) return;
      results = found;
      result = -1;
      if (!found.length) return;
      const near = found.findIndex((r) => list.findIndex((p) => p.id === r.page) >= current);
      show(Math.max(0, near));
    }, 200);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  });
  async function show(i: number) {
    if (!results.length) return;
    result = (i + results.length) % results.length;
    const at = pages.findIndex((p) => p.id === results[result].page);
    if (at !== current) goTo(at);
    // The page may still have to be drawn.
    for (let n = 0; n < 40; n++) {
      const mark = area?.querySelector(".found.current");
      if (mark) return mark.scrollIntoView({ block: "center", inline: "nearest" });
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  function closeSearch() {
    searching = false;
    results = [];
    result = -1;
  }

  // ---- Marks

  let tool = $state<Tool>("select");
  /** The last color of each tool. */
  let colors = $state<Record<Exclude<Tool, "select" | "image">, string>>({ highlight: "#ffe45c", underline: "#1f8a54", strike: "#c0392b", ink: "#2a5fd0", text: "#1b1c1f" });
  let width = $state(2);
  let letters = $state(14);
  let selected = $state<string | null>(null);
  let editing = $state<string | null>(null);
  /** The image that goes where the user clicks. */
  let placing = $state.raw<{ src: string; width: number; height: number; most: number } | null>(null);
  let signing = $state(false);
  const mark = $derived(selected ? Object.values(session.state.marks).flat().find((m) => m.id === selected) : undefined);

  const setMarks = (id: string, marks: Mark[], key?: string) => session.change({ ...session.state, marks: { ...session.state.marks, [id]: marks } }, key);
  const changeMark = (change: (mark: Mark) => Mark | null) => {
    const entries = Object.entries(session.state.marks).map(([id, list]) => [id, list.flatMap((m) => (m.id === selected ? (change(m) ?? []) : m))] as const);
    session.change({ ...session.state, marks: Object.fromEntries(entries) });
  };
  function pick(next: Tool) {
    tool = tool === next ? "select" : next;
    selected = editing = null;
    if (next !== "image") placing = null;
    if (next === "highlight" || next === "underline" || next === "strike") {
      // Text that was already selected is marked at once.
      if (markSelection(next)) tool = "select";
    } else getSelection()?.removeAllRanges();
  }

  /** Marks the selected text, in one page or more. Returns whether there was any. */
  function markSelection(type: TextMark["type"]): boolean {
    const selection = getSelection();
    if (!selection || selection.isCollapsed || !area?.contains(selection.anchorNode)) return false;
    const rects = Array.from({ length: selection.rangeCount }, (_, i) => [...selection.getRangeAt(i).getClientRects()]).flat().filter((r) => r.width > 0.5 && r.height > 0.5);
    const marks = { ...session.state.marks };
    let some = false;
    for (const node of area.querySelectorAll<HTMLElement>("[data-page]")) {
      const box = node.firstElementChild!.getBoundingClientRect();
      const page = pages.find((p) => p.id === node.dataset.page)!;
      const lines: { x: number; y: number; w: number; h: number }[] = [];
      for (const r of rects) {
        const middle = r.y + r.height / 2;
        if (middle < box.y || middle > box.bottom || r.x < box.x - 1 || r.right > box.right + 1) continue;
        // The box of a whole line of text can be there too, and it adds nothing.
        const next = { x: (r.x - box.x) / scale, y: (r.y - box.y) / scale, w: r.width / scale, h: r.height / scale };
        const line = lines.find((l) => Math.abs(l.y + l.h / 2 - next.y - next.h / 2) < Math.min(l.h, next.h) / 2 && next.x <= l.x + l.w + next.h && next.x + next.w >= l.x - next.h);
        if (!line) {
          lines.push(next);
          continue;
        }
        const [right, bottom] = [Math.max(line.x + line.w, next.x + next.w), Math.max(line.y + line.h, next.y + next.h)];
        line.x = Math.min(line.x, next.x);
        line.y = Math.min(line.y, next.y);
        [line.w, line.h] = [right - line.x, bottom - line.y];
      }
      if (!lines.length) continue;
      marks[page.id] = [...(marks[page.id] ?? []), { id: newId(), type, turn: turnOf(page), rects: lines, color: colors[type] }];
      some = true;
    }
    if (some) session.change({ ...session.state, marks });
    selection.removeAllRanges();
    return some;
  }

  async function addImage() {
    const file = await pickImage();
    if (!file) return;
    try {
      placing = { ...(await toDataUrl(file)), most: 260 };
      tool = "image";
      selected = null;
    } catch (e) {
      toastError(e);
    }
  }
  async function placeSignature(src: string) {
    signing = false;
    const image = new Image();
    image.src = src;
    await image.decode();
    placing = { src, width: image.naturalWidth, height: image.naturalHeight, most: 150 };
    tool = "image";
    selected = null;
  }
  function place(page: Page, [x, y]: Point) {
    if (!placing) return;
    const { w } = sizeOf(page);
    const shown = Math.min(placing.most, placing.width * 0.75, w * 0.8);
    const h = (shown * placing.height) / placing.width;
    const mark: Mark = { id: newId(), type: "image", turn: turnOf(page), x: x - shown / 2, y: y - h / 2, w: shown, h, src: placing.src };
    setMarks(page.id, [...marksOf(page), mark]);
    placing = null;
    tool = "select";
    selected = mark.id;
  }

  // ---- Pages

  const chosen = new SvelteSet<string>();
  /** The pages that the actions are for: the chosen ones, or the one in view. */
  const targets = $derived(chosen.size ? pages.filter((p) => chosen.has(p.id)) : page ? [page] : []);
  let last = 0;
  function choose(e: MouseEvent, i: number) {
    const { id } = pages[i];
    if (e.shiftKey) for (const p of pages.slice(Math.min(last, i), Math.max(last, i) + 1)) chosen.add(p.id);
    else if (e.ctrlKey || e.metaKey) {
      if (!chosen.delete(id)) chosen.add(id);
    } else {
      chosen.clear();
      chosen.add(id);
      goTo(i);
    }
    last = i;
  }
  const setPages = (pages: Page[]) => session.change({ ...session.state, pages });
  const turn = (by: 90 | 270) => setPages(pages.map((p) => (targets.includes(p) ? { ...p, added: ((p.added + by) % 360) as Turn } : p)));
  function deletePages() {
    if (targets.length === pages.length) return toast("Un PDF necesita al menos una página.");
    const gone = targets.length;
    setPages(pages.filter((p) => !targets.includes(p)));
    chosen.clear();
    toast(gone === 1 ? "Página eliminada" : `${gone} páginas eliminadas`, { label: "Deshacer", run: () => session.undo() });
  }
  /** Moves the chosen pages before the page at a place. */
  function movePages(to: number, moving = targets) {
    const before = pages.slice(0, to).filter((p) => !moving.includes(p));
    const after = pages.slice(to).filter((p) => !moving.includes(p));
    const next = [...before, ...moving, ...after];
    if (next.some((p, i) => p !== pages[i])) setPages(next);
  }
  const places = $derived(targets.map((p) => pages.indexOf(p)));
  function duplicatePages() {
    const at = Math.max(...places) + 1;
    const copies = targets.map((p) => ({ ...p, id: newId() }));
    const marks = Object.fromEntries(targets.map((p, i) => [copies[i].id, marksOf(p).map((m) => ({ ...m, id: newId() }))]));
    session.change({ pages: pages.toSpliced(at, 0, ...copies), marks: { ...session.state.marks, ...marks } });
  }
  function addBlank() {
    const at = Math.max(-1, ...places) + 1;
    const { w, h } = page ? sizeOf(page) : { w: 595.28, h: 841.89 };
    setPages(pages.toSpliced(at, 0, { id: newId(), source: -1, index: 0, base: 0, added: 0, x: 0, y: 0, w, h }));
    tick().then(() => goTo(at));
  }
  let busy = $state(false);
  /** Adds the pages of other files after the ones that are chosen. */
  async function addFiles(files: File[]) {
    if (!files.length || session.locked) return;
    busy = true;
    try {
      const bytes = await joinFiles(files);
      const doc = await openPdf(bytes);
      const source = session.sources.length;
      session.sources = [...session.sources, { bytes, doc }];
      const at = Math.max(-1, ...places) + 1;
      const added = await pagesOf(doc, source);
      setPages(pages.toSpliced(at, 0, ...added));
      await tick();
      goTo(at);
      toast(added.length === 1 ? "Página añadida" : `${added.length} páginas añadidas`);
    } catch (e) {
      toastError(e);
    } finally {
      busy = false;
    }
  }
  const pageActions = (): ContextItem[] => [
    { label: "Girar a la derecha", onselect: () => turn(90) },
    { label: "Girar a la izquierda", onselect: () => turn(270) },
    "-",
    { label: "Subir", disabled: places[0] === 0, onselect: () => movePages(places[0] - 1) },
    { label: "Bajar", disabled: places.at(-1) === pages.length - 1, onselect: () => movePages(places.at(-1)! + 2) },
    { label: "Duplicar", onselect: duplicatePages },
    "-",
    { label: targets.length > 1 ? `Guardar estas ${targets.length} páginas en otro PDF…` : "Guardar esta página en otro PDF…", onselect: extract },
    { label: "Guardar como imagen…", disabled: targets.length !== 1 || !docOf(targets[0]), onselect: () => savePicture(targets[0]) },
    "-",
    { label: "Eliminar", keys: "Supr", disabled: targets.length === pages.length, onselect: deletePages },
  ];
  let menu = $state.raw<ContextMenuState | null>(null);
  let dragged = $state<number | null>(null);
  let over = $state<number | null>(null);

  // ---- Files

  const title = $derived(session.item.name.replace(/\.pdf$/i, ""));
  async function saveAs(name: string, content: () => Promise<Uint8Array>) {
    busy = true;
    try {
      const saved = await exportFile(name, await content());
      if (saved) toast(`«${saved.name}» guardado`, { label: "Abrir", run: () => openItem(saved).catch(toastError) });
    } catch (e) {
      toastError(e);
    } finally {
      busy = false;
    }
  }
  const extract = () => saveAs(`${title} (páginas).pdf`, () => session.bytes(new Set(targets.map((p) => p.id))));
  const savePicture = (page: Page) =>
    saveAs(`${title} ${pages.indexOf(page) + 1}.png`, async () => {
      // From the file that would be saved, so that it has the marks.
      const doc = await openPdf(await session.bytes(new Set([page.id])));
      try {
        const source = await doc.getPage(1);
        const viewport = source.getViewport({ scale: Math.min(3, 8000 / Math.max(page.w, page.h)) });
        const canvas = Object.assign(document.createElement("canvas"), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
        await source.render({ canvas, viewport }).promise;
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        if (!blob) throw new Error("No se pudo crear la imagen.");
        return new Uint8Array(await blob.arrayBuffer());
      } finally {
        doc.loadingTask.destroy();
      }
    });

  $effect(() => () => session.close());

  function onkeydown(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "f" && !e.shiftKey) {
      e.preventDefault();
      return openSearch();
    }
    if (editing || isTyping(e.target) || (e.target as HTMLElement).closest?.("dialog, [popover], select")) return;
    const inThumbs = !!(e.target as HTMLElement).closest?.(".thumbs");
    const free = !session.locked;
    const actions: Record<string, (() => void) | false | undefined> = mod
      ? {
          z: () => (e.shiftKey ? session.redo() : session.undo()),
          y: () => session.redo(),
          "+": () => zoomBy(1.2),
          "=": () => zoomBy(1.2),
          "-": () => zoomBy(1 / 1.2),
          "0": () => setZoom("width"),
          a: inThumbs && (() => pages.forEach((p) => chosen.add(p.id))),
        }
      : {
          escape: () => {
            if (tool === "select" && !selected && searching) return closeSearch();
            tool = "select";
            placing = selected = null;
          },
          delete: free && (selected ? () => (changeMark(() => null), (selected = null)) : inThumbs && deletePages),
          backspace: free && !!selected && (() => (changeMark(() => null), (selected = null))),
          home: () => goTo(0),
          end: () => goTo(pages.length - 1),
          pagedown: () => goTo(current + 1),
          pageup: () => goTo(current - 1),
          h: free && (() => pick("highlight")),
          d: free && (() => pick("ink")),
          t: free && (() => pick("text")),
          f: free && (() => (signing = true)),
        };
    const action = actions[key];
    if (!action || e.altKey) return;
    e.preventDefault();
    action();
  }
</script>

<svelte:head>{@html `<style>${appFonts()}</style>`}</svelte:head>
<svelte:window
  {onkeydown}
  onpointerup={() => {
    if (tool === "highlight" || tool === "underline" || tool === "strike") markSelection(tool);
  }}
/>

<EditorFrame {session} home="/pdf">
  {#snippet actions()}
    <Menu
      label="Más"
      variant="secondary"
      items={[
        { label: "Guardar una copia…", onselect: () => saveAs(`${title} (copia).pdf`, () => session.bytes()), disabled: !!session.locked },
        { label: "Guardar páginas en otro PDF…", onselect: extract, disabled: !!session.locked },
        { label: "Guardar la página como imagen…", onselect: () => page && savePicture(page), disabled: !!session.locked || !page || !docOf(page) },
        { label: "Abrir en otro programa", onselect: () => openRecent(session.item.id).catch(toastError) },
      ]}
    >
      {#snippet trigger()}<Ellipsis size={15} />Más{/snippet}
    </Menu>
    <Button variant="primary" disabled={session.status === "saved" || session.status === "saving"} title="Guardar (Ctrl+S)" onclick={() => session.save()}>Guardar</Button>
  {/snippet}

  <div class="toolbar" role="toolbar" aria-label="Herramientas">
    <ToolButton label="Páginas e índice" icon={PanelLeft} pressed={side} onclick={() => (side = !side)} />
    <ToolButton label="Buscar (Ctrl+F)" icon={Search} pressed={searching} onclick={() => (searching ? closeSearch() : openSearch())} />
    {#if !session.locked}
      <i></i>
      <ToolButton label="Deshacer (Ctrl+Z)" icon={Undo2} disabled={!session.past.length} onclick={() => session.undo()} />
      <ToolButton label="Rehacer (Ctrl+Y)" icon={Redo2} disabled={!session.future.length} onclick={() => session.redo()} />
      <i></i>
      <ToolButton label="Seleccionar (Esc)" icon={MousePointer2} pressed={tool === "select"} onclick={() => pick("select")} />
      <ToolButton label="Resaltar texto (H)" icon={Highlighter} pressed={tool === "highlight"} onclick={() => pick("highlight")} />
      <ToolButton label="Subrayar texto" icon={Underline} pressed={tool === "underline"} onclick={() => pick("underline")} />
      <ToolButton label="Tachar texto" icon={Strikethrough} pressed={tool === "strike"} onclick={() => pick("strike")} />
      <ToolButton label="Escribir (T)" icon={Type} pressed={tool === "text"} onclick={() => pick("text")} />
      <ToolButton label="Dibujar (D)" icon={Pencil} pressed={tool === "ink"} onclick={() => pick("ink")} />
      {#if savedSignature()}
        <Menu
          label="Firmar"
          items={[
            { label: "Poner mi firma", onselect: () => placeSignature(savedSignature()!).catch(toastError) },
            { label: "Hacer otra firma", onselect: () => (signing = true) },
            { label: "Olvidar mi firma", onselect: () => (forgetSignature(), toast("Firma olvidada")) },
          ]}
        >
          {#snippet trigger()}<Signature size={16} />{/snippet}
        </Menu>
      {:else}
        <ToolButton label="Firmar (F)" icon={Signature} onclick={() => (signing = true)} />
      {/if}
      <ToolButton label="Poner una imagen" icon={ImageIcon} onclick={addImage} />
      {#if mark && mark.type !== "image"}
        <i></i>
        <ColorPicker label="Color" icon={Palette} value={mark.color} onchange={(color) => color && changeMark((m) => ({ ...m, color }) as Mark)} />
        {#if mark.type === "text"}
          <select aria-label="Tamaño de la letra" value={mark.size} onchange={(e) => changeMark((m) => ({ ...m, size: Number(e.currentTarget.value) }) as Mark)}>
            {#each [...new Set([8, 10, 12, 14, 16, 18, 24, 32, 48, mark.size])].sort((a, b) => a - b) as s (s)}<option value={s}>{s}</option>{/each}
          </select>
        {/if}
      {:else if tool !== "select" && tool !== "image"}
        {const active = $derived(tool)}
        <i></i>
        <ColorPicker label="Color" icon={Palette} value={colors[active]} onchange={(c) => c && (colors[active] = c)} />
        {#if tool === "ink"}
          <select aria-label="Grosor" bind:value={width}>
            <option value={1}>Fino</option><option value={2}>Normal</option><option value={4}>Grueso</option><option value={10}>Rotulador</option>
          </select>
        {:else if tool === "text"}
          <select aria-label="Tamaño de la letra" bind:value={letters}>{#each [8, 10, 12, 14, 16, 18, 24, 32, 48] as s (s)}<option value={s}>{s}</option>{/each}</select>
        {/if}
      {/if}
      {#if mark}<ToolButton label="Eliminar (Supr)" icon={Trash2} onclick={() => (changeMark(() => null), (selected = null))} />{/if}
    {/if}
    <span class="view">
      <input
        aria-label="Página"
        value={current + 1}
        onchange={(e) => {
          goTo((parseInt(e.currentTarget.value) || 1) - 1);
          e.currentTarget.value = String(current + 1);
        }}
      />
      de {pages.length}
      <i></i>
      <ToolButton label="Alejar (Ctrl+-)" icon={Minus} onclick={() => zoomBy(1 / 1.2)} />
      <select
        aria-label="Tamaño de la página"
        value={typeof zoom === "number" ? "number" : zoom}
        onchange={(e) => {
          const { value } = e.currentTarget;
          setZoom(value === "width" || value === "page" ? value : Number(value));
        }}
      >
        {#if typeof zoom === "number"}<option value="number">{Math.round(zoom * 100)} %</option>{/if}
        <option value="width">Ancho</option><option value="page">Página entera</option>
        {#each [0.5, 0.75, 1, 1.5, 2, 3] as z (z)}<option value={z}>{z * 100} %</option>{/each}
      </select>
      <ToolButton label="Acercar (Ctrl++)" icon={Plus} onclick={() => zoomBy(1.2)} />
    </span>
  </div>

  {#if session.locked}<p class="notice">{session.locked}</p>{/if}
  {#if tool !== "select"}
    <p class="notice" role="status">
      {#if tool === "highlight" || tool === "underline" || tool === "strike"}Arrastra por encima del texto que quieras marcar.
      {:else if tool === "text"}Haz clic donde quieras escribir.
      {:else if tool === "ink"}Dibuja sobre la página.
      {:else}Haz clic donde quieras ponerla. Después puedes moverla y cambiar su tamaño.{/if}
      <button onclick={() => pick("select")}>Terminar</button>
    </p>
  {/if}

  <div class="workspace">
    {#if side}
      <aside>
        {#if index.length}
          <Tabs label="Panel" tabs={[{ value: "pages", label: "Páginas" }, { value: "index", label: "Índice" }] as { value: typeof tab; label: string }[]} bind:value={tab} panel="pdf-side" />
        {/if}
        <div id="pdf-side" class="side">
          {#if tab === "index" && index.length}
            <ul class="index">
              {#each index as entry, i (i)}
                <li><button style:padding-left="{8 + entry.level * 12}px" onclick={() => follow({ dest: entry.dest })}>{entry.title}</button></li>
              {/each}
            </ul>
          {:else}
            {#if !session.locked}
              <div class="tools">
                <Menu
                  label="Añadir páginas"
                  items={[
                    { label: "De otro PDF o de fotos…", onselect: () => pickFiles("application/pdf,image/*").then(addFiles) },
                    { label: "Página en blanco", onselect: addBlank },
                  ]}
                >
                  {#snippet trigger()}<FilePlus size={16} />{/snippet}
                </Menu>
                <ToolButton label="Girar a la derecha" icon={RotateCw} onclick={() => turn(90)} />
                <ToolButton label="Eliminar páginas" icon={Trash2} disabled={targets.length === pages.length} onclick={deletePages} />
                {#if chosen.size > 1}<span>{chosen.size} elegidas</span>{/if}
              </div>
            {/if}
            <ol class="thumbs">
              {#each pages as p, i (p.id)}
                <li
                  data-thumb={i}
                  class={{ over: over === i && dragged !== i, below: dragged !== null && dragged < i }}
                  draggable={!session.locked}
                  oncontextmenu={(e) => {
                    e.preventDefault();
                    if (session.locked) return;
                    if (!chosen.has(p.id)) {
                      chosen.clear();
                      chosen.add(p.id);
                    }
                    menu = { x: e.clientX, y: e.clientY, items: pageActions() };
                  }}
                  ondragstart={(e) => {
                    if (!chosen.has(p.id)) {
                      chosen.clear();
                      chosen.add(p.id);
                    }
                    dragged = i;
                    e.dataTransfer?.setData("text/plain", "");
                  }}
                  ondragover={(e) => {
                    if (dragged === null) return;
                    e.preventDefault();
                    over = i;
                  }}
                  ondrop={(e) => {
                    e.preventDefault();
                    if (dragged !== null && !chosen.has(p.id)) movePages(dragged < i ? i + 1 : i);
                  }}
                  ondragend={() => (dragged = over = null)}
                >
                  <button aria-label="Página {i + 1}" aria-current={i === current ? "page" : undefined} aria-pressed={chosen.has(p.id)} onclick={(e) => choose(e, i)}>
                    <PageView page={p} doc={docOf(p)} marks={marksOf(p)} scale={112 / Math.max(sizeOf(p).w, sizeOf(p).h * 0.75)} />
                  </button>
                  {i + 1}
                </li>
              {/each}
            </ol>
          {/if}
        </div>
      </aside>
    {/if}

    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="area"
      role="document"
      tabindex="0"
      bind:this={area}
      bind:clientWidth={null, (w) => (size.w = w ?? 0)}
      bind:clientHeight={null, (h) => (size.h = h ?? 0)}
      {onscroll}
      {@attach onwheel}
      ondragover={(e) => e.dataTransfer?.types.includes("Files") && e.preventDefault()}
      ondrop={(e) => {
        e.preventDefault();
        addFiles([...(e.dataTransfer?.files ?? [])].filter((f) => f.type === "application/pdf" || f.type.startsWith("image/")));
      }}
    >
      {#if size.w}
        {#each pages as p (p.id)}
          {const list = $derived(marksOf(p))}
          <div data-page={p.id}>
            <PageView
              page={p}
              doc={docOf(p)}
              {scale}
              marks={list}
              {tool}
              color={tool === "select" || tool === "image" ? undefined : colors[tool]}
              {width}
              size={letters}
              {selected}
              {editing}
              matches={matches.get(p.id)?.map((r) => r.match)}
              current={results[result]?.match}
              onchange={session.locked ? undefined : (marks, key) => setMarks(p.id, marks, key)}
              onplace={(at) => place(p, at)}
              onlink={(link) => follow(link, p.source)}
              onselect={(id) => (selected = id)}
              onedit={(id) => {
                editing = id;
                if (!id && tool === "text") tool = "select";
              }}
            />
          </div>
        {/each}
      {/if}
    </div>

    {#if searching}
      <div class="search" role="search">
        <input
          bind:this={field}
          bind:value={words}
          aria-label="Buscar en el PDF"
          placeholder="Buscar"
          onkeydown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              show(result + (e.shiftKey ? -1 : 1));
            } else if (e.key === "Escape") {
              e.stopPropagation();
              closeSearch();
              area?.focus();
            }
          }}
        />
        <span role="status">{results.length ? `${result + 1} de ${results.length}` : scanned ? "Es un documento escaneado, sin texto" : words.trim() ? "Nada" : ""}</span>
        <ToolButton label="Anterior (Mayús+Intro)" icon={ChevronUp} disabled={!results.length} onclick={() => show(result - 1)} />
        <ToolButton label="Siguiente (Intro)" icon={ChevronDown} disabled={!results.length} onclick={() => show(result + 1)} />
        <ToolButton label="Cerrar (Esc)" icon={X} onclick={closeSearch} />
      </div>
    {/if}
    {#if busy}<p class="busy" role="status">Preparando el PDF…</p>{/if}
  </div>
</EditorFrame>

<ContextMenu bind:menu />
{#if signing}<SignatureDialog onsign={(src) => placeSignature(src).catch(toastError)} onclose={() => (signing = false)} />{/if}
{#if session.leaving}
  <Dialog title="¿Guardar los cambios?" onclose={() => (session.leaving = null)}>
    <p class="ask">Has cambiado «{session.item.name}». Si no lo guardas, el archivo se queda como estaba.</p>
    <footer>
      <Button onclick={() => (session.leaving = null)}>Seguir aquí</Button>
      <Button
        onclick={() => {
          const go = session.leaving;
          session.leaving = null;
          session.discard();
          go?.();
        }}>No guardar</Button
      >
      <Button
        variant="primary"
        onclick={async () => {
          const go = session.leaving;
          session.leaving = null;
          if (await session.save()) go?.();
        }}>Guardar</Button
      >
    </footer>
  </Dialog>
{/if}
{#if session.warning}
  <Dialog title="Este PDF tiene una firma digital" onclose={() => (session.warning = false)}>
    <p class="ask">Si guardas los cambios, esa firma dejará de ser válida. Con una copia, el original se queda igual.</p>
    <footer>
      <Button
        onclick={() => {
          session.warning = false;
          session.signed = false;
          session.save();
        }}>Guardar de todas formas</Button
      >
      <Button
        variant="primary"
        onclick={() => {
          session.warning = false;
          saveAs(`${title} (copia).pdf`, () => session.bytes());
        }}>Guardar una copia</Button
      >
    </footer>
  </Dialog>
{/if}

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    min-height: 43px;
    padding: 5px var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  i {
    width: 1px;
    height: 18px;
    margin: 0 5px;
    background: var(--border);
  }
  select,
  .view input {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: inherit;
  }
  .view {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    font-size: var(--text-sm);
    white-space: nowrap;
  }
  .view input {
    width: 40px;
    text-align: center;
  }
  .notice {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: 6px var(--space-4);
    border-bottom: 1px solid var(--border);
    background: var(--bg-sidebar);
    font-size: var(--text-sm);
  }
  .notice button {
    padding: 0;
    border: 0;
    background: none;
    font-size: inherit;
    text-decoration: underline;
  }
  .workspace {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }
  aside {
    display: flex;
    flex-direction: column;
    flex: none;
    width: 172px;
    padding-top: var(--space-2);
    border-right: 1px solid var(--border);
  }
  aside > :global([role="tablist"]) {
    margin: 0 var(--space-2) var(--space-2);
  }
  .side {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 var(--space-3) var(--space-2);
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .thumbs,
  .index {
    flex: 1;
    margin: 0;
    padding: 6px 0 var(--space-4);
    list-style: none;
    overflow-y: auto;
  }
  .thumbs li {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: 5px 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .thumbs button {
    padding: 3px;
    border: 2px solid transparent;
    border-radius: 4px;
    background: none;
  }
  .thumbs [aria-pressed="true"] {
    background: var(--bg-active);
  }
  .thumbs [aria-current] {
    border-color: var(--app-pdf);
  }
  .thumbs button :global(.page) {
    pointer-events: none;
  }
  .over::before {
    content: "";
    position: absolute;
    top: -1px;
    left: 20px;
    right: 20px;
    height: 2px;
    background: var(--app-pdf);
  }
  .over.below::before {
    top: auto;
    bottom: -1px;
  }
  .index button {
    width: 100%;
    padding: 5px 14px 5px 8px;
    border: 0;
    background: none;
    font-size: var(--text-sm);
    line-height: 1.35;
    text-align: left;
  }
  .index button:hover {
    background: var(--bg-hover);
  }
  .area {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
    padding: 16px 24px;
    background: var(--bg-sidebar);
    overflow: auto;
    outline: none;
  }
  .area > div {
    /* Wider than the view, it can be scrolled to both sides. */
    margin: 0 auto;
  }
  .search {
    position: absolute;
    top: 10px;
    right: 22px;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 5px;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    box-shadow: var(--shadow-overlay);
  }
  .search input {
    width: 170px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    background: none;
    font-size: var(--text-sm);
    outline: none;
  }
  .search span {
    margin: 0 6px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .busy {
    position: absolute;
    bottom: 20px;
    left: 50%;
    translate: -50% 0;
    padding: 8px 14px;
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    box-shadow: var(--shadow-overlay);
    font-size: var(--text-sm);
  }
  .ask {
    margin: var(--space-3) 0 var(--space-6);
    line-height: 1.5;
  }
  footer {
    display: flex;
    justify-content: end;
    gap: var(--space-2);
  }
</style>
