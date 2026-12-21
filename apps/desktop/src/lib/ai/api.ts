import { invoke } from "@tauri-apps/api/core";

export type Provider = "claude" | "openai" | "gemini" | "claude-code";
/** Services that work with a key of the user. */
export const providers: { id: Provider; name: string; keys: string }[] = [
  { id: "claude", name: "Claude", keys: "Claude Console" },
  { id: "openai", name: "OpenAI", keys: "OpenAI Platform" },
  { id: "gemini", name: "Gemini", keys: "Google AI Studio" },
];
export const nameOf = (provider: Provider) => providers.find((p) => p.id === provider)?.name ?? "Claude Code";

export interface Connection {
  provider: Provider;
  model: string;
}
export interface Request {
  app: "writer" | "slides" | "sites";
  instruction: string;
  selection: string;
  context: string;
}
export interface Proposal {
  summary: string;
  /** HTML, or the elements of a slide. */
  content: unknown;
}
/** What the user thought of a proposal. Later requests take it into account. */
export interface Feedback {
  instruction: string;
  result: string;
  liked: boolean;
  reason: string;
}

export const connection = () => invoke<Connection | null>("ai_connection");
/** Checks the key with the service before saving it in the keychain of the system. */
export const connect = (provider: Provider, key: string) => invoke<Connection>("ai_connect", { provider, key });
export const disconnect = () => invoke<void>("ai_disconnect");
export const openKeys = (provider: Provider) => invoke<void>("ai_open_keys", { provider });
export const models = () => invoke<string[]>("ai_models");
export const setModel = (model: string) => invoke<void>("ai_set_model", { model });
export const propose = (request: Request) => invoke<Proposal>("ai_propose", { request });
export const cancel = () => invoke<void>("ai_cancel");
export const learn = (feedback: Feedback) => invoke<void>("ai_learn", { ...feedback });
export const learned = () => invoke<Feedback[]>("ai_learned");
export const forget = () => invoke<void>("ai_forget");
