import * as api from "./api";
import type { Box, Point } from "./circle";

/** What the user circled, as the app that has it sees it. */
export interface Picked {
  app: api.Request["app"];
  /** Such as "2 párrafos". */
  label: string;
  selection: string;
  context: string;
  /** Where it is in the window, to mark it. */
  boxes: () => Box[];
  /** Shows a proposal in the document without saving it, and returns its text. Fails if it does not fit. */
  show: (content: unknown) => string;
  /** Puts back what was there. */
  hide: () => void;
  /** Shows the original for a moment. Left out when the preview has both. */
  compare?: (original: boolean) => void;
  /** Makes the proposal part of the document. */
  accept: () => void;
  /** Leaves it ready to change by hand. */
  edit: () => void;
}

/** Circle something, ask for a change, and accept or discard what the AI proposes. */
export class Assistant {
  picked = $state.raw<Picked | null>(null);
  /** The last circle had nothing inside. */
  missed = $state(false);
  asking = $state(false);
  error = $state<string | null>(null);
  proposal = $state.raw<{ instruction: string; summary: string; text: string } | null>(null);
  original = $state(false);
  /** The app draws the proposal later than this class shows it, and what is marked moves with it. */
  moved = $state(0);
  #turn = 0;

  constructor(private readonly pick: (path: Point[]) => Picked | null) {}

  circle(path: Point[]) {
    this.reset();
    this.picked = this.pick(path);
    this.missed = !this.picked;
  }

  async ask(instruction: string) {
    const { picked } = this;
    if (!picked || !instruction.trim()) return;
    this.#takeBack();
    this.error = null;
    this.asking = true;
    const turn = ++this.#turn;
    try {
      const { app, selection, context } = picked;
      const { summary, content } = await api.propose({ app, instruction, selection, context });
      if (turn !== this.#turn) return;
      const text = picked.show(content);
      this.proposal = { instruction, summary, text };
    } catch (e) {
      if (turn === this.#turn) this.error = e instanceof Error ? e.message : String(e);
    } finally {
      if (turn === this.#turn) this.asking = false;
    }
  }
  cancel() {
    if (!this.asking) return;
    this.#turn++;
    this.asking = false;
    api.cancel();
  }

  compare(original: boolean) {
    this.original = original;
    this.picked?.compare?.(original);
  }

  async accept() {
    const { picked } = this;
    if (!picked || !this.proposal) return;
    if (this.original) this.compare(false);
    const learned = this.#learn(true);
    this.proposal = null;
    picked.accept();
    this.reset();
    await learned;
  }
  /** What the user says is wrong shapes the next proposals. */
  async discard(reason: string) {
    const learned = this.#learn(false, reason);
    this.reset();
    await learned;
  }
  async retry(reason: string) {
    if (!this.proposal) return;
    const { instruction } = this.proposal;
    await this.#learn(false, reason);
    await this.ask(instruction);
  }
  async #learn(liked: boolean, reason = "") {
    if (!this.proposal) return;
    const { instruction, summary, text } = this.proposal;
    await api.learn({ instruction, result: `${summary} «${text}»`, liked, reason });
  }

  #takeBack() {
    if (this.proposal) this.picked?.hide();
    this.proposal = null;
    this.original = false;
  }
  /** Forgets the circle, and the proposal if there is one. */
  reset() {
    this.cancel();
    this.#takeBack();
    this.picked = null;
    this.missed = false;
    this.error = null;
  }
}
