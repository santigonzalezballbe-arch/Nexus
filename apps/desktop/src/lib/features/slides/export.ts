import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { cellBoxes, HEIGHT, hex, isLine, LINE_HEIGHT, lineColor, outline, PADDING, WIDTH, type Box, type Color, type Deck, type Element, type Shape, type ThemeId } from "./deck";

/** CSS pixels to points. */
const PT = 0.75;

/** Breaks text where the browser does, so that the PDF has the same lines as the screen. */
function wrap(e: Box, context: CanvasRenderingContext2D): { text: string; bullet: boolean }[] {
  context.font = `${e.italic ? "italic " : ""}${e.bold ? 680 : 400} ${e.size}px "Inter Variable"`;
  const width = e.w - 2 * PADDING - (e.bullets ? e.size : 0);
  const fits = (text: string) => context.measureText(text.trimEnd()).width <= width;
  return e.text.split("\n").flatMap((paragraph) => {
    const lines = [""];
    for (const word of paragraph.match(/\S+\s*|\s+/g) ?? []) {
      if (fits(lines[lines.length - 1] + word)) {
        lines[lines.length - 1] += word;
        continue;
      }
      if (lines[lines.length - 1]) lines.push("");
      // A word wider than the box is split by letters.
      for (const letter of word) {
        if (lines[lines.length - 1] && !fits(lines[lines.length - 1] + letter)) lines.push("");
        lines[lines.length - 1] += letter;
      }
    }
    return lines.map((text, i) => ({ text: text.trimEnd(), bullet: e.bullets && i === 0 && !!paragraph }));
  });
}

export function toPdf(deck: Deck, title: string): TDocumentDefinitions {
  const context = document.createElement("canvas").getContext("2d")!;
  const { theme } = deck;

  function draw(e: Element, back: Color): Content[] {
    const at = { x: e.x * PT, y: e.y * PT };
    if (e.type === "table") {
      const lines = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${e.w} ${e.h}"><rect width="${e.w}" height="${e.h}" fill="${lineColor(e, back, theme)}"/></svg>`;
      return [
        { svg: lines, width: e.w * PT, height: e.h * PT, absolutePosition: at },
        ...cellBoxes(e, back, theme).flatMap((cell) => draw(cell, back)),
      ];
    }
    if (e.type === "image") return [{ image: e.src, width: e.w * PT, height: e.h * PT, absolutePosition: at }];
    const content: Content[] = [];
    if (e.shape !== "none") {
      const line = e.stroke ?? (isLine(e) ? "text" : null);
      // Room around the shape for its outline and arrow heads.
      const room = 16;
      const [w, h] = [e.w + 2 * room, e.h + 2 * room];
      content.push({
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-room} ${-room} ${w} ${h}" width="${w}" height="${h}"><path d="${outline(e)}" fill="${e.fill && !isLine(e) ? hex(e.fill, theme) : "none"}" stroke="${line ? hex(line, theme) : "none"}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        width: w * PT,
        height: h * PT,
        absolutePosition: { x: at.x - room * PT, y: at.y - room * PT },
      });
    }
    if (!e.text) return content;
    const lines = wrap(e, context);
    const step = e.size * LINE_HEIGHT;
    const spare = e.h - 2 * PADDING - lines.length * step;
    const top = e.y + PADDING + (e.valign === "top" ? 0 : e.valign === "middle" ? spare / 2 : spare);
    const indent = e.bullets ? e.size : 0;
    const style = { fontSize: e.size * PT, bold: e.bold, italics: e.italic, color: hex(e.color, theme), lineHeight: 1, ...(e.underline && { decoration: "underline" as const }) };
    lines.forEach(({ text, bullet }, i) => {
      // Roboto lines are 1.17 em high. This centers them in the line, as the browser does.
      const y = (top + i * step + (e.size * (LINE_HEIGHT - 1.17)) / 2) * PT;
      const x = e.x + PADDING;
      if (bullet) content.push({ text: "•", ...style, absolutePosition: { x: (x + 0.2 * e.size) * PT, y } });
      if (!text) return;
      content.push({
        columns: [{ width: (e.w - 2 * PADDING - indent) * PT, text, alignment: e.align, noWrap: true, ...style }],
        absolutePosition: { x: (x + indent) * PT, y },
      });
    });
    return content;
  }

  return {
    info: { title },
    pageSize: { width: WIDTH * PT, height: HEIGHT * PT },
    pageMargins: 0,
    background: (page) => ({
      canvas: [{ type: "rect", x: 0, y: 0, w: WIDTH * PT, h: HEIGHT * PT, color: hex(deck.slides[page - 1].background, theme) }],
    }),
    content: deck.slides.map((slide, i) => ({
      // An absolute block takes no space, so an empty text carries the page break.
      stack: [{ text: " ", fontSize: 1 }, ...slide.elements.flatMap((e) => draw(e, slide.background))],
      ...(i > 0 && { pageBreak: "before" as const }),
    })),
  };
}

const pptShapes: Record<Exclude<Shape, "none">, "rect" | "roundRect" | "ellipse" | "triangle" | "diamond" | "rightArrow" | "line"> = {
  rect: "rect",
  round: "roundRect",
  ellipse: "ellipse",
  triangle: "triangle",
  diamond: "diamond",
  arrow: "rightArrow",
  line: "line",
  pointer: "line",
};

/** PowerPoint file. The library loads on first use. */
export async function toPptx(deck: Deck, title: string): Promise<Uint8Array> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const file = new PptxGenJS();
  file.title = title;
  file.defineLayout({ name: "nexus", width: WIDTH / 96, height: HEIGHT / 96 });
  file.layout = "nexus";
  const color = (c: Parameters<typeof hex>[0], theme: ThemeId = deck.theme) => hex(c, theme).slice(1);

  for (const slide of deck.slides) {
    const page = file.addSlide();
    page.background = { color: color(slide.background) };
    if (slide.notes) page.addNotes(slide.notes);
    for (const e of slide.elements) {
      const frame = { x: e.x / 96, y: e.y / 96, w: e.w / 96, h: e.h / 96 };
      if (e.type === "image") {
        page.addImage({ data: e.src, altText: e.alt, ...frame });
        continue;
      }
      if (e.type === "table") {
        const boxes = cellBoxes(e, slide.background, deck.theme);
        const border = { type: "solid" as const, pt: 0.75, color: lineColor(e, slide.background, deck.theme).slice(1) };
        const off = { type: "none" as const };
        const cols = e.cells[0].length;
        page.addTable(
          e.cells.map((row, r) =>
            row.map((text, c) => {
              const { fill, color: ink, bold } = boxes[r * cols + c];
              return { text, options: { fill: { color: color(fill as Color) }, color: color(ink), bold, border: [off, off, border, off] } };
            }),
          ),
          {
            ...frame,
            colW: e.w / 96 / cols,
            rowH: e.h / 96 / e.cells.length,
            fontFace: "Calibri",
            fontSize: e.size * PT,
            align: e.align,
            valign: "middle",
          },
        );
        continue;
      }
      const stroke = e.stroke ?? (isLine(e) ? "text" : null);
      const line = stroke ? { color: color(stroke), width: 3 * PT } : undefined;
      if (isLine(e)) {
        page.addShape("line", {
          ...frame,
          flipV: e.rising,
          line: { ...line, ...(e.shape === "pointer" && { [e.reverse ? "beginArrowType" : "endArrowType"]: "triangle" }) },
        });
        continue;
      }
      if (!e.text && e.shape === "none") continue;
      page.addText(
        e.text.split("\n").map((text) => ({ text, options: { breakLine: true, bullet: e.bullets && !!text } })),
        {
          ...frame,
          ...(e.shape !== "none" && { shape: pptShapes[e.shape] }),
          ...(e.shape === "round" && { rectRadius: 16 / 96 }),
          ...(e.fill && { fill: { color: color(e.fill) } }),
          line,
          margin: PADDING * PT,
          fontFace: "Calibri",
          fontSize: e.size * PT,
          bold: e.bold,
          italic: e.italic,
          ...(e.underline && { underline: { style: "sng" as const } }),
          align: e.align,
          valign: e.valign,
          color: color(e.color),
        },
      );
    }
  }
  return new Uint8Array((await file.write({ outputType: "arraybuffer" })) as ArrayBuffer);
}
