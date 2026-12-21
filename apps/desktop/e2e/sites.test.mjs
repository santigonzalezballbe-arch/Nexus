import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app?.quit());

const path = (file) => `${app.library}/Mi estudio/${file}`;
const read = (file = "index.html") => readFileSync(path(file), "utf8");
const saved = (text, file) => eventually(() => assert.ok(read(file).includes(text), `${text} in ${read(file)}`));
const page = (work) => app.inFrame("iframe", work);

test("creates a site and shows it with its styles", async () => {
  await app.click(".tiles button", "Sitio web");
  await app.fill("dialog input", "Mi estudio");
  await app.press("Enter");
  await page(async () => {
    await app.see("h1", "Mi estudio");
    await app.until(() => getComputedStyle(document.querySelector(".boton")).backgroundColor === "rgb(11, 116, 128)");
  });
  assert.ok(existsSync(path("estilos.css")));
  // Looking at a page must not change its file.
  assert.ok(read().includes("\n    <header class=\"barra\">"));
});

test("edits text in place, and undoes it", async () => {
  await page(async () => {
    await app.doubleClick("h1", "Mi estudio");
    await app.see("h1[contenteditable]");
    await app.type("Fotos de boda");
    await app.press("Enter");
    await app.gone("[contenteditable]");
  });
  await saved("<h1>Fotos de boda</h1>");
  assert.ok(!read().includes("nexus"));
  await app.click(".toolbar button", "Deshacer");
  await page(() => app.see("h1", "Mi estudio"));
  await app.click(".toolbar button", "Rehacer");
  await page(() => app.see("h1", "Fotos de boda"));
  await saved("<h1>Fotos de boda</h1>");
});

test("changes the style, the link and the order of what is selected", async () => {
  await page(() => app.click(".boton", "Escríbeme"));
  await app.see("aside nav [aria-current]", "Enlace");
  await app.fill("aside .href", "https://ejemplo.com");
  await saved('href="https://ejemplo.com"');
  await app.click("aside button", "Color de fondo");
  await app.click("[popover] button[aria-label=Violeta]");
  await page(() => app.until(() => getComputedStyle(document.querySelector(".boton")).backgroundColor === "rgb(109, 75, 195)"));
  await app.click("aside button", "Subir");
  await eventually(() => assert.ok(read().indexOf('class="boton"') < read().indexOf("Explica en una frase")));
});

test("adds, duplicates and deletes sections", async () => {
  await app.click(".toolbar button", "Añadir sección");
  await app.click("[role=menuitem]", "Tarjetas");
  await page(() => app.see(".tarjeta h3", "Primera"));
  await app.see("aside nav [aria-current]", "Sección");
  const sections = () => read().split("<h2>Qué ofrezco").length - 1;
  await app.press("Control", "d");
  await eventually(() => assert.equal(sections(), 2));
  await app.press("Delete");
  await eventually(() => assert.equal(sections(), 1));
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/sites.png`);
});

test("edits the code, and never runs the scripts of a page", async () => {
  await app.click(".toolbar button", "Código");
  await app.see(".cm-content", "Fotos de boda");
  await app.press("Control", "a");
  await app.type(`<!DOCTYPE html><html><head><title>x</title></head><body onload="parent.hacked=1"><p id="a">Hola</p><script>parent.hacked=1</script><img src="x" onerror="parent.hacked=1"></body></html>`);
  await app.click(".toolbar button", "Diseño");
  await page(() => app.see("p", "Hola"));
  await saved("<script>parent.hacked=1</script>");
  assert.equal(await app.run(() => window.hacked ?? null), null);
  await app.press("Control", "z");
  await page(() => app.see("h1", "Fotos de boda"));
});

test("adds pages and style sheets, and moves between them", async () => {
  await app.click("nav[aria-label='Archivos del sitio'] button", "Nueva página");
  await app.fill("dialog input", "Quién soy");
  await app.press("Enter");
  await app.see("nav [aria-current]", "quien-soy.html");
  await page(async () => {
    await app.see("h1", "Quién soy");
    await app.see(".marca", "Mi estudio");
  });
  await app.click("nav[aria-label='Archivos del sitio'] button", "estilos.css");
  await app.see(".cm-content", "--principal");
  writeFileSync(path("estilos.css"), read("estilos.css").replace("#0b7480", "#ff0000"));
  await app.click("nav[aria-label='Archivos del sitio'] button", "quien-soy.html");
  await page(() => app.until(() => getComputedStyle(document.documentElement).getPropertyValue("--principal").trim() === "#ff0000"));
  await app.click("aside a", "Inicio");
  await app.see("#recents .open", "Mi estudio");
});
