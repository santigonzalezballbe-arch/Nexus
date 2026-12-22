import { fromHsv, inkOn, toHsv } from "$lib/colors";

export type Kind =
  | "rect" | "round" | "pill" | "ellipse" | "diamond" | "io" | "document" | "database" | "hexagon" | "cloud" | "note" | "text"
  | "actor" | "component" | "class" | "entity" | "lifeline" | "frame";
export type Side = "top" | "right" | "bottom" | "left";
export type Tip = "none" | "arrow" | "filled" | "triangle" | "diamond" | "solidDiamond" | "one" | "many" | "oneMany" | "zeroOne" | "zeroMany";
export type Route = "elbow" | "straight" | "curve";

/** A shape of the diagram. */
export interface Item {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  /** Small line above the name of a class, such as «interfaz». */
  stereotype?: string;
  /** Lists below the name: attributes and methods of a class, or columns of a table. */
  sections?: string[];
  /** Null for none. */
  fill: string | null;
  size?: number;
  bold?: boolean;
}

export interface End {
  item: string;
  /** Chosen by the user. Without it, the side depends on where the other shape is. */
  side?: Side;
  /** Distance from the top of a lifeline. */
  at?: number;
}
export interface LinkStyle {
  line: "solid" | "dashed";
  start: Tip;
  end: Tip;
  route: Route;
}
export interface Link extends LinkStyle {
  id: string;
  from: End;
  to: End;
  text: string;
  /** Texts beside the ends, such as «1» and «0..*». */
  fromText: string;
  toText: string;
  color: string;
}

export interface Diagram {
  /** Where the links go, if they can choose. */
  flow: "down" | "right";
  items: Item[];
  links: Link[];
}

export const LINE_COLOR = "#4b5563";
export const LINE_HEIGHT = 1.35;
export const LIFELINE_HEAD = 44;
let count = 0;
export const newId = () => `${Date.now().toString(36)}${(count++).toString(36)}`;

// ---- Shapes

interface Shape {
  kind: Kind;
  label: string;
  w: number;
  h: number;
  fill: string | null;
  text?: string;
  stereotype?: string;
  sections?: string[];
  bold?: boolean;
  size?: number;
}
const WHITE = "#ffffff";
const [BLUE, GREEN, YELLOW, ORANGE, TEAL, VIOLET, GRAY] = ["#d9e5fd", "#d2f0dc", "#fdf0b5", "#fde0cb", "#cdeef1", "#e5dcfa", "#e8e9ec"];

/** What can be added, in groups. The same kind can be there more than once, with other contents. */
export const shapes: { group: string; shapes: Shape[] }[] = [
  {
    group: "Básicas",
    shapes: [
      { kind: "rect", label: "Rectángulo", w: 140, h: 60, fill: WHITE },
      { kind: "round", label: "Rectángulo redondeado", w: 140, h: 60, fill: BLUE },
      { kind: "ellipse", label: "Elipse", w: 140, h: 80, fill: WHITE },
      { kind: "hexagon", label: "Hexágono", w: 140, h: 70, fill: WHITE },
      { kind: "cloud", label: "Nube", w: 150, h: 90, fill: WHITE },
      { kind: "note", label: "Nota", w: 150, h: 80, fill: YELLOW },
      { kind: "text", label: "Texto", w: 140, h: 36, fill: null, text: "Texto" },
      { kind: "frame", label: "Marco para agrupar", w: 360, h: 260, fill: GRAY, text: "Grupo", bold: true },
    ],
  },
  {
    group: "Diagrama de flujo",
    shapes: [
      { kind: "pill", label: "Inicio o fin", w: 130, h: 48, fill: GREEN, text: "Inicio" },
      { kind: "rect", label: "Paso", w: 150, h: 60, fill: BLUE, text: "Paso" },
      { kind: "diamond", label: "Decisión", w: 160, h: 100, fill: YELLOW, text: "¿Sí o no?" },
      { kind: "io", label: "Datos de entrada o salida", w: 160, h: 60, fill: VIOLET, text: "Datos" },
      { kind: "document", label: "Documento", w: 140, h: 76, fill: ORANGE, text: "Documento" },
      { kind: "database", label: "Base de datos", w: 120, h: 84, fill: TEAL, text: "Datos" },
    ],
  },
  {
    group: "Clases (UML)",
    shapes: [
      { kind: "class", label: "Clase", w: 180, h: 0, fill: BLUE, text: "Clase", sections: ["- atributo: String", "+ metodo(): void"] },
      { kind: "class", label: "Interfaz", w: 180, h: 0, fill: VIOLET, text: "Interfaz", stereotype: "«interfaz»", sections: ["", "+ metodo(): void"] },
      { kind: "class", label: "Clase abstracta", w: 180, h: 0, fill: TEAL, text: "ClaseAbstracta", stereotype: "«abstracta»", sections: ["# atributo: String", "+ metodo(): void"] },
      { kind: "class", label: "Enumeración", w: 160, h: 0, fill: ORANGE, text: "Estado", stereotype: "«enumeración»", sections: ["ACTIVO\nINACTIVO"] },
      { kind: "component", label: "Componente", w: 160, h: 64, fill: WHITE, text: "Componente" },
      { kind: "frame", label: "Paquete", w: 360, h: 260, fill: GRAY, text: "paquete", bold: true },
    ],
  },
  {
    group: "Base de datos",
    shapes: [{ kind: "entity", label: "Tabla", w: 190, h: 0, fill: GREEN, text: "tabla", sections: ["PK id: int\nnombre: varchar\nFK otra_id: int"] }],
  },
  {
    group: "Personas y mensajes",
    shapes: [
      { kind: "actor", label: "Persona", w: 70, h: 100, fill: null, text: "Usuario" },
      { kind: "ellipse", label: "Caso de uso", w: 170, h: 70, fill: BLUE, text: "Hacer algo" },
      { kind: "lifeline", label: "Participante de una secuencia", w: 140, h: 380, fill: BLUE, text: "Participante" },
    ],
  },
];

/** A new shape with its center at a point. */
export function newItem({ kind, w, h, fill, text = "", stereotype, sections, bold, size }: Shape, x: number, y: number): Item {
  const item = fit({ id: newId(), kind, x: 0, y: 0, w, h, text, fill, ...(stereotype && { stereotype }), ...(sections && { sections }), ...(bold && { bold }), ...(size && { size }) });
  return { ...item, x: Math.round(x - item.w / 2), y: Math.round(y - item.h / 2) };
}

/** Classes and tables, whose size depends on what they say. */
export const isList = (item: Item) => item.kind === "class" || item.kind === "entity";

// ---- Text

const context = document.createElement("canvas").getContext("2d")!;
export function measure(text: string, size: number, bold = false): number {
  context.font = `${bold ? 650 : 400} ${size}px "Inter Variable"`;
  return context.measureText(text).width;
}
/** Cuts a text in lines that fit in a width. */
export function wrap(text: string, width: number, size: number, bold = false): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const lines = [""];
    for (const word of paragraph.split(" ")) {
      const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (lines.at(-1) && measure(longer, size, bold) > width) lines.push(word);
      else lines[lines.length - 1] = longer;
    }
    return lines;
  });
}

export const sizeOf = (item: Item) => item.size ?? 14;
/** Part of a shape that its text can use. */
export function room(item: Item): { x: number; y: number; w: number; h: number } {
  const { w, h } = item;
  switch (item.kind) {
    case "diamond": return { x: w * 0.2, y: h * 0.2, w: w * 0.6, h: h * 0.6 };
    case "ellipse":
    case "cloud": return { x: w * 0.13, y: h * 0.13, w: w * 0.74, h: h * 0.74 };
    case "hexagon":
    case "io": return { x: 22, y: 6, w: w - 44, h: h - 12 };
    case "database": return { x: 8, y: 22, w: w - 16, h: h - 32 };
    case "document": return { x: 8, y: 4, w: w - 16, h: h - 20 };
    case "component": return { x: 10, y: 6, w: w - 40, h: h - 12 };
    case "actor": return { x: -30, y: h - 22, w: w + 60, h: 22 };
    case "lifeline": return { x: 8, y: 0, w: w - 16, h: LIFELINE_HEAD };
    case "frame": return { x: 12, y: 8, w: w - 24, h: 24 };
    default: return { x: 10, y: 6, w: w - 20, h: h - 12 };
  }
}

export const ROW = 19;
/** Where each part of a class or table goes. */
export function listLayout(item: Item): { head: number; sections: { y: number; h: number; lines: string[] }[] } {
  const head = item.stereotype ? 50 : 34;
  let y = head;
  const sections = (item.sections ?? []).map((text) => {
    const lines = text ? text.split("\n") : [];
    const part = { y, h: Math.max(1, lines.length) * ROW + 12, lines };
    y += part.h;
    return part;
  });
  return { head, sections };
}

/** Makes a shape big enough for its text. */
export function fit(item: Item): Item {
  if (isList(item)) {
    const { head, sections } = listLayout(item);
    const lines = sections.flatMap((s) => s.lines.map((l) => measure(l, 13) + (/^(PK|FK) /.test(l) ? 34 : 24)));
    const w = Math.ceil(Math.max(item.w, 120, measure(item.text, 14, true) + 28, measure(item.stereotype ?? "", 12) + 28, ...lines));
    return { ...item, w, h: head + sections.reduce((sum, s) => sum + s.h, 0) };
  }
  if (item.kind === "frame" || item.kind === "actor" || item.kind === "lifeline") return item;
  const size = sizeOf(item);
  const space = room(item);
  const needed = wrap(item.text, space.w, size, item.bold).length * size * LINE_HEIGHT;
  if (needed <= space.h + 1) return item;
  return { ...item, h: Math.ceil(item.h * (item.kind === "diamond" ? needed / space.h : 1) + (item.kind === "diamond" ? 0 : needed - space.h)) };
}

// ---- Colors

/** Color of the border that goes with a fill. */
export function border(fill: string | null): string {
  if (!fill) return LINE_COLOR;
  const [h, s, v] = toHsv(fill);
  if (s < 0.05) return v < 0.5 ? fill : "#6b7280";
  return fromHsv(v > 0.7 ? [h, Math.max(0.6, s), 0.62] : [h, s, v * 0.75]);
}
export const ink = (item: Item) => (item.fill && item.kind !== "frame" ? inkOn(item.fill) : "#1b1c1f");

// ---- Links

const style = (line: LinkStyle["line"], start: Tip, end: Tip) => ({ line, start, end });
export const relations: { group: string; relations: ({ label: string } & Omit<LinkStyle, "route">)[] }[] = [
  {
    group: "Generales",
    relations: [
      { label: "Flecha", ...style("solid", "none", "filled") },
      { label: "Línea", ...style("solid", "none", "none") },
      { label: "Flecha discontinua", ...style("dashed", "none", "filled") },
      { label: "Flecha doble", ...style("solid", "filled", "filled") },
    ],
  },
  {
    group: "Clases (UML)",
    relations: [
      { label: "Asociación", ...style("solid", "none", "arrow") },
      { label: "Herencia", ...style("solid", "none", "triangle") },
      { label: "Implementación", ...style("dashed", "none", "triangle") },
      { label: "Composición", ...style("solid", "solidDiamond", "none") },
      { label: "Agregación", ...style("solid", "diamond", "none") },
      { label: "Dependencia", ...style("dashed", "none", "arrow") },
    ],
  },
  {
    group: "Base de datos",
    relations: [
      { label: "Uno a muchos", ...style("solid", "one", "oneMany") },
      { label: "Uno a cero o muchos", ...style("solid", "one", "zeroMany") },
      { label: "Uno a uno", ...style("solid", "one", "one") },
      { label: "Uno a cero o uno", ...style("solid", "one", "zeroOne") },
      { label: "Muchos a muchos", ...style("solid", "oneMany", "oneMany") },
    ],
  },
];

export function newLink(from: End, to: End, values: Partial<Link> = {}): Link {
  return { id: newId(), from, to, text: "", fromText: "", toText: "", color: LINE_COLOR, line: "solid", start: "none", end: "filled", route: "elbow", ...values };
}
/** The style for a new link: like the others of the shape, or what its kind usually has. */
export function linkStyle(diagram: Diagram, item: Item): Partial<Link> {
  const like = diagram.links.findLast((l) => l.from.item === item.id) ?? diagram.links.findLast((l) => l.to.item === item.id);
  if (like) return { line: like.line, start: like.start, end: like.end, route: like.route, color: like.color };
  if (item.kind === "class") return style("solid", "none", "arrow");
  if (item.kind === "entity") return style("solid", "one", "oneMany");
  if (item.kind === "actor") return { ...style("solid", "none", "none"), route: "straight" };
  return {};
}

// ---- Changes

/** Deletes shapes and links, and the links of what is deleted. */
export function without(diagram: Diagram, ids: string[]): Diagram {
  const gone = new Set(ids);
  return {
    ...diagram,
    items: diagram.items.filter((i) => !gone.has(i.id)),
    links: diagram.links.filter((l) => ![l.id, l.from.item, l.to.item].some((id) => gone.has(id))),
  };
}
/** Copies shapes, with the links between them. */
export function copyOf({ items, links }: Pick<Diagram, "items" | "links">, by: number): Pick<Diagram, "items" | "links"> {
  const ids = new Map(items.map((i) => [i.id, newId()]));
  return {
    items: items.map((i) => ({ ...i, id: ids.get(i.id)!, x: i.x + by, y: i.y + by })),
    links: links
      .filter((l) => ids.has(l.from.item) && ids.has(l.to.item))
      .map((l) => ({ ...l, id: newId(), from: { ...l.from, item: ids.get(l.from.item)! }, to: { ...l.to, item: ids.get(l.to.item)! } })),
  };
}
/** Shapes completely inside a frame, which move with it. */
export function inside(diagram: Diagram, frame: Item): Item[] {
  return diagram.items.filter(
    (i) => i !== frame && i.x >= frame.x && i.y >= frame.y && i.x + i.w <= frame.x + frame.w && i.y + i.h <= frame.y + frame.h,
  );
}
export function bounds(items: Pick<Item, "x" | "y" | "w" | "h">[]): { x: number; y: number; w: number; h: number } {
  if (!items.length) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...items.map((i) => i.x));
  const y = Math.min(...items.map((i) => i.y));
  return { x, y, w: Math.max(...items.map((i) => i.x + i.w)) - x, h: Math.max(...items.map((i) => i.y + i.h)) - y };
}

// ---- Files

export const serialize = (diagram: Diagram) => JSON.stringify({ version: 1, ...diagram });
export function parse(content: string): Diagram {
  if (!content.trim()) return { flow: "down", items: [], links: [] };
  const { version, flow, items, links } = JSON.parse(content);
  if (version !== 1 || !Array.isArray(items) || !Array.isArray(links)) throw new Error("Este diagrama es de una versión más nueva de Nexus.");
  const ids = new Set(items.map((i: Item) => i.id));
  return { flow: flow === "right" ? "right" : "down", items, links: links.filter((l: Link) => ids.has(l.from.item) && ids.has(l.to.item)) };
}
