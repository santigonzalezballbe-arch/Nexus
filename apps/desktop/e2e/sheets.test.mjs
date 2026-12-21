import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app?.quit());

const file = () => JSON.parse(readFileSync(`${app.library}/Gastos.nxsheet`, "utf8"));
const raw = (r, c, sheet = 0) => file().sheets[sheet].cells.find((x) => x.r === r && x.c === c)?.v;
const tool = async (tab, name) => {
  await app.click(".ribbon [role=tab]", tab);
  await app.click(".toolbar button", name);
};
const choose = (label, value) =>
  app.run(
    (label, value) => {
      const s = document.querySelector(`select[aria-label='${label}']`);
      s.value = value;
      s.dispatchEvent(new Event("change", { bubbles: true }));
    },
    label,
    value,
  );
const format = (r, c) => file().sheets[0].cells.find((x) => x.r === r && x.c === c);
const go = async (name) => {
  await app.fill("input.name", name);
  await app.press("Enter");
};
/** Types rows of cells from the active one, which must be in the first column. */
const enter = async (rows) => {
  for (const row of rows) {
    for (const [i, cell] of row.entries()) {
      await app.type(cell);
      await app.press(i < row.length - 1 ? "Tab" : "Enter");
    }
    for (let i = 1; i < row.length; i++) await app.press("ArrowLeft");
  }
};

test("types data and formulas, and saves them", async () => {
  await app.click("aside a", "Sheets");
  await app.click("header button", "Nueva hoja de cálculo");
  await app.fill("dialog input", "Gastos");
  await app.press("Enter");
  await app.see("[role=grid]");
  await enter([["Mes", "Total"], ["Enero", "10,5"], ["Febrero", "20"], ["Marzo", "30"], ["Suma", "=SUMA(B2:B4)"]]);
  await app.see(".cell", "60,5");
  await app.see("[role=status]", "Guardado");
  await eventually(() => assert.equal(raw(4, 1), "=SUMA(B2:B4)"));
});

test("clicking cells while typing a formula inserts them, and the handle fills down", async () => {
  await go("C2");
  await app.type("=");
  await app.click(".cell", "10,5");
  await app.type("*2");
  await app.press("Enter");
  await app.see(".cell", "21");
  await go("C2");
  const [x, y] = await app.center(".handle");
  await app.drag([x, y], [x, y + 26], [x, y + 52]);
  await app.see(".cell", "40");
  await eventually(() => assert.equal(raw(3, 2), "=B4*2"));
});

test("copies and pastes with relative references, and undoes", async () => {
  await go("C2");
  await app.press("Control", "c");
  await go("D3");
  await app.press("Control", "v");
  await eventually(() => assert.equal(raw(2, 3), "=C3*2"));
  await app.press("Control", "z");
  await eventually(() => assert.equal(raw(2, 3), undefined));
});

test("formats, shows statistics and explains errors", async () => {
  await go("B2:B4");
  await app.see("footer p", "Suma: 60,5");
  await app.press("Control", "b");
  await choose("Formato de número", "currency");
  await app.see(".cell.bold", "10,50 €");
  await go("E1");
  await app.type("=1/0");
  await app.press("Enter");
  await app.see(".cell.error", "División entre cero");
  await app.press("ArrowUp");
  await app.press("Delete");
  await app.gone(".cell.error");
});

test("sorts and filters a table", async () => {
  await go("A1:C4");
  await tool("Datos", "Filtrar");
  await app.click("button", "Filtrar columna B");
  await app.click(".panel button", "mayor a menor");
  await eventually(() => assert.equal(raw(1, 0), "Marzo"));
  await app.click("button", "Filtrar columna A");
  await app.click(".options label", "Enero");
  await app.click(".panel form button", "Aplicar");
  await app.gone(".cell", "Enero");
  await app.see(".cell", "Febrero");
  await tool("Datos", "Filtrar");
  await app.see(".cell", "Enero");
});

test("draws a chart that follows the data", async () => {
  await go("A1:B4");
  await tool("Insertar", "Insertar gráfico");
  await app.fill("dialog input:not([type=radio])", "Gastos por mes");
  await app.click("dialog button", "Insertar");
  await app.see(".frame .title", "Gastos por mes");
  const bars = () => [...document.querySelectorAll(".frame svg > path")].map((p) => p.getAttribute("d"));
  const before = await app.until(() => document.querySelectorAll(".frame svg > path").length === 3) && (await app.run(bars));
  await go("B2");
  await app.type("5");
  await app.press("Enter");
  await eventually(async () => assert.notDeepEqual(await app.run(bars), before));
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/sheets.png`);
});

test("adds, renames and links sheets, and keeps everything after reopening", async () => {
  await app.click("footer button", "Añadir hoja");
  await app.see("footer [role=tab][aria-selected=true]", "Hoja 2");
  await app.type("='Hoja 1'!B3+1");
  await app.press("Enter");
  await app.see(".cell", "21");
  await app.click("footer [role=tab]", "Hoja 1");
  await app.click("footer button", "Acciones de la hoja");
  await app.click("[role=menuitem]", "Cambiar nombre");
  await app.fill("dialog input", "Datos");
  await app.press("Enter");
  await app.see("footer [role=tab]", "Datos");
  await app.click("aside a", "Inicio");
  await eventually(() => assert.equal(raw(0, 0, 1), "=Datos!B3+1"));
  await app.click("#recents .open", "Gastos");
  await app.see(".frame .title", "Gastos por mes");
  await app.click("footer [role=tab]", "Hoja 2");
  await app.see(".cell", "21");
});
