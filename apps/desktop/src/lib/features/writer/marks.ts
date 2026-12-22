import { commands, Extension, Node, type Editor } from "@tiptap/core";
import type { Node as DocNode } from "@tiptap/pm/model";
import { inkOn } from "$lib/colors";
import { typefaces } from "$lib/typefaces";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    spacing: { setLineSpacing: (value: number | null) => ReturnType };
    pageBreak: { insertPageBreak: () => ReturnType };
    indent: { indent: (by: 1 | -1) => ReturnType };
    callout: { toggleCallout: () => ReturnType; setCalloutColor: (color: string) => ReturnType };
    toc: { insertToc: () => ReturnType };
  }
}

/** Fonts that look the same on every system, with what each one becomes in PDF and Word files. */
export const fonts = [
  { label: "Inter", css: "", pdf: "Roboto", word: "Calibri" },
  { label: "Helvetica", css: 'Helvetica, Arial, "Liberation Sans", sans-serif', pdf: "Helvetica", word: "Arial" },
  { label: "Times", css: '"Times New Roman", Times, "Liberation Serif", serif', pdf: "Times", word: "Times New Roman" },
  { label: "Courier", css: '"Courier New", Courier, "Liberation Mono", monospace', pdf: "Courier", word: "Courier New" },
  ...typefaces.map(({ name, css }) => ({ label: name, css, pdf: name, word: name })),
];
/** The font for a value of `font-family`. Any other name is a font installed on the computer. */
export function fontOf(css: string | null | undefined): (typeof fonts)[number] {
  if (!css) return fonts[0];
  const name = css.split(",")[0].replaceAll(/["']/g, "").trim();
  return fonts.find((f) => f.css === css || f.label === name) ?? { label: name, css, pdf: name, word: name };
}

/** Looks for a paragraph, besides the headings. Sizes are times the one of normal text. */
export interface TextStyle {
  id: string;
  label: string;
  size: number;
  /** Uses the font of the headings. */
  titles?: boolean;
  /** Uses the color of the headings, or gray. */
  color?: "accent" | "muted";
  bold?: boolean;
  italic?: boolean;
  upper?: boolean;
  center?: boolean;
  line: number;
  /** Space above and below, times its own size. */
  space: [above: number, below: number];
}
export const textStyles: TextStyle[] = [
  { id: "title", label: "Título del documento", size: 2.6, titles: true, color: "accent", bold: true, line: 1.15, space: [0, 0.2] },
  { id: "subtitle", label: "Subtítulo", size: 1.3, color: "muted", line: 1.4, space: [0, 1.1] },
  { id: "lead", label: "Entradilla", size: 1.18, line: 1.55, space: [0, 0.8] },
  { id: "label", label: "Etiqueta", size: 0.8, color: "accent", bold: true, upper: true, line: 1.4, space: [0.6, 0.4] },
  { id: "pull", label: "Frase destacada", size: 1.6, titles: true, color: "accent", italic: true, center: true, line: 1.35, space: [0.8, 0.8] },
  { id: "note", label: "Nota pequeña", size: 0.82, color: "muted", line: 1.5, space: [0, 0.6] },
];
export const styleOf = (id: string | null | undefined) => textStyles.find((s) => s.id === id);

export const Looks = Extension.create({
  name: "looks",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          look: {
            default: null,
            // What follows a title is normal text.
            keepOnSplit: false,
            parseHTML: (e) => styleOf(e.getAttribute("data-look"))?.id ?? null,
            renderHTML: ({ look }) => look && { "data-look": look },
          },
        },
      },
    ];
  },
});

export const LineSpacing = Extension.create({
  name: "spacing",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          lineSpacing: {
            default: null,
            parseHTML: (e) => parseFloat(e.style.lineHeight) || null,
            renderHTML: ({ lineSpacing }) => lineSpacing && { style: `line-height: ${lineSpacing}` },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setLineSpacing:
        (value) =>
        ({ commands }) =>
          ["paragraph", "heading"].map((type) => commands.updateAttributes(type, { lineSpacing: value })).some(Boolean),
    };
  },
});

const MAX_INDENT = 8;
/** Pixels of each step. */
export const INDENT = 32;

/** Moves whole paragraphs to the right. In a list, it moves the item to another level. */
export const Indent = Extension.create({
  name: "indent",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (e) => Math.min(MAX_INDENT, Math.round(parseFloat(e.style.marginLeft) / INDENT) || 0),
            renderHTML: ({ indent }) => indent && { style: `margin-left: ${indent * INDENT}px` },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      indent:
        (by) =>
        ({ editor, commands, state, tr, dispatch }) => {
          for (const item of ["listItem", "taskItem"]) {
            if (editor.isActive(item)) return by > 0 ? commands.sinkListItem(item) : commands.liftListItem(item);
          }
          let changed = false;
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (node.attrs.indent === undefined) return;
            const indent = Math.max(0, Math.min(MAX_INDENT, node.attrs.indent + by));
            if (indent === node.attrs.indent) return;
            changed = true;
            if (dispatch) tr.setNodeAttribute(pos, "indent", indent);
          });
          return changed;
        },
    };
  },
  addKeyboardShortcuts() {
    /** Only at the start of a paragraph: in tables and lists, these keys already do something. */
    const step = (by: 1 | -1) => () => {
      const { editor } = this;
      if (editor.isActive("table") || editor.isActive("listItem") || editor.isActive("taskItem") || editor.isActive("codeBlock")) return false;
      const { empty, $from } = editor.state.selection;
      return (!empty || $from.parentOffset === 0) && editor.commands.indent(by);
    };
    return { Tab: step(1), "Shift-Tab": step(-1) };
  },
});

export const CALLOUT = "#d9e5fd";

/** A box with a background, to make something stand out. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      color: {
        default: CALLOUT,
        parseHTML: (e) => e.getAttribute("data-callout") || CALLOUT,
        renderHTML: ({ color }) => ({ "data-callout": color, style: `background-color: ${color}; color: ${inkOn(color)}` }),
      },
    };
  },
  parseHTML: () => [{ tag: "div[data-callout]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", HTMLAttributes, 0],
  addCommands() {
    return {
      toggleCallout:
        () =>
        ({ commands }) =>
          commands.toggleWrap(this.name),
      setCalloutColor:
        (color) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, { color }),
    };
  },
});

/** The ones inside boxes are not parts of the document. */
export function headingsOf(doc: DocNode) {
  const list: { text: string; level: number; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "heading" && node.textContent.trim()) list.push({ text: node.textContent, level: node.attrs.level, pos });
    return !node.isTextblock && node.type.name !== "callout";
  });
  return list;
}
export function jumpTo(editor: Editor, pos: number) {
  editor.chain().focus().setTextSelection(pos + 1).run();
  (editor.view.nodeDOM(pos) as HTMLElement).scrollIntoView({ block: "center", behavior: "smooth" });
}

/** A table of contents, made from the headings each time they change. */
export const Toc = Node.create({
  name: "toc",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-toc]" }],
  renderHTML: () => ["div", { "data-toc": "" }],
  addCommands() {
    return {
      insertToc:
        () =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name }, { type: "paragraph" }]),
    };
  },
  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement("div");
      dom.dataset.toc = "";
      dom.contentEditable = "false";
      let shown = "";
      const draw = () => {
        const headings = headingsOf(editor.state.doc);
        const next = JSON.stringify(headings.map((h) => [h.text, h.level]));
        if (next === shown) return;
        shown = next;
        dom.replaceChildren(
          ...headings.map(({ text, level }, i) => {
            const line = document.createElement("a");
            line.dataset.level = String(level);
            line.textContent = text;
            // Positions change with every edit, so they are looked up when needed.
            line.onclick = () => jumpTo(editor, headingsOf(editor.state.doc)[i].pos);
            return line;
          }),
        );
        if (!headings.length) dom.textContent = "Aquí aparecerán los títulos del documento.";
      };
      draw();
      editor.on("update", draw);
      return { dom, ignoreMutation: () => true, destroy: () => void editor.off("update", draw) };
    };
  },
});

/** What follows starts on a new page when exported to PDF or printed from the browser. */
export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "", style: "break-after: page" }],
  addCommands() {
    return {
      insertPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent([{ type: this.name }, { type: "paragraph" }]).run(),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Enter": () => this.editor.commands.insertPageBreak() };
  },
});

/**
 * The focus command of the library waits for the next frame. On a slow computer the user may already be
 * writing in a field by then, such as the one to search, and the rest of the word would go to the document.
 */
export const PoliteFocus = Extension.create({
  name: "politeFocus",
  addCommands() {
    return {
      focus: (position, options) => (props) => {
        const { view } = props;
        const before = document.activeElement;
        const focus = () => {
          const now = document.activeElement;
          const field = now !== before && !view.dom.contains(now) && now?.matches("input, textarea, select");
          if (!field) view.focus();
        };
        return commands.focus(position, options)({ ...props, view: Object.create(view, { focus: { value: focus } }) });
      },
    };
  },
});
