<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Bold from "@lucide/svelte/icons/bold";
  import CodeXml from "@lucide/svelte/icons/code-xml";
  import Eye from "@lucide/svelte/icons/eye";
  import FileCode from "@lucide/svelte/icons/file-code";
  import FileText from "@lucide/svelte/icons/file-text";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Globe from "@lucide/svelte/icons/globe";
  import ImageIcon from "@lucide/svelte/icons/image";
  import Italic from "@lucide/svelte/icons/italic";
  import LayoutTemplate from "@lucide/svelte/icons/layout-template";
  import Link from "@lucide/svelte/icons/link";
  import Monitor from "@lucide/svelte/icons/monitor";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Smartphone from "@lucide/svelte/icons/smartphone";
  import Tablet from "@lucide/svelte/icons/tablet";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import { Assistant } from "$lib/ai/assistant.svelte";
  import AssistantPanel from "$lib/ai/AssistantPanel.svelte";
  import { isCircleKey } from "$lib/ai/circle";
  import CircleButton from "$lib/ai/CircleButton.svelte";
  import CircleOverlay from "$lib/ai/CircleOverlay.svelte";
  import Button from "$lib/design-system/Button.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import { pickImage } from "$lib/documents/images";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { displayName, openRecent, revealRecent } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { shellKeys } from "$lib/shell/shell.svelte";
  import NameDialog from "$lib/shell/NameDialog.svelte";
  import * as api from "./api";
  import { pick } from "./circle";
  import CodeEditor from "./CodeEditor.svelte";
  import Inspector from "./Inspector.svelte";
  import { blocks, cleanHtml, elementsOf, ID, newPage, parse, preview, sectionOf, serialize, textBlock, usesInternet } from "./page";

  let { session }: { session: DocumentSession } = $props();
  const { id } = untrack(() => session.item);
  const isPage = !untrack(() => session.item.name).toLowerCase().endsWith(".css");

  let source = $state.raw(untrack(() => session.content));
  let past = $state.raw<string[]>([]);
  let future = $state.raw<string[]>([]);
  /** The page as a document. Visual edits change it in place, and then its source. */
  let page = $state.raw(parse(untrack(() => source)));
  let revision = $state(0);
  let site = $state.raw<api.Site>();
  let code = $state(!isPage);
  let target = $state.raw<HTMLElement | null>(null);
  let shown = $state.raw<HTMLElement | null>(null);
  /** Element of the preview whose text is being typed. */
  let writing = $state.raw<HTMLElement | null>(null);
  let adding = $state(false);

  untrack(() => (session.serialize = () => source));
  const online = $derived(revision >= 0 && usesInternet(page));

  onMount(() => {
    api.siteInfo(id).then((s) => (site = s), toastError);
  });

  // ---- Changes

  let group = { key: "", at: 0 };
  /** Changes with the same key in a row, such as typing, are undone together. */
  function setSource(next: string, key = "") {
    if (next === source) return;
    const now = Date.now();
    if (!key || key !== group.key || now - group.at > 1500) past = [...past.slice(-99), source];
    group = { key, at: now };
    future = [];
    source = next;
    session.changed();
  }
  /** Changes the page with a function, and shows it. */
  function change(edit: () => void, key?: string) {
    finishWriting();
    edit();
    setSource(serialize(page), key);
    render();
  }
  function travel(back: boolean) {
    finishWriting();
    const [from, to] = back ? [past, future] : [future, past];
    const next = from.at(-1);
    if (next === undefined) return;
    if (back) [past, future] = [from.slice(0, -1), [...to, source]];
    else [future, past] = [from.slice(0, -1), [...to, source]];
    group = { key: "", at: 0 };
    source = next;
    session.changed();
    reload();
  }
  /** Reads the page again after its source changed on its own. */
  function reload() {
    const at = target ? elementsOf(page).indexOf(target) : -1;
    page = parse(source);
    const same = elementsOf(page)[at];
    target = same?.localName === target?.localName ? (same ?? null) : null;
    if (!code) render();
  }
  function showCode(on: boolean) {
    finishWriting();
    code = on;
    head = "";
    if (!on) reload();
  }

  // ---- Preview

  let frame = $state<HTMLIFrameElement>();
  let area = $state({ width: 0, height: 0 });
  const devices = [
    { name: "desktop", label: "Ordenador", icon: Monitor, width: 1200 },
    { name: "tablet", label: "Tableta", icon: Tablet, width: 768 },
    { name: "phone", label: "Móvil", icon: Smartphone, width: 390 },
  ];
  let device = $state.raw(devices[0]);
  const scale = $derived(Math.min(1, (area.width - (device.width < 1200 ? 32 : 0)) / device.width));
  // On a wide window, the page uses all of it.
  const width = $derived(device.width === 1200 ? Math.max(1200, area.width) : device.width);

  /** What the preview loaded besides the content. When it changes, the preview loads again. */
  let head = "";
  function render() {
    revision++;
    if (!frame || !site) return;
    const copy = preview(page, api.baseUrl(id, site));
    const selected = target && copy.querySelector(`[${ID}="${elementsOf(page).indexOf(target)}"]`);
    selected?.setAttribute("data-nexus-selected", "");
    const nextHead = [copy.documentElement.cloneNode(false), ...copy.querySelectorAll("head link, head style")]
      .map((e) => (e as Element).outerHTML)
      .join();
    const live = frame.contentDocument;
    if (nextHead === head && live?.body) {
      const { scrollX, scrollY } = frame.contentWindow!;
      live.body.replaceWith(live.importNode(copy.body, true));
      frame.contentWindow!.scrollTo(scrollX, scrollY);
      findShown();
    } else {
      head = nextHead;
      frame.srcdoc = `<!DOCTYPE html>${copy.documentElement.outerHTML}`;
    }
  }
  function findShown() {
    shown = frame?.contentDocument?.querySelector<HTMLElement>("[data-nexus-selected]") ?? null;
  }
  $effect(() => {
    if (frame && site && !code) untrack(render);
  });

  function onload() {
    const live = frame?.contentDocument;
    if (!live) return;
    findShown();
    if (assistant) assistant.moved++;
    live.addEventListener("click", onclick, true);
    live.addEventListener("dblclick", ondblclick, true);
    live.addEventListener("submit", (e) => e.preventDefault(), true);
    live.addEventListener("dragstart", (e) => e.preventDefault(), true);
    live.addEventListener("keydown", onkeydown);
    live.addEventListener("keydown", shellKeys);
    live.addEventListener("keydown", (e) => {
      if (!isCircleKey(e)) return;
      e.preventDefault();
      toggleCircle();
    });
    live.addEventListener("input", saveWriting);
    // Only the text: styles from other programs would break the look of the site.
    live.addEventListener("paste", (e) => {
      e.preventDefault();
      live.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? "");
    });
  }

  /** The element of the page that an element of the preview stands for. */
  function original(e: Element | null | undefined): HTMLElement | null {
    const at = e?.closest(`[${ID}]`)?.getAttribute(ID);
    return at ? (elementsOf(page)[Number(at)] ?? null) : null;
  }
  function select(e: Element | null) {
    finishWriting();
    target = e?.matches("html, body, head, head *") ? null : (e as HTMLElement | null);
    // Only the mark changes. Drawing the page again between two clicks would lose the double click.
    const live = frame?.contentDocument;
    live?.querySelector("[data-nexus-selected]")?.removeAttribute("data-nexus-selected");
    if (target) live?.querySelector(`[${ID}="${elementsOf(page).indexOf(target)}"]`)?.setAttribute("data-nexus-selected", "");
    findShown();
    revision++;
  }
  // The preview is another window, so its elements are not instances of the classes of this one.
  function onclick(e: MouseEvent) {
    e.preventDefault();
    const element = e.target as Element;
    if (writing?.contains(element)) return;
    select(original(element));
  }
  function ondblclick(e: MouseEvent) {
    const block = textBlock(e.target as Element);
    if (block && block !== writing) write(original(block));
  }

  // ---- Text

  function write(e: HTMLElement | null) {
    if (!e) return;
    select(e);
    if (!shown) return;
    writing = shown;
    writing.contentEditable = "true";
    writing.focus();
    frame?.contentDocument?.getSelection()?.selectAllChildren(writing);
  }
  function saveWriting() {
    if (!writing || !target) return;
    target.innerHTML = cleanHtml(writing);
    setSource(serialize(page), "writing");
  }
  function finishWriting() {
    if (!writing) return;
    saveWriting();
    writing = null;
    render();
  }
  function format(command: "bold" | "italic") {
    frame?.contentDocument?.execCommand(command);
    saveWriting();
  }
  /** Turns the selected text into a link, and leaves it selected to type its address. */
  function addLink() {
    const mark = "#nexus-new-link";
    frame?.contentDocument?.execCommand("createLink", false, mark);
    finishWriting();
    const link = page.querySelector(`a[href="${mark}"]`);
    if (!link) return toastError("Selecciona antes el texto del enlace.");
    link.setAttribute("href", "");
    setSource(serialize(page), "writing");
    select(link);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(".href")?.focus());
  }

  // ---- Elements

  /** Scrolls the page to what is selected. scrollIntoView would move the editor around it too. */
  function reveal() {
    const view = frame?.contentWindow;
    if (!shown || !view) return;
    const { top, height } = shown.getBoundingClientRect();
    if (top < 0 || top + height > view.innerHeight) view.scrollBy(0, top - Math.max(0, (view.innerHeight - height) / 2));
  }
  function insert(html: string) {
    let added: HTMLElement | null = null;
    change(() => {
      const holder = page.createElement("div");
      holder.innerHTML = html;
      added = holder.firstElementChild as HTMLElement;
      if (target) sectionOf(target).after("\n", added);
      else (page.querySelector("main") ?? page.body).append(added, "\n");
      target = added;
    });
    reveal();
  }
  async function insertImage(replace: boolean) {
    const file = await pickImage();
    if (!file) return;
    const src = await api.addImage(id, file);
    const element = target;
    if (replace && element) return change(() => element.setAttribute("src", src));
    const alt = file.name.replace(/\.[^.]*$/, "").replaceAll(/["<&]/g, "");
    insert(`<section>\n<img src="${src}" alt="${alt}">\n</section>`);
  }
  function move(by: 1 | -1) {
    const other = by < 0 ? target?.previousElementSibling : target?.nextElementSibling;
    if (!target || !other) return;
    const element = target;
    change(() => (by < 0 ? other.before(element, "\n") : other.after("\n", element)));
    reveal();
  }
  function duplicate() {
    const element = target;
    if (!element) return;
    change(() => {
      const copy = element.cloneNode(true) as HTMLElement;
      // An id must be unique in the page.
      for (const e of [copy, ...copy.querySelectorAll("[id]")]) e.removeAttribute("id");
      element.after("\n", copy);
      target = copy;
    });
  }
  function remove() {
    const element = target;
    if (!element) return;
    change(() => {
      element.remove();
      target = null;
    });
  }

  // ---- Circle and edit

  let assistant = $state.raw<Assistant | null>(null);
  async function toggleCircle() {
    if (assistant) {
      assistant.reset();
      assistant = null;
      return;
    }
    if (code) return;
    select(null);
    const styles = await api.siteStyles(id).catch(() => "");
    assistant = new Assistant((path) =>
      pick(path, {
        page,
        frame: frame!,
        styles,
        onshow: render,
        onaccept(first) {
          target = first;
          setSource(serialize(page));
          render();
        },
        onedit(e) {
          toggleCircle();
          const block = textBlock(e);
          if (block) write(block);
          else select(e);
        },
      }),
    );
  }

  function onkeydown(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "s") {
      e.preventDefault();
      return void session.save();
    }
    if (assistant) return;
    if (mod && key === "e" && isPage) {
      e.preventDefault();
      return showCode(!code);
    }
    if (writing) {
      if (key === "escape" || (key === "enter" && !e.shiftKey)) {
        e.preventDefault();
        finishWriting();
      } else if (mod && (key === "b" || key === "i")) {
        e.preventDefault();
        format(key === "b" ? "bold" : "italic");
      }
      return;
    }
    const at = e.target as Element;
    // The code editor has its own undo, and fields use these keys.
    if (code || at.closest?.("input, textarea, select, dialog, [popover]")) return;
    const action = mod
      ? { z: () => travel(!e.shiftKey), y: () => travel(false), d: duplicate }[key]
      : e.altKey
        ? { arrowup: () => move(-1), arrowdown: () => move(1) }[key]
        : { delete: remove, backspace: remove, escape: () => select(target?.parentElement ?? null) }[key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  // ---- Files

  const current = $derived(site && site.folder + session.item.name);
  const open = (path: string) => api.openFile(id, path).then(openItem).catch(toastError);
  /** Other programs read the file, so it must be up to date. */
  async function openInBrowser() {
    finishWriting();
    if (await session.save()) await openRecent(id).catch(toastError);
  }
</script>

<svelte:window {onkeydown} />

<EditorFrame {session} home="/sites" title={current && current !== "index.html" ? `${displayName({ ...session.item, name: "index.html" })} / ${session.item.name}` : displayName(session.item)}>
  {#snippet actions()}
    {#if !code}<CircleButton active={!!assistant} onclick={toggleCircle} />{/if}
    <Button onclick={() => revealRecent(id).catch(toastError)} title="Mostrar la carpeta del sitio, para subirla a tu alojamiento web">
      <FolderOpen size={15} />Carpeta
    </Button>
    {#if isPage}<Button onclick={openInBrowser}><Globe size={15} />Abrir en el navegador</Button>{/if}
  {/snippet}

  <div class="toolbar" role="toolbar" aria-label="Herramientas" inert={!!assistant}>
    <ToolButton label="Deshacer" icon={Undo2} disabled={!past.length} onclick={() => travel(true)} />
    <ToolButton label="Rehacer" icon={Redo2} disabled={!future.length} onclick={() => travel(false)} />
    {#if isPage}
      <i></i>
      <ToolButton label="Diseño" icon={Eye} pressed={!code} onclick={() => showCode(false)} />
      <ToolButton label="Código" icon={CodeXml} pressed={code} onclick={() => showCode(true)} />
    {/if}
    {#if !code}
      <i></i>
      <Menu label="Añadir sección" items={blocks.map(({ label, html }) => ({ label, onselect: () => insert(html) }))}>
        {#snippet trigger()}<LayoutTemplate size={16} />Añadir{/snippet}
      </Menu>
      <ToolButton label="Imagen" icon={ImageIcon} onclick={() => insertImage(false).catch(toastError)} />
      {#if writing}
        <i></i>
        <ToolButton label="Negrita (Ctrl+B)" icon={Bold} onclick={() => format("bold")} />
        <ToolButton label="Cursiva (Ctrl+I)" icon={Italic} onclick={() => format("italic")} />
        <ToolButton label="Enlace" icon={Link} onclick={addLink} />
      {/if}
      <span></span>
      {#each devices as d (d.name)}
        <ToolButton label={d.label} icon={d.icon} pressed={device === d} onclick={() => (device = d)} />
      {/each}
    {/if}
  </div>

  <div class="workspace">
    <nav aria-label="Archivos del sitio">
      {#each site?.files ?? [] as file (file)}
        <button aria-current={file === current ? "page" : undefined} title={file} onclick={() => open(file)}>
          {#if file.toLowerCase().endsWith(".css")}<FileCode size={15} />{:else}<FileText size={15} />{/if}
          <span>{file === "index.html" ? "Inicio" : file}</span>
        </button>
      {/each}
      {#if isPage}<button onclick={() => (adding = true)}><Plus size={15} /><span>Nueva página</span></button>{/if}
    </nav>
    {#if code}
      <CodeEditor language={isPage ? "html" : "css"} value={source} onchange={(text) => setSource(text, "code")} />
    {:else}
      <div class="area" bind:clientWidth={area.width} bind:clientHeight={area.height}>
        <iframe
          title="Vista de la página"
          bind:this={frame}
          {onload}
          style:width="{width}px"
          style:height="{(area.height - (online ? 30 : 0)) / scale}px"
          style:transform="scale({scale})"
          style:margin-left="{Math.max(0, (area.width - width * scale) / 2)}px"
        ></iframe>
        {#if online}<p>Esta página usa archivos de Internet que aquí no se cargan. En el navegador sí.</p>{/if}
        {#if assistant}
          <CircleOverlay {assistant} onwheel={(e) => frame?.contentWindow?.scrollBy(e.deltaX / scale, e.deltaY / scale)} />
        {/if}
      </div>
      {#if assistant}<AssistantPanel {assistant} onclose={toggleCircle} />
      {:else}<Inspector
        {page}
        {target}
        {shown}
        {revision}
        onselect={select}
        onchange={change}
        onmove={move}
        onduplicate={duplicate}
        ondelete={remove}
        onreplaceimage={() => insertImage(true).catch(toastError)}
      />{/if}
    {/if}
  </div>
</EditorFrame>

{#if adding}
  <NameDialog
    title="Nueva página"
    hint="Empieza con la cabecera y el pie de esta."
    onsubmit={async (name) => {
      const added = await api.addPage(id, name, newPage(page, name.trim()));
      adding = false;
      await openItem(added);
    }}
    onclose={() => (adding = false)}
  />
{/if}

<style>
  .toolbar[inert] {
    opacity: 0.45;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    min-height: 43px;
    padding: 5px var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  .toolbar span {
    flex: 1;
  }
  i {
    width: 1px;
    height: 18px;
    margin: 0 5px;
    background: var(--border);
  }
  .workspace {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 156px;
    padding: var(--space-3) var(--space-2);
    border-right: 1px solid var(--border);
    overflow-y: auto;
  }
  nav button {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  nav button:hover {
    background: var(--bg-hover);
  }
  nav [aria-current] {
    background: var(--bg-active);
    color: var(--text);
  }
  nav span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .area {
    position: relative;
    flex: 1;
    min-width: 0;
    background: var(--bg-sidebar);
    overflow: hidden;
  }
  iframe {
    display: block;
    border: 0;
    background: #fff;
    transform-origin: 0 0;
  }
  p {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 30px;
    padding: 0 var(--space-3);
    border-top: 1px solid var(--border);
    background: var(--bg-raised);
    font-size: var(--text-xs);
    line-height: 30px;
    color: var(--text-muted);
  }
</style>
