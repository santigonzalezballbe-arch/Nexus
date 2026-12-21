import type { JSONContent } from "@tiptap/core";
import type { ITableBordersOptions, Paragraph as ParagraphType, ParagraphChild, Table as TableType, TableOfContents as TocType } from "docx";
import { inkOn, mix } from "$lib/colors";
import { loadImages } from "./images";
import { fontOf, INDENT, styleOf, type TextStyle } from "./marks";
import type { PageSetup } from "./schema";

type Block = ParagraphType | TableType | TocType;
/** What the lists and quotes around a block say about its paragraphs. */
interface Context {
  list?: { reference: string; level: number; instance: number };
  indent?: number;
  bold?: boolean;
  color?: string;
  quote?: boolean;
  style?: TextStyle;
  /** Background of the paragraphs. */
  fill?: string;
  /** Goes before the text of the first paragraph. */
  lead?: ParagraphChild;
}

/** Twentieths of a point, the unit of Word files. */
const TWIPS_PER_MM = 1440 / 25.4;
const TWIPS_PER_PX = 15;
const sheets = { A4: [210, 297], A5: [148, 210], LETTER: [215.9, 279.4] };
const hex = (color: string) => color.replace("#", "");
const bytes = (dataUrl: string) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));

/** Word file. The library loads on first use. */
export async function toDocx(doc: JSONContent, title: string, setup: PageSetup): Promise<Uint8Array> {
  const {
    AlignmentType, BorderStyle, CheckBox, Document, ExternalHyperlink, Footer, Header, HeadingLevel, ImageRun, LevelFormat, LineRuleType,
    Packer, PageBreak, PageNumber, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableOfContents,
    TableRow, TextRun, VerticalAlign, WidthType,
  } = await import("docx");
  const { estimatePageNumbersWith } = await import("docx/layout");
  const images = await loadImages(doc);
  const [short, long] = sheets[setup.size].map((mm) => Math.round(mm * TWIPS_PER_MM));
  const margin = Math.round(setup.margin * TWIPS_PER_MM);
  const pageWidth = (setup.landscape ? long : short) - 2 * margin;
  const alignments = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED };
  const headings = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  const grey = { style: BorderStyle.SINGLE, size: 5, color: "C9CBD0" };
  const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
  /** Some programs cut tall images without it. */
  const lineRule = LineRuleType.AUTO;
  /** Lines of the color of a box, to leave some space around its text. */
  const frame = (fill: string) => {
    const side = { style: BorderStyle.SINGLE, size: 4, color: hex(fill), space: 8 };
    return { top: side, bottom: side, left: side, right: side };
  };
  /** Each numbered list counts on its own. */
  let lists = 0;

  function runs(node: JSONContent, context: Context): ParagraphChild[] {
    return (node.content ?? []).map((child) => {
      if (child.type === "hardBreak") return new TextRun({ break: 1 });
      const marks = Object.fromEntries((child.marks ?? []).map((m) => [m.type, m.attrs ?? {}]));
      const { color, fontFamily, fontSize } = marks.textStyle ?? {};
      const { style } = context;
      const titles = style?.titles ? fontOf(setup.titles || setup.font).word : undefined;
      const font = marks.code ? "Courier New" : fontFamily ? fontOf(fontFamily).word : titles;
      const own = style?.color === "muted" ? "#5f6167" : style?.color === "accent" ? setup.accent : null;
      const ink = color ?? (marks.link ? "#2a5fd0" : (own ?? context.color));
      const highlight = marks.highlight && (marks.highlight.color ?? "#fdf0b5");
      const run = new TextRun({
        text: child.text ?? "",
        // Left out, so that the style of a heading stays bold.
        ...((marks.bold || context.bold || style?.bold) && { bold: true }),
        italics: !!marks.italic || !!style?.italic,
        ...(style?.upper && { allCaps: true, characterSpacing: 14 }),
        strike: !!marks.strike,
        subScript: !!marks.subscript,
        superScript: !!marks.superscript,
        ...((marks.underline || marks.link) && { underline: {} }),
        ...(font && { font }),
        ...(ink && { color: hex(ink) }),
        ...(fontSize ? { size: Math.round(parseFloat(fontSize) * 1.5) } : style && { size: Math.round(22 * style.size) }),
        ...((highlight || marks.code) && { shading: { type: ShadingType.CLEAR, fill: hex(highlight || "#f3f3f1") } }),
      });
      return marks.link ? new ExternalHyperlink({ link: marks.link.href, children: [run] }) : run;
    });
  }

  function paragraph(node: JSONContent, context: Context, extra: object = {}) {
    const { textAlign, lineSpacing, level, look, indent = 0 } = node.attrs ?? {};
    const style = styleOf(look);
    const line = lineSpacing ?? style?.line;
    const [above, below] = (style?.space ?? [0, 0]).map((n) => Math.round(n * (style?.size ?? 1) * 220));
    const left = (context.indent ?? 0) + indent * INDENT * TWIPS_PER_PX;
    return new Paragraph({
      children: [...(context.lead ? [context.lead, new TextRun(" ")] : []), ...runs(node, { ...context, style, ...(context.fill && node.type === "heading" && { bold: true }) })],
      // Inside a box, a heading is not a part of the document.
      ...(node.type === "heading" && !context.fill && { heading: headings[level - 1] ?? headings[2] }),
      ...((textAlign || style?.center) && { alignment: alignments[(textAlign ?? "center") as keyof typeof alignments] }),
      // 240 is single spacing in Word, which is close to 1.2 times the size of the text.
      ...(line && { spacing: { line: Math.round((line / 1.2) * 240), lineRule, ...(style && { before: above, after: below }) } }),
      ...(context.list && { numbering: context.list }),
      ...(!context.list && left && { indent: { left, ...(context.fill && { right: context.indent }) } }),
      ...(context.fill && { shading: { type: ShadingType.CLEAR, fill: hex(context.fill) } }),
      ...(context.quote && { border: { left: { style: BorderStyle.SINGLE, size: 12, color: "C9CBD0", space: 10 } } }),
      ...(context.fill && { border: frame(context.fill) }),
      ...extra,
    });
  }

  const blocks = (nodes: JSONContent[] = [], context: Context = {}): Block[] => nodes.flatMap((n) => block(n, context));

  function block(node: JSONContent, context: Context): Block[] {
    const { attrs = {} } = node;
    switch (node.type) {
      case "paragraph":
      case "heading":
        return [paragraph(node, context)];
      case "bulletList":
      case "orderedList": {
        const list = {
          reference: node.type === "bulletList" ? "bullets" : "numbers",
          level: context.list ? Math.min(8, context.list.level + 1) : 0,
          instance: ++lists,
        };
        return (node.content ?? []).flatMap((item) => {
          const [first, ...rest] = item.content ?? [];
          const inner = { ...context, list: undefined, indent: 720 * (list.level + 1) };
          return [
            ...(first ? block(first, { ...context, list }) : []),
            // Lists inside go one level deeper. Other paragraphs only keep the indent.
            ...rest.flatMap((n) => block(n, n.type?.endsWith("List") ? { ...context, list } : inner)),
          ];
        });
      }
      case "taskList":
        return (node.content ?? []).flatMap((item) => {
          const [first, ...rest] = item.content ?? [];
          const indent = (context.indent ?? 0) + 360;
          const lead = new CheckBox({
            checked: !!item.attrs?.checked,
            checkedState: { value: "2612", font: "MS Gothic" },
            uncheckedState: { value: "2610", font: "MS Gothic" },
          });
          return [...(first ? block(first, { ...context, indent, lead }) : []), ...blocks(rest, { ...context, indent })];
        });
      case "blockquote":
        return blocks(node.content, { ...context, quote: true, color: "#5f6167", indent: (context.indent ?? 0) + 240 });
      case "callout":
        return [
          ...blocks(node.content, { ...context, fill: attrs.color, color: inkOn(attrs.color), indent: 200 }),
          new Paragraph({ spacing: { after: 0, line: 160, lineRule } }),
        ];
      case "toc":
        return [new TableOfContents("Índice", { hyperlink: true, headingStyleRange: "1-3" })];
      case "codeBlock": {
        const lines = (node.content ?? []).map((c) => c.text ?? "").join("").split("\n");
        return [
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: "F3F3F1" },
            children: lines.map((text, i) => new TextRun({ text, font: "Courier New", size: 19, ...(i && { break: 1 }) })),
          }),
        ];
      }
      case "horizontalRule":
        return [new Paragraph({ border: { bottom: { ...grey, space: 1 } } })];
      case "pageBreak":
        return [new Paragraph({ children: [new PageBreak()] })];
      case "image": {
        const image = images.get(attrs.src);
        if (!image) return attrs.alt ? [new Paragraph(attrs.alt)] : [];
        const width = Math.min(pageWidth / TWIPS_PER_PX, attrs.width ?? image.width);
        const transformation = { width: Math.round(width), height: Math.round((width * image.height) / image.width) };
        const altText = { name: attrs.alt || "Imagen", description: attrs.alt ?? "" };
        return [new Paragraph({ ...(attrs.align && { alignment: alignments[attrs.align as keyof typeof alignments] }), children: [new ImageRun({ type: image.src.startsWith("data:image/png") ? "png" : "jpg", data: bytes(image.src), transformation, altText })] })];
      }
      case "table":
        return [table(node), new Paragraph({ spacing: { after: 0, line: 160, lineRule } })];
      default:
        return blocks(node.content, context);
    }
  }

  function table(node: JSONContent) {
    const { borders = "grid", striped = false, color = null } = node.attrs ?? {};
    const head: string = color ?? "#f3f3f1";
    const stripe = color ? mix("#ffffff", color, 0.12) : "#f3f3f1";
    const rows = node.content ?? [];
    const first = rows[0]?.content ?? [];
    const widths = first.flatMap((c) => c.attrs?.colwidth ?? Array<null>(c.attrs?.colspan ?? 1).fill(null)) as (number | null)[];
    const known = widths.reduce<number>((sum, w) => sum + (w ?? 0) * TWIPS_PER_PX, 0);
    const free = widths.filter((w) => w === null).length;
    const share = free ? Math.max(600, (pageWidth - known) / free) : 0;
    const wanted = widths.map((w) => (w === null ? share : w * TWIPS_PER_PX));
    // Never wider than the page.
    const scale = Math.min(1, pageWidth / wanted.reduce((a, b) => a + b, 0));
    const columnWidths = wanted.map((w) => Math.round(w * scale));
    const across = borders === "none" ? none : grey;
    const down = borders === "grid" ? grey : none;
    const lines: ITableBordersOptions = { top: across, bottom: across, insideHorizontal: across, left: down, right: down, insideVertical: down };
    return new Table({
      columnWidths,
      width: { size: columnWidths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      borders: lines,
      rows: rows.map(
        (row, r) =>
          new TableRow({
            tableHeader: r === 0 && !!row.content?.every((c) => c.type === "tableHeader"),
            children: (row.content ?? []).map((cell) => {
              const { colspan = 1, rowspan = 1, background, valign } = cell.attrs ?? {};
              const header = cell.type === "tableHeader";
              const fill: string | null = background ?? (header ? head : striped && r % 2 ? stripe : null);
              const inside = blocks(cell.content, { bold: header, color: fill ? inkOn(fill) : undefined });
              return new TableCell({
                columnSpan: colspan,
                rowSpan: rowspan,
                ...(fill && { shading: { type: ShadingType.CLEAR, fill: hex(fill) } }),
                ...(valign && { verticalAlign: { top: VerticalAlign.TOP, middle: VerticalAlign.CENTER, bottom: VerticalAlign.BOTTOM }[valign as string] }),
                // Word needs a paragraph in each cell.
                children: inside.length ? inside : [new Paragraph("")],
              });
            }),
          }),
      ),
    });
  }

  const levels = (format: (level: number) => { format: (typeof LevelFormat)[keyof typeof LevelFormat]; text: string }) =>
    Array.from({ length: 9 }, (_, level) => ({
      level,
      ...format(level),
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
    }));
  const heading = (size: number, before: number) => ({
    run: { size, bold: true, color: hex(setup.accent ?? ink), font: fontOf(setup.titles || setup.font).word },
    paragraph: { spacing: { before, after: 120, line: 276, lineRule }, keepNext: true },
  });
  const ink = setup.paper ? inkOn(setup.paper) : "#1b1c1f";
  const small = { size: 18, color: "5F6167" };

  const file = new Document({
    title,
    creator: "Nexus Writer",
    pageNumbers: estimatePageNumbersWith({ guess: true }),
    ...(setup.paper && { background: { color: hex(setup.paper) } }),
    styles: {
      default: {
        document: { run: { font: fontOf(setup.font).word, size: 22, ...(setup.paper && { color: hex(ink) }) }, paragraph: { spacing: { after: 140, line: 320, lineRule } } },
        heading1: heading(44, 240),
        heading2: heading(33, 200),
        heading3: heading(27, 160),
      },
    },
    numbering: {
      config: [
        { reference: "bullets", levels: levels((l) => ({ format: LevelFormat.BULLET, text: "•◦▪"[l % 3] })) },
        {
          reference: "numbers",
          levels: levels((l) => ({ format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][l % 3], text: `%${l + 1}.` })),
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            // The library turns the sides around itself for landscape pages.
            size: { width: short, height: long, orientation: setup.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
            margin: { top: margin, right: margin, bottom: margin, left: margin },
          },
        },
        ...(setup.header && { headers: { default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: setup.header, ...small })] })] }) } }),
        ...(setup.numbers && {
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES], ...small })],
                }),
              ],
            }),
          },
        }),
        children: blocks(doc.content),
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(file));
}
