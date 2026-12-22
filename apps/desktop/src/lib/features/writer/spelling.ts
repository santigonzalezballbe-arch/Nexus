import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { toastError } from "$lib/design-system/toast.svelte";
import { checkSpelling } from "$lib/ipc";

export const languages = [
  { code: "es", label: "Español" },
  { code: "ca", label: "Català" },
  { code: "en", label: "English (US)" },
  { code: "en-gb", label: "English (UK)" },
  { code: "fr", label: "Français" },
  { code: "pt-pt", label: "Português" },
];

const key = new PluginKey<DecorationSet>("spelling");
const WAIT = 350;

/** Words of a paragraph with their place in the document. Numbers, code and addresses are not words. */
function wordsOf(block: Node, pos: number) {
  const text = block.textBetween(0, block.content.size, undefined, " ");
  const found: { word: string; from: number; to: number }[] = [];
  for (const { 0: word, index } of text.matchAll(/(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|[a-z\d-]+(?:\.[a-z\d-]+)+(?:\/\S*)?|[\p{L}\p{M}\p{N}_]+(?:['’·-][\p{L}\p{M}\p{N}_]+)*/gu)) {
    if (/[\p{N}_@/.]/u.test(word) || word.length < 2) continue;
    // Initials, such as IVA, are rarely in dictionaries.
    if (word.length < 6 && word === word.toLocaleUpperCase()) continue;
    const from = pos + 1 + index;
    if (block.rangeHasMark(index, index + word.length, block.type.schema.marks.code)) continue;
    found.push({ word: word.replaceAll("’", "'"), from, to: from + word.length });
  }
  return found;
}

/** Marks misspelled words, some time after each change. It does not change the document. */
export class SpellChecker {
  /** What the dictionary said about each word. */
  #known = new Map<string, boolean>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #ignored = new Set<string>();

  constructor(
    readonly editor: Editor,
    /** Empty turns it off. */
    public language: string,
    readonly onresult: (count: number) => void,
  ) {
    editor.registerPlugin(
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, marks) => tr.getMeta(key) ?? marks.map(tr.mapping, tr.doc),
        },
        props: { decorations: (state) => key.getState(state) },
      }),
    );
    editor.on("update", () => this.later());
    this.later();
  }

  later() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.check().catch(toastError), WAIT);
  }
  use(language: string) {
    this.language = language;
    this.#known.clear();
    return this.check();
  }
  ignore(word: string) {
    this.#ignored.add(word);
    return this.check();
  }
  /** After adding a word to the dictionary. */
  forget(word: string) {
    this.#known.delete(word);
    return this.check();
  }

  async check() {
    const { editor, language } = this;
    if (editor.isDestroyed) return;
    if (!language) return this.#show([]);
    const { doc, selection } = editor.state;
    const words: ReturnType<typeof wordsOf> = [];
    doc.descendants((node, pos) => {
      if (node.isTextblock && node.type.name !== "codeBlock") words.push(...wordsOf(node, pos));
      return !node.isTextblock;
    });
    const unknown = [...new Set(words.map((w) => w.word))].filter((w) => !this.#known.has(w));
    if (unknown.length) {
      const wrong = new Set(await checkSpelling(language, unknown));
      if (language !== this.language) return;
      for (const word of unknown) this.#known.set(word, !wrong.has(word));
    }
    // The document changed while waiting, and another check is on its way.
    if (editor.isDestroyed || editor.state.doc !== doc) return;
    // A word that is still being written is not wrong yet.
    const writing = editor.isFocused && selection.empty ? selection.from : -1;
    this.#show(words.filter((w) => !this.#known.get(w.word) && !this.#ignored.has(w.word) && w.to !== writing));
  }
  #show(wrong: { word: string; from: number; to: number }[]) {
    const { state, view } = this.editor;
    const marks = wrong.map(({ from, to, word }) => Decoration.inline(from, to, { class: "misspelled" }, { word }));
    view.dispatch(state.tr.setMeta(key, DecorationSet.create(state.doc, marks)).setMeta("addToHistory", false));
    this.onresult(wrong.length);
  }

  /** The misspelled word at a position. */
  at(pos: number): { word: string; from: number; to: number } | null {
    const mark = key.getState(this.editor.state)?.find(pos, pos)[0];
    return mark ? { word: mark.spec.word, from: mark.from, to: mark.to } : null;
  }
  /** Selects the next misspelled word after the cursor, or the first one. */
  next() {
    const marks = (key.getState(this.editor.state)?.find() ?? []).sort((a, b) => a.from - b.from);
    const mark = marks.find((m) => m.from >= this.editor.state.selection.to) ?? marks[0];
    if (mark) this.editor.chain().focus().setTextSelection({ from: mark.from, to: mark.to }).scrollIntoView().run();
    return mark ? this.at(mark.from) : null;
  }
  destroy() {
    clearTimeout(this.#timer);
  }
}
