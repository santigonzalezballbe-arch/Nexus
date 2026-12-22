import type { JSONContent } from "@tiptap/core";
import type { Content, ContentText, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { inkOn, mix } from "$lib/colors";
import { loadImages } from "./images";
import { fontOf, INDENT, styleOf } from "./marks";
import type { PageSetup } from "./schema";

/** CSS pixels to points. */
const PT = 0.75;
const MM = 72 / 25.4;
const pages = { A4: [595.28, 841.89], A5: [419.53, 595.28], LETTER: [612, 792] };
const headingSizes: Record<number, number> = { 1: 22, 2: 16.5, 3: 13.5 };

/** Images of the document that is being exported, by their address in it. */
type Images = Awaited<ReturnType<typeof loadImages>>;

export async function toPdf(doc: JSONContent, title: string, setup: PageSetup): Promise<TDocumentDefinitions> {
  const images = await loadImages(doc);
  const margin = setup.margin * MM;
  const width = pages[setup.size][setup.landscape ? 1 : 0];
  const edge = { fontSize: 9, color: "#5f6167", margin: [margin, margin / 2 - 5, margin, 0] as [number, number, number, number] };
  const ink = setup.paper ? inkOn(setup.paper) : undefined;
  return {
    info: { title },
    pageSize: setup.size,
    pageOrientation: setup.landscape ? "landscape" : "portrait",
    pageMargins: margin,
    defaultStyle: { fontSize: 11, lineHeight: 1.35, font: fontOf(setup.font).pdf, ...(ink && { color: ink }) },
    styles: {
      titles: { font: fontOf(setup.titles || setup.font).pdf },
      accent: setup.accent ? { color: setup.accent } : {},
      muted: { color: "#5f6167" },
    },
    background: setup.paper
      ? (_page, { width: w, height: h }) => ({ canvas: [{ type: "rect", x: 0, y: 0, w, h, color: setup.paper! }] })
      : undefined,
    header: setup.header ? { text: setup.header, ...edge } : undefined,
    footer: setup.numbers ? (page, count) => ({ text: `${page} / ${count}`, alignment: "center", ...edge }) : undefined,
    content: blocks(replaceImages(doc, images).content, width - 2 * margin),
  };
}

const replaceImages = (node: JSONContent, images: Images): JSONContent =>
  node.type === "image"
    ? { ...node, attrs: { ...node.attrs, src: images.get(node.attrs?.src)?.src ?? "" } }
    : { ...node, content: node.content?.map((n) => replaceImages(n, images)) };

/** Space on the left of a paragraph. */
const left = (attrs: JSONContent["attrs"]) => (attrs?.indent ?? 0) * INDENT * PT;
/** The lines of the editor are 1.6 times the text high, and here 1.35 look the same. */
const spacing = (attrs: JSONContent["attrs"]) => (attrs?.lineSpacing ? { lineHeight: (attrs.lineSpacing * 1.35) / 1.6 } : {});

const blocks = (nodes: JSONContent[] = [], width: number, boxed = false): Content[] => nodes.map((n) => block(n, width, boxed));

/** `boxed` is for what goes inside a box, which has its own color and is not in the index. */
function block(node: JSONContent, width: number, boxed = false): Content {
  const { attrs = {} } = node;
  switch (node.type) {
    case "paragraph": {
      const style = styleOf(attrs.look);
      if (style) {
        const size = 11 * style.size;
        const [above, below] = style.space.map((n) => n * size);
        return {
          // Capitals are part of how it looks, and the document keeps the text as it was written.
          text: inline(style.upper ? upper(node) : node),
          fontSize: size,
          lineHeight: (style.line * 1.35) / 1.6,
          style: [style.titles && "titles", style.color].filter((name) => !!name) as string[],
          ...(style.bold && { bold: true }),
          ...(style.italic && { italics: true }),
          ...(style.upper && { characterSpacing: 0.7 }),
          alignment: attrs.textAlign ?? (style.center ? "center" : "left"),
          margin: [left(attrs), above, 0, below],
          ...spacing(attrs),
        };
      }
      return { text: inline(node), alignment: attrs.textAlign ?? "left", margin: [left(attrs), 0, 0, 7], ...spacing(attrs) };
    }
    case "heading":
      return {
        text: inline(node),
        style: boxed ? "titles" : ["titles", "accent"],
        ...(!boxed && plain(node).trim() && { tocItem: true, tocMargin: [(attrs.level - 1) * 14, 0, 0, 2], tocStyle: {} }),
        alignment: attrs.textAlign ?? "left",
        fontSize: headingSizes[attrs.level] ?? 13.5,
        bold: true,
        lineHeight: 1.15,
        margin: [left(attrs), boxed ? 0 : 10, 0, 6],
        headlineLevel: 1,
        ...spacing(attrs),
      };
    case "bulletList":
      return { ul: items(node, width), margin: [0, 0, 0, 7] };
    case "orderedList":
      return { ol: items(node, width), start: attrs.start ?? 1, margin: [0, 0, 0, 7] };
    case "taskList":
      return { stack: (node.content ?? []).map((item) => task(item, width)), margin: [0, 0, 0, 7] };
    case "blockquote":
      return {
        table: { widths: ["*"], body: [[{ stack: blocks(node.content, width - 14), color: "#5f6167" }]] },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: (i) => (i ? 0 : 2),
          vLineColor: () => "#c9cbd0",
          paddingLeft: () => 12,
        },
        margin: [0, 0, 0, 7],
      };
    case "callout":
      return {
        table: { widths: ["*"], body: [[{ stack: trimmed(blocks(node.content, width - 28, true)), fillColor: attrs.color, color: inkOn(attrs.color) }]] },
        layout: { defaultBorder: false, paddingLeft: () => 14, paddingRight: () => 14, paddingTop: () => 10, paddingBottom: () => 10 },
        margin: [0, 4, 0, 11],
      };
    case "toc":
      return { toc: {}, margin: [0, 0, 0, 10] };
    case "codeBlock":
      return {
        table: {
          widths: ["*"],
          body: [[{ text: plain(node), fontSize: 9.5, preserveLeadingSpaces: true, fillColor: "#f3f3f1" }]],
        },
        layout: { defaultBorder: false, paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6 },
        margin: [0, 0, 0, 7],
      };
    case "horizontalRule":
      return {
        canvas: [{ type: "line", x1: 0, y1: 0, x2: width, y2: 0, lineWidth: 0.7, lineColor: "#c9cbd0" }],
        margin: [0, 7, 0, 14],
      };
    case "image":
      return attrs.src?.startsWith("data:image/")
        ? { image: attrs.src, width: Math.min(width, (attrs.width ?? 480) * PT), alignment: attrs.align ?? "left", margin: [0, 3, 0, 10] }
        : { text: attrs.alt ?? "" };
    case "pageBreak":
      return { text: "", pageBreak: "after" };
    case "table":
      return table(node, width);
    default:
      return { stack: blocks(node.content, width) };
  }
}

const upper = (node: JSONContent): JSONContent =>
  node.text ? { ...node, text: node.text.toLocaleUpperCase("es") } : { ...node, content: node.content?.map(upper) };

const items = (list: JSONContent, width: number): Content[] =>
  (list.content ?? []).map((item) => ({ stack: tight(blocks(item.content, width - 14)) }));

/** Without the space below the last block, for boxes that have their own. */
const trimmed = (content: Content[]) =>
  content.map((c, i) => {
    if (i < content.length - 1 || typeof c !== "object" || !("margin" in c) || !Array.isArray(c.margin)) return c;
    const [x, y, right] = c.margin as number[];
    return { ...c, margin: [x, y, right, 0] } as Content;
  });

/** List items sit closer together than paragraphs. */
const tight = (content: Content[]) =>
  content.map((c) => (typeof c === "object" && "text" in c ? { ...c, margin: [0, 0, 0, 2] } : c) as Content);

function task(item: JSONContent, width: number): Content {
  const box = { type: "rect" as const, x: 0, y: 2.5, w: 8, h: 8, r: 1.5, lineWidth: 0.8, lineColor: "#5f6167" };
  const check = {
    type: "polyline" as const,
    points: [
      { x: 1.8, y: 6.6 },
      { x: 3.4, y: 8.4 },
      { x: 6.4, y: 4.6 },
    ],
    lineWidth: 1.1,
    lineColor: "#1b1c1f",
  };
  return {
    columns: [
      { width: 10, canvas: item.attrs?.checked ? [box, check] : [box] },
      { width: "*", stack: tight(blocks(item.content, width - 16)) },
    ],
    columnGap: 6,
  };
}

function table(node: JSONContent, width: number): Content {
  const rows = node.content ?? [];
  const { borders = "grid", striped = false, color = null } = node.attrs ?? {};
  const head: string = color ?? "#f3f3f1";
  const stripe = color ? mix("#ffffff", color, 0.12) : "#f3f3f1";
  const columns = (rows[0]?.content ?? []).reduce((n, cell) => n + (cell.attrs?.colspan ?? 1), 0);
  const widths: (number | null)[] = Array(columns).fill(null);
  const body: TableCell[][] = rows.map(() => Array(columns).fill(null));

  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of row.content ?? []) {
      // Skip places taken by cells that span from the left or from above.
      while (body[r][c]) c++;
      const { colspan = 1, rowspan = 1, colwidth, background, valign } = cell.attrs ?? {};
      for (let y = r; y < Math.min(rows.length, r + rowspan); y++) {
        for (let x = c; x < Math.min(columns, c + colspan); x++) body[y][x] = {};
      }
      (colwidth as number[] | null)?.forEach((w, i) => (widths[c + i] ??= w * PT));
      const header = cell.type === "tableHeader";
      const fill = background ?? (header ? head : striped && r % 2 ? stripe : null);
      body[r][c] = {
        stack: tight(blocks(cell.content, width / columns - 10)),
        colSpan: colspan,
        rowSpan: rowspan,
        ...(header && { bold: true }),
        ...(fill && { fillColor: fill, color: inkOn(fill) }),
        ...(valign && { verticalAlignment: valign }),
      };
      c += colspan;
    }
    for (let x = 0; x < columns; x++) body[r][x] ??= {};
  });

  // Resized columns keep their width unless together they no longer fit the page.
  const fixed = widths.reduce<number>((sum, w) => sum + (w ?? 0), 0);
  const fits = fixed + widths.filter((w) => w === null).length * 40 + columns * 11 <= width;
  return {
    table: { widths: widths.map((w) => (fits && w ? w : "*")), body },
    layout: {
      hLineWidth: () => (borders === "none" ? 0 : 0.6),
      vLineWidth: () => (borders === "grid" ? 0.6 : 0),
      hLineColor: () => "#c9cbd0", 
      vLineColor: () => "#c9cbd0",
    },
    margin: [0, 3, 0, 10],
  };
}

const plain = (node: JSONContent): string =>
  node.type === "hardBreak" ? "\n" : (node.text ?? (node.content ?? []).map(plain).join(""));

function inline(node: JSONContent): Content[] {
  // An empty line still takes up its height.
  if (!node.content?.length) return [{ text: " " }];
  return node.content.map((child) => {
    const run: ContentText = { text: plain(child), preserveLeadingSpaces: true };
    const decoration: ("underline" | "lineThrough")[] = [];
    for (const { type, attrs = {} } of child.marks ?? []) {
      if (type === "bold") run.bold = true;
      if (type === "italic") run.italics = true;
      if (type === "underline") decoration.push("underline");
      if (type === "strike") decoration.push("lineThrough");
      if (type === "subscript") run.sub = true;
      if (type === "superscript") run.sup = true;
      if (type === "code") run.background = "#f3f3f1";
      if (type === "highlight") run.background = attrs.color ?? "#fdf0b5";
      if (type === "link") {
        run.link = attrs.href;
        run.color ??= "#2a5fd0";
        decoration.push("underline");
      }
      if (type === "textStyle") {
        if (attrs.color) run.color = attrs.color;
        if (attrs.fontFamily) run.font = fontOf(attrs.fontFamily).pdf;
        if (attrs.fontSize) run.fontSize = parseFloat(attrs.fontSize) * PT;
      }
    }
    if (decoration.length) run.decoration = decoration;
    return run;
  });
}
