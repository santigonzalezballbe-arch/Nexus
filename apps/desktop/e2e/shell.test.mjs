import assert from "node:assert/strict";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => (app = await launch({ port: 4501 })));
after(() => app?.quit());

const theme = () => document.documentElement.dataset.theme;

test("creates a folder from the dashboard and opens it", async () => {
  await app.see(".empty", "Aquí aparecerá");
  await app.click(".tiles button", "Carpeta");
  await app.fill("dialog input", "Cliente");
  await app.press("Enter");
  await app.see("#recents li", "Cliente");
  assert.ok(existsSync(`${app.library}/Cliente`));

  await app.click(".tiles button", "Carpeta");
  await app.fill("dialog input", "Cliente");
  await app.press("Enter");
  await app.see("dialog [role=alert]", "Ya existe");
  await app.click("dialog button", "Cancelar");

  await app.click("#recents .open", "Cliente");
  await eventually(() => assert.deepEqual(app.opened(), [`${app.library}/Cliente`]));
});

test("the theme is saved and applied before the first paint", async () => {
  await app.click("aside a", "Ajustes");
  await app.click(".themes label", "Oscuro");
  await app.until(() => document.documentElement.dataset.theme === "dark");
  await app.stop();
  await app.start();
  assert.equal(await app.run(() => window.__NEXUS_THEME__), "dark");
  assert.equal(await app.run(theme), "dark");
  await app.click("aside a", "Ajustes");
  await app.click(".themes label", "Claro");
  await app.until(() => document.documentElement.dataset.theme === "light");
});

test("Files browses, renames, moves, trashes and follows changes on disk", async () => {
  writeFileSync(`${app.library}/notas.txt`, "hola");
  await app.click("aside a", "Files");
  await app.see("tbody tr", "notas.txt");

  writeFileSync(`${app.library}/otro.txt`, "x");
  await app.see("tbody tr", "otro.txt");
  unlinkSync(`${app.library}/otro.txt`);
  await app.gone("tbody tr", "otro.txt");

  await app.click("button", "Acciones de notas.txt");
  await app.click("[role=menuitem]", "Cambiar nombre");
  await app.fill("dialog input", "ideas.txt");
  await app.press("Enter");
  await app.see("tbody tr", "ideas.txt");
  assert.ok(existsSync(`${app.library}/ideas.txt`));

  await app.click("button", "Acciones de ideas.txt");
  await app.click("[role=menuitem]", "Mover a");
  await app.click("dialog li button", "Cliente");
  await app.click("dialog button", "Mover aquí");
  await app.gone("tbody tr", "ideas.txt");
  assert.ok(existsSync(`${app.library}/Cliente/ideas.txt`));

  await app.click("tbody .open", "Cliente");
  await app.see("tbody tr", "ideas.txt");
  await app.click("tbody .open", "ideas.txt");
  await eventually(() => assert.equal(app.opened().at(-1), `${app.library}/Cliente/ideas.txt`));

  await app.click("button", "Acciones de ideas.txt");
  await app.click("[role=menuitem]", "papelera");
  await app.see(".empty", "vacía");
  assert.ok(existsSync(`${app.home}/.local/share/Trash/files/ideas.txt`));
});
