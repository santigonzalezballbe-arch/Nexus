import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { degrees, PDFDocument, PDFName, PDFString, StandardFonts } from "@cantoo/pdf-lib";
import { eventually, launch } from "./driver.mjs";

let app;
const shot = (name) => process.env.SHOTS && app.screenshot(`${process.env.SHOTS}/pdf-${name}.png`);
const load = (name) => PDFDocument.load(readFileSync(`${app.library}/${name}.pdf`));
/** Kinds of the annotations of each page. */
const notes = (pdf) => pdf.getPages().map((p) => (p.node.Annots()?.asArray() ?? []).map((ref) => pdf.context.lookup(ref).get(PDFName.of("Subtype")).toString().slice(1)));

async function sample(count, title, prepare = () => {}) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= count; i++) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`${title} ${i}`, { x: 60, y: 760, size: 28, font });
    page.drawText("La canción más bonita del camión", { x: 60, y: 700, size: 14, font });
    page.drawText("Una segunda línea de texto", { x: 60, y: 680, size: 14, font });
  }
  prepare(pdf);
  return pdf.save();
}

before(async () => {
  app = await launch();
  const contrato = await sample(4, "Hoja", (pdf) => {
    pdf.getPage(2).setRotation(degrees(90));
    const link = pdf.context.register(
      pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [60, 600, 260, 620], Border: [0, 0, 0], A: { S: "URI", URI: PDFString.of("https://example.com/") } }),
    );
    pdf.getPage(0).node.set(PDFName.of("Annots"), pdf.context.obj([link]));
  });
  writeFileSync(`${app.library}/contrato.pdf`, contrato);
  writeFileSync(`${app.library}/roto.pdf`, "esto no es un PDF");
});
after(() => app.quit());

const open = async (name) => {
  await app.press("Control", "9");
  await app.click("tr button.open", name);
};
const pageBox = (i) =>
  app.run((i) => {
    const r = document.querySelectorAll(".area .page")[i].getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map(Math.round);
  }, i);
/** A point of the first page, in points of the file from the top. */
const at = async (x, y) => {
  const [left, top, width] = await pageBox(0);
  return [Math.round(left + (x * width) / 595), Math.round(top + (y * width) / 595)];
};

test("opens a PDF and draws its pages and thumbnails", async () => {
  await open("contrato");
  await app.see(".area canvas[data-ready]");
  await app.see(".area .textLayer span", "Hoja 1");
  assert.equal(await app.run(() => document.querySelectorAll(".thumbs li").length), 4);
  // The third one is turned in the file.
  const [, , w, h] = await pageBox(2);
  assert.ok(w > h);
  // Something was really drawn, and the invisible text is over it.
  const [ink, off] = await app.run(() => {
    const canvas = document.querySelector(".area canvas");
    const span = [...document.querySelectorAll(".area .textLayer span")].find((s) => s.textContent === "Hoja 1").getBoundingClientRect();
    const box = canvas.getBoundingClientRect();
    const k = canvas.width / box.width;
    const { data } = canvas.getContext("2d").getImageData((span.x - box.x) * k, (span.y - box.y) * k, span.width * k, span.height * k);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 100) dark++;
    return [dark, span.width / box.width];
  });
  assert.ok(ink > 200, `${ink} dark points`);
  assert.ok(off > 0.12 && off < 0.17, `the text takes ${off} of the page`);
  await shot("open");
});

test("finds text without capitals or accents", async () => {
  await app.press("Control", "f");
  await app.type("CANCION");
  await app.see(".search [role=status]", "1 de 4");
  await app.see(".area .found.current");
  await app.press("Enter");
  await app.see(".search [role=status]", "2 de 4");
  await shot("search");
  await app.press("Escape");
  await app.run(() => (document.querySelector(".area").scrollTop = 0));
});

test("highlights text, writes, draws and saves notes that other readers understand", async () => {
  const before = readFileSync(`${app.library}/contrato.pdf`);
  await app.click("[aria-label='Resaltar texto (H)']");
  await app.drag(await at(62, 138), await at(150, 138), await at(255, 138));
  await app.see(".area g[data-mark] rect");
  // The letters are seen through the color.
  const [yellow, dark] = await app.run(() => {
    const canvas = document.querySelector(".area canvas");
    const [box, r] = [canvas, document.querySelector(".area g[data-mark] rect")].map((e) => e.getBoundingClientRect());
    const k = canvas.width / box.width;
    const { data } = canvas.getContext("2d").getImageData((r.x - box.x) * k, (r.y - box.y) * k, r.width * k, r.height * k);
    let count = [0, 0];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 240 && data[i + 2] < 120) count[0]++;
      if (data[i] < 90) count[1]++;
    }
    return count.map((n) => n / (data.length / 4));
  });
  assert.ok(yellow > 0.5 && dark > 0.05, `${yellow} yellow, ${dark} dark`);
  await app.click("[aria-label='Escribir (T)']");
  const [x, y] = await at(80, 300);
  await app.drag([x, y], [x, y]);
  await app.see(".area textarea");
  await app.type("Revisado");
  await app.press("Escape");
  await app.see(".area g[data-mark] text", "Revisado");
  await app.click("[aria-label='Dibujar (D)']");
  await app.drag(await at(80, 400), await at(180, 420), await at(260, 380));
  await app.press("Escape");
  await app.see("header [role=status]", "Sin guardar");
  // Nothing changes in the file until the user saves.
  assert.deepEqual(readFileSync(`${app.library}/contrato.pdf`), before);
  await shot("notes");
  await app.press("Control", "s");
  await app.see("header [role=status]", "Guardado");
  assert.deepEqual(notes(await load("contrato")), [["Link", "Highlight", "FreeText", "Ink"], [], [], []]);
});

test("the notes can still be moved and deleted after opening the file again", async () => {
  await open("contrato");
  await app.see(".area g[data-mark] text", "Revisado");
  const from = await app.center(".area g[data-mark] text", "Revisado");
  await app.drag(from, [from[0] + 60, from[1] + 20]);
  const to = await app.center(".area g[data-mark] text", "Revisado");
  assert.ok(Math.abs(to[0] - from[0] - 60) < 4 && Math.abs(to[1] - from[1] - 20) < 4, `${from} to ${to}`);
  await app.press("Delete");
  assert.equal(await app.run(() => document.querySelectorAll(".area g[data-mark] text").length), 0);
  await app.press("Control", "z");
  await app.see(".area g[data-mark] text", "Revisado");
});

test("asks before leaving with changes", async () => {
  await app.click("header a[aria-label=Volver]");
  await app.see("dialog h2", "¿Guardar los cambios?");
  await app.click("dialog button", "No guardar");
  await app.see("h1", "PDF");
  await app.see("a, button", "contrato");
});

test("signs with a written name", async () => {
  await open("contrato");
  await app.see(".area canvas[data-ready]");
  await app.click("[aria-label='Firmar (F)']");
  await app.click("dialog [role=tab]", "Escribirla");
  await app.fill("dialog input.pad", "Ana Ruiz");
  await shot("signature");
  await app.click("dialog button", "Colocar en la página");
  await app.see(".notice", "Haz clic donde quieras ponerla");
  const [x, y] = await at(400, 500);
  await app.drag([x, y], [x, y]);
  await app.see(".area g[data-mark] image");
  await app.see(".area .corner");
  await shot("signed");
});

test("rotates, moves, duplicates and deletes pages", async () => {
  await app.click(".thumbs button[aria-label='Página 2']");
  await app.click("[aria-label='Girar a la derecha']");
  await app.rightClick(".thumbs button[aria-label='Página 1']");
  await app.click("[role=menuitem]", "Bajar");
  await app.rightClick(".thumbs button[aria-label='Página 4']");
  await app.click("[role=menuitem]", "Duplicar");
  assert.equal(await app.run(() => document.querySelectorAll(".thumbs li").length), 5);
  await app.click(".thumbs button[aria-label='Página 3']");
  await app.click("[aria-label='Eliminar páginas']");
  await app.press("Control", "s");
  await app.see("header [role=status]", "Guardado");
  const pdf = await load("contrato");
  assert.deepEqual(pdf.getPages().map((p) => p.getRotation().angle), [90, 0, 0, 0]);
  assert.deepEqual(notes(pdf), [[], ["Link", "Highlight", "FreeText", "Ink", "Stamp"], [], []]);
  await shot("pages");
});

test("joins the pages of another file", async () => {
  const bytes = Buffer.from(await sample(2, "Anexo")).toString("base64");
  await app.click(".thumbs button[aria-label='Página 4']");
  await app.run((base64) => {
    const file = new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], "anexo.pdf", { type: "application/pdf" });
    const data = new DataTransfer();
    data.items.add(file);
    document.querySelector(".area").dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  }, bytes);
  await app.see(".area .textLayer span", "Anexo 1");
  await app.press("Control", "s");
  await app.see("header [role=status]", "Guardado");
  await eventually(async () => assert.equal((await load("contrato")).getPageCount(), 6));
});

test("follows a link in the browser", async () => {
  await app.click(".thumbs button[aria-label='Página 2']");
  await app.click(".area .link");
  await eventually(() => assert.ok(app.opened().includes("https://example.com/"), app.opened().join()));
});

test("says when a file is not a PDF", async () => {
  await open("roto");
  await app.see("[role=alert] h1", "No se pudo abrir");
});
