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
const page = (work) => app.inFrame(".area iframe", work);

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
  await app.see("aside nav [aria-current]", "Botón");
  await app.choose("aside select", "web");
  await app.fill("aside .href", "https://ejemplo.com");
  await saved('href="https://ejemplo.com"');
  await app.choose("aside select", "whatsapp");
  await app.fill("aside input[placeholder='600 000 000']", "611 22 33 44");
  await app.press("Tab");
  await saved('href="https://wa.me/34611223344"');
  await app.click("aside button", "Color de fondo");
  await app.click("[popover] button[aria-label=Violeta]");
  await page(() => app.until(() => getComputedStyle(document.querySelector(".boton")).backgroundColor === "rgb(109, 75, 195)"));
  await app.click("aside button", "Subir");
  await eventually(() => assert.ok(read().indexOf('class="boton"') < read().indexOf("Explica en una frase")));
});

test("adds, duplicates and deletes sections", async () => {
  await app.click(".toolbar button", "Añadir sección");
  await app.click("dialog .grid button", "Tarjetas");
  await page(async () => {
    await app.see(".tarjeta h3", "Primera");
    // The style sheet of a blank site gets what the section needs.
    await app.until(() => getComputedStyle(document.querySelector(".icono")).width === "34px");
  });
  assert.ok(read("estilos.css").includes("Piezas de las secciones"));
  await app.see("aside nav [aria-current]", "Sección");
  const sections = () => read().split("<h2>Qué ofrezco").length - 1;
  await app.click("aside .looks button", "De color");
  await page(() => app.until(() => getComputedStyle(document.querySelector("section.color")).backgroundColor === "rgb(11, 116, 128)"));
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
  await app.fill("dialog input[type=text]", "Quién soy");
  await app.press("Enter");
  await app.see("nav [aria-current]", "quien-soy.html");
  for (const file of ["index.html", "quien-soy.html"]) await saved('<a href="quien-soy.html">Quién soy</a>', file);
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

test("creates a whole site from a template", async () => {
  await app.click(".tiles button", "Sitio web");
  await app.click("dialog [role=radio]", "Restaurante o bar");
  await app.fill("dialog input", "Casa Lola");
  await app.press("Enter");
  await page(async () => {
    await app.see("h1", "Casa Lola");
    await app.until(() => document.fonts.check("700 40px 'Playfair Display'") && [...document.images].every((i) => i.naturalWidth));
  });
  const files = ["carta.html", "estilos.css", "fuentes/lato-latin-400-normal.woff", "imagenes/ejemplo-plato.svg"];
  for (const file of files) assert.ok(existsSync(`${app.library}/Casa Lola/${file}`), file);
  await app.see("aside h2", "Para terminar esta página");
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/sites-template.png`);
});

const lola = (file) => readFileSync(`${app.library}/Casa Lola/${file}`, "utf8");

test("puts the contact data in every page", async () => {
  await app.click("aside button", "Poner mis datos de contacto");
  await app.fill("dialog .field:nth-of-type(1) input", "622 33 44 55");
  await app.fill("dialog .field:nth-of-type(2) input", "hola@casalola.es");
  await app.press("Enter");
  await page(() => app.see("a[href='tel:+34622334455']", "622 33 44 55"));
  await eventually(() => assert.ok(lola("index.html").includes("mailto:hola@casalola.es") && !lola("index.html").includes("600000000")));
  await app.see("aside li button", "Calle y número");
});

test("goes to what is left to change", async () => {
  await app.click("aside li button", "Cambia «Platos sencillos");
  await page(async () => {
    await app.see("p[contenteditable]");
    await app.type("Arroces y pescado.");
    await app.press("Enter");
  });
  await eventually(() => assert.ok(lola("index.html").includes("<p>Arroces y pescado.</p>")));
  await app.press("Escape");
  await app.press("Escape");
  await app.click("aside nav button", "Página");
  await app.gone("aside li button", "Platos sencillos");
});

test("changes the colors and fonts of the whole site, and undoes it", async () => {
  const has = (color, font) =>
    page(() =>
      app.until(
        (color, font) => {
          const style = getComputedStyle(document.querySelector("h1"));
          return getComputedStyle(document.querySelector(".portada-foto .boton")).backgroundColor === color && style.fontFamily.includes(font);
        },
        color,
        font,
      ),
    );
  await app.click(".toolbar button", "Estilo");
  await app.click("aside .palettes button", "Azul");
  await has("rgb(29, 78, 216)", "Playfair");
  await app.click("aside .letters button", "Moderna");
  await has("rgb(29, 78, 216)", "Montserrat");
  assert.ok(existsSync(`${app.library}/Casa Lola/fuentes/montserrat-latin-700-normal.woff`));
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/sites-style.png`);
  await app.click(".toolbar button", "Deshacer");
  await has("rgb(29, 78, 216)", "Playfair");
  await app.click(".toolbar button", "Deshacer");
  await has("rgb(180, 83, 42)", "Playfair");
  await eventually(() => assert.ok(lola("estilos.css").includes("--principal: #b4532a")));
  await app.click("aside header button", "Cerrar");
});

test("explains how to publish, and what is left in each page", async () => {
  await app.click("button", "Publicar");
  await app.see("dialog li", "carta.html");
  await app.click("dialog button", "Abrir Netlify");
  await eventually(() => assert.ok(app.opened().some((line) => line.includes("https://app.netlify.com/drop"))));
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/sites-publish.png`);
  await app.click("dialog li button", "carta.html");
  await app.see("nav [aria-current]", "carta.html");
  await page(() => app.see("h1", "La carta"));
});
