import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => {
  app = await launch();
  await app.click("aside a", "Sheets");
  await app.click("header button", "Nueva hoja de cálculo");
  await app.fill("dialog input", "Ventas");
  await app.press("Enter");
  await app.see("[role=grid]");
  const rows = [["Producto", "Unidades", "Precio"], ["Silla", "4", "35"], ["Mesa", "2", "120"], ["Lámpara", "7", "18"]];
  for (const row of rows) {
    for (const [i, cell] of row.entries()) {
      await app.type(cell);
      await app.press(i < 2 ? "Tab" : "Enter");
    }
    await app.press("ArrowLeft");
    await app.press("ArrowLeft");
  }
  await app.see(".cell", "18");
});
after(() => app?.quit());

const sheet = () => JSON.parse(readFileSync(`${app.library}/Ventas.nxsheet`, "utf8")).sheets[0];
const cell = (r, c) => sheet().cells.find((x) => x.r === r && x.c === c);
const go = async (name) => {
  await app.fill("input.name", name);
  await app.press("Enter");
};
const tool = async (tab, name) => {
  await app.click(".ribbon [role=tab]", tab);
  await app.click(".toolbar button", name);
};
const shot = async (name) => process.env.SHOTS && (await app.screenshot(`${process.env.SHOTS}/${name}.png`));

test("turns the data around the cursor into a colored table with filters", async () => {
  await go("B2");
  await tool("Inicio", "Dar formato de tabla");
  await shot("sheets-looks");
  await app.click(".looks button", "Verde");
  await app.see("button", "Filtrar columna C");
  await eventually(() => {
    assert.equal(cell(0, 0).f.fill, "#1f8a54");
    assert.equal(cell(0, 0).f.bold, true);
    assert.notEqual(cell(2, 0).f?.fill ?? null, cell(1, 0).f?.fill ?? null);
  });
  await app.press("Control", "z");
  await eventually(() => assert.equal(cell(0, 0).f?.fill, undefined));
  await app.press("Control", "y");
  await eventually(() => assert.equal(cell(0, 0).f.fill, "#1f8a54"));
});

test("sums a column, draws borders and copies the format", async () => {
  await go("B5");
  await app.press("Alt", "=");
  await app.see("textarea.editing", "=SUMA(B2:B4)");
  await app.press("Enter");
  await app.see(".cell", "13");
  await go("A5:C5");
  await tool("Inicio", "Bordes");
  await app.click("[role=menuitem]", "Todos los bordes");
  await eventually(() => assert.equal(cell(4, 2)?.f.borders, 15));
  await go("A1");
  await app.click(".toolbar button", "Copiar formato");
  await app.click("[role=grid] .cell", "13");
  await eventually(() => {
    assert.equal(cell(4, 1).f.fill, "#1f8a54");
    assert.equal(cell(4, 1).f.borders ?? 0, 0);
  });
});

test("joins cells, and wraps long texts in taller rows", async () => {
  await go("E1:F2");
  await app.click(".toolbar button", "Combinar celdas");
  await app.type("Un texto bastante largo que no cabe en una sola línea de la celda");
  await app.press("Enter");
  await app.click("[role=grid] .cell", "Un texto");
  assert.equal(await app.run(() => document.querySelector("input.name").value), "E1:F2");
  await app.click(".toolbar button", "Ajustar el texto a la celda");
  await eventually(() => assert.deepEqual(sheet().merges, [{ top: 0, left: 4, bottom: 1, right: 5 }]));
  await go("A7");
  await app.type("Este texto también es largo y ocupa varias líneas");
  await app.press("Enter");
  await app.press("ArrowUp");
  await app.click(".toolbar button", "Ajustar el texto a la celda");
  await eventually(() => assert.ok(sheet().heights[0][1] > 40));
  await app.press("Control", "z");
  await app.press("Control", "z");
});

test("suggests functions while typing a formula", async () => {
  await go("D2");
  await app.type("=prom");
  await app.see("[role=option][aria-selected=true]", "PROMEDIO");
  await shot("sheets-suggest");
  await app.press("Tab");
  await app.type("B2:B4)");
  await app.press("Enter");
  await eventually(() => assert.equal(cell(1, 3).v, "=PROMEDIO(B2:B4)"));
  // A long number is rounded to fit, instead of being cut.
  await app.see(".cell", "4,33333333");
});

test("finds and replaces", async () => {
  await app.press("Control", "f");
  await app.type("mesa");
  await app.see(".find [role=status]", "1 celda");
  await app.fill(".find input[aria-label='Reemplazar por']", "Mesita");
  await app.click(".find button", "Todo");
  await app.see(".cell", "Mesita");
  await app.click(".find button", "Cerrar");
  await eventually(() => assert.equal(cell(2, 0).v, "Mesita"));
});

test("changes rows and columns from the headers", async () => {
  await app.rightClick(".cols .head", "B");
  await shot("sheets-menu");
  await app.click("[role=menuitem]", "Insertar una columna a la izquierda");
  await eventually(() => assert.equal(cell(0, 2).v, "Unidades"));
  await app.rightClick(".cols .head", "B");
  await app.click("[role=menuitem]", "Eliminar la columna");
  await eventually(() => assert.equal(cell(0, 1).v, "Unidades"));
  const [x, y] = await app.run(() => {
    const r = [...document.querySelectorAll(".rows .head")][1].getBoundingClientRect();
    return [Math.round(r.x + 20), Math.round(r.bottom - 1)];
  });
  await app.drag([x, y], [x, y + 10], [x, y + 20]);
  await eventually(() => assert.deepEqual(sheet().heights.find(([row]) => row === 1), [1, 46]));
  await app.press("Control", "z");
});

test("keeps the first row and column in view", async () => {
  await tool("Vista", "Inmovilizar");
  await app.click("[role=menuitem]", "Primera fila y primera columna");
  await app.see(".top .cell", "Producto");
  await go("J60");
  await app.type("Lejos");
  await app.press("Enter");
  await app.see(".cells .cell", "Lejos");
  assert.ok(await app.run(() => document.querySelector(".grid").scrollTop > 500));
  const [x, y] = await app.center(".top .cell", "Producto");
  // It is on top of what scrolls under it.
  assert.equal(await app.run((x, y) => document.elementFromPoint(x, y).textContent, x, y), "Producto");
  await app.click(".top .cell", "Producto");
  assert.equal(await app.run(() => document.querySelector("input.name").value), "A1");
  await app.type("Artículo");
  await shot("sheets-frozen");
  await app.press("Enter");
  await app.see(".top .cell", "Artículo");
});

test("moves with the keyboard to the edges of the data", async () => {
  await go("B1");
  await app.press("Control", "ArrowDown");
  assert.equal(await app.until(() => document.querySelector("input.name").value !== "B1" && document.querySelector("input.name").value), "B5");
  await app.press("Control", "Shift", "ArrowUp");
  await app.until(() => document.querySelector("input.name").value === "B1:B5");
  await shot("sheets-table");
});

test("copies and moves a sheet", async () => {
  await app.rightClick("footer [role=tab]", "Hoja 1");
  await app.click("[role=menuitem]", "Duplicar hoja");
  await app.see("footer [role=tab][aria-selected=true]", "Hoja 1 (2)");
  await app.see(".cell", "Artículo");
  await app.click("footer button", "Acciones de la hoja");
  await app.click("[role=menuitem]", "Mover a la izquierda");
  await eventually(() => {
    const { sheets } = JSON.parse(readFileSync(`${app.library}/Ventas.nxsheet`, "utf8"));
    assert.deepEqual(sheets.map((s) => s.name), ["Hoja 1 (2)", "Hoja 1"]);
  });
});
