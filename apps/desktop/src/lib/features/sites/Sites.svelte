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
  import Palette from "@lucide/svelte/icons/palette";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Smartphone from "@lucide/svelte/icons/smartphone";
  import Rocket from "@lucide/svelte/icons/rocket";
  import Tablet from "@lucide/svelte/icons/tablet";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import { Assistant } from "$lib/ai/assistant.svelte";
  import AssistantPanel from "$lib/ai/AssistantPanel.svelte";
  import { isCircleKey } from "$lib/ai/circle";
  import CircleButton from "$lib/ai/CircleButton.svelte";
  import CircleOverlay from "$lib/ai/CircleOverlay.svelte";
  import Button from "$lib/design-system/Button.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import { pickImage } from "$lib/documents/images";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { displayName, openRecent } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { shellKeys } from "$lib/shell/shell.svelte";
  import * as api from "./api";
  import { art, artFile, artIn } from "./art";
  import { pick } from "./circle";
  import CodeEditor from "./CodeEditor.svelte";
  import { fillContact, hasSampleContact, type Contact } from "./contact";
  import ContactDialog from "./ContactDialog.svelte";
  import { lettersFiles, type Letters } from "./design";
  import DesignPanel from "./DesignPanel.svelte";
  import { fontFiles } from "./gallery";
  import Inspector from "./Inspector.svelte";
  import NewPageDialog from "./NewPageDialog.svelte";
  import {
    addToMenu, cleanHtml, elementsOf, ID, inSite, mainStyles, newPage, parse, preview, sectionOf, serialize, stylesheetOf, textBlock, usesInternet,
  } from "./page";
  import PublishDialog from "./PublishDialog.svelte";
  import SectionPicker from "./SectionPicker.svelte";
  import type { Block } from "./sections";
  import { PARTS, ROOT, withParts } from "./stylesheet";
  import { hasSampleImage, tasks, type Task } from "./todo";

  let { session }: { session: DocumentSession } = $props();
  const { id } = untrack(() => session.item);
  const isPage = !untrack(() => session.item.name).toLowerCase().endsWith(".css");

  let source = $state.raw(untrack(() => session.content));
  /** Style sheet of the site that this page uses. The code of a page can have none. */
  let css = $state.raw<string | null>(null);
  interface Step {
    source: string;
    css: string | null;
  }
  let past = $state.raw<Step[]>([]);
  let future = $state.raw<Step[]>([]);
  /** The page as a document. Visual edits change it in place, and then its source. */
  let page = $state.raw(parse(untrack(() => source)));
  let revision = $state(0);
  let site = $state.raw<api.Site>();
  let code = $state(!isPage);
  let target = $state.raw<HTMLElement | null>(null);
  let shown = $state.raw<HTMLElement | null>(null);
  /** Element of the preview whose text is being typed. */
  let writing = $state.raw<HTMLElement | null>(null);
  let dialog = $state<"section" | "page" | "contact" | "publish" | null>(null);
  let designing = $state(false);

  untrack(() => (session.serialize = () => source));
  const online = $derived(revision >= 0 && usesInternet(page));

  onMount(() => {
    api
      .siteInfo(id)
      // The preview needs to know which style sheet it shows.
      .then((s) => loadStyles(s).catch(toastError).then(() => (site = s)))
      .catch(toastError);
  });
  const current = $derived(site && site.folder + session.item.name);
  const pages = $derived(site?.files.filter((f) => !f.toLowerCase().endsWith(".css")) ?? []);

  // ---- Style sheet

  /** Its address, as the page has it, and its path in the site. */
  let sheet: { href: string; path: string } | null = null;
  /** Text that the file has now. The changes are written one after another. */
  let written = "";
  let writes = Promise.resolve();
  let version = 0;

  async function loadStyles({ folder, files }: api.Site) {
    const from = folder + session.item.name;
    const href = isPage ? mainStyles(page, from) : null;
    const path = href && inSite(href, from);
    if (!path || !files.includes(path)) return;
    css = written = await api.readFile(id, path);
    sheet = { href, path };
  }
  function saveStyles(next: string) {
    writes = writes.then(async () => {
      if (!sheet || next === written) return;
      try {
        await api.writeFile(id, sheet.path, written, next);
        written = next;
      } catch (e) {
        toastError(e);
        // Another program changed it, so its version wins.
        css = written = await api.readFile(id, sheet.path).catch(() => written);
      }
      version++;
      render();
    });
  }

  // ---- Changes

  let group = { key: "", at: 0 };
  /** Changes with the same key in a row, such as typing, are undone together. */
  function setSource(next: string, key = "", nextCss = css) {
    if (next === source && nextCss === css) return;
    const now = Date.now();
    if (!key || key !== group.key || now - group.at > 1500) past = [...past.slice(-99), { source, css }];
    group = { key, at: now };
    future = [];
    show({ source: next, css: nextCss });
  }
  function show(step: Step) {
    if (step.source !== source) {
      source = step.source;
      session.changed();
    }
    if (step.css !== null && step.css !== css) {
      css = step.css;
      saveStyles(css);
    }
  }
  /** Changes the page with a function, and shows it. */
  function change(edit: () => void, key?: string, nextCss?: string | null) {
    finishWriting();
    edit();
    setSource(serialize(page), key, nextCss);
    render();
  }
  function travel(back: boolean) {
    finishWriting();
    const [from, to] = back ? [past, future] : [future, past];
    const next = from.at(-1);
    if (next === undefined) return;
    if (back) [past, future] = [from.slice(0, -1), [...to, { source, css }]];
    else [future, past] = [from.slice(0, -1), [...to, { source, css }]];
    group = { key: "", at: 0 };
    show(next);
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
    // Its address changes with the style sheet, so the preview loads it again.
    const styles = sheet && stylesheetOf(copy, sheet.href);
    const address = `${sheet?.href}?${version}`;
    styles?.setAttribute("href", address);
    styles?.setAttribute("data-nexus-styles", "");
    const live = frame.contentDocument;
    if (nextHead === head && live?.body) {
      if (styles) swapStyles(live, address);
      const { scrollX, scrollY } = frame.contentWindow!;
      live.body.replaceWith(live.importNode(copy.body, true));
      frame.contentWindow!.scrollTo(scrollX, scrollY);
      findShown();
    } else {
      head = nextHead;
      frame.srcdoc = `<!DOCTYPE html>${copy.documentElement.outerHTML}`;
    }
  }
  /** Loads the style sheet before removing the old one, so the page never shows without it. */
  function swapStyles(live: Document, address: string) {
    const old = [...live.querySelectorAll("[data-nexus-styles]")];
    const last = old.at(-1);
    if (!last || last.getAttribute("href") === address) return;
    const next = last.cloneNode() as HTMLLinkElement;
    next.setAttribute("href", address);
    next.onload = () => {
      old.forEach((e) => e.remove());
      revision++;
    };
    last.after(next);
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
    // A drawing is one thing, not its lines.
    select(original(element.closest("svg") ?? element));
  }
  function ondblclick(e: MouseEvent) {
    if ((e.target as Element).matches("img")) return void insertImage(true).catch(toastError);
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
  function insert(html: string, nextCss?: string | null) {
    change(() => {
      const holder = page.createElement("div");
      holder.innerHTML = html;
      const added = holder.firstElementChild as HTMLElement;
      const main = page.querySelector("main") ?? page.body;
      const near = target && sectionOf(target);
      if (near?.matches("body > header") && main !== page.body) main.prepend("\n", added);
      else if (near && main.contains(near)) near.after("\n", added);
      else main.append(added, "\n");
      target = added;
    }, "", nextCss);
    reveal();
  }
  const up = $derived("../".repeat((current?.split("/").length ?? 1) - 1));
  const encode = (text: string) => Array.from(new TextEncoder().encode(text));
  /** Copies the example pictures that some sections have. */
  const addArt = (html: string) => {
    const scenes = artIn(html);
    return scenes.length ? api.addFiles(id, scenes.map((scene) => ({ path: artFile(scene), content: encode(art(scene)) }))) : null;
  };
  const place = (html: string) => html.replaceAll('src="imagenes/', `src="${up}imagenes/`);
  async function addSection({ html }: Block) {
    dialog = null;
    await addArt(html);
    if (css === null && !page.getElementById("nexus-secciones")) {
      const style = page.createElement("style");
      style.id = "nexus-secciones";
      style.textContent = ROOT + PARTS;
      page.head.append(style, "\n");
    }
    insert(place(html), css === null ? null : withParts(css));
  }
  /** Look of this site, for the examples of sections. */
  const exampleHead = () => {
    const link = sheet && `<link rel="stylesheet" href="${encodeURI(sheet.href)}?${version}">`;
    const missing = css === null ? ROOT + PARTS : withParts(css) === css ? "" : PARTS;
    return `<base href="${api.baseUrl(id, site!)}">${link ?? ""}<style>${missing}</style>`;
  };
  async function setDesign(next: string, fonts?: Letters) {
    const files = fonts ? await fontFiles(lettersFiles(fonts)) : [];
    if (files.length) await api.addFiles(id, files);
    finishWriting();
    setSource(source, "", next);
  }
  async function insertImage(replace: boolean) {
    const file = await pickImage();
    if (!file) return;
    const src = await api.addImage(id, file);
    const element = target;
    if (replace && element) {
      return change(() => {
        // The example pictures have the colors of the site behind, and a photo does not need them.
        if (hasSampleImage(element)) {
          element.classList.remove("ilustracion");
          if (!element.className) element.removeAttribute("class");
          if (element.getAttribute("alt") === "Describe la imagen") element.setAttribute("alt", "");
        }
        element.setAttribute("src", src);
      });
    }
    const alt = file.name.replace(/\.[^.]*$/, "").replaceAll(/["<&]/g, "");
    insert(`<section>\n<img src="${src}" alt="${alt}">\n</section>`);
  }
  function move(element: HTMLElement, by: 1 | -1) {
    const other = by < 0 ? element.previousElementSibling : element.nextElementSibling;
    if (!other) return;
    change(() => (by < 0 ? other.before(element, "\n") : other.after("\n", element)));
    reveal();
  }
  function duplicate(element: HTMLElement) {
    change(() => {
      const copy = element.cloneNode(true) as HTMLElement;
      // An id must be unique in the page.
      for (const e of [copy, ...copy.querySelectorAll("[id]")]) e.removeAttribute("id");
      element.after("\n", copy);
      target = copy;
    });
    reveal();
  }
  function remove(element: HTMLElement) {
    change(() => {
      element.remove();
      target = null;
    });
  }
  function replace(element: HTMLElement, html: string) {
    change(() => {
      const holder = page.createElement("div");
      holder.innerHTML = html;
      target = holder.firstElementChild as HTMLElement;
      element.replaceWith(target);
    });
  }

  // ---- The whole site

  /** Changes the other pages with a function from their text to the new one, and offers to undo it. */
  async function changeOthers(edit: (html: string, path: string) => string): Promise<{ path: string; before: string; after: string }[]> {
    const changed = [];
    for (const path of pages) {
      if (path === current) continue;
      const before = await api.readFile(id, path);
      const after = edit(before, path);
      if (after === before) continue;
      await api.writeFile(id, path, before, after);
      changed.push({ path, before, after });
    }
    return changed;
  }
  function tell(message: string, changed: Awaited<ReturnType<typeof changeOthers>>) {
    const undo = async () => {
      for (const { path, before, after } of changed) await api.writeFile(id, path, after, before);
      toast("Las otras páginas están como antes");
    };
    toast(message, changed.length ? { label: "Deshacer en las otras páginas", run: () => undo().catch(toastError) } : undefined);
  }
  /** Relative addresses are only the same in pages of the same folder. */
  const isBeside = (path: string) => path.startsWith(site!.folder) && !path.slice(site!.folder.length).includes("/");

  async function share(part: HTMLElement) {
    const { localName, outerHTML } = part;
    const changed = await changeOthers((html, path) => {
      const other = parse(html);
      const same = other.querySelector(`body > ${localName}`);
      if (!isBeside(path) || !same || same.outerHTML === outerHTML) return html;
      same.outerHTML = outerHTML;
      return serialize(other);
    });
    const what = localName === "header" ? "La cabecera" : "El pie";
    tell(changed.length ? `${what} ya es igual en todas las páginas` : `${what} ya era igual en todas las páginas`, changed);
  }
  async function setContact(contact: Contact) {
    dialog = null;
    finishWriting();
    setSource(fillContact(source, contact));
    reload();
    tell("Tus datos ya están en la web", await changeOthers((html) => fillContact(html, contact)));
  }
  async function createPage(name: string, html: string, inMenu: boolean) {
    await addArt(html);
    if (html && css !== null) setSource(source, "", withParts(css));
    const added = await api.addPage(id, name, newPage(page, name, place(html)));
    if (inMenu) {
      change(() => addToMenu(page, name, added.name));
      await changeOthers((text, path) => {
        const other = parse(text);
        return isBeside(path) && addToMenu(other, name, added.name) ? serialize(other) : text;
      });
      // The new page is not in the list yet, and it was made before the link.
      const path = site!.folder + added.name;
      const before = await api.readFile(id, path);
      const own = parse(before);
      if (addToMenu(own, name, added.name)) await api.writeFile(id, path, before, serialize(own));
    }
    dialog = null;
    await openItem(added);
  }

  // ---- What is left to do

  const left = $derived(revision >= 0 && current && !code ? tasks(page, current, site!.files) : []);
  const pending = () =>
    Promise.all(
      pages.map(async (file) => ({
        file,
        count: file === current ? left.length : tasks(parse(await api.readFile(id, file)), file, site!.files).length,
      })),
    );
  function goTo({ element }: Task) {
    if (!element) return document.querySelector<HTMLElement>("aside .about")?.focus();
    select(element);
    reveal();
    if (!element.matches("a, img")) write(element);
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
      ? { z: () => travel(!e.shiftKey), y: () => travel(false), d: () => target && duplicate(target) }[key]
      : e.altKey
        ? { arrowup: () => target && move(target, -1), arrowdown: () => target && move(target, 1) }[key]
        : { delete: () => target && remove(target), backspace: () => target && remove(target), escape: () => select(target?.parentElement ?? null) }[key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  // ---- Files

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
    <Button icon onclick={() => api.revealSite(id).catch(toastError)} aria-label="Mostrar la carpeta del sitio" title="Mostrar la carpeta del sitio">
      <FolderOpen size={15} />
    </Button>
    {#if isPage}<Button onclick={openInBrowser}><Globe size={15} />Abrir en el navegador</Button>
      <Button variant="primary" onclick={() => (dialog = "publish")} disabled={!site}><Rocket size={15} />Publicar</Button>{/if}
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
      <Button variant="ghost" onclick={() => (dialog = "section")} disabled={!site}><LayoutTemplate size={16} />Añadir sección</Button>
      <Button variant="ghost" aria-pressed={designing} onclick={() => (designing = !designing)} disabled={css === null}><Palette size={16} />Estilo</Button>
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
      {#if isPage}<button onclick={() => (dialog = "page")}><Plus size={15} /><span>Nueva página</span></button>{/if}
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
      {:else if designing && css !== null}<DesignPanel {css} onchange={(next, fonts) => setDesign(next, fonts).catch(toastError)} onclose={() => (designing = false)} />
      {:else}<Inspector
        {page}
        {target}
        {shown}
        {revision}
        from={current ?? ""}
        files={site?.files ?? []}
        tasks={left}
        sampleContact={hasSampleContact(source)}
        onselect={select}
        onchange={change}
        onmove={move}
        onduplicate={duplicate}
        ondelete={remove}
        onreplace={replace}
        ontask={goTo}
        oncontact={() => (dialog = "contact")}
        onshare={(part) => share(part).catch(toastError)}
        onreplaceimage={() => insertImage(true).catch(toastError)}
      />{/if}
    {/if}
  </div>
</EditorFrame>

{#if dialog === "section"}
  <SectionPicker head={exampleHead()} onpick={(block) => addSection(block).catch(toastError)} onclose={() => (dialog = null)} />
{:else if dialog === "page"}
  <NewPageDialog menu={!!page.querySelector("header nav")} onsubmit={createPage} onclose={() => (dialog = null)} />
{:else if dialog === "contact"}
  <ContactDialog onsubmit={(contact) => setContact(contact).catch(toastError)} onclose={() => (dialog = null)} />
{:else if dialog === "publish"}
  <PublishDialog {id} pending={pending()} onopen={(file) => (file === current ? (dialog = null) : open(file))} onclose={() => (dialog = null)} />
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
