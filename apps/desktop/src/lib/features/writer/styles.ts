import type { Editor } from "@tiptap/core";
import type { Mark } from "@tiptap/pm/model";
import { inkOn } from "$lib/colors";
import { typefaces } from "$lib/typefaces";
import { fonts, textStyles } from "./marks";
import type { PageSetup } from "./schema";
import { tableCss } from "./table";

export type Look = Pick<PageSetup, "font" | "titles" | "accent">;
const css = (label: string) => fonts.find((f) => f.label === label)?.css ?? "";

/** Fonts and colors for a whole document. */
export const looks: { label: string; look: Look }[] = [
  { label: "Sencillo", look: { font: "", titles: "", accent: null } },
  { label: "Moderno", look: { font: css("Montserrat"), titles: css("Montserrat"), accent: "#0f7f8c" } },
  { label: "Amable", look: { font: css("Poppins"), titles: css("Poppins"), accent: "#c2571a" } },
  { label: "Elegante", look: { font: css("Lora"), titles: css("Playfair Display"), accent: "#7d2540" } },
  { label: "Impacto", look: { font: "", titles: css("Oswald"), accent: "#2a5fd0" } },
  { label: "Natural", look: { font: css("Lora"), titles: css("Lora"), accent: "#1c6b45" } },
  { label: "Académico", look: { font: css("Times"), titles: css("Times"), accent: null } },
  { label: "Editorial", look: { font: css("EB Garamond"), titles: css("Bebas Neue"), accent: "#b3261e" } },
  { label: "Técnico", look: { font: css("DM Sans"), titles: css("Roboto Slab"), accent: "#35507a" } },
  { label: "Creativo", look: { font: css("Poppins"), titles: css("Caveat"), accent: "#6d4bc3" } },
];

/** Rules for the styles of paragraphs, in the editor and outside it. They need `--doc-titles` and `--doc-accent`. */
export const textStyleCss = (inside = "") =>
  textStyles
    .map(({ id, size, titles, color, bold, italic, upper, center, line, space: [above, below] }) => {
      const rules = [
        `font-size: ${size}em; line-height: ${line}; margin: ${above}em 0 ${below}em`,
        titles && "font-family: var(--doc-titles, inherit)",
        color && `color: ${color === "accent" ? "var(--doc-accent, inherit)" : "color-mix(in srgb, currentColor 62%, transparent)"}`,
        bold && "font-weight: 700",
        italic && "font-style: italic",
        upper && "text-transform: uppercase; letter-spacing: 0.08em",
        center && "text-align: center",
      ];
      return `${inside} p[data-look="${id}"] { ${rules.filter(Boolean).join("; ")} }`;
    })
    .join("\n");

const SANS = 'system-ui, "Segoe UI", Arial, sans-serif';

/** Styles of a document outside the editor: in web pages and in the previews of the templates. */
export const documentCss = ({ font, titles, accent, paper }: PageSetup) => `
body { max-width: 720px; margin: 48px auto; padding: 0 24px; font: 16px/1.6 ${font || SANS}; color: ${paper ? inkOn(paper) : "#1b1c1f"}; background: ${paper ?? "#ffffff"} }
h1, h2, h3 { margin: 1.1em 0 0.4em; font-family: ${titles || font || SANS}; line-height: 1.25;${accent ? ` color: ${accent}` : ""} }
h1 { font-size: 1.9em } h2 { font-size: 1.4em } h3 { font-size: 1.15em }
body { --doc-titles: ${titles || font || SANS}; --doc-accent: ${accent ?? "inherit"} }
${textStyleCss()}
body > :first-child { margin-top: 0 }
p { margin: 0 0 0.6em }
a { color: #2a5fd0 }
hr { margin: 1.4em 0; border: 0; border-top: 1px solid #c9cbd0 }
img { max-width: 100%; height: auto }
img[data-align="center"] { display: block; margin-inline: auto }
img[data-align="right"] { display: block; margin-left: auto }
table { margin: 1.3em 0 }
${tableCss.trim()}
td p:last-child, th p:last-child, [data-callout] > :last-child { margin-bottom: 0 }
blockquote { margin: 0 0 0.6em; padding-left: 16px; border-left: 3px solid #c9cbd0; color: #5f6167 }
[data-callout] { margin: 1em 0; padding: 14px 18px; border-radius: 8px }
[data-callout] :is(h1, h2, h3) { margin-top: 0; color: inherit }
[data-toc] a { display: block; color: inherit; text-decoration: none }
[data-toc] a[data-level="2"] { padding-left: 20px } [data-toc] a[data-level="3"] { padding-left: 40px }
ul[data-type="taskList"] { list-style: none; padding: 0 }
ul[data-type="taskList"] li { display: flex; gap: 8px }`;

/** What the preview of a style looks like in a list. */
export const sample = (id: string, { titles, font, accent }: PageSetup) => {
  const style = textStyles.find((s) => s.id === id);
  const heading = /^h(\d)$/.exec(id);
  const size = heading ? [1.5, 1.3, 1.12][Number(heading[1]) - 1] : Math.min(1.7, style?.size ?? 1);
  return [
    `font-size: ${size}em`,
    `font-family: ${(heading || style?.titles ? titles || font : font) || "inherit"}`,
    (heading || style?.color === "accent") && accent && `color: ${accent}`,
    style?.color === "muted" && "color: #5f6167",
    (heading || style?.bold) && "font-weight: 700",
    (style?.italic || id === "blockquote") && "font-style: italic",
    style?.upper && "text-transform: uppercase; letter-spacing: 0.08em",
    id === "codeBlock" && "font-family: monospace",
  ]
    .filter(Boolean)
    .join("; ");
};

/** The fonts of the app that a document uses, also the ones of only some words. */
export const usedFonts = (html: string, { font, titles }: PageSetup) =>
  typefaces.filter(({ name }) => [html, font, titles].some((text) => text.includes(name)));

/** Range of the word that has the cursor inside it, or null. */
function wordAt({ state }: Editor) {
  const { empty, $from } = state.selection;
  if (!empty || !$from.parent.isTextblock) return null;
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, " ");
  const before = /[\p{L}\p{N}_'’-]*$/u.exec(text.slice(0, $from.parentOffset))![0].length;
  const after = /^[\p{L}\p{N}_'’-]*/u.exec(text.slice($from.parentOffset))![0].length;
  return before && after ? { from: $from.pos - before, to: $from.pos + after } : null;
}

/**
 * Starts a change of format. With the cursor inside a word and nothing selected, it changes that word.
 * Finish it with `run`.
 */
export function format(editor: Editor) {
  const at = editor.state.selection.from;
  const word = wordAt(editor);
  const chain = editor.chain().focus();
  if (!word) return { chain, run: () => chain.run() };
  chain.setTextSelection(word);
  return { chain, run: () => chain.setTextSelection(at).run() };
}

/** Marks with the cursor or at the start of the selection, without the links. */
export function marksHere({ state }: Editor): Mark[] {
  const { empty, from, $from } = state.selection;
  const marks = empty ? (state.storedMarks ?? $from.marks()) : (state.doc.nodeAt(from)?.marks ?? $from.marks());
  return marks.filter((m) => m.type.name !== "link");
}
/** Gives the selection, or the word with the cursor, the marks of another text and no others. */
export function paintMarks(editor: Editor, marks: Mark[]) {
  const { from, to } = wordAt(editor) ?? editor.state.selection;
  if (from === to) return false;
  const { tr } = editor.state;
  for (const type of Object.values(editor.schema.marks)) if (type.name !== "link") tr.removeMark(from, to, type);
  for (const mark of marks) tr.addMark(from, to, mark);
  editor.view.dispatch(tr);
  return true;
}

export const cases: { label: string; change: (text: string, start: boolean) => string }[] = [
  { label: "MAYÚSCULAS", change: (text) => text.toLocaleUpperCase("es") },
  { label: "minúsculas", change: (text) => text.toLocaleLowerCase("es") },
  {
    label: "Primera De Cada Palabra",
    change: (text, start) =>
      text.toLocaleLowerCase("es").replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (all, before: string, letter: string, at: number) =>
        !before && at === 0 && !start ? all : before + letter.toLocaleUpperCase("es"),
      ),
  },
  {
    label: "Como en una frase",
    change: (text, start) =>
      text.toLocaleLowerCase("es").replace(/(^|[.!?…]\s+)([¿¡"«(]*)(\p{L})/gu, (all, before: string, opening: string, letter: string, at: number) =>
        !before && at === 0 && !start ? all : before + opening + letter.toLocaleUpperCase("es"),
      ),
  },
];
/** Changes the letters of the selection, or of the word with the cursor, and keeps their format. */
export function changeCase(editor: Editor, change: (typeof cases)[number]["change"]) {
  const { from, to } = wordAt(editor) ?? editor.state.selection;
  const { state } = editor;
  const { tr } = state;
  let block = -1;
  state.doc.nodesBetween(from, to, (node, pos, parent) => {
    if (!node.isText || !parent) return;
    const start = Math.max(from, pos);
    const text = node.text!.slice(start - pos, to - pos);
    // The first text of a paragraph in the selection starts a sentence. The next ones, with other format, do not.
    const first = state.doc.resolve(start).start();
    const next = change(text, first !== block);
    block = first;
    if (next !== text) tr.replaceWith(tr.mapping.map(start), tr.mapping.map(start + text.length), state.schema.text(next, node.marks));
  });
  if (tr.docChanged) editor.view.dispatch(tr);
  editor.commands.focus();
}
