import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app?.quit());
const at = (path) => app.until((path) => location.pathname === path, path);
const shot = async (name) => process.env.SHOTS && (await app.screenshot(`${process.env.SHOTS}/${name}.png`));

test("goes to each app with a number, and lists every shortcut", async () => {
  await app.press("Control", "3");
  await at("/sheets");
  await app.press("Control", "7");
  await at("/calendar");
  await app.press("F1");
  await app.see("dialog h3", "Calendar");
  assert.equal(await app.run(() => document.querySelector("dialog h3").textContent), "Calendar");
  await shot("shortcuts");
  await app.press("Escape");
  await app.gone("dialog");
});

test("creates and finds files from the keyboard", async () => {
  await app.press("Control", "n");
  await app.type("presen");
  await app.press("Enter");
  await app.see("dialog h2", "Nueva presentación");
  await app.type("Lanzamiento");
  await app.press("Enter");
  await app.see(".thumbnails");
  await app.press("Control", "1");
  await at("/");
  await app.press("Control", "k");
  await app.type("lanza");
  await app.see("[role=option][aria-selected=true]", "Lanzamiento");
  await shot("palette");
  await app.press("Enter");
  await app.see(".thumbnails");
});

test("Slides: adds a slide and formats what is selected", async () => {
  const deck = () => JSON.parse(readFileSync(`${app.library}/Lanzamiento.nxslides`, "utf8"));
  const before = await app.run(() => document.querySelectorAll(".thumbnail").length);
  await app.press("Control", "m");
  await app.until((n) => document.querySelectorAll(".thumbnail").length === n, before + 1);
  await app.press("Tab");
  await app.press("Control", "e");
  await app.press("Control", "i");
  await eventually(() => {
    const [title] = deck().slides.at(-1).elements;
    assert.equal(title.align, "center");
    assert.equal(title.italic, true);
  });
});

test("Calendar: changes the view and creates an event", async () => {
  await app.press("Control", "7");
  await at("/calendar");
  await app.press("s");
  await app.see("[role=tab][aria-selected=true]", "Semana");
  await app.press("m");
  await app.see("[role=tab][aria-selected=true]", "Mes");
  await app.press("n");
  await app.see("dialog");
  // Letters now belong to the field.
  await app.type("Reunión semanal");
  await app.press("Enter");
  await app.see(".view", "Reunión semanal");
});

test("Files: moves by the list, renames and trashes", async () => {
  writeFileSync(`${app.library}/apuntes.txt`, "hola");
  await app.press("Control", "8");
  await app.see("tbody tr", "apuntes.txt");
  await app.press("ArrowDown");
  await app.press("F2");
  await app.fill("dialog input", "ideas.txt");
  await app.press("Enter");
  await app.see("tbody tr", "ideas.txt");
  await app.press("Control", "Shift", "n");
  await app.type("Archivo");
  await app.press("Enter");
  await app.see("tbody tr", "Archivo");
  await app.rightClick("tbody tr", "ideas.txt");
  await shot("files-menu");
  await app.click("[role=menuitem]", "Mover a la papelera");
  await app.gone("tbody tr", "ideas.txt");
  assert.ok(!existsSync(`${app.library}/ideas.txt`));
});
