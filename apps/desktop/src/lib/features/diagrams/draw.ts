import {
  border, ink, isList, LIFELINE_HEAD, LINE_COLOR, LINE_HEIGHT, listLayout, measure, room, ROW, sizeOf, wrap,
  type Diagram, type Item, type Link, type Tip,
} from "./diagram";
import { extent, routes, type Path, type Point } from "./route";

// Everything is drawn as SVG text, so the editor, the previews and the exported files are the same.

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

interface Look { size: number; color: string; bold?: boolean; italic?: boolean; anchor?: "start" | "middle" | "end" }
/** One line of text. `y` is its middle. The baseline is worked out here, because PDF files ignore the property for it. */
const line = (text: string, x: number, y: number, { size, color, bold, italic, anchor = "start" }: Look) =>
  text && `<text x="${x}" y="${y + size * 0.35}" font-size="${size}" fill="${color}" text-anchor="${anchor}"${bold ? ' font-weight="bold"' : ""}${italic ? ' font-style="italic"' : ""}>${escape(text)}</text>`;

/** Border of a shape. */
function outline({ kind, w, h }: Item): string {
  const rect = (r: number) => `<rect width="${w}" height="${h}" rx="${r}"/>`;
  const path = (d: string) => `<path d="${d}"/>`;
  switch (kind) {
    case "round": return rect(10);
    case "pill": return rect(h / 2);
    case "ellipse": return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
    case "diamond": return path(`M${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}L0 ${h / 2}Z`);
    case "hexagon": return path(`M18 0H${w - 18}L${w} ${h / 2}L${w - 18} ${h}H18L0 ${h / 2}Z`);
    case "io": return path(`M16 0H${w}L${w - 16} ${h}H0Z`);
    case "document": return path(`M0 0H${w}V${h - 10}C${w * 0.75} ${h - 24} ${w * 0.6} ${h - 18} ${w / 2} ${h - 8}S${w * 0.2} ${h + 4} 0 ${h - 8}Z`);
    case "database": return path(`M0 11V${h - 11}A${w / 2} 11 0 0 0 ${w} ${h - 11}V11A${w / 2} 11 0 0 0 0 11A${w / 2} 11 0 0 0 ${w} 11`);
    case "cloud": {
      const p = (x: number, y: number) => `${Math.round(w * x)} ${Math.round(h * y)}`;
      return path(`M${p(0.24, 0.9)}C${p(0.06, 0.94)} ${p(-0.04, 0.62)} ${p(0.12, 0.5)}C${p(0.06, 0.22)} ${p(0.28, 0.1)} ${p(0.38, 0.24)}C${p(0.46, -0.04)} ${p(0.74, -0.02)} ${p(0.76, 0.26)}C${p(0.94, 0.2)} ${p(1.04, 0.5)} ${p(0.92, 0.6)}C${p(1, 0.84)} ${p(0.84, 0.98)} ${p(0.72, 0.88)}C${p(0.6, 1.04)} ${p(0.36, 1.04)} ${p(0.24, 0.9)}Z`);
    }
    case "note": return path(`M0 0H${w - 16}L${w} 16V${h}H0ZM${w - 16} 0V16H${w}`);
    default: return rect(4);
  }
}

function list(item: Item, stroke: string): string {
  const { head, sections } = listLayout(item);
  const color = ink(item);
  const name = { size: 14, color, bold: true, anchor: "middle" as const };
  const { w, h, fill, stereotype, text } = item;
  let svg = `<rect width="${w}" height="${h}" rx="6" fill="#ffffff"/><path d="M0 ${head}V6A6 6 0 0 1 6 0H${w - 6}A6 6 0 0 1 ${w} 6V${head}Z" fill="${fill ?? "none"}"/>`;
  if (stereotype) svg += line(stereotype, w / 2, 16, { size: 12, color, italic: true, anchor: "middle" });
  svg += line(text, w / 2, stereotype ? 33 : 17, name);
  for (const { y, lines } of sections) {
    svg += `<path d="M0 ${y}H${w}" stroke="${stroke}"/>`;
    for (const [i, text] of lines.entries()) {
      const at = y + 6 + ROW * (i + 0.5);
      const [, key, rest] = /^(PK|FK) +(.*)$/.exec(text) ?? [];
      if (key) svg += line(key, 11, at, { size: 10, color: stroke, bold: true });
      svg += line(rest ?? text, item.kind === "entity" ? 34 : 11, at, { size: 13, color: "#1b1c1f", bold: key === "PK" });
    }
  }
  return `${svg}<rect width="${w}" height="${h}" rx="6" fill="none" stroke="${stroke}" stroke-width="1.5"/>`;
}

/** A shape, with its corner at 0, 0. `bare` leaves its text out, while it is being edited. */
export function drawItem(item: Item, bare = false): string {
  const { kind, w, h } = item;
  const stroke = border(item.fill);
  if (isList(item)) return list(bare ? { ...item, text: "", stereotype: item.stereotype && " ", sections: item.sections?.map((s) => s.replace(/[^\n]+/g, "")) } : item, stroke);
  const paint = `fill="${item.fill ?? "none"}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"`;
  let svg = "";
  if (kind === "actor") {
    const m = w / 2;
    const b = h - 26;
    const r = b * 0.17;
    svg = `<g fill="${item.fill ?? "#ffffff"}" stroke="${stroke}" stroke-width="2" stroke-linecap="round"><circle cx="${m}" cy="${r + 1}" r="${r}"/><path d="M${m} ${2 * r + 1}V${b * 0.66}M${m - b * 0.28} ${b * 0.46}H${m + b * 0.28}M${m - b * 0.24} ${b}L${m} ${b * 0.66}L${m + b * 0.24} ${b}" fill="none"/></g>`;
  } else if (kind === "lifeline") {
    svg = `<path d="M${w / 2} ${LIFELINE_HEAD}V${h}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="6 5"/><rect width="${w}" height="${LIFELINE_HEAD}" rx="8" ${paint}/>`;
  } else if (kind === "frame") {
    svg = `<rect width="${w}" height="${h}" rx="8" fill="${item.fill ?? "none"}" fill-opacity="0.35" stroke="${stroke}" stroke-opacity="0.7" stroke-width="1.5"/>`;
  } else if (kind !== "text" || item.fill) {
    svg = `<g ${kind === "text" ? `fill="${item.fill}"` : paint}>${outline(item)}</g>`;
  }
  if (kind === "component") {
    svg += `<g fill="#ffffff" stroke="${stroke}" stroke-width="1.2"><rect x="${w - 24}" y="8" width="14" height="16"/><rect x="${w - 28}" y="11" width="8" height="4"/><rect x="${w - 28}" y="17" width="8" height="4"/></g>`;
  }
  if (bare || !item.text) return svg;
  const size = sizeOf(item);
  const space = room(item);
  const lines = wrap(item.text, space.w, size, item.bold);
  const step = size * LINE_HEIGHT;
  const start = kind === "frame";
  const top = space.y + (start ? 0 : (space.h - lines.length * step) / 2);
  return svg + lines.map((text, i) => line(text, start ? space.x : space.x + space.w / 2, top + step * (i + 0.5), { size, color: ink(item), bold: item.bold, anchor: start ? "start" : "middle" })).join("");
}

/** The end of a link. `out` goes away from the shape. */
function tip(kind: Tip, [x, y]: Point, [ux, uy]: Point, color: string): string {
  if (kind === "none") return "";
  // Along the link and across it.
  const at = (along: number, across: number) => `${Math.round((x + ux * along - uy * across) * 10) / 10} ${Math.round((y + uy * along + ux * across) * 10) / 10}`;
  const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  const bar = (along: number) => `M${at(along, 6)}L${at(along, -6)}`;
  const foot = `M${at(0, 7)}L${at(12, 0)}L${at(0, -7)}`;
  const ring = (along: number) => {
    const [cx, cy] = at(along, 0).split(" ");
    return `<circle cx="${cx}" cy="${cy}" r="4.5" fill="#ffffff" stroke="${color}" stroke-width="1.5"/>`;
  };
  switch (kind) {
    case "arrow": return path(`M${at(11, 6)}L${at(0, 0)}L${at(11, -6)}`, "none");
    case "filled": return path(`M${at(10, 5)}L${at(1, 0)}L${at(10, -5)}Z`, color);
    case "triangle": return path(`M${at(15, 9)}L${at(1, 0)}L${at(15, -9)}Z`, "#ffffff");
    case "diamond": return path(`M${at(1, 0)}L${at(10, 6)}L${at(19, 0)}L${at(10, -6)}Z`, "#ffffff");
    case "solidDiamond": return path(`M${at(1, 0)}L${at(10, 6)}L${at(19, 0)}L${at(10, -6)}Z`, color);
    case "one": return path(`${bar(8)}${bar(12)}`, "none");
    case "many": return path(foot, "none");
    case "oneMany": return path(`${foot}${bar(16)}`, "none");
    case "zeroOne": return path(bar(8), "none") + ring(16);
    case "zeroMany": return path(foot, "none") + ring(17);
  }
}

const TEXT = 13;
export function drawLink(link: Link, { d, points, out, middle }: Path, bare = false): string {
  const { color } = link;
  let svg = `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5"${link.line === "dashed" ? ' stroke-dasharray="6 5"' : ""}/>`;
  svg += tip(link.start, points[0], out[0], color) + tip(link.end, points.at(-1)!, out[1], color);
  for (const [text, [x, y], [ux, uy]] of [[link.fromText, points[0], out[0]], [link.toText, points.at(-1)!, out[1]]] as const) {
    const look = { size: 12, color: "#1b1c1f" };
    if (Math.abs(ux) >= Math.abs(uy)) svg += line(text, x + Math.sign(ux) * 22, y - 11, { ...look, anchor: ux > 0 ? "start" : "end" });
    else svg += line(text, x + 9, y + Math.sign(uy) * 26, look);
  }
  if (link.text && !bare) {
    const lines = link.text.split("\n");
    const w = Math.max(...lines.map((l) => measure(l, TEXT))) + 10;
    const h = lines.length * TEXT * LINE_HEIGHT;
    // Above the arrow of a message, and over the line of any other link.
    const message = link.from.at !== undefined && link.from.item !== link.to.item;
    const x = link.from.at !== undefined && link.from.item === link.to.item ? middle[0] + w / 2 + 2 : middle[0];
    const y = message ? middle[1] - h / 2 - 3 : middle[1];
    svg += `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="3" fill="#ffffff"${message ? ' fill-opacity="0"' : ""}/>`;
    svg += lines.map((l, i) => line(l, x, y - h / 2 + TEXT * LINE_HEIGHT * (i + 0.5), { size: TEXT, color: "#1b1c1f", anchor: "middle" })).join("");
  }
  return svg;
}

/** Groups are behind the links, and the other shapes are in front of them. */
export const layers = (diagram: Diagram) => ({
  back: diagram.items.filter((i) => i.kind === "frame" || i.kind === "lifeline"),
  front: diagram.items.filter((i) => i.kind !== "frame" && i.kind !== "lifeline"),
});

/** The whole diagram as an SVG file. */
export function toSvg(diagram: Diagram, { font = "'Inter Variable', Inter, sans-serif", style = "", background = "#ffffff" as string | null } = {}) {
  const paths = routes(diagram);
  const { x, y, w, h } = extent(diagram, paths, 24);
  const { back, front } = layers(diagram);
  const place = (i: Item) => `<g transform="translate(${i.x} ${i.y})">${drawItem(i)}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" font-family="${font}">${style && `<style>${style}</style>`}${background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${background}"/>` : ""}${back.map(place).join("")}${diagram.links.map((l) => drawLink(l, paths.get(l.id)!)).join("")}${front.map(place).join("")}</svg>`;
  return { svg, width: w, height: h };
}
/** How a kind of link looks, for the lists. */
export const sample = (style: Pick<Link, "line" | "start" | "end">) =>
  `<svg viewBox="0 0 64 20" width="64" height="20">${drawLink({ ...style, text: "", fromText: "", toText: "", color: LINE_COLOR } as Link, { d: "M2 10H62", points: [[2, 10], [62, 10]], out: [[1, 0], [-1, 0]], middle: [32, 10] })}</svg>`;
