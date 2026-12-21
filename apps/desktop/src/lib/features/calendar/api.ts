import { invoke } from "@tauri-apps/api/core";

export type Repeat = "daily" | "weekdays" | "weekly" | "monthly" | "yearly";

/** Dates and times are local text, such as "2026-12-21T10:00:00". See $lib/dates.ts. */
export interface Event {
  /** 0 until it is saved. */
  id: number;
  title: string;
  allDay: boolean;
  /** Of the first occurrence. */
  start: string;
  /** Not included. All-day events end at 00:00 of the next day. */
  end: string;
  repeat: Repeat | null;
  /** Last day it can start on. */
  until: string | null;
  /** Minutes before the start. */
  reminder: number | null;
  /** Index in `eventColors`. */
  color: number;
  location: string;
  notes: string;
}
export interface Occurrence {
  event: Event;
  start: string;
  end: string;
}
export interface Task {
  /** 0 until it is saved. */
  id: number;
  title: string;
  due: string | null;
  done: boolean;
  notes: string;
}

export const eventColors = ["Azul", "Naranja", "Turquesa", "Amarillo", "Rosa", "Verde", "Violeta", "Rojo"];
export const colorOf = (event: Event) => `var(--series-${(event.color % eventColors.length) + 1})`;

export const listEvents = (from: string, to: string) => invoke<Occurrence[]>("list_events", { from, to });
/** With `only`, the occurrence of that day leaves its series and becomes this event. */
export const saveEvent = (event: Event, only: string | null = null) => invoke<number>("save_event", { event, only });
export const deleteEvent = (id: number, only: string | null = null) => invoke<void>("delete_event", { id, only });

export const listTasks = () => invoke<Task[]>("list_tasks");
export const saveTask = (task: Task) => invoke<number>("save_task", { task });
export const deleteTask = (id: number) => invoke<void>("delete_task", { id });
