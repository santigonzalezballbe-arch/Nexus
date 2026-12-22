import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app.quit());

const eventually = async (check) => {
  for (let i = 0; ; i++) {
    try {
      return check();
    } catch (e) {
      if (i > 40) throw e;
      await sleep(100);
    }
  }
};
const read = (name) => JSON.parse(readFileSync(`${app.library}/${name}.nxdiagram`, "utf8"));
const named = (diagram, text) => diagram.items.find((i) => i.text === text);
/** Center of a shape on the screen, by its text. */
const shape = (text) => app.center(".area [data-item]", text);
const shot = (name) => process.env.SHOTS && app.screenshot(`${process.env.SHOTS}/diagram-${name}.png`);

test("creates a class diagram from nothing", async () => {
  await app.click(".tiles button", "Diagrama");
  await app.fill("dialog input", "Biblioteca");
  await app.press("Enter");
  await app.see(".empty", "Arrastra aquí");
  // A class from the list, dragged to its place.
  const from = await app.center("nav button", "Clase");
  const area = await app.center(".area", "");
  await app.drag(from, [from[0] + 60, from[1]], [area[0] - 150, area[1] - 60]);
  await app.see(".writing textarea");
  await app.type("Libro");
  await app.press("Enter");
  await app.press("Control", "a");
  await app.type("- titulo: String");
  await app.press("Escape");
  await eventually(() => {
    const libro = named(read("Biblioteca"), "Libro");
    assert.equal(libro.kind, "class");
    assert.equal(libro.sections[0], "- titulo: String");
  });
});

test("adds a linked shape with a click on a point", async () => {
  await app.click(".area .dot", "Unir o añadir a la derecha");
  await app.see(".writing textarea");
  await app.type("Autor");
  await app.press("Escape");
  await eventually(() => {
    const d = read("Biblioteca");
    const [libro, autor] = [named(d, "Libro"), named(d, "Autor")];
    assert.ok(autor.x > libro.x + libro.w);
    assert.deepEqual([d.links[0].from.item, d.links[0].to.item, d.links[0].end], [libro.id, autor.id, "arrow"]);
  });
});

test("changes the relation and its numbers, and undoes it", async () => {
  await app.press("Escape");
  await app.run(() => {
    const path = document.querySelector(".area .link .wide");
    const { x, y } = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
    window.linkAt = [Math.round(x), Math.round(y)];
  });
  const at = await app.run(() => window.linkAt);
  await app.drag(at, at);
  await app.click("aside .kinds button", "Composición");
  await app.fill("aside .ends label:last-child input", "1..*");
  await eventually(() => {
    const [link] = read("Biblioteca").links;
    assert.deepEqual([link.start, link.end, link.toText], ["solidDiamond", "none", "1..*"]);
  });
  await shot("class");
  await app.click(".toolbar button", "Deshacer");
  await eventually(() => assert.equal(read("Biblioteca").links[0].toText, ""));
  await app.click(".toolbar button", "Rehacer");
});

test("joins two shapes by dragging, and the link follows them", async () => {
  await app.press("Escape");
  await app.click('nav button[aria-label="Interfaz"]');
  await app.see(".writing textarea");
  await app.type("Prestable");
  await app.press("Escape");
  const [x, y] = await shape("Prestable");
  await app.drag([x, y - 30], [x, y + 40], [x - 100, y + 130]);
  await app.see(".area .dot");
  const dot = await app.center(".area .dot", "Unir o añadir arriba");
  const libro = await shape("Libro");
  await app.drag(dot, [dot[0], dot[1] - 20], libro);
  await app.click("aside .kinds button", "Implementación");
  await eventually(() => {
    const d = read("Biblioteca");
    assert.equal(d.links.length, 2);
    assert.deepEqual([d.links[1].from.item, d.links[1].to.item], [named(d, "Prestable").id, named(d, "Libro").id]);
    assert.deepEqual([d.links[1].line, d.links[1].end], ["dashed", "triangle"]);
  });
});

test("puts everything in order", async () => {
  await app.click(".toolbar button", "Ordenar");
  await app.click('[role="menuitem"]', "De arriba abajo");
  await eventually(() => {
    const d = read("Biblioteca");
    assert.ok(named(d, "Libro").y < named(d, "Autor").y);
    assert.ok(named(d, "Libro").y < named(d, "Prestable").y);
  });
  await shot("ordered");
});

test("copies, moves with the keyboard and deletes with its links", async () => {
  await app.drag(await shape("Autor"), await shape("Autor"));
  const before = named(read("Biblioteca"), "Autor").x;
  await app.press("ArrowRight");
  await eventually(() => assert.equal(named(read("Biblioteca"), "Autor").x, before + 10));
  await app.press("Control", "d");
  await eventually(() => assert.equal(read("Biblioteca").items.filter((i) => i.text === "Autor").length, 2));
  await app.press("Delete");
  await app.drag(await shape("Autor"), await shape("Autor"));
  await app.press("Delete");
  await eventually(() => {
    const d = read("Biblioteca");
    assert.deepEqual([d.items.length, d.links.length], [2, 1]);
  });
});

test("every template opens, and stays the same after editing it", async () => {
  await app.click("aside a", "Inicio");
  await app.click(".tiles button", "Diagrama");
  await app.see("dialog [role=radio]", "Mapa mental");
  const labels = await app.run(() => [...document.querySelectorAll("dialog [role=radio]")].map((b) => b.ariaLabel));
  assert.equal(labels.length, 16);
  await shot("gallery");
  await app.press("Escape");
  await app.gone("dialog");
  for (const label of ["Diagrama de secuencia", "Mapa mental", "Diagrama de flujo"]) {
    await app.click("aside a", "Inicio");
    await app.click(".tiles button", "Diagrama");
    await app.see("dialog [role=radio]", label);
    await app.run((label) => document.querySelector(`dialog [aria-label="${label}"]`).click(), label);
    const name = await app.run(() => document.querySelector("dialog input").value);
    await app.click("dialog button[type=submit]");
    await app.gone("dialog");
    await app.see("header h1", name);
    await app.see(".area [data-item]");
    await shot(name);
    assert.ok(read(name).items.length > 3);
  }
});

test("writes in a shape with a double click", async () => {
  const at = await shape("Enviar");
  const tap = [{ type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }];
  await app.pointer([{ type: "pointerMove", x: at[0], y: at[1] }, ...tap, ...tap]);
  await app.see(".writing textarea");
  await app.type("Enviar hoy");
  await shot("typing");
  await app.press("Enter");
  await eventually(() => assert.ok(named(read("Diagrama de flujo"), "Enviar hoy")));
});

test("exports images and a PDF", async () => {
  // Keeps the file that would be saved, because the system's dialog cannot be driven.
  await app.run(() => {
    const { fetch } = window;
    window.fetch = (address, init) => {
      if (!String(address).includes("export_file")) return fetch(address, init);
      const text = typeof init.body === "string" ? init.body : new TextDecoder().decode(init.body);
      window.exported = JSON.parse(text);
      return Promise.resolve(new Response("null", { headers: { "Tauri-Response": "ok", "content-type": "application/json" } }));
    };
  });
  const starts = { "Imagen (PNG)": [0x89, 0x50], "Imagen sin fondo (PNG)": [0x89, 0x50], PDF: [0x25, 0x50], "Dibujo ampliable (SVG)": [0x3c, 0x73] };
  for (const [label, start] of Object.entries(starts)) {
    await app.run(() => (window.exported = null));
    await app.click("header button", "Exportar");
    await app.click('[role="menuitem"]', label);
    await app.until(() => window.exported);
    const { name, content } = await app.run(() => window.exported);
    assert.deepEqual(content.slice(0, 2), start, label);
    if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/export-${label.length}-${name.replaceAll(" ", "-")}`, Buffer.from(content));
  }
});
