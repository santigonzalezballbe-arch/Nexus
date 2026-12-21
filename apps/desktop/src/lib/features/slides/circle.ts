import type { Picked } from "$lib/ai/assistant.svelte";
import { circled, circledWords, contentBox, partNote, type Point } from "$lib/ai/circle";
import { isLine, newId, readElement, themes, type Deck, type Element, type Slide } from "./deck";

const nameOf = (e: Element) =>
  e.type === "image" ? "Imagen" : e.type === "table" ? "Tabla" : isLine(e) ? "Línea" : e.shape === "none" || e.text ? "Texto" : "Forma";

/** An element without what the AI cannot use, and with "" for no color, as it answers. */
function describe(e: Element) {
  if (e.type === "image") return { ...e, src: undefined };
  return e.type === "box" ? { ...e, fill: e.fill ?? "", stroke: e.stroke ?? "" } : e;
}
const textOf = (e: Element) => (e.type === "table" ? e.cells.flat().join(" ") : e.type === "box" ? e.text : e.alt);

interface Options {
  deck: Deck;
  slide: Slide;
  title: string;
  /** Shows other elements in the slide, or its own with null, without saving them. */
  onshow: (elements: Element[] | null) => void;
  onaccept: (elements: Element[]) => void;
  onedit: (ids: string[]) => void;
}

export function pick(frame: HTMLElement, path: Point[], { deck, slide, title, onshow, onaccept, onedit }: Options): Picked | null {
  const domOf = (id: string) => frame.querySelector(`[data-id="${id}"]`);
  const elements = slide.elements.flatMap((value) => {
    const dom = domOf(value.id);
    return dom ? [{ value, box: contentBox(dom) }] : [];
  });
  const picked = circled(elements, path);
  if (!picked.length) return null;
  const ids = picked.map((e) => e.id);
  const others = slide.elements.filter((e) => !picked.includes(e));
  const context = [
    `Presentation: ${title}. Slide ${deck.slides.indexOf(slide) + 1} of ${deck.slides.length}.`,
    `Colors of the theme: ${JSON.stringify({ ...themes[deck.theme], label: undefined })}. Background of the slide: ${slide.background}.`,
    others.length && `Other elements of the slide, which stay as they are:\n${JSON.stringify(others.map(describe))}`,
    partNote(circledWords(ids.flatMap((id) => domOf(id) ?? []), path)),
  ];

  let proposal: Element[] = [];
  let marked = ids;
  /** The slide with the proposal where the first of the replaced elements was. */
  const result = () => slide.elements.flatMap((e) => (e === picked[0] ? proposal : picked.includes(e) ? [] : [e]));
  return {
    app: "slides",
    label: picked.length === 1 ? nameOf(picked[0]) : `${picked.length} elementos`,
    selection: JSON.stringify(picked.map(describe)),
    context: context.filter(Boolean).join("\n\n"),
    boxes: () => marked.flatMap((id) => domOf(id)?.getBoundingClientRect() ?? []),
    show(content) {
      if (!Array.isArray(content)) throw new Error("La respuesta de la IA no encaja en la diapositiva. Prueba otra vez.");
      const used = new Set<string>();
      proposal = content.flatMap((answer) => {
        const original = picked.find((e) => e.id === answer?.id && e.type === answer.type && !used.has(e.id));
        if (original) used.add(original.id);
        // The answer does not have every value, such as the source of an image.
        return readElement({ ...original, ...answer }).map((e) => ({ ...e, id: original?.id ?? newId() }));
      });
      marked = proposal.map((e) => e.id);
      onshow(result());
      return proposal.map(textOf).filter(Boolean).join(" ");
    },
    hide() {
      marked = ids;
      onshow(null);
    },
    compare(original) {
      marked = original ? ids : proposal.map((e) => e.id);
      onshow(original ? null : result());
    },
    accept() {
      onshow(null);
      onaccept(result());
    },
    edit: () => onedit(ids),
  };
}
