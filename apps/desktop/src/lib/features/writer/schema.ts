import type { JSONContent } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";

export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, defaultProtocol: "https" },
  }),
  TextStyle,
  Color,
  FontSize,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  // Images live inside the document, so it stays one self-contained file.
  Image.configure({ allowBase64: true, resize: { enabled: true, alwaysPreserveAspectRatio: true } }),
  TableKit.configure({ table: { resizable: true } }),
  TaskList,
  TaskItem.configure({ nested: true }),
  CharacterCount,
  Placeholder.configure({ placeholder: "Escribe aquí" }),
];

/** Reads a .nxdoc file. A new one is empty. */
export function parse(text: string): JSONContent | null {
  if (!text.trim()) return null;
  const file = JSON.parse(text);
  if (file?.format !== "nexus-document" || file.version !== 1) {
    throw new Error("Este archivo no es un documento de Nexus Writer compatible.");
  }
  return file.content;
}

export const serialize = (content: JSONContent) =>
  JSON.stringify({ format: "nexus-document", version: 1, content });
