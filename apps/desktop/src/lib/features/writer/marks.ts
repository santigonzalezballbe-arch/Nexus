import { Extension, Node } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    spacing: { setLineSpacing: (value: number | null) => ReturnType };
    pageBreak: { insertPageBreak: () => ReturnType };
  }
}

/** Fonts that look alike on every system, with what each one becomes in PDF and Word files. */
export const fonts = [
  { label: "Inter", css: "", pdf: "Roboto", word: "Calibri" },
  { label: "Helvetica", css: 'Helvetica, Arial, "Liberation Sans", sans-serif', pdf: "Helvetica", word: "Arial" },
  { label: "Times", css: '"Times New Roman", Times, "Liberation Serif", serif', pdf: "Times", word: "Times New Roman" },
  { label: "Courier", css: '"Courier New", Courier, "Liberation Mono", monospace', pdf: "Courier", word: "Courier New" },
];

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
