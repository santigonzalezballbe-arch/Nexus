import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app.quit());

/** Creates a file from each template of an app, and returns the names it offers. */
async function createAll(tile, check) {
  await app.click("aside a", "Inicio");
  await app.click(".tiles button", tile);
  await app.see("dialog [role=radio]");
  const labels = await app.run(() => [...document.querySelectorAll("dialog [role=radio]")].map((b) => b.ariaLabel));
  await app.press("Escape");
  await app.gone("dialog");
  for (const label of labels.slice(1)) {
    await app.click("aside a", "Inicio");
    await app.click(".tiles button", tile);
    await app.see("dialog [role=radio]", label);
    await app.run((label) => document.querySelector(`dialog [aria-label="${label}"]`).click(), label);
    const name = await app.run(() => document.querySelector("dialog input").value);
    await app.click("dialog button[type=submit]");
    await app.gone("dialog");
    await check(label, name);
    if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/template-${tile.slice(0, 4)}-${name}.png`);
  }
  return labels.length;
}

test("every spreadsheet template opens with its data and without errors", async () => {
  const count = await createAll("Hoja de cálculo", async (label, name) => {
    await app.see("header", name);
    await app.see(".grid", "");
    const { sheets } = JSON.parse(readFileSync(`${app.library}/${name}.nxsheet`, "utf8"));
    assert.ok(sheets[0].cells, label);
    const errors = await app.run(() => document.body.innerText.match(/#(¡|¿|N\/A|DIV|REF)[^\s]*/g));
    assert.equal(errors, null, label);
  });
  assert.equal(count, 11);
});

test("a template's totals and chart follow its data", async () => {
  await app.click("aside a", "Inicio");
  await app.click("#recents .open", "Presupuesto");
  await app.see("svg", "Vivienda");
  assert.match(readFileSync(`${app.library}/Presupuesto.nxsheet`, "utf8"), /SUM/);
});

test("every presentation template opens with its slides", async () => {
  const count = await createAll("Presentación", async (label, name) => {
    await app.see("header", name);
    const { slides } = JSON.parse(readFileSync(`${app.library}/${name}.nxslides`, "utf8"));
    assert.ok(slides.length >= 5, label);
  });
  assert.equal(count, 9);
});

test("a document begins with a cover and an index that is already filled in", async () => {
  await app.click("aside a", "Inicio");
  await app.click(".tiles button", "Documento");
  await app.click("dialog [role=radio]", "Con portada e índice");
  await app.click("dialog button[type=submit]");
  await app.see(".tiptap [data-toc], .tiptap .toc", "Conclusiones");
  if (process.env.SHOTS) await app.screenshot(`${process.env.SHOTS}/template-cover.png`);
});
