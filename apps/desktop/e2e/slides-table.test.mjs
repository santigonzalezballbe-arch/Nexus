import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => {
  app = await launch();
  await app.press("Control", "n");
  await app.type("presen");
  await app.press("Enter");
  await app.see("dialog h2", "Nueva presentación");
  await app.type("Datos");
  await app.press("Enter");
  await app.see(".thumbnails");
});
after(() => app?.quit());

const elements = () => JSON.parse(readFileSync(`${app.library}/Datos.nxslides`, "utf8")).slides[0].elements;
const table = () => elements().find((e) => e.type === "table");

test("adds a table, writes in its cells and undoes it", async () => {
  await app.press("Control", "m");
  await app.click(".toolbar button", "Tabla");
  await app.click("[popover] button", "Insertar tabla");
  for (const text of ["Mes", "Ventas", "Notas", "Enero", "1200"]) {
    await app.type(text);
    if (text !== "1200") await app.press("Tab");
  }
  await app.press("Escape");
  await app.see(".frame .cell", "Ventas");
  await app.see(".thumbnail .cell", "1200");
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/slides-table.png`);
  const saved = () => JSON.parse(readFileSync(`${app.library}/Datos.nxslides`, "utf8")).slides[1].elements.find((e) => e.type === "table");
  await eventually(() => assert.deepEqual(saved().cells.slice(0, 2), [["Mes", "Ventas", "Notas"], ["Enero", "1200", ""]]));

  await app.rightClick(".frame .cell", "Enero");
  await app.click("[role=menuitem]", "Insertar fila debajo");
  await eventually(() => assert.equal(saved().cells.length, 4));
  await app.press("Control", "z");
  await eventually(() => assert.equal(saved().cells.length, 3));
});

test("copies elements between slides from the menu, and works on slides from theirs", async () => {
  await app.rightClick(".frame .cell", "Enero");
  await app.click("[role=menuitem]", "Copiar");
  await app.rightClick(".thumbnail", "Diapositiva 1");
  await app.click("[role=menuitem]", "Duplicar");
  await app.until(() => document.querySelectorAll(".thumbnail").length === 3);
  await app.click(".thumbnail", "Diapositiva 1");
  await app.rightClick(".frame .placeholder", "Título");
  await app.click("[role=menuitem]", "Pegar");
  await eventually(() => assert.equal(table().cells[1][1], "1200"));
});
