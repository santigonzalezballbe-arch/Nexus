import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app?.quit());

const slides = () => JSON.parse(readFileSync(`${app.library}/Charla.nxslides`, "utf8")).slides;
const count = (n) => app.until((n) => document.querySelectorAll(".thumbnail").length === n, n);

test("creates a deck from a layout and writes on it", async () => {
  await app.click("aside a", "Slides");
  await app.click("header button", "Nueva presentación");
  await app.fill("dialog input", "Charla");
  await app.press("Enter");
  await app.doubleClick(".frame .placeholder", "Título");
  await app.see(".frame [contenteditable]");
  await app.type("Hola mundo");
  await app.press("Escape");
  await app.see(".frame p", "Hola mundo");
  await app.see(".thumbnail p", "Hola mundo");
  await eventually(() => assert.equal(slides()[0].elements[1].text, "Hola mundo"));
});

test("adds a slide with bullets, and typing is undone in one step", async () => {
  await app.click(".thumbnails button", "Nueva diapositiva");
  await app.click(".layouts button", "Título y texto");
  await count(2);
  await app.doubleClick(".frame .placeholder", "Texto");
  await app.see(".frame [contenteditable]");
  await app.type("Uno");
  await app.press("Enter");
  await app.type("Dos");
  await app.press("Escape");
  await app.until(() => document.querySelectorAll(".frame .bullet").length === 2);
  await app.press("Control", "z");
  await app.gone(".frame .bullet");
  await app.press("Control", "y");
  await app.see(".frame .bullet", "Dos");
  await eventually(() => assert.equal(slides()[1].elements[1].text, "Uno\nDos"));
});

test("draws, moves, resizes and formats a shape", async () => {
  await app.press("Escape");
  await app.click(".toolbar button", "Formas");
  await app.click("[role=menuitem]", "Elipse");
  const [x, y] = await app.center(".selection");
  const scale = await app.run(() => document.querySelector(".frame").clientWidth / 960);
  await app.drag([x, y], [x + 30, y + 20], [x - 130, y + 61]);
  const moved = () => slides()[1].elements.at(-1);
  await eventually(() => {
    assert.ok(Math.abs(moved().x - (380 - 130 / scale)) < 9, `x ${moved().x}`);
    assert.ok(moved().y > 190);
  });
  const { w, x: left } = moved();
  const [hx, hy] = await app.center(".handle.e");
  await app.drag([hx, hy], [hx + 20, hy], [hx + 50, hy]);
  await eventually(() => {
    assert.ok(Math.abs(moved().w - w - 50 / scale) < 3, `w ${moved().w}`);
    assert.equal(moved().x, left);
  });
  await app.click(".toolbar button", "Relleno");
  await app.click("[popover] button", "Verde claro");
  await eventually(() => assert.equal(moved().fill, "#d2f0dc"));
  await app.press("ArrowRight");
  await eventually(() => assert.equal(moved().x, left + 1));
  await app.press("Control", "d");
  await eventually(() => assert.equal(slides()[1].elements.length, 4));
  await app.press("Delete");
  await eventually(() => assert.equal(slides()[1].elements.length, 3));
});

test("changes the theme of the whole deck", async () => {
  await app.click(".toolbar button", "Tema");
  await app.click(".themes button", "Bosque");
  await app.until(() =>
    [...document.querySelectorAll(".thumbnail .stage")].every((s) => getComputedStyle(s).backgroundColor === "rgb(20, 38, 31)"),
  );
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/slides.png`);
});

test("reorders slides, and presents them with the keyboard", async () => {
  await app.fill(".notes", "Saludar");
  const second = await app.center(".thumbnail", "Diapositiva 2");
  const first = await app.center(".thumbnail", "Diapositiva 1");
  await app.click(".thumbnail", "Diapositiva 2");
  await app.click(".thumbnails li:last-child .menu button", "");
  await app.click("[role=menuitem]", "Subir");
  await eventually(() => assert.equal(slides()[1].elements[1].text, "Hola mundo"));
  assert.ok(second[1] > first[1]);
  await app.press("F5");
  await app.see(".present p", "Uno");
  assert.equal(await app.run(() => document.querySelector(".present .placeholder")), null);
  await app.press("ArrowRight");
  await app.see(".present p", "Hola mundo");
  await app.press("ArrowRight");
  await app.see(".present > p", "Fin de la presentación");
  await app.press("Escape");
  await app.gone(".present");
});

test("keeps everything after reopening", async () => {
  await app.click("aside a", "Inicio");
  await app.click("#recents .open", "Charla");
  await count(2);
  await app.see(".thumbnail p", "Hola mundo");
  assert.equal(slides()[1].notes, "");
  assert.equal(slides()[0].notes, "Saludar");
});
