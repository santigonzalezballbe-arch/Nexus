import { inkOn, mix } from "$lib/colors";

/** Slides are drawn on a fixed 960 x 540 stage and scaled to fit wherever they are shown. */
export const WIDTH = 960;
export const HEIGHT = 540;
/** Space between the edge of a box and its text. */
export const PADDING = 8;
export const LINE_HEIGHT = 1.25;

export type Role = "background" | "text" | "muted" | "accent" | "soft";
/** A role, which follows the theme of the deck, or a fixed "#rrggbb". */
export type Color = Role | `#${string}`;
export type Shape = "none" | "rect" | "round" | "ellipse" | "triangle" | "diamond" | "arrow" | "line" | "pointer";

interface Frame {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Text, a shape, or both. */
export interface Box extends Frame {
  type: "box";
  shape: Shape;
  fill: Color | null;
  stroke: Color | null;
  /** For lines: goes from bottom left to top right, instead of top left to bottom right. */
  rising?: boolean;
  /** For pointers: the head is at the left end. */
  reverse?: boolean;
  text: string;
  /** Shown while the text is empty, only in the editor. */
  placeholder?: string;
  size: number;
  bold: boolean;
  italic: boolean;
  underline?: boolean;
  bullets: boolean;
  align: "left" | "center" | "right";
  valign: "top" | "middle" | "bottom";
  color: Color;
}
export interface Picture extends Frame {
  type: "image";
  src: string;
  alt: string;
}
export interface Table extends Frame {
  type: "table";
  /** Texts by row. Every row has the same length. */
  cells: string[][];
  size: number;
  align: Box["align"];
  color: Color;
  /** Color of the first row, and of the stripes in a lighter tone. */
  accent: Color;
  header: boolean;
  striped: boolean;
}
export type Element = Box | Picture | Table;
export interface Slide {
  id: string;
  background: Color;
  notes: string;
  elements: Element[];
}
export interface Deck {
  theme: ThemeId;
  slides: Slide[];
}

export const themes = {
  paper: { label: "Papel", background: "#ffffff", text: "#1b1c1f", muted: "#5f6167", accent: "#bd4a17", soft: "#f8e9e1" },
  ink: { label: "Tinta", background: "#17181a", text: "#f3f3f4", muted: "#a3a5ab", accent: "#f5976a", soft: "#2c2522" },
  ocean: { label: "Océano", background: "#f5f9fc", text: "#10263a", muted: "#4d6478", accent: "#1767a8", soft: "#dceaf5" },
  forest: { label: "Bosque", background: "#14261f", text: "#eef5f0", muted: "#a5bdb0", accent: "#7fd1a0", soft: "#203a30" },
  plum: { label: "Ciruela", background: "#fbf8fc", text: "#2a1a35", muted: "#67566f", accent: "#7a3ea1", soft: "#eee2f4" },
} satisfies Record<string, { label: string } & Record<Role, string>>;
export type ThemeId = keyof typeof themes;

export const hex = (color: Color, theme: ThemeId): string =>
  color.startsWith("#") ? color : themes[theme][color as Role];

export const newId = () => crypto.randomUUID().slice(0, 8);

export const box = (values: Partial<Box> & Pick<Box, "x" | "y" | "w" | "h">): Box => ({
  id: newId(),
  type: "box",
  shape: "none",
  fill: null,
  stroke: null,
  text: "",
  size: 24,
  bold: false,
  italic: false,
  bullets: false,
  align: "left",
  valign: "top",
  color: "text",
  ...values,
});

const heading = () => box({ x: 56, y: 36, w: 848, h: 72, size: 36, bold: true, valign: "middle", placeholder: "Título" });
const body = (x: number, w: number) => box({ x, y: 128, w, h: 356, bullets: true, placeholder: "Texto" });

export const layouts: { label: string; elements: () => Element[] }[] = [
  {
    label: "Portada",
    elements: () => [
      box({ x: 64, y: 330, w: 72, h: 5, shape: "rect", fill: "accent" }),
      box({ x: 56, y: 150, w: 848, h: 164, size: 60, bold: true, valign: "bottom", placeholder: "Título" }),
      box({ x: 56, y: 350, w: 848, h: 56, color: "muted", placeholder: "Subtítulo" }),
    ],
  },
  { label: "Título y texto", elements: () => [heading(), body(56, 848)] },
  { label: "Dos columnas", elements: () => [heading(), body(56, 412), body(492, 412)] },
  {
    label: "Sección",
    elements: () => [
      box({ x: 0, y: 0, w: 24, h: 540, shape: "rect", fill: "accent" }),
      box({ x: 72, y: 180, w: 816, h: 180, size: 48, bold: true, valign: "middle", placeholder: "Sección" }),
    ],
  },
  {
    label: "Cifra destacada",
    elements: () => [
      box({ x: 56, y: 120, w: 848, h: 180, size: 128, bold: true, align: "center", valign: "middle", color: "accent", placeholder: "00" }),
      box({ x: 156, y: 316, w: 648, h: 90, size: 26, align: "center", color: "muted", placeholder: "Qué significa" }),
    ],
  },
  { label: "En blanco", elements: () => [] },
];

export const newSlide = (elements: Element[]): Slide => ({ id: newId(), background: "background", notes: "", elements });

export const copyElement = <T extends Element>(e: T, by = 0): T => ({ ...e, id: newId(), x: e.x + by, y: e.y + by });
export const copySlide = (s: Slide): Slide => ({ ...s, id: newId(), elements: s.elements.map((e) => copyElement(e)) });

export const isLine = (e: Element) => e.type === "box" && (e.shape === "line" || e.shape === "pointer");

export const table = (rows: number, cols: number): Table => ({
  id: newId(),
  type: "table",
  x: 80,
  y: 140,
  w: 800,
  h: Math.min(360, rows * 44),
  cells: Array.from({ length: rows }, () => Array<string>(cols).fill("")),
  size: 18,
  align: "left",
  color: "text",
  accent: "accent",
  header: true,
  striped: true,
});

/** Color of the lines between the rows of a table. */
export const lineColor = (t: Table, back: Color, theme: ThemeId) => mix(hex(back, theme), hex(t.accent, theme), 0.35);

/** The cells of a table as boxes placed on the slide, so that they look the same everywhere. */
export function cellBoxes(t: Table, back: Color, theme: ThemeId): Box[] {
  const [w, h] = [t.w / t.cells[0].length, t.h / t.cells.length];
  return t.cells.flatMap((row, r) =>
    row.map((text, c) => {
      const head = t.header && r === 0;
      const striped = t.striped && (r + Number(!t.header)) % 2 === 0;
      const fill = head ? hex(t.accent, theme) : striped ? mix(hex(back, theme), hex(t.accent, theme), 0.1) : hex(back, theme);
      return box({
        id: `${t.id}-${r}-${c}`,
        x: t.x + c * w,
        y: t.y + r * h,
        w,
        // Leaves the line under the row in sight.
        h: h - 1,
        shape: "rect",
        fill: fill as Color,
        text,
        size: t.size,
        bold: head,
        align: t.align,
        valign: "middle",
        color: head ? (inkOn(fill) as Color) : t.color,
      });
    }),
  );
}

/** Adds or removes a row or a column, keeping the size of the others. */
export function resizeTable(t: Table, axis: "row" | "col", at: number, add: boolean): Table {
  const { cells } = t;
  const count = axis === "row" ? cells.length : cells[0].length;
  if (!add && count === 1) return t;
  const next = add ? count + 1 : count - 1;
  if (axis === "row") {
    const blank = Array<string>(cells[0].length).fill("");
    return { ...t, cells: add ? cells.toSpliced(at, 0, blank) : cells.toSpliced(at, 1), h: Math.round((t.h * next) / count) };
  }
  return { ...t, cells: cells.map((row) => (add ? row.toSpliced(at, 0, "") : row.toSpliced(at, 1))) };
}

/** SVG path of a shape that fills a w x h box. */
export function outline({ shape, w, h, rising, reverse }: Box): string {
  switch (shape) {
    case "none":
      return "";
    case "rect":
      return `M0 0H${w}V${h}H0Z`;
    case "round": {
      const r = Math.min(16, w / 2, h / 2);
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
    }
    case "ellipse":
      return `M0 ${h / 2}A${w / 2} ${h / 2} 0 0 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 0 1 0 ${h / 2}Z`;
    case "triangle":
      return `M${w / 2} 0L${w} ${h}H0Z`;
    case "diamond":
      return `M${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}L0 ${h / 2}Z`;
    case "arrow": {
      const neck = Math.max(0, w - Math.min(h * 0.6, w * 0.6));
      return `M0 ${h * 0.27}H${neck}V0L${w} ${h / 2}L${neck} ${h}V${h * 0.73}H0Z`;
    }
    case "line":
    case "pointer": {
      const left = { x: 0, y: rising ? h : 0 };
      const right = { x: w, y: rising ? 0 : h };
      const line = `M${left.x} ${left.y}L${right.x} ${right.y}`;
      if (shape === "line") return line;
      const [from, to] = reverse ? [right, left] : [left, right];
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const wing = (turn: number) => `${to.x - 14 * Math.cos(angle + turn)} ${to.y - 14 * Math.sin(angle + turn)}`;
      return `${line}M${wing(0.5)}L${to.x} ${to.y}L${wing(-0.5)}`;
    }
  }
}

const shapes: Shape[] = ["none", "rect", "round", "ellipse", "triangle", "diamond", "arrow", "line", "pointer"];
const roles: Role[] = ["background", "text", "muted", "accent", "soft"];

/** Reads a file. Values of the wrong type fall back to defaults, because other programs can edit it. */
export function parse(content: string): Deck {
  if (!content.trim()) return { theme: "paper", slides: [newSlide(layouts[0].elements())] };
  let file;
  try {
    file = JSON.parse(content);
  } catch {
    // Reported below.
  }
  if (file?.format !== "nexus-slides" || !Array.isArray(file.slides)) {
    throw new Error("El archivo no es una presentación de Nexus Slides.");
  }
  if (file.version !== 1) throw new Error("La presentación es de una versión más nueva de Nexus Office.");

  const number = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? v : or);
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const one = <T>(options: readonly T[], v: unknown, or: T) => (options.includes(v as T) ? (v as T) : or);
  const color = <T>(v: unknown, or: T): Color | T =>
    roles.includes(v as Role) || /^#[\da-f]{6}$/i.test(text(v)) ? (v as Color) : or;

  const element = (e: Record<string, unknown>): Element[] => {
    const frame = {
      id: newId(),
      x: number(e.x, 0),
      y: number(e.y, 0),
      w: Math.max(0, number(e.w, 200)),
      h: Math.max(0, number(e.h, 100)),
    };
    if (e.type === "image") {
      const src = text(e.src);
      return src.startsWith("data:image/") ? [{ ...frame, type: "image", src, alt: text(e.alt) }] : [];
    }
    if (e.type === "table") {
      const rows = (Array.isArray(e.cells) ? e.cells : []).filter(Array.isArray).slice(0, 100);
      const cols = Math.min(30, Math.max(0, ...rows.map((r) => r.length)));
      if (!cols) return [];
      return [
        {
          ...frame,
          type: "table",
          cells: rows.map((row) => Array.from({ length: cols }, (_, c) => text(row[c]))),
          size: Math.min(400, Math.max(6, number(e.size, 18))),
          align: one(["left", "center", "right"] as const, e.align, "left"),
          color: color(e.color, "text"),
          accent: color(e.accent, "accent"),
          header: e.header !== false,
          striped: e.striped !== false,
        },
      ];
    }
    return [
      box({
        ...frame,
        shape: one(shapes, e.shape, "none"),
        fill: color(e.fill, null),
        stroke: color(e.stroke, null),
        rising: e.rising === true,
        reverse: e.reverse === true,
        text: text(e.text),
        placeholder: text(e.placeholder) || undefined,
        size: Math.min(400, Math.max(6, number(e.size, 24))),
        bold: e.bold === true,
        italic: e.italic === true,
        ...(e.underline === true && { underline: true }),
        bullets: e.bullets === true,
        align: one(["left", "center", "right"] as const, e.align, "left"),
        valign: one(["top", "middle", "bottom"] as const, e.valign, "top"),
        color: color(e.color, "text"),
      }),
    ];
  };
  const slides = file.slides.map(
    (s: Record<string, unknown>): Slide => ({
      id: newId(),
      background: color(s?.background, "background"),
      notes: text(s?.notes),
      elements: (Array.isArray(s?.elements) ? s.elements : []).filter(Boolean).flatMap(element),
    }),
  );
  return {
    theme: one(Object.keys(themes) as ThemeId[], file.theme, "paper"),
    slides: slides.length ? slides : [newSlide([])],
  };
}

export function serialize(deck: Deck): string {
  const slides = deck.slides.map(({ id: _, elements, ...s }) => ({
    ...s,
    elements: elements.map(({ id: _, ...e }) => e),
  }));
  return JSON.stringify({ format: "nexus-slides", version: 1, theme: deck.theme, slides }, null, 1);
}
