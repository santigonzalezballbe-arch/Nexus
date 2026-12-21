import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { DOMParser as Reader, DOMSerializer, Fragment, type Node, type Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Picked } from "$lib/ai/assistant.svelte";
import { circled, circledWords, contentBox, partNote, type Box, type Point } from "$lib/ai/circle";

const key = new PluginKey<DecorationSet>("proposal");

/** Draws a proposal in the document, next to what it replaces, without being part of it. */
export const proposals = () =>
  new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, shown) => tr.getMeta(key) ?? shown.map(tr.mapping, tr.doc),
    },
    props: { decorations: (state) => key.getState(state) },
  });

const names: Record<string, string> = {
  paragraph: "Párrafo", heading: "Título", table: "Tabla", image: "Imagen", bulletList: "Lista",
  orderedList: "Lista numerada", taskList: "Lista de tareas", blockquote: "Cita", codeBlock: "Bloque de código",
  horizontalRule: "Línea", pageBreak: "Salto de página",
};

/** Text around the selection that goes with it. */
const NEARBY = 1500;

/** HTML with short names for the images, which are too long to send. */
function toHtml(content: Fragment, schema: Schema) {
  const page = document.implementation.createHTMLDocument();
  page.body.append(DOMSerializer.fromSchema(schema).serializeFragment(content, { document: page }));
  const images = new Map<string, string>();
  for (const image of page.querySelectorAll("img")) {
    const name = `image-${images.size + 1}`;
    images.set(name, image.getAttribute("src") ?? "");
    image.setAttribute("src", name);
  }
  return { html: page.body.innerHTML, images };
}
/** Reads HTML from outside. What the document cannot have, such as scripts, is left out. */
function toContent(html: string, images: Map<string, string>, schema: Schema): Fragment {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const image of body.querySelectorAll("img")) {
    const src = images.get(image.getAttribute("src") ?? "");
    if (src) image.setAttribute("src", src);
    else image.remove();
  }
  // An empty answer deletes the selection.
  if (!body.textContent?.trim() && !body.querySelector("img, table, hr, [data-page-break]")) return Fragment.empty;
  return Reader.fromSchema(schema).parse(body).content;
}

export function pick(editor: Editor, title: string, path: Point[], onedit: (from: number, to: number) => void): Picked | null {
  const { view, schema } = editor;
  const { doc } = view.state;
  const blocks: { value: { node: Node; from: number; dom: Element }; box: Box }[] = [];
  doc.forEach((node, from) => {
    const dom = view.nodeDOM(from) as Element;
    blocks.push({ value: { node, from, dom }, box: contentBox(dom) });
  });
  let hits = circled(blocks, path);
  // Empty lines around the text are not what was circled.
  const full = hits.filter(({ node }) => !node.isTextblock || node.content.size);
  if (full.length) hits = full;
  if (!hits.length) return null;
  const first = hits[0];
  const last = hits[hits.length - 1];
  const from = first.from;
  const to = last.from + last.node.nodeSize;
  const picked = blocks.map((b) => b.value).filter((b) => b.from >= from && b.from < to);
  const { html, images } = toHtml(doc.slice(from, to).content, schema);

  const outline: string[] = [];
  doc.forEach((node) => {
    if (node.type.name === "heading") outline.push(`${"#".repeat(node.attrs.level)} ${node.textContent}`);
  });
  const near = (start: number, end: number) => doc.textBetween(Math.max(0, start), Math.min(doc.content.size, end), "\n").trim();
  const before = near(from - NEARBY, from);
  const after = near(to, to + NEARBY);
  const context = [
    `File: ${title}`,
    outline.length && `Headings of the document:\n${outline.join("\n").slice(0, 4000)}`,
    before && `Before the selection:\n${before}`,
    after && `After the selection:\n${after}`,
    partNote(circledWords(picked.map((b) => b.dom), path)),
  ];

  const draw = (decorations: Decoration[]) => view.dispatch(view.state.tr.setMeta(key, DecorationSet.create(view.state.doc, decorations)));
  let proposal = Fragment.empty;
  let shown = false;
  return {
    app: "writer",
    label: picked.length === 1 ? (names[picked[0].node.type.name] ?? "Bloque") : `${picked.length} bloques`,
    selection: html,
    context: context.filter(Boolean).join("\n\n"),
    boxes: () => (shown ? [] : picked.map(({ from }) => (view.nodeDOM(from) as Element).getBoundingClientRect())),
    show(content) {
      proposal = toContent(String(content), images, schema);
      const added = document.createElement("div");
      added.className = "proposed";
      added.append(DOMSerializer.fromSchema(schema).serializeFragment(proposal));
      draw([
        ...picked.map(({ node, from }) => Decoration.node(from, from + node.nodeSize, { class: "replaced" })),
        ...(proposal.size ? [Decoration.widget(to, added, { side: 1 })] : []),
      ]);
      shown = true;
      added.scrollIntoView({ block: "nearest" });
      return proposal.textBetween(0, proposal.size, " ");
    },
    hide() {
      shown = false;
      draw([]);
    },
    accept() {
      const { tr } = view.state;
      if (proposal.size) tr.replaceWith(from, to, proposal);
      else tr.delete(from, to);
      view.dispatch(closeHistory(tr).setMeta(key, DecorationSet.empty));
    },
    edit: () => onedit(from + 1, to - 1),
  };
}
