export interface Toast {
  id: number;
  message: string;
  tone: "success" | "error" | "reminder";
  action?: { label: string; run: () => void };
}

let nextId = 0;
export const toasts = $state<Toast[]>([]);

export function dismiss(id: number) {
  const at = toasts.findIndex((t) => t.id === id);
  if (at >= 0) toasts.splice(at, 1);
}

export function toast(message: string, action?: Toast["action"]) {
  const id = nextId++;
  toasts.push({ id, message, tone: "success", action });
  setTimeout(() => dismiss(id), 7000);
}

/** Stays until dismissed. */
export function toastReminder(message: string, action: Toast["action"]) {
  toasts.push({ id: nextId++, message, tone: "reminder", action });
}

/** Errors stay until dismissed, so they cannot be missed. */
export function toastError(error: unknown, action?: Toast["action"]) {
  const message = String(error);
  const repeated = toasts.find((t) => t.message === message);
  if (repeated) dismiss(repeated.id);
  toasts.push({ id: nextId++, message, tone: "error", action });
}
