import type { JSONContent } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { Callout, Indent, LineSpacing, Looks, PageBreak, PoliteFocus, Toc } from "./marks";
import { tableExtensions } from "./table";

export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, defaultProtocol: "https" },
  }),
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  Subscript,
  Superscript,
  LineSpacing,
  Looks,
  Indent,
  PageBreak,
  PoliteFocus,
  Callout,
  Toc,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  // Images live inside the document, so it stays one self-contained file.
  Image.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        align: {
          default: null,
          parseHTML: (e) => e.getAttribute("data-align"),
          renderHTML: ({ align }) => align && { "data-align": align },
        },
      };
    },
  }).configure({ allowBase64: true, resize: { enabled: true, alwaysPreserveAspectRatio: true } }),
  ...tableExtensions,
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: "Escribe aquí" }),
];

export interface PageSetup {
  size: "A4" | "A5" | "LETTER";
  landscape: boolean;
  /** Millimeters. */
  margin: number;
  numbers: boolean;
  header: string;
  /** Fonts of the text and of the headings, as CSS. Empty for the default one. */
  font: string;
  titles: string;
  /** Color of the headings. */
  accent: string | null;
  paper: string | null;
  /** For the spell checker. Empty if it is off. */
  language: string;
}
export const defaultSetup: PageSetup = {
  size: "A4",
  landscape: false,
  margin: 23,
  numbers: false,
  header: "",
  font: "",
  titles: "",
  accent: null,
  paper: null,
  language: "es",
};
/** New documents start with some color in their headings. */
export const newSetup: PageSetup = { ...defaultSetup, accent: "#2a5fd0" };

/** Reads a .nxdoc file. A new one is empty. */
export function parse(text: string): { content: JSONContent | null; setup: PageSetup } {
  if (!text.trim()) return { content: null, setup: newSetup };
  const file = JSON.parse(text);
  if (file?.format !== "nexus-document" || file.version !== 1) {
    throw new Error("Este archivo no es un documento de Nexus Writer compatible.");
  }
  return { content: file.content, setup: { ...defaultSetup, ...file.page } };
}

export const serialize = (content: JSONContent, setup = defaultSetup) =>
  JSON.stringify({ format: "nexus-document", version: 1, page: setup, content });
