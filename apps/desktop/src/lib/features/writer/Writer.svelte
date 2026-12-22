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
  import AArrowDown from "@lucide/svelte/icons/a-arrow-down";
  import AArrowUp from "@lucide/svelte/icons/a-arrow-up";
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignJustify from "@lucide/svelte/icons/align-justify";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import AlignVerticalJustifyCenter from "@lucide/svelte/icons/align-vertical-justify-center";
  import ArrowDownAZ from "@lucide/svelte/icons/arrow-down-a-z";
  import ArrowUpAZ from "@lucide/svelte/icons/arrow-up-a-z";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Bold from "@lucide/svelte/icons/bold";
  import BookOpenText from "@lucide/svelte/icons/book-open-text";
  import CaseSensitive from "@lucide/svelte/icons/case-sensitive";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import CalendarPlus from "@lucide/svelte/icons/calendar-plus";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import CodeXml from "@lucide/svelte/icons/code-xml";
  import Columns3 from "@lucide/svelte/icons/columns-3";
  import Download from "@lucide/svelte/icons/download";
  import Highlighter from "@lucide/svelte/icons/highlighter";
  import ImageIcon from "@lucide/svelte/icons/image";
  import IndentDecrease from "@lucide/svelte/icons/indent-decrease";
  import IndentIncrease from "@lucide/svelte/icons/indent-increase";
  import Italic from "@lucide/svelte/icons/italic";
  import Link from "@lucide/svelte/icons/link";
  import List from "@lucide/svelte/icons/list";
  import ListOrdered from "@lucide/svelte/icons/list-ordered";
  import ListTodo from "@lucide/svelte/icons/list-todo";
  import ListTree from "@lucide/svelte/icons/list-tree";
  import Minus from "@lucide/svelte/icons/minus";
  import Omega from "@lucide/svelte/icons/omega";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import Paintbrush from "@lucide/svelte/icons/paintbrush";
  import PanelLeft from "@lucide/svelte/icons/panel-left";
  import PanelTop from "@lucide/svelte/icons/panel-top";
  import Palette from "@lucide/svelte/icons/palette";
  import Plus from "@lucide/svelte/icons/plus";
  import Quote from "@lucide/svelte/icons/quote";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import RemoveFormatting from "@lucide/svelte/icons/remove-formatting";
  import Search from "@lucide/svelte/icons/search";
  import SpellCheck from "@lucide/svelte/icons/spell-check";
  import SeparatorHorizontal from "@lucide/svelte/icons/separator-horizontal";
  import SquareDashed from "@lucide/svelte/icons/square-dashed-text";
  import Strikethrough from "@lucide/svelte/icons/strikethrough";
  import Subscript from "@lucide/svelte/icons/subscript";
  import Superscript from "@lucide/svelte/icons/superscript";
  import TableCellsMerge from "@lucide/svelte/icons/table-cells-merge";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Underline from "@lucide/svelte/icons/underline";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import X from "@lucide/svelte/icons/x";
  import { Assistant } from "$lib/ai/assistant.svelte";
  import AssistantPanel from "$lib/ai/AssistantPanel.svelte";
  import CircleButton from "$lib/ai/CircleButton.svelte";
  import CircleOverlay from "$lib/ai/CircleOverlay.svelte";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import ContextMenu, { type ContextItem, type ContextMenuState } from "$lib/design-system/ContextMenu.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import FontPicker from "$lib/design-system/FontPicker.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import Popover from "$lib/design-system/Popover.svelte";
  import Ribbon from "$lib/design-system/Ribbon.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import { pickImage, toDataUrl } from "$lib/documents/images";
  import { renderPdf } from "$lib/documents/pdf";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { inkOn } from "$lib/colors";
  import { appFonts } from "$lib/typefaces";
  import { exportFile, learnWord, suggestSpelling } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { pick, proposals } from "./circle";
  import { embedFonts, toHtmlFile } from "./convert";
  import { CALLOUT, fontOf, fonts, headingsOf, jumpTo, styleOf, textStyles } from "./marks";
  import { toDocx } from "./docx";
  import { toPdf } from "./pdf";
  import { extensions, parse, serialize, type PageSetup } from "./schema";
  import { languages, SpellChecker } from "./spelling";
  import SelectionBar from "./SelectionBar.svelte";
  import { cases, changeCase, format, looks as pageLooks, marksHere, paintMarks, sample, textStyleCss, usedFonts } from "./styles";
  import TableHandles from "./TableHandles.svelte";
  import TablePicker from "$lib/design-system/TablePicker.svelte";
  import { activeTable, canSort, evenColumns, looks, moveCells, sortRows, tableCss } from "./table";

  let { session }: { session: DocumentSession } = $props();
  // svelte-ignore state_referenced_locally
  const file = parse(session.content);

  let element: HTMLDivElement;
  let page = $state<HTMLDivElement>();
  let scroller = $state<HTMLDivElement>();
  let setup = $state.raw(file.setup);
  let outline = $state(false);
  let menu = $state.raw<ContextMenuState | null>(null);
  // svelte-ignore non_reactive_update
  let editor!: Editor;
  // The editor is one mutable object, so Svelte learns about its changes from this counter.
  let revision = $state(0);
  /** The editor, for code that must run again when its content or selection changes. */
  const live = () => (revision ? editor : undefined);
  let link = $state<string | null>(null);
  let assistant = $state.raw<Assistant | null>(null);
  let find = $state<{ search: string; replace: string } | null>(null);

  const sizes = [10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80];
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
      content: file.content,
      autofocus: "start",
      editorProps: {
        attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Documento", spellcheck: "false" },
        handlePaste: (_view, event) => insertFiles(event.clipboardData?.files),
        handleDrop: (_view, event) => insertFiles(event.dataTransfer?.files),
      },
      onTransaction: () => void revision++,
      onUpdate: () => session.changed(),
    });
    editor.registerPlugin(search());
    editor.registerPlugin(proposals());
    checker = new SpellChecker(editor, setup.language, (count) => (mistakes = count));
    session.serialize = () => serialize(editor.getJSON(), setup);
    revision++;
    return () => {
      checker?.destroy();
      editor.destroy();
    };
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

  const blockStyles = [
    { id: "p", label: "Texto normal" },
    ...textStyles,
    { id: "h1", label: "Título 1" },
    { id: "h2", label: "Título 2" },
    { id: "h3", label: "Título 3" },
    { id: "blockquote", label: "Cita" },
    { id: "codeBlock", label: "Código" },
  ];
  const block = $derived.by(() => {
    if (!live()) return "p";
    for (const level of [1, 2, 3]) if (editor.isActive("heading", { level })) return `h${level}`;
    for (const name of ["blockquote", "codeBlock"]) if (editor.isActive(name)) return name;
    return (editor.getAttributes("paragraph").look as string | null) ?? "p";
  });
  function setBlock(id: string) {
    const chain = editor.chain().focus();
    if (editor.isActive("blockquote")) chain.unsetBlockquote();
    if (/^h\d$/.test(id)) chain.setHeading({ level: Number(id[1]) as 1 | 2 | 3 });
    else if (id === "codeBlock") chain.setCodeBlock();
    else {
      chain.setParagraph().updateAttributes("paragraph", { look: styleOf(id)?.id ?? null });
      if (id === "blockquote") chain.setBlockquote();
    }
    chain.run();
  }

  const style = $derived(live()?.getAttributes("textStyle") ?? {});
  const fontSize = $derived<string>(style.fontSize ?? "");
  function setSize(value: string) {
    const { chain, run } = format(editor);
    if (value) chain.setFontSize(value);
    else chain.unsetFontSize();
    run();
  }
  function setFont(value: string) {
    const { chain, run } = format(editor);
    if (value) chain.setFontFamily(value);
    else chain.unsetFontFamily();
    run();
  }
  function setColor(color: string | null) {
    const { chain, run } = format(editor);
    if (color) chain.setColor(color);
    else chain.unsetColor();
    run();
  }
  function setHighlight(color: string | null) {
    const { chain, run } = format(editor);
    if (color) chain.setHighlight({ color });
    else chain.unsetHighlight();
    run();
  }
  function toggle(mark: "bold" | "italic" | "underline" | "strike") {
    const { chain, run } = format(editor);
    chain.toggleMark(mark);
    run();
  }

  /** Format that the next text will take, once it is selected. */
  let brush = $state.raw<ReturnType<typeof marksHere> | null>(null);
  function paint() {
    if (brush && paintMarks(editor, brush)) brush = null;
  }

  let checker: SpellChecker | undefined;
  let mistakes = $state(0);
  async function correction(at: { word: string; from: number; to: number }): Promise<ContextItem[]> {
    const { word, from, to } = at;
    const options = await suggestSpelling(setup.language, word);
    return [
      ...options.map((text) => ({
        label: text,
        strong: true,
        onselect: () => {
          const { state, view } = editor;
          // The new word keeps the format of the old one.
          view.dispatch(state.tr.insertText(text, from, to));
          editor.commands.focus();
        },
      })),
      ...(options.length ? [] : [{ label: "Sin sugerencias", disabled: true, onselect() {} }]),
      "-",
      { label: "Añadir al diccionario", onselect: () => learnWord(word).then(() => checker?.forget(word)).catch(toastError) },
      { label: "Omitir en este documento", onselect: () => checker?.ignore(word).catch(toastError) },
    ];
  }
  function nextMistake() {
    const at = checker?.next();
    if (!at) return;
    correction(at).then((items) => {
      const { left, bottom } = editor.view.coordsAtPos(at.from);
      menu = { x: left, y: bottom + 6, items };
    }, toastError);
  }

  let zoom = $state(1);
  /** While circling, the page has its real size. */
  const shownZoom = $derived(assistant ? 1 : zoom);
  const setZoom = (next: number) => (zoom = Math.max(0.5, Math.min(2, Math.round(next * 10) / 10)));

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

  const spacing = $derived<number | null>(
    live()?.getAttributes("paragraph").lineSpacing ?? live()?.getAttributes("heading").lineSpacing ?? null,
  );
  const image = $derived(live()?.isActive("image") ? editor.getAttributes("image") : null);
  const callout = $derived(live()?.isActive("callout") ? (editor.getAttributes("callout").color as string) : null);
  const inTable = $derived(!!live()?.isActive("table"));
  const look = $derived(live()?.getAttributes("table") ?? {});
  const cell = $derived(live() && inTable ? { ...editor.getAttributes("tableCell"), ...(live()?.isActive("tableHeader") && editor.getAttributes("tableHeader")) } : {});

  function configure(values: Partial<PageSetup>) {
    setup = { ...setup, ...values };
    session.changed();
  }
  const headings = $derived(outline && live() ? headingsOf(editor.state.doc) : []);

  const count = $derived.by(() => {
    if (!live()) return null;
    const { doc, selection } = editor.state;
    const all = doc.textBetween(0, doc.content.size, "\n", " ");
    const wordsIn = (text: string) => text.match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
    const words = wordsIn(all);
    return {
      words,
      selected: selection.empty ? 0 : wordsIn(doc.textBetween(selection.from, selection.to, "\n", " ")),
      letters: all.replaceAll("\n", "").length,
      plain: all.replace(/\s/g, "").length,
      paragraphs: all.split("\n").filter((p) => p.trim()).length,
      minutes: Math.max(1, Math.round(words / 230)),
    };
  });

  const today = () => new Intl.DateTimeFormat("es", { dateStyle: "long" }).format(new Date());
  const symbols = [..."€£$¥©®™°±×÷≈≠≤≥∞√∑πΩµαβ→←↑↓↔✓✗★•…–«»¿¡½¼¾²³ªº§¶"];

  const rowItems = (): ContextItem[] => {
    const rect = activeTable(editor);
    if (!rect) return [];
    const { top, bottom, map } = rect;
    return [
      { label: "Insertar fila encima", onselect: () => editor.chain().focus().addRowBefore().run() },
      { label: "Insertar fila debajo", onselect: () => editor.chain().focus().addRowAfter().run() },
      { label: "Subir fila", disabled: top === 0 || bottom - top > 1, onselect: () => moveCells(editor, "row", top, top - 1) },
      { label: "Bajar fila", disabled: bottom === map.height || bottom - top > 1, onselect: () => moveCells(editor, "row", top, top + 1) },
      { label: "Eliminar fila", onselect: () => editor.chain().focus().deleteRow().run() },
    ];
  };
  const columnItems = (): ContextItem[] => {
    const rect = activeTable(editor);
    if (!rect) return [];
    const { left, right, map } = rect;
    const sortable = canSort(editor);
    return [
      { label: "Insertar columna a la izquierda", onselect: () => editor.chain().focus().addColumnBefore().run() },
      { label: "Insertar columna a la derecha", onselect: () => editor.chain().focus().addColumnAfter().run() },
      { label: "Mover a la izquierda", disabled: left === 0 || right - left > 1, onselect: () => moveCells(editor, "column", left, left - 1) },
      { label: "Mover a la derecha", disabled: right === map.width || right - left > 1, onselect: () => moveCells(editor, "column", left, left + 1) },
      { label: "Ordenar de la A a la Z", disabled: !sortable, onselect: () => sortRows(editor, false) },
      { label: "Ordenar de la Z a la A", disabled: !sortable, onselect: () => sortRows(editor, true) },
      { label: "Eliminar columna", onselect: () => editor.chain().focus().deleteColumn().run() },
    ];
  };
  async function oncontextmenu(e: MouseEvent) {
    e.preventDefault();
    const { x, y } = { x: e.clientX, y: e.clientY };
    const { selection } = editor.state;
    const at = editor.view.posAtCoords({ left: x, top: y });
    // A right click outside the selection moves the cursor there first, as in other editors.
    if (at && !selection.ranges.some((r) => r.$from.pos <= at.pos && at.pos <= r.$to.pos)) {
      editor.commands.setTextSelection(at.pos);
    }
    const copyable = !editor.state.selection.empty;
    const items: ContextItem[] = [
      { label: "Cortar", keys: "Ctrl+X", disabled: !copyable, onselect: () => document.execCommand("cut") },
      { label: "Copiar", keys: "Ctrl+C", disabled: !copyable, onselect: () => document.execCommand("copy") },
      "-",
      { label: "Enlace", keys: "Ctrl+K", onselect: () => (link = editor.getAttributes("link").href ?? "") },
      { label: "Quitar formato", keys: "Ctrl+Espacio", disabled: !copyable, onselect: clearFormat },
    ];
    if (editor.isActive("table")) {
      const all = columnItems().filter((i) => i !== "-" && !i.label.startsWith("Mover"));
      items.push("-", ...rowItems().slice(0, 2), ...all.slice(0, 2), "-", ...all.slice(2, 4), "-", rowItems()[4], all[4], {
        label: "Eliminar tabla",
        onselect: () => editor.chain().focus().deleteTable().run(),
      });
    }
    const wrong = at && checker?.at(at.pos);
    if (wrong) items.unshift(...(await correction(wrong).catch(() => [])), "-");
    menu = { x, y, items };
  }
  const clearFormat = () => editor.chain().focus().unsetAllMarks().run();
  function resize(by: number) {
    const now = parseFloat(style.fontSize) || (({ h1: 30, h2: 22, h3: 18 }[block] ?? 16 * (styleOf(block)?.size ?? 1)));
    const next = by > 0 ? sizes.find((s) => s > now) : sizes.findLast((s) => s < now);
    if (next) setSize(`${next}px`);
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
    if (assistant) return;
    if (e.key === "Escape" && find) closeFind();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      find ??= { search: "", replace: "" };
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      link = editor.getAttributes("link").href ?? "";
    } else if ((e.ctrlKey || e.metaKey) && (e.key === "\\" || e.key === " ")) {
      e.preventDefault();
      clearFormat();
    } else if (e.key === "Escape" && brush) brush = null;
    else if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "0"].includes(e.key) && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      setZoom(e.key === "0" ? 1 : zoom + (e.key === "-" ? -0.1 : 0.1));
    } else if ((e.ctrlKey || e.metaKey) && (e.key === ">" || e.key === "<")) {
      e.preventDefault();
      resize(e.key === ">" ? 1 : -1);
    }
  }

  /** While circling, the document only changes through the assistant. */
  function toggleCircle() {
    if (assistant) {
      assistant.reset();
      assistant = null;
    } else {
      find = null;
      assistant = new Assistant((path) =>
        pick(editor, title, path, (from, to) => {
          toggleCircle();
          editor.chain().focus().setTextSelection({ from, to }).run();
        }),
      );
    }
    editor.setEditable(!assistant, false);
    if (assistant) editor.commands.blur();
    else editor.commands.focus();
  }

  function closeFind() {
    find = null;
    editor.commands.focus();
  }
</script>

<svelte:window {onkeydown} />
<svelte:head>{@html `<style>${appFonts()}\n${tableCss}\n${textStyleCss(".page .tiptap")}</style>`}</svelte:head>

{#snippet colors()}
  <ColorPicker label="Color del texto" icon={Baseline} none="Automático" quick="#c0392b" value={style.color ?? null} onchange={setColor} />
  <ColorPicker label="Resaltado" icon={Highlighter} none="Sin resaltar" quick="#fdf0b5" value={live()?.getAttributes("highlight").color ?? null} onchange={setHighlight} />
{/snippet}

{#snippet fixed()}
  <ToolButton label="Deshacer (Ctrl+Z)" icon={Undo2} disabled={!live()?.can().undo()} onclick={() => editor.commands.undo()} />
  <ToolButton label="Rehacer (Ctrl+Y)" icon={Redo2} disabled={!live()?.can().redo()} onclick={() => editor.commands.redo()} />
{/snippet}

{#snippet homeTools()}
  <Popover label="Estilo del texto" variant="secondary">
    {#snippet trigger()}<span class="style-name">{blockStyles.find((s) => s.id === block)?.label}</span><ChevronDown size={12} />{/snippet}
    {#snippet children(close)}
      <div class="styles">
        {#each blockStyles as { id, label } (id)}
          <button
            aria-pressed={id === block}
            style={sample(id, setup)}
            onclick={() => {
              close();
              setBlock(id);
            }}>{label}</button
          >
        {/each}
      </div>
    {/snippet}
  </Popover>
  <FontPicker
    label="Tipo de letra"
    value={style.fontFamily ?? ""}
    name={fontOf(style.fontFamily || setup.font).label}
    base="{fontOf(setup.font).label} (la del documento)"
    more={fonts.slice(1, 4)}
    onchange={setFont}
  />
  <select aria-label="Tamaño" value={fontSize} onchange={(e) => setSize(e.currentTarget.value)}>
    <option value="">Auto</option>
    {#each sizes as size (size)}<option value="{size}px">{size}</option>{/each}
  </select>
  <i></i>
  <ToolButton label="Negrita (Ctrl+B)" icon={Bold} pressed={live()?.isActive("bold")} onclick={() => toggle("bold")} />
  <ToolButton label="Cursiva (Ctrl+I)" icon={Italic} pressed={live()?.isActive("italic")} onclick={() => toggle("italic")} />
  <ToolButton label="Subrayado (Ctrl+U)" icon={Underline} pressed={live()?.isActive("underline")} onclick={() => toggle("underline")} />
  <ToolButton label="Tachado (Ctrl+Mayús+S)" icon={Strikethrough} pressed={live()?.isActive("strike")} onclick={() => toggle("strike")} />
  <ToolButton label="Subíndice (Ctrl+,)" icon={Subscript} pressed={live()?.isActive("subscript")} onclick={() => editor.chain().focus().unsetSuperscript().toggleSubscript().run()} />
  <ToolButton label="Superíndice (Ctrl+.)" icon={Superscript} pressed={live()?.isActive("superscript")} onclick={() => editor.chain().focus().unsetSubscript().toggleSuperscript().run()} />
  {@render colors()}
  <ToolButton label="Quitar formato (Ctrl+Espacio)" icon={RemoveFormatting} onclick={clearFormat} />
  <ToolButton
    label="Copiar formato: después selecciona el texto que lo recibe"
    icon={Paintbrush}
    pressed={!!brush}
    onclick={() => (brush = brush ? null : marksHere(editor))}
  />
  <Menu label="Mayúsculas y minúsculas" items={cases.map(({ label, change }) => ({ label, onselect: () => changeCase(editor, change) }))}>
    {#snippet trigger()}<CaseSensitive size={18} />{/snippet}
  </Menu>
  <i></i>
  {#each alignments as { value, label, icon } (value)}
    <ToolButton
      {label}
      {icon}
      disabled={!!image && value === "justify"}
      pressed={image
        ? (image.align ?? "left") === value
        : value === "left"
        ? !["center", "right", "justify"].some((a) => live()?.isActive({ textAlign: a }))
        : live()?.isActive({ textAlign: value })}
      onclick={() => (image ? editor.chain().focus().updateAttributes("image", { align: value }) : editor.chain().focus().setTextAlign(value)).run()}
    />
  {/each}
  <select
    aria-label="Interlineado"
    title="Interlineado"
    value={String(spacing ?? "")}
    onchange={(e) => editor.chain().focus().setLineSpacing(Number(e.currentTarget.value) || null).run()}
  >
    <option value="">Interlineado</option>
    {#each [1, 1.15, 1.5, 2, 2.5] as value (value)}<option value={String(value)}>{value.toLocaleString("es")}</option>{/each}
  </select>
  <i></i>
  <ToolButton label="Lista (Ctrl+Mayús+8)" icon={List} pressed={live()?.isActive("bulletList")} onclick={() => editor.chain().focus().toggleBulletList().run()} />
  <ToolButton label="Lista numerada (Ctrl+Mayús+7)" icon={ListOrdered} pressed={live()?.isActive("orderedList")} onclick={() => editor.chain().focus().toggleOrderedList().run()} />
  <ToolButton label="Lista de tareas (Ctrl+Mayús+9)" icon={ListTodo} pressed={live()?.isActive("taskList")} onclick={() => editor.chain().focus().toggleTaskList().run()} />
  <ToolButton label="Reducir sangría (Mayús+Tab)" icon={IndentDecrease} onclick={() => editor.chain().focus().indent(-1).run()} />
  <ToolButton label="Aumentar sangría (Tab)" icon={IndentIncrease} onclick={() => editor.chain().focus().indent(1).run()} />
  <ToolButton label="Cita (Ctrl+Mayús+B)" icon={Quote} pressed={live()?.isActive("blockquote")} onclick={() => editor.chain().focus().toggleBlockquote().run()} />
  <i></i>
  <ToolButton label="Buscar y reemplazar (Ctrl+F)" icon={Search} pressed={!!find} onclick={() => (find = find ? null : { search: "", replace: "" })} />
{/snippet}

{#snippet insertTools()}
  <TablePicker onpick={(rows, cols) => editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()} />
  <ToolButton label="Imagen" icon={ImageIcon} onclick={() => pickImage().then(insertImage)} />
  <ToolButton label="Enlace (Ctrl+K)" icon={Link} pressed={live()?.isActive("link")} onclick={() => (link = editor.getAttributes("link").href ?? "")} />
  <i></i>
  <ToolButton label="Línea horizontal" icon={Minus} onclick={() => editor.chain().focus().setHorizontalRule().run()} />
  <ToolButton label="Salto de página (Ctrl+Intro)" icon={SeparatorHorizontal} onclick={() => editor.chain().focus().insertPageBreak().run()} />
  <ToolButton label="Índice con los títulos del documento" icon={BookOpenText} onclick={() => editor.chain().focus().insertToc().run()} />
  <i></i>
  <ToolButton label="Cuadro destacado" icon={SquareDashed} pressed={!!callout} onclick={() => editor.chain().focus().toggleCallout().run()} />
  {#if callout}
    <ColorPicker label="Color del cuadro" icon={PaintBucket} value={callout} onchange={(color) => editor.chain().focus().setCalloutColor(color ?? CALLOUT).run()} />
  {/if}
  <ToolButton label="Bloque de código" icon={CodeXml} pressed={live()?.isActive("codeBlock")} onclick={() => editor.chain().focus().toggleCodeBlock().run()} />
  <i></i>
  <ToolButton label="Fecha de hoy" icon={CalendarPlus} onclick={() => editor.chain().focus().insertContent(today()).run()} />
  <Popover label="Símbolos" icon>
    {#snippet trigger()}<Omega size={16} />{/snippet}
    {#snippet children(close)}
      <div class="symbols">
        {#each symbols as symbol (symbol)}
          <button
            onclick={() => {
              close();
              editor.chain().focus().insertContent(symbol).run();
            }}>{symbol}</button
          >
        {/each}
      </div>
    {/snippet}
  </Popover>
{/snippet}

{#snippet pageTools()}
  <Popover label="Estilo del documento">
    {#snippet trigger()}<Palette size={16} />Estilo<ChevronDown size={12} />{/snippet}
    {#snippet children(close)}
      <div class="page-looks">
        {#each pageLooks as { label, look } (label)}
          <button
            aria-pressed={look.font === setup.font && look.titles === setup.titles && look.accent === setup.accent}
            onclick={() => {
              close();
              configure(look);
            }}
          >
            <strong style:font-family={look.titles || "inherit"} style:color={look.accent}>{label}</strong>
            <span style:font-family={look.font || "inherit"}>El texto del documento</span>
          </button>
        {/each}
      </div>
    {/snippet}
  </Popover>
  <FontPicker label="Letra del texto" value={setup.font} name={fontOf(setup.font).label} base="Inter" more={fonts.slice(1, 4)} onchange={(font) => configure({ font })} />
  <FontPicker
    label="Letra de los títulos"
    value={setup.titles}
    name={fontOf(setup.titles || setup.font).label}
    base="La misma que el texto"
    more={fonts.slice(1, 4)}
    onchange={(titles) => configure({ titles })}
  />
  <ColorPicker label="Color de los títulos" icon={Baseline} none="Automático" value={setup.accent} onchange={(accent) => configure({ accent })} />
  <ColorPicker label="Color de la página" icon={PaintBucket} none="Blanco" value={setup.paper} onchange={(paper) => configure({ paper: paper === "#ffffff" ? null : paper })} />
  <i></i>
  <select aria-label="Tamaño del papel" value={setup.size} onchange={(e) => configure({ size: e.currentTarget.value as PageSetup["size"] })}>
    <option value="A4">A4</option>
    <option value="A5">A5</option>
    <option value="LETTER">Carta</option>
  </select>
  <select aria-label="Orientación" value={setup.landscape ? "h" : "v"} onchange={(e) => configure({ landscape: e.currentTarget.value === "h" })}>
    <option value="v">Vertical</option>
    <option value="h">Horizontal</option>
  </select>
  <select aria-label="Márgenes" value={String(setup.margin)} onchange={(e) => configure({ margin: Number(e.currentTarget.value) })}>
    <option value="13">Márgenes estrechos</option>
    <option value="23">Márgenes normales</option>
    <option value="35">Márgenes anchos</option>
  </select>
  <i></i>
  <label class="check"><input type="checkbox" checked={setup.numbers} onchange={(e) => configure({ numbers: e.currentTarget.checked })} />Números de página</label>
  <input class="header" aria-label="Encabezado de página" placeholder="Encabezado de cada página" value={setup.header} oninput={(e) => configure({ header: e.currentTarget.value })} />
  <i></i>
  <ToolButton label="Esquema del documento" icon={ListTree} pressed={outline} onclick={() => (outline = !outline)} />
{/snippet}

{#snippet reviewTools()}
  <select
    aria-label="Idioma del corrector"
    value={setup.language}
    onchange={(e) => {
      const language = e.currentTarget.value;
      configure({ language });
      checker?.use(language).catch(toastError);
    }}
  >
    <option value="">Sin corrector</option>
    {#each languages as { code, label } (code)}<option value={code}>{label}</option>{/each}
  </select>
  {#if setup.language}
    <Button variant="ghost" disabled={!mistakes} onclick={nextMistake}>
      <SpellCheck size={16} />{mistakes ? "Siguiente falta" : "Sin faltas de ortografía"}
    </Button>
    {#if mistakes}<span class="count" role="status">{mistakes === 1 ? "1 palabra marcada" : `${mistakes} palabras marcadas`}</span>{/if}
  {/if}
  <i></i>
  <ToolButton label="Buscar y reemplazar (Ctrl+F)" icon={Search} pressed={!!find} onclick={() => (find = find ? null : { search: "", replace: "" })} />
{/snippet}

{#snippet tableTools()}
  <Popover label="Estilo de la tabla">
    {#snippet trigger()}Estilo<ChevronDown size={12} />{/snippet}
    {#snippet children(close)}
      <div class="looks">
        {#each looks as { label, look } (label)}
          <button
            onclick={() => {
              close();
              editor.chain().focus().updateAttributes("table", look).run();
            }}
          >
            <table
              data-borders={look.borders}
              data-striped={look.striped ? "" : undefined}
              style:--table-head={look.color ?? "var(--bg-active)"}
              style:--table-stripe={look.color ? `color-mix(in srgb, ${look.color} 22%, transparent)` : "var(--bg-hover)"}
            >
              <tbody>
                <tr>{#each { length: 3 }}<th></th>{/each}</tr>
                {#each { length: 3 }}<tr>{#each { length: 3 }}<td></td>{/each}</tr>{/each}
              </tbody>
            </table>
            {label}
          </button>
        {/each}
      </div>
    {/snippet}
  </Popover>
  <ColorPicker
    label="Color de la tabla"
    icon={PanelTop}
    none="Gris"
    value={look.color ?? null}
    onchange={(color) => editor.chain().focus().updateAttributes("table", { color }).run()}
  />
  <select aria-label="Bordes" value={look.borders ?? "grid"} onchange={(e) => editor.chain().focus().updateAttributes("table", { borders: e.currentTarget.value }).run()}>
    <option value="grid">Todos los bordes</option>
    <option value="rows">Solo entre filas</option>
    <option value="none">Sin bordes</option>
  </select>
  <label class="check">
    <input type="checkbox" checked={!!look.striped} onchange={(e) => editor.chain().focus().updateAttributes("table", { striped: e.currentTarget.checked }).run()} />Filas alternas
  </label>
  <i></i>
  <ColorPicker
    label="Color de la celda"
    icon={PaintBucket}
    none="Sin color"
    value={cell.background ?? null}
    onchange={(color) => editor.chain().focus().setCellAttribute("background", color).run()}
  />
  <Menu
    label="Posición del texto en la celda"
    items={[
      { label: "Texto arriba", onselect: () => editor.chain().focus().setCellAttribute("valign", null).run() },
      { label: "Texto en el centro", onselect: () => editor.chain().focus().setCellAttribute("valign", "middle").run() },
      { label: "Texto abajo", onselect: () => editor.chain().focus().setCellAttribute("valign", "bottom").run() },
    ]}
  >
    {#snippet trigger()}<AlignVerticalJustifyCenter size={16} />{/snippet}
  </Menu>
  <i></i>
  <ToolButton label="Fila de encabezado" icon={PanelTop} onclick={() => editor.chain().focus().toggleHeaderRow().run()} />
  <ToolButton label="Columna de encabezado" icon={PanelLeft} onclick={() => editor.chain().focus().toggleHeaderColumn().run()} />
  <ToolButton label="Combinar o dividir celdas" icon={TableCellsMerge} disabled={!live()?.can().mergeOrSplit()} onclick={() => editor.chain().focus().mergeOrSplit().run()} />
  <ToolButton label="Igualar columnas" icon={Columns3} onclick={() => evenColumns(editor)} />
  <ToolButton label="Ordenar de la A a la Z" icon={ArrowDownAZ} disabled={!live() || !canSort(editor)} onclick={() => sortRows(editor, false)} />
  <ToolButton label="Ordenar de la Z a la A" icon={ArrowUpAZ} disabled={!live() || !canSort(editor)} onclick={() => sortRows(editor, true)} />
  <i></i>
  <ToolButton label="Eliminar tabla" icon={Trash2} onclick={() => editor.chain().focus().deleteTable().run()} />
{/snippet}

<EditorFrame {session} home="/writer">
  {#snippet actions()}
    <CircleButton active={!!assistant} onclick={toggleCircle} />
    <Menu
      label="Exportar"
      variant="secondary"
      items={[
        { label: "PDF", onselect: () => save("pdf", () => toPdf(editor.getJSON(), title, setup).then(renderPdf)) },
        { label: "Word (.docx)", onselect: () => save("docx", () => toDocx(editor.getJSON(), title, setup)) },
        {
          label: "Página web (.html)",
          onselect: () =>
            save("html", async () => {
              const html = editor.getHTML();
              return new TextEncoder().encode(toHtmlFile(title, html, setup, await embedFonts(usedFonts(html, setup))));
            }),
        },
      ]}
    >
      {#snippet trigger()}<Download size={15} />Exportar{/snippet}
    </Menu>
  {/snippet}

  <div class="tools" inert={!!assistant}>
    <Ribbon
      accent="var(--app-writer)"
      {fixed}
      tabs={[
        { label: "Inicio", tools: homeTools },
        { label: "Insertar", tools: insertTools },
        { label: "Página", tools: pageTools },
        { label: "Revisar", tools: reviewTools },
        ...(inTable ? [{ label: "Tabla", tools: tableTools, contextual: true }] : []),
      ]}
    />
  </div>

  {#if find}
    <form
      class="find"
      role="search"
      onsubmit={(e) => {
        e.preventDefault();
        runSearch(findNext);
      }}
    >
      <input placeholder="Buscar" aria-label="Buscar" bind:value={find.search} {@attach (box) => box.focus()} />
      <span role="status">{find.search ? (matches === 1 ? "1 resultado" : `${matches} resultados`) : ""}</span>
      <ToolButton label="Anterior" icon={ChevronUp} disabled={!matches} onclick={() => runSearch(findPrev)} />
      <ToolButton label="Siguiente" icon={ChevronDown} disabled={!matches} onclick={() => runSearch(findNext)} />
      <input placeholder="Reemplazar por" aria-label="Reemplazar por" bind:value={find.replace} />
      <Button disabled={!matches} onclick={() => runSearch(replaceNext)}>Reemplazar</Button>
      <Button disabled={!matches} onclick={() => runSearch(replaceAll)}>Todo</Button>
      <ToolButton label="Cerrar búsqueda" icon={X} onclick={closeFind} />
    </form>
  {/if}

  <div class="work">
    {#if outline}
      <nav aria-label="Esquema">
        {#each headings as { text, level, pos } (pos)}
          <button style:padding-left="{8 + (level - 1) * 12}px" onclick={() => jumpTo(editor, pos)}>{text}</button>
        {:else}
          <p>Los títulos del documento aparecerán aquí.</p>
        {/each}
      </nav>
    {/if}
    <div class="scroll" bind:this={scroller}>
      <div
        class={["page", { brush }]}
        bind:this={page}
        style:--page-width="{setup.landscape ? 1080 : setup.size === "A5" ? 620 : 816}px"
        style:--doc-font={setup.font || null}
        style:--doc-titles={setup.titles || setup.font || null}
        style:--doc-accent={setup.accent}
        style:background={setup.paper}
        style:color={setup.paper && inkOn(setup.paper)}
        style:zoom={shownZoom}
        {oncontextmenu}
        onpointerup={() => brush && setTimeout(paint)}
        role="none"
      >
        <div bind:this={element}></div>
        {#if assistant}
          <CircleOverlay {assistant} />
        {:else if live() && page}
          <TableHandles
            editor={live()!}
            {revision}
            {page}
            zoom={shownZoom}
            onmenu={(e, axis) => {
              const { left, bottom } = (e.currentTarget as HTMLElement).getBoundingClientRect();
              menu = { x: left, y: bottom + 4, items: axis === "row" ? rowItems() : columnItems() };
            }}
          />
        {/if}
      </div>
      {#if live() && scroller && !assistant && !find && !brush}
        <SelectionBar editor={live()!} {revision} {scroller}>
          <ToolButton label="Negrita" icon={Bold} pressed={live()?.isActive("bold")} onclick={() => toggle("bold")} />
          <ToolButton label="Cursiva" icon={Italic} pressed={live()?.isActive("italic")} onclick={() => toggle("italic")} />
          <ToolButton label="Subrayado" icon={Underline} pressed={live()?.isActive("underline")} onclick={() => toggle("underline")} />
          <i></i>
          {@render colors()}
          <i></i>
          <ToolButton label="Letra más pequeña" icon={AArrowDown} onclick={() => resize(-1)} />
          <ToolButton label="Letra más grande" icon={AArrowUp} onclick={() => resize(1)} />
          <ToolButton label="Enlace" icon={Link} onclick={() => (link = editor.getAttributes("link").href ?? "")} />
        </SelectionBar>
      {/if}
    </div>
    {#if assistant}<AssistantPanel {assistant} onclose={toggleCircle} />{/if}
  </div>
  <footer>
    {#if count}
      <Popover label="Recuento de palabras">
        {#snippet trigger()}{count.selected ? `${count.selected} de ` : ""}{count.words} {count.words === 1 ? "palabra" : "palabras"}{/snippet}
        {#snippet children()}
          <dl>
            <dt>Palabras</dt><dd>{count.words}</dd>
            <dt>Caracteres</dt><dd>{count.letters}</dd>
            <dt>Sin espacios</dt><dd>{count.plain}</dd>
            <dt>Párrafos</dt><dd>{count.paragraphs}</dd>
            <dt>Tiempo de lectura</dt><dd>{count.minutes} min</dd>
          </dl>
        {/snippet}
      </Popover>
    {/if}
    {#if brush}<span role="status">Selecciona el texto que recibe el formato. Esc para cancelar.</span>{/if}
    <div class="zoom" inert={!!assistant}>
      <ToolButton label="Reducir la página (Ctrl+-)" icon={Minus} disabled={shownZoom <= 0.5} onclick={() => setZoom(zoom - 0.1)} />
      <Button variant="ghost" title="Tamaño real (Ctrl+0)" onclick={() => setZoom(1)}>{Math.round(shownZoom * 100)} %</Button>
      <ToolButton label="Ampliar la página (Ctrl++)" icon={Plus} disabled={shownZoom >= 2} onclick={() => setZoom(zoom + 0.1)} />
    </div>
  </footer>
</EditorFrame>
<ContextMenu bind:menu />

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
  .tools[inert] {
    opacity: 0.45;
  }
  .find {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 5px var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  .find span {
    min-width: 84px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .find input,
  .header {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: inherit;
  }
  .header {
    width: 200px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 6px;
    font-size: var(--text-sm);
  }
  .symbols {
    display: grid;
    grid-template-columns: repeat(9, 28px);
    padding: 4px;
  }
  .symbols button {
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    font-size: var(--text-lg);
  }
  .symbols button:hover,
  .looks button:hover,
  .page-looks button:hover,
  nav button:hover {
    background: var(--bg-hover);
  }
  .looks {
    display: grid;
    grid-template-columns: repeat(4, 84px);
    gap: 4px;
    padding: 4px;
  }
  .looks button {
    display: grid;
    gap: 6px;
    justify-items: center;
    padding: 8px 4px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-xs);
  }
  .looks table {
    width: 64px;
  }
  .looks :is(td, th) {
    height: 10px;
    padding: 0;
  }
  .style-name {
    width: 96px;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
  }
  .styles {
    display: grid;
    width: 270px;
    padding: 4px;
    border-radius: var(--radius-md);
    background: #fff;
    color: #1b1c1f;
    font-size: 16px;
  }
  .styles button {
    padding: 6px 10px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    font: inherit;
    line-height: 1.25;
    text-align: left;
  }
  .styles button:hover,
  .styles button:focus-visible,
  .styles [aria-pressed="true"] {
    background: #0f111412;
  }
  .count {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .page-looks {
    display: grid;
    grid-template-columns: repeat(2, 180px);
    gap: 4px;
    padding: 4px;
  }
  .page-looks button {
    display: grid;
    gap: 2px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: #fff;
    color: #1b1c1f;
    text-align: left;
  }
  .page-looks strong {
    font-size: 19px;
    line-height: 1.3;
  }
  .page-looks span {
    font-size: var(--text-xs);
  }
  .page-looks [aria-pressed="true"] {
    outline: 2px solid var(--focus);
  }
  .work {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 210px;
    padding: var(--space-3) var(--space-2);
    border-right: 1px solid var(--border);
    overflow-y: auto;
  }
  nav button {
    flex: none;
    height: 28px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    color: var(--text-muted);
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  nav p {
    padding: 0 8px;
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .scroll {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    background: var(--bg-sidebar);
  }
  /* Paper is white in every theme, so that colors look as they will in the PDF. */
  .page {
    position: relative;
    color-scheme: light;
    color: var(--text);
    width: min(var(--page-width), 100% - 32px);
    min-height: calc(100% - 48px);
    margin: 24px auto;
    padding: clamp(24px, 6vw, 72px);
    border-radius: 3px;
    background: var(--bg);
    box-shadow: 0 0 0 1px var(--border);
  }
  .brush :global(.tiptap) {
    cursor: copy;
  }
  footer {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    height: 32px;
    padding: 0 var(--space-2);
    border-top: 1px solid var(--border);
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  footer :global(button) {
    height: 24px;
    font-size: var(--text-xs);
  }
  .zoom {
    display: flex;
    align-items: center;
    margin-left: auto;
  }
  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 6px 24px;
    margin: 0;
    padding: 8px 10px;
    font-size: var(--text-sm);
  }
  dt {
    color: var(--text-muted);
  }
  dd {
    margin: 0;
    font-weight: 520;
    text-align: right;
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
      font-family: var(--doc-font, inherit);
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
      font-family: var(--doc-titles, inherit);
      line-height: 1.25;
      color: var(--doc-accent, inherit);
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
    .misspelled {
      text-decoration: underline wavy #d3382c 1px;
      text-underline-offset: 3px;
      text-decoration-skip-ink: none;
    }
    [data-callout] {
      margin: 1em 0;
      padding: 14px 18px;
      border-radius: 8px;
    }
    [data-callout] > :first-child {
      margin-top: 0;
    }
    [data-callout] > :last-child {
      margin-bottom: 0;
    }
    [data-callout] :is(h1, h2, h3) {
      color: inherit;
    }
    [data-toc] {
      margin: 0 0 1em;
      padding: 12px 16px;
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text-muted);
      user-select: none;
      -webkit-user-select: none;
    }
    [data-toc] a {
      display: block;
      color: inherit;
      cursor: pointer;
    }
    [data-toc] a:hover {
      color: var(--focus);
    }
    [data-toc] [data-level="2"] {
      padding-left: 20px;
    }
    [data-toc] [data-level="3"] {
      padding-left: 40px;
    }
    [data-resize-container]:has([data-align="center"]) {
      justify-content: center;
    }
    [data-resize-container]:has([data-align="right"]) {
      justify-content: flex-end;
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
    /* The looks come from tableCss. These are its defaults in this theme, and the room for the handles. */
    table {
      --table-line: var(--border-strong);
      --table-head: var(--bg-hover);
      --table-stripe: var(--bg-hover);
      margin: 1.3em 0 1.7em;
      table-layout: fixed;
    }
    td,
    th {
      position: relative;
    }
    [data-page-break] {
      height: 0;
      margin: 1.6em 0;
      border-top: 1px dashed var(--border-strong);
      font-size: var(--text-xs);
      line-height: 0;
      color: var(--text-muted);
      text-align: center;
    }
    [data-page-break]::before {
      padding: 0 10px;
      background: var(--bg);
      content: "Salto de página";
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
    .replaced {
      background: color-mix(in srgb, var(--danger) 9%, transparent);
      text-decoration: line-through;
      text-decoration-color: var(--danger);
      opacity: 0.65;
    }
    .proposed {
      margin: 0.6em -12px;
      padding: 10px 12px 4px;
      border-left: 3px solid var(--ai);
      border-radius: 3px;
      background: color-mix(in srgb, var(--ai) 9%, transparent);
    }
    .proposed > *:first-child {
      margin-top: 0;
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
