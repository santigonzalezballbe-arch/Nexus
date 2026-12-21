<script lang="ts">
  import { Editor } from "@tiptap/core";
  import {
    findNext,
    findPrev,
    getMatchHighlights,
    replaceAll,
    replaceNext,
    search,
    SearchQuery,
    setSearchState,
  } from "prosemirror-search";
  import { onMount } from "svelte";
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignJustify from "@lucide/svelte/icons/align-justify";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Bold from "@lucide/svelte/icons/bold";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import Download from "@lucide/svelte/icons/download";
  import Highlighter from "@lucide/svelte/icons/highlighter";
  import ImageIcon from "@lucide/svelte/icons/image";
  import Italic from "@lucide/svelte/icons/italic";
  import Link from "@lucide/svelte/icons/link";
  import List from "@lucide/svelte/icons/list";
  import ListOrdered from "@lucide/svelte/icons/list-ordered";
  import ListTodo from "@lucide/svelte/icons/list-todo";
  import Minus from "@lucide/svelte/icons/minus";
  import Quote from "@lucide/svelte/icons/quote";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import RemoveFormatting from "@lucide/svelte/icons/remove-formatting";
  import Search from "@lucide/svelte/icons/search";
  import Strikethrough from "@lucide/svelte/icons/strikethrough";
  import Table from "@lucide/svelte/icons/table";
  import Underline from "@lucide/svelte/icons/underline";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import X from "@lucide/svelte/icons/x";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker, { palette, softPalette } from "$lib/design-system/ColorPicker.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import { pickImage, toDataUrl } from "$lib/documents/images";
  import { renderPdf } from "$lib/documents/pdf";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { exportFile } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { toHtmlFile } from "./convert";
  import { toPdf } from "./pdf";
  import { extensions, parse, serialize } from "./schema";

  let { session }: { session: DocumentSession } = $props();

  let element: HTMLDivElement;
  let editor!: Editor;
  // The editor is one mutable object, so Svelte learns about its changes from this counter.
  let revision = $state(0);
  /** The editor, for code that must run again when its content or selection changes. */
  const live = () => (revision ? editor : undefined);
  let link = $state<string | null>(null);
  let find = $state<{ search: string; replace: string } | null>(null);

  const sizes = [12, 14, 16, 18, 20, 24, 32, 48];
  const alignments = [
    { value: "left", label: "Alinear a la izquierda", icon: AlignLeft },
    { value: "center", label: "Centrar", icon: AlignCenter },
    { value: "right", label: "Alinear a la derecha", icon: AlignRight },
    { value: "justify", label: "Justificar", icon: AlignJustify },
  ];

  onMount(() => {
    editor = new Editor({
      element,
      extensions,
      content: parse(session.content),
      autofocus: "start",
      editorProps: {
        attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Documento" },
        handlePaste: (_view, event) => insertFiles(event.clipboardData?.files),
        handleDrop: (_view, event) => insertFiles(event.dataTransfer?.files),
      },
      onTransaction: () => void revision++,
      onUpdate: () => session.changed(),
    });
    editor.registerPlugin(search());
    session.serialize = () => serialize(editor.getJSON());
    revision++;
    return () => editor.destroy();
  });

  /** Inserts pasted or dropped images. Returns false to let the editor handle anything else. */
  function insertFiles(files: FileList | undefined) {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    images.forEach((f) => insertImage(f));
    return images.length > 0;
  }

  async function insertImage(file: File | null) {
    if (!file) return;
    try {
      const { src, width, height } = await toDataUrl(file);
      const scale = Math.min(1, 640 / width);
      editor
        .chain()
        .focus()
        .setImage({ src, alt: file.name, width: Math.round(width * scale), height: Math.round(height * scale) })
        .run();
    } catch (e) {
      toastError(e);
    }
  }

  const block = $derived.by(() => {
    for (const level of [1, 2, 3]) if (live()?.isActive("heading", { level })) return `h${level}`;
    return "p";
  });
  function setBlock(value: string) {
    const chain = editor.chain().focus();
    if (value === "p") chain?.setParagraph().run();
    else chain?.setHeading({ level: Number(value[1]) as 1 | 2 | 3 }).run();
  }

  const fontSize = $derived<string>(live()?.getAttributes("textStyle").fontSize ?? "");
  function setSize(value: string) {
    const chain = editor.chain().focus();
    if (value) chain?.setFontSize(value).run();
    else chain?.unsetFontSize().run();
  }

  function applyLink(e: SubmitEvent) {
    e.preventDefault();
    const url = link?.trim();
    link = null;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!url) return void chain?.unsetLink().run();
    const href = /^[a-z][a-z\d+.-]*:/i.test(url) ? url : `https://${url}`;
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain?.insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain?.setLink({ href }).run();
  }

  $effect(() => {
    if (!live()) return;
    const query = new SearchQuery({ search: find?.search ?? "", replace: find?.replace ?? "", literal: true });
    const { view } = editor;
    // Reading `find` is what re-runs this. Writing the plugin state only when it differs avoids a loop.
    if (query.search === lastQuery.search && query.replace === lastQuery.replace) return;
    lastQuery = query;
    view.dispatch(setSearchState(view.state.tr, query));
  });
  let lastQuery = new SearchQuery({ search: "" });
  const matches = $derived(live() && find?.search ? getMatchHighlights(editor.state).find().length : 0);
  function runSearch(command: typeof findNext) {
    command(editor.state, (tr) => editor.view.dispatch(tr.scrollIntoView()));
  }

  const title = $derived(session.item.name.replace(/\.nxdoc$/, ""));
  async function save(extension: string, content: () => Uint8Array | Promise<Uint8Array>) {
    try {
      const saved = await exportFile(`${title}.${extension}`, await content());
      if (saved) toast(`«${saved.name}» exportado`, { label: "Abrir", run: () => openItem(saved).catch(toastError) });
    } catch (e) {
      toastError(e);
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && find) closeFind();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      find ??= { search: "", replace: "" };
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      link = editor.getAttributes("link").href ?? "";
    }
  }
  function closeFind() {
    find = null;
    editor.commands.focus();
  }
</script>

<svelte:window {onkeydown} />

<EditorFrame {session} home="/writer">
  {#snippet actions()}
    <Menu
      label="Exportar"
      variant="secondary"
      items={[
        { label: "PDF", onselect: () => save("pdf", () => renderPdf(toPdf(editor.getJSON(), title))) },
        {
          label: "Página web (.html)",
          onselect: () => save("html", () => new TextEncoder().encode(toHtmlFile(title, editor.getHTML()))),
        },
      ]}
    >
      {#snippet trigger()}<Download size={15} />Exportar{/snippet}
    </Menu>
  {/snippet}

  {#if live()}
    {const table = $derived(live()?.isActive("table"))}
    <div class="toolbar" role="toolbar" aria-label="Formato">
      <ToolButton label="Deshacer" icon={Undo2} disabled={!live()?.can().undo()} onclick={() => editor.commands.undo()} />
      <ToolButton label="Rehacer" icon={Redo2} disabled={!live()?.can().redo()} onclick={() => editor.commands.redo()} />
      <i></i>
      <select aria-label="Estilo" value={block} onchange={(e) => setBlock(e.currentTarget.value)}>
        <option value="p">Texto</option>
        <option value="h1">Título 1</option>
        <option value="h2">Título 2</option>
        <option value="h3">Título 3</option>
      </select>
      <select aria-label="Tamaño" value={fontSize} onchange={(e) => setSize(e.currentTarget.value)}>
        <option value="">Auto</option>
        {#each sizes as size (size)}<option value="{size}px">{size}</option>{/each}
      </select>
      <i></i>
      <ToolButton label="Negrita (Ctrl+B)" icon={Bold} pressed={live()?.isActive("bold")} onclick={() => editor.chain().focus().toggleBold().run()} />
      <ToolButton label="Cursiva (Ctrl+I)" icon={Italic} pressed={live()?.isActive("italic")} onclick={() => editor.chain().focus().toggleItalic().run()} />
      <ToolButton label="Subrayado (Ctrl+U)" icon={Underline} pressed={live()?.isActive("underline")} onclick={() => editor.chain().focus().toggleUnderline().run()} />
      <ToolButton label="Tachado" icon={Strikethrough} pressed={live()?.isActive("strike")} onclick={() => editor.chain().focus().toggleStrike().run()} />
      <ColorPicker
        label="Color del texto"
        icon={Baseline}
        colors={palette}
        none="Color automático"
        value={live()?.getAttributes("textStyle").color ?? null}
        onchange={(c) => (c ? editor.chain().focus().setColor(c).run() : editor.chain().focus().unsetColor().run())}
      />
      <ColorPicker
        label="Resaltado"
        icon={Highlighter}
        colors={softPalette}
        none="Sin resaltar"
        value={live()?.getAttributes("highlight").color ?? null}
        onchange={(color) =>
          color ? editor.chain().focus().setHighlight({ color }).run() : editor.chain().focus().unsetHighlight().run()}
      />
      <ToolButton label="Quitar formato" icon={RemoveFormatting} onclick={() => editor.chain().focus().unsetAllMarks().run()} />
      <i></i>
      {#each alignments as { value, label, icon } (value)}
        <ToolButton
          {label}
          {icon}
          pressed={value === "left"
            ? !["center", "right", "justify"].some((a) => live()?.isActive({ textAlign: a }))
            : live()?.isActive({ textAlign: value })}
          onclick={() => editor.chain().focus().setTextAlign(value).run()}
        />
      {/each}
      <i></i>
      <ToolButton label="Lista" icon={List} pressed={live()?.isActive("bulletList")} onclick={() => editor.chain().focus().toggleBulletList().run()} />
      <ToolButton label="Lista numerada" icon={ListOrdered} pressed={live()?.isActive("orderedList")} onclick={() => editor.chain().focus().toggleOrderedList().run()} />
      <ToolButton label="Lista de tareas" icon={ListTodo} pressed={live()?.isActive("taskList")} onclick={() => editor.chain().focus().toggleTaskList().run()} />
      <ToolButton label="Cita" icon={Quote} pressed={live()?.isActive("blockquote")} onclick={() => editor.chain().focus().toggleBlockquote().run()} />
      <i></i>
      <ToolButton label="Enlace (Ctrl+K)" icon={Link} pressed={live()?.isActive("link")} onclick={() => (link = editor.getAttributes("link").href ?? "")} />
      <ToolButton label="Imagen" icon={ImageIcon} onclick={() => pickImage().then(insertImage)} />
      <ToolButton label="Línea horizontal" icon={Minus} onclick={() => editor.chain().focus().setHorizontalRule().run()} />
      {#if table}
        <Menu
          label="Tabla"
          items={[
            { label: "Añadir fila debajo", onselect: () => editor.chain().focus().addRowAfter().run() },
            { label: "Añadir fila encima", onselect: () => editor.chain().focus().addRowBefore().run() },
            { label: "Añadir columna a la derecha", onselect: () => editor.chain().focus().addColumnAfter().run() },
            { label: "Añadir columna a la izquierda", onselect: () => editor.chain().focus().addColumnBefore().run() },
            { label: "Combinar o dividir celdas", onselect: () => editor.chain().focus().mergeOrSplit().run(), disabled: !live()?.can().mergeOrSplit() },
            { label: "Fila de encabezado", onselect: () => editor.chain().focus().toggleHeaderRow().run() },
            { label: "Eliminar fila", onselect: () => editor.chain().focus().deleteRow().run() },
            { label: "Eliminar columna", onselect: () => editor.chain().focus().deleteColumn().run() },
            { label: "Eliminar tabla", onselect: () => editor.chain().focus().deleteTable().run() },
          ]}
        >
          {#snippet trigger()}<Table size={16} /><ChevronDown size={12} />{/snippet}
        </Menu>
      {:else}
        <ToolButton label="Tabla" icon={Table} onclick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
      {/if}
      <i></i>
      <ToolButton label="Buscar y reemplazar (Ctrl+F)" icon={Search} pressed={!!find} onclick={() => (find = find ? null : { search: "", replace: "" })} />
    </div>
  {/if}

  {#if find}
    <form
      class="find"
      role="search"
      onsubmit={(e) => {
        e.preventDefault();
        runSearch(findNext);
      }}
    >
      <!-- svelte-ignore a11y_autofocus -->
      <input placeholder="Buscar" aria-label="Buscar" bind:value={find.search} autofocus />
      <span role="status">{find.search ? (matches === 1 ? "1 resultado" : `${matches} resultados`) : ""}</span>
      <ToolButton label="Anterior" icon={ChevronUp} disabled={!matches} onclick={() => runSearch(findPrev)} />
      <ToolButton label="Siguiente" icon={ChevronDown} disabled={!matches} onclick={() => runSearch(findNext)} />
      <input placeholder="Reemplazar por" aria-label="Reemplazar por" bind:value={find.replace} />
      <Button disabled={!matches} onclick={() => runSearch(replaceNext)}>Reemplazar</Button>
      <Button disabled={!matches} onclick={() => runSearch(replaceAll)}>Todo</Button>
      <ToolButton label="Cerrar búsqueda" icon={X} onclick={closeFind} />
    </form>
  {/if}

  <div class="scroll"><div class="page" bind:this={element}></div></div>
  <footer>{live()?.storage.characterCount.words() ?? 0} palabras</footer>
</EditorFrame>

{#if link !== null}
  <Dialog title="Enlace" onclose={() => (link = null)}>
    <form onsubmit={applyLink}>
      <!-- svelte-ignore a11y_autofocus -->
      <TextField label="Dirección" bind:value={link} placeholder="ejemplo.com" autofocus hint="Déjala vacía para quitar el enlace." />
      <div class="buttons">
        <Button onclick={() => (link = null)}>Cancelar</Button>
        <Button variant="primary" type="submit">Aplicar</Button>
      </div>
    </form>
  </Dialog>
{/if}

<style>
  .toolbar,
  .find {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    padding: 5px var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  .find {
    gap: 6px;
  }
  .find span {
    min-width: 84px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  i {
    width: 1px;
    height: 18px;
    margin: 0 5px;
    background: var(--border);
  }
  select,
  .find input {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: inherit;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    background: var(--bg-sidebar);
  }
  .page {
    width: min(816px, 100% - 32px);
    min-height: calc(100% - 48px);
    margin: 24px auto;
    padding: clamp(24px, 6vw, 72px);
    border-radius: 3px;
    background: var(--bg);
    box-shadow: 0 0 0 1px var(--border);
  }
  footer {
    padding: 4px var(--space-4);
    border-top: 1px solid var(--border);
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-6);
  }

  .page :global {
    .tiptap {
      min-height: 60vh;
      outline: none;
      font-size: 16px;
      line-height: 1.6;
      cursor: text;
      user-select: text;
      -webkit-user-select: text;
    }
    .tiptap > *:first-child {
      margin-top: 0;
    }
    p {
      margin: 0 0 0.6em;
    }
    h1,
    h2,
    h3 {
      margin: 1.1em 0 0.4em;
      line-height: 1.25;
      letter-spacing: -0.015em;
    }
    h1 {
      font-size: 1.9em;
    }
    h2 {
      font-size: 1.4em;
    }
    h3 {
      font-size: 1.15em;
      font-weight: 600;
    }
    ul,
    ol {
      margin: 0 0 0.6em;
      padding-left: 1.5em;
    }
    li p {
      margin: 0 0 0.15em;
    }
    ul[data-type="taskList"] {
      padding: 0;
      list-style: none;
    }
    ul[data-type="taskList"] li {
      display: flex;
      gap: 10px;
    }
    ul[data-type="taskList"] li > div {
      flex: 1;
    }
    blockquote {
      margin: 0 0 0.6em;
      padding-left: 16px;
      border-left: 3px solid var(--border-strong);
      color: var(--text-muted);
    }
    a {
      color: var(--focus);
    }
    code,
    pre {
      border-radius: var(--radius-sm);
      background: var(--bg-hover);
      font-family: ui-monospace, monospace;
      font-size: 0.9em;
    }
    code {
      padding: 1px 4px;
    }
    pre {
      padding: 12px;
      white-space: pre-wrap;
    }
    pre code {
      padding: 0;
      background: none;
    }
    hr {
      margin: 1.4em 0;
      border: 0;
      border-top: 1px solid var(--border-strong);
    }
    mark {
      color: #1b1c1f;
      border-radius: 2px;
    }
    img {
      max-width: 100%;
      height: auto;
    }
    [data-resize-handle] {
      width: 12px;
      height: 12px;
      border: 2px solid var(--bg);
      border-radius: 50%;
      background: var(--focus);
    }
    .ProseMirror-selectednode {
      outline: 2px solid var(--focus);
    }
    table {
      width: 100%;
      margin: 0 0 0.8em;
      border-collapse: collapse;
      table-layout: fixed;
    }
    td,
    th {
      position: relative;
      padding: 6px 10px;
      border: 1px solid var(--border-strong);
      text-align: left;
      vertical-align: top;
    }
    th {
      background: var(--bg-hover);
      font-weight: 600;
    }
    td p:last-child,
    th p:last-child {
      margin: 0;
    }
    .selectedCell::after {
      position: absolute;
      inset: 0;
      background: color-mix(in srgb, var(--focus) 20%, transparent);
      content: "";
      pointer-events: none;
    }
    .column-resize-handle {
      position: absolute;
      top: 0;
      right: -2px;
      bottom: 0;
      width: 4px;
      background: var(--focus);
    }
    .resize-cursor {
      cursor: col-resize;
    }
    p.is-editor-empty:first-child::before {
      float: left;
      height: 0;
      color: var(--text-muted);
      content: attr(data-placeholder);
      pointer-events: none;
    }
    .ProseMirror-search-match {
      background: #fdf0b5;
      color: #1b1c1f;
    }
    .ProseMirror-active-search-match {
      background: #f7b955;
    }
  }
</style>
