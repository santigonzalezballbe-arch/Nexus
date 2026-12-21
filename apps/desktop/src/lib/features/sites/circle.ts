import type { Picked } from "$lib/ai/assistant.svelte";
import { circled, circledWords, contentBox, partNote, type Box, type Point } from "$lib/ai/circle";
import { elementsOf, ID, nameOf, textBlock } from "./page";

/** Longer style sheets leave no room for the page. */
const MAX_STYLES = 20_000;
const ADDRESSES = ["href", "src", "action", "formaction", "xlink:href"];

const isUnsafe = (name: string, value: string) => {
  if (name.startsWith("on") || name === "srcdoc") return true;
  if (name === "style" || name === "poster") return /(^|url\(\s*["']?)\s*(https?:)?\/\//i.test(value);
  if (!ADDRESSES.includes(name)) return false;
  // Browsers ignore some characters in addresses, so one of them reads it.
  const { protocol } = URL.canParse(value, "https://x") ? new URL(value, "https://x") : { protocol: "" };
  return protocol === "javascript:" || (protocol === "data:" && !value.startsWith("data:image/"));
};
const isRemote = (e: Element) => ["src", "srcset"].some((name) => /(^|[\s,])(https?:)?\/\//i.test(e.getAttribute(name) ?? ""));

/**
 * Reads the HTML of a proposal for the page. Code and files from the Internet stay only if the
 * original had them.
 */
export function readHtml(page: Document, html: string, original: Element[]): ChildNode[] {
  const holder = page.createElement("template");
  holder.innerHTML = html;
  const before = original.flatMap((e) => [e, ...e.querySelectorAll("*")]);
  const kept = new Set(before.flatMap((e) => [...e.attributes].map((a) => `${a.name}=${a.value}`)));
  const whole = new Set(before.map((e) => e.outerHTML));
  for (const e of holder.content.querySelectorAll("*")) {
    const risky = e.matches("script, iframe, object, embed, base, link, meta, style");
    if (risky && !whole.has(e.outerHTML)) {
      e.remove();
      continue;
    }
    const files = ["src", "srcset"].filter((name) => e.hasAttribute(name));
    if (isRemote(e) && !files.every((name) => kept.has(`${name}=${e.getAttribute(name)}`))) {
      e.remove();
      continue;
    }
    for (const { name, value } of [...e.attributes]) {
      if (isUnsafe(name, value) && !kept.has(`${name}=${value}`)) e.removeAttribute(name);
    }
  }
  return [...holder.content.childNodes];
}

/** The smallest run of siblings that has every element inside. */
function together(elements: HTMLElement[]): HTMLElement[] {
  if (elements.length < 2) return elements;
  let parent = elements[0].parentElement!;
  while (!elements.every((e) => e !== parent && parent.contains(e))) parent = parent.parentElement!;
  const children = [...parent.children] as HTMLElement[];
  const has = children.map((child) => elements.some((e) => child.contains(e)));
  return children.slice(has.indexOf(true), has.lastIndexOf(true) + 1);
}

interface Options {
  page: Document;
  frame: HTMLIFrameElement;
  /** The style sheets of the site. */
  styles: string;
  /** Draws the page again after it changes. */
  onshow: () => void;
  onaccept: (first: HTMLElement | null) => void;
  onedit: (e: HTMLElement) => void;
}

export function pick(path: Point[], { page, frame, styles, onshow, onaccept, onedit }: Options): Picked | null {
  const live = frame.contentDocument;
  if (!live) return null;
  /** From the page, which is scaled to fit, to this window. */
  const place = (box: Box): Box => {
    const outer = frame.getBoundingClientRect();
    const scale = outer.width / frame.clientWidth;
    return { x: outer.x + box.x * scale, y: outer.y + box.y * scale, width: box.width * scale, height: box.height * scale };
  };
  const all = elementsOf(page);
  const things = [...live.body.querySelectorAll<HTMLElement>(`[${ID}]:not(main)`)].map((value) => ({
    value,
    box: place(contentBox(value)),
  }));
  // A word in bold is part of its paragraph.
  const hits = new Set(circled(things, path, 0.7).map((e) => textBlock(e) ?? e));
  const outer = [...hits].filter((e) => ![...hits].some((other) => other !== e && other.contains(e)));
  const shown = together(outer);
  const picked = shown.flatMap((e) => all[Number(e.getAttribute(ID))] ?? []);
  if (!picked.length) return null;

  const inline = [...page.querySelectorAll("head style")].map((s) => s.textContent);
  const headings = [...page.querySelectorAll("h1, h2, h3")].map((h) => `${"#".repeat(Number(h.localName[1]))} ${h.textContent?.trim()}`);
  const context = [
    `Page: ${page.title}`,
    headings.length && `Headings of the page:\n${headings.join("\n").slice(0, 4000)}`,
    `Style sheet:\n${[styles, ...inline].join("\n").slice(0, MAX_STYLES)}`,
    partNote(circledWords(shown, path, place)),
  ];

  // Marks the place while the proposal takes the place of the original.
  const mark = page.createComment("");
  let proposal: ChildNode[] = [];
  const text = (nodes: ChildNode[]) => nodes.map((n) => n.textContent?.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ");
  /** What was circled, with the line breaks in between. */
  const original: ChildNode[] = [picked[0]];
  while (original.at(-1) !== picked.at(-1)) original.push(original.at(-1)!.nextSibling!);
  let current = original;
  function put(nodes: ChildNode[]) {
    if (current === nodes) return;
    current[0]?.before(mark);
    for (const n of current) n.remove();
    mark.after(...nodes);
    // An empty proposal leaves the mark, to know where the original goes.
    if (nodes.length) mark.remove();
    current = nodes;
    onshow();
  }
  return {
    app: "sites",
    label: picked.length === 1 ? nameOf(picked[0]) : `${picked.length} bloques`,
    selection: original.map((n) => (n as Element).outerHTML ?? n.textContent).join(""),
    context: context.filter(Boolean).join("\n\n"),
    boxes: () => {
      const now = elementsOf(page);
      return current.flatMap((node) => {
        const at = now.indexOf(node as HTMLElement);
        const e = at >= 0 && frame.contentDocument?.querySelector(`[${ID}="${at}"]`);
        return e ? [place(e.getBoundingClientRect())] : [];
      });
    },
    show(content) {
      proposal = readHtml(page, String(content), picked);
      put(proposal);
      return text(proposal);
    },
    hide: () => put(original),
    compare: (before) => put(before ? original : proposal),
    accept() {
      put(proposal);
      mark.remove();
      onaccept((proposal.find((n) => n.nodeType === Node.ELEMENT_NODE) as HTMLElement) ?? null);
    },
    edit: () => onedit(picked[0]),
  };
}
