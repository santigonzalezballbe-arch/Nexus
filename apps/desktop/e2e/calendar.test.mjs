import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app?.quit());

const two = (n) => String(n).padStart(2, "0");
const now = new Date();
const todayLabel = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
const count = (css, text, n) =>
  app.until((css, text, n) => [...document.querySelectorAll(css)].filter((e) => e.innerText.includes(text)).length === n, css, text, n);
const option = (label, value) =>
  app.run(
    (label, value) => {
      const select = [...document.querySelectorAll("dialog label")].find((l) => l.innerText.startsWith(label)).querySelector("select");
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    },
    label,
    value,
  );
const reset = async (css, text) => {
  await app.fill(css, text);
  await app.press("Tab");
};

test("creates an event from the dashboard and shows it there", async () => {
  await app.click(".tiles button", "Evento");
  await app.fill("dialog input", "Dentista");
  await reset("input[aria-label='Hora de inicio']", "930");
  await app.until(() => document.querySelector("input[aria-label='Hora de inicio']").value === "09:30");
  // The length stays.
  await app.until(() => document.querySelector("input[aria-label='Hora de fin']").value === "10:30");
  await app.click("dialog button", "Guardar");
  await app.see(".item", "Dentista");
  await app.see(".item time", "09:30");
  await app.click("aside a", "Inicio");
  await app.see("section a", "Dentista");
});

test("repeats every day, and removes or changes one day only", async () => {
  await app.click("aside a", "Calendar");
  await app.click("header button", "Siguiente");
  await app.click(".day:nth-child(17) .new", "");
  await app.fill("dialog input", "Correr");
  await option("Repetir", "daily");
  await app.click("dialog button", "Guardar");
  // From the third day of the second week to the end of the six weeks.
  await count(".item", "Correr", 42 - 9);
  await app.click(".day:nth-child(18) .item", "Correr");
  await app.click("dialog button", "Eliminar este día");
  await count(".item", "Correr", 42 - 10);
  await app.click(".day:nth-child(19) .item", "Correr");
  await app.fill("dialog input", "Nadar");
  await app.click("dialog button", "Guardar");
  await app.see(".day:nth-child(19) .item", "Nadar");
  await count(".item", "Correr", 42 - 11);
  await app.click(".day:nth-child(20) .item", "Correr");
  await app.click("dialog label", "Toda la serie");
  await app.click("dialog button", "Eliminar la serie");
  await count(".item", "Correr", 0);
  await app.see(".item", "Nadar");
  await app.click("header button", "Hoy");
});

test("draws, moves and resizes events in the week", async () => {
  await app.click("[role=tab]", "Semana");
  const day = `.columns [aria-label='${todayLabel}']`;
  const [x] = await app.center(day);
  const top = await app.run((css) => document.querySelector(css).getBoundingClientRect().top, day);
  const y = (hour) => Math.round(top + hour * 48) + 2;
  await app.drag([x, y(12)], [x, y(12.5)], [x, y(13.25)]);
  await app.fill("dialog input", "Comida");
  await app.click("dialog button", "Guardar");
  await app.see(".event", "12:00–13:30");
  await app.drag([x, y(12.5)], [x, y(13)], [x, y(14.5)]);
  await app.see(".event:not(.draft)", "14:00–15:30");
  await app.drag([x, Math.round(top + 15.5 * 48) - 5], [x, y(15.6)], [x, y(16)]);
  await app.see(".event:not(.draft)", "14:00–16:15");
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/week.png`);
});

test("keeps tasks, with a date and without", async () => {
  await app.fill("aside[aria-label=Tareas] form input", "Comprar pan");
  await app.press("Enter");
  await app.see("[aria-label='Sin fecha'] .task", "Comprar pan");
  await app.click(".task button", "Comprar pan");
  await app.click("dialog button", "Sin fecha");
  await app.click("dialog [popover] button", todayLabel);
  await app.click("dialog button", "Guardar");
  await app.see("[aria-label=Hoy] .task", "Comprar pan");
  await app.see(".chip.task", "Comprar pan");
  await app.click("[aria-label=Hoy] input", "");
  await app.see("[aria-label=Hechas] .task", "Comprar pan");
  await app.gone(".chip.task");
});

test("keeps everything after restarting, and tells about reminders missed while closed", async (t) => {
  const soon = new Date(Date.now() + 5 * 60_000);
  if (soon.getDate() !== new Date().getDate()) return t.skip("Too close to midnight: the event would be tomorrow.");
  await app.click("header button", "Nuevo evento");
  await app.fill("dialog input", "Llamar a Ana");
  await reset("input[aria-label='Hora de inicio']", `${two(soon.getHours())}:${two(soon.getMinutes())}`);
  await option("Recordatorio", "30");
  await app.click("dialog button", "Guardar");
  await app.see(".event", "Llamar a Ana");
  await app.stop();

  // As if the app had been closed for an hour.
  const db = new DatabaseSync(`${app.home}/.local/share/app.nexus.office/nexus.db`);
  const hourAgo = new Date(Date.now() - 3_600_000 - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('reminders_checked', ?)").run(hourAgo);
  db.close();

  await app.start();
  await app.see("section a", "Comida");
  await app.see("section a", "Llamar a Ana");
  await app.see(".toast", "Llamar a Ana. Hoy, ");
  await app.click(".toast button", "Ver");
  await app.see("[role=tab][aria-selected=true]", "Día");
  await app.see(".event", "Llamar a Ana");
});
