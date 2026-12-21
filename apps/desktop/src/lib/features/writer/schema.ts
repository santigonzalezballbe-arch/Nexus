import type { JSONContent } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { LineSpacing, PageBreak } from "./marks";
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
  PageBreak,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  // Images live inside the document, so it stays one self-contained file.
  Image.configure({ allowBase64: true, resize: { enabled: true, alwaysPreserveAspectRatio: true } }),
  ...tableExtensions,
  TaskList,
  TaskItem.configure({ nested: true }),
  CharacterCount,
  Placeholder.configure({ placeholder: "Escribe aquí" }),
];

export interface PageSetup {
  size: "A4" | "A5" | "LETTER";
  landscape: boolean;
  /** Millimeters. */
  margin: number;
  numbers: boolean;
  header: string;
}
export const defaultSetup: PageSetup = { size: "A4", landscape: false, margin: 23, numbers: false, header: "" };

/** Reads a .nxdoc file. A new one is empty. */
export function parse(text: string): { content: JSONContent | null; setup: PageSetup } {
  if (!text.trim()) return { content: null, setup: defaultSetup };
  const file = JSON.parse(text);
  if (file?.format !== "nexus-document" || file.version !== 1) {
    throw new Error("Este archivo no es un documento de Nexus Writer compatible.");
  }
  return { content: file.content, setup: { ...defaultSetup, ...file.page } };
}

export const serialize = (content: JSONContent, setup = defaultSetup) =>
  JSON.stringify({ format: "nexus-document", version: 1, page: setup, content });
