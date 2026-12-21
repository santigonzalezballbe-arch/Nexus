import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { eventually, launch } from "./driver.mjs";

let app;
before(async () => (app = await launch()));
after(() => app?.quit());

const read = () => JSON.parse(readFileSync(`${app.library}/Informe.nxdoc`, "utf8")).content;
const text = (node) => node.text ?? (node.content ?? []).map(text).join("");
const find = (node, type) => (node.type === type ? node : (node.content ?? []).map((n) => find(n, type)).find(Boolean));

test("writes, formats and autosaves a document", async () => {
  await app.click("aside a", "Writer");
  await app.click("header button", "Nuevo documento");
  await app.fill("dialog input", "Informe");
  await app.press("Enter");
  await app.see(".tiptap");
  await app.click(".tiptap");

  await app.click(".toolbar button", "Estilo del texto");
  await app.click("[popover] button", "Título 1");
  await app.type("Ventas de 2027");
  await app.press("Enter");
  await app.press("Control", "b");
  await app.type("Fuerte");
  await app.press("Control", "b");
  await app.type(" y normal");
  await app.press("Enter");
  await app.click(".toolbar button", "Lista de tareas");
  await app.type("Revisar");
  await app.press("Enter");
  await app.press("Enter");
  await app.click("[role=tab]", "Insertar");
  await app.click(".toolbar button", "Tabla");
  await app.click("[popover] button", "Insertar tabla de 3 filas y 3 columnas");
  await app.type("Mes");
  await app.see("[role=status]", "Guardado");

  await eventually(() => {
    const doc = read();
    assert.equal(find(doc, "heading").attrs.level, 1);
    assert.equal(text(find(doc, "heading")), "Ventas de 2027");
    assert.equal(find(doc, "text").text, "Ventas de 2027");
    assert.deepEqual(find(doc, "paragraph").content[0], { type: "text", marks: [{ type: "bold" }], text: "Fuerte" });
    assert.equal(text(find(doc, "taskList")), "Revisar");
    assert.equal(text(find(doc, "tableHeader")), "Mes");
  });
  await app.see("footer", "8 palabras");
});

test("edits are saved when leaving at once, and reopen the same", async () => {
  await app.press("Control", "End");
  await app.type("Final");
  await app.click("aside a", "Inicio");
  await app.click("#recents .open", "Informe.nxdoc");
  await app.see(".tiptap", "Final");
  assert.match(text(read()), /Final/);
});

test("finds and replaces", async () => {
  await app.press("Control", "f");
  await app.fill("input[aria-label=Buscar]", "ventas");
  await app.see(".find [role=status]", "1 resultado");
  await app.fill("input[aria-label='Reemplazar por']", "Compras");
  await app.click(".find button", "Todo");
  await app.see(".tiptap h1", "Compras de 2027");
  await app.press("Escape");
  await app.gone(".find");
});

const colorOf = (word) =>
  app.run((word) => {
    const span = [...document.querySelectorAll(".tiptap *")].filter((e) => e.textContent.includes(word)).at(-1);
    return getComputedStyle(span).color;
  }, word);

test("colors text: selected, the word with the cursor, and what comes next", async () => {
  await app.doubleClick(".tiptap strong", "Fuerte");
  // The bar over the selection has the color at hand.
  await app.click("[aria-label='Formato del texto seleccionado'] button", "Color del texto: usar este color");
  await eventually(async () => assert.equal(await colorOf("Fuerte"), "rgb(192, 57, 43)"));
  // With the cursor inside a word, all of it.
  await app.press("Control", "End");
  await app.press("ArrowLeft");
  await app.click(".toolbar button[title='Color del texto']");
  await app.click("[popover] button[aria-label=Azul]");
  await eventually(async () => assert.equal(await colorOf("Final"), "rgb(42, 95, 208)"));
  await app.press("Control", "End");
  await app.type(" y ");
  // The button now uses the last color.
  await app.click(".toolbar button[title='Color del texto']");
  await app.click("[popover] button[aria-label=Verde]");
  await app.type("verde");
  await eventually(() => {
    const color = (word) => {
      const run = [];
      const visit = (n) => (n.text?.includes(word) && run.push(n), n.content?.forEach(visit));
      visit(read());
      return run[0].marks.find((m) => m.type === "textStyle").attrs.color;
    };
    assert.deepEqual([color("Fuerte"), color("Final"), color("verde")], ["#c0392b", "#2a5fd0", "#1f8a54"]);
  });
});

test("uses text styles, any font, boxes and an index", async () => {
  await app.press("Enter");
  await app.click(".toolbar button", "Estilo del texto");
  await app.click("[popover] button", "Frase destacada");
  await app.type("Una idea");
  await app.click(".toolbar button", "Tipo de letra");
  await app.fill("[popover] .fonts input", "pacif");
  await app.click("[popover] .font", "Pacifico");
  await app.press("End");
  await app.press("Enter");
  await app.click("[role=tab]", "Insertar");
  await app.click(".toolbar button", "Cuadro destacado");
  await app.type("Ojo");
  await app.click(".toolbar button", "Índice con los títulos");
  await app.see(".tiptap [data-toc] a", "Compras de 2027");
  await eventually(() => {
    const doc = read();
    assert.ok(doc.content.some((n) => n.attrs?.look === "pull" && text(n) === "Una idea"));
    assert.equal(text(find(doc, "callout")), "Ojo");
  });
  // Fonts of the computer are in the list too.
  await app.click("[role=tab]", "Inicio");
  await app.click(".toolbar button", "Tipo de letra");
  await app.see("[popover] h3", "De este ordenador");
  await app.press("Escape");
});

test("finds spelling mistakes and corrects them, without a connection", async () => {
  await app.click(".tiptap h1");
  await app.press("Control", "End");
  await app.press("Enter");
  await app.type("Un viaje exelente a Zaragoza. ");
  await app.see(".misspelled", "exelente");
  await app.gone(".misspelled", "viaje");
  await app.rightClick(".misspelled", "exelente");
  await app.click("[role=menuitem]", "excelente");
  await app.gone(".misspelled", "exelente");
  await app.type("Nexusín ");
  await app.rightClick(".misspelled", "Nexusín");
  await app.click("[role=menuitem]", "Añadir al diccionario");
  await app.gone(".misspelled", "Nexusín");
  await app.click("[role=tab]", "Revisar");
  await app.run(() => {
    const s = document.querySelector("select[aria-label='Idioma del corrector']");
    s.value = "en";
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await app.see(".misspelled", "viaje");
  await app.run(() => {
    const s = document.querySelector("select[aria-label='Idioma del corrector']");
    s.value = "";
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await app.gone(".misspelled");
  await app.click("[role=tab]", "Inicio");
});

const cells = () => find(read(), "table").content.map((row) => row.content.map(text));

test("grows, sorts and moves a table from its handles", async () => {
  await app.click(".tiptap th", "Mes");
  await app.click("button[aria-label='Añadir fila al final']");
  await app.click("button[aria-label='Añadir columna al final']");
  await app.run(() => {
    // Typing in every cell is slow, and what matters here is the order.
    const { editor } = document.querySelector(".tiptap");
    const { state } = editor;
    const tr = state.tr;
    const texts = ["Mar", "9", "", "", "Ene", "1.200", "", "", "Feb", "30"];
    const spots = [];
    state.doc.descendants((node, pos) => void (node.type.name === "tableCell" && spots.push(pos + 2)));
    texts.map((t, i) => [t, spots[i]]).reverse().forEach(([t, at]) => t && tr.insertText(t, at));
    editor.view.dispatch(tr);
  });
  await app.click("button[aria-label='Columna 2']");
  await app.click("[role=menuitem]", "Ordenar de la A a la Z");
  await eventually(() => assert.deepEqual(cells().map((r) => r.slice(0, 2)), [["Mes", ""], ["Mar", "9"], ["Feb", "30"], ["Ene", "1.200"]]));
  assert.equal(cells()[0].length, 4);
  await app.click("button[aria-label='Fila 4']");
  await app.click("[role=menuitem]", "Subir fila");
  await eventually(() => assert.deepEqual(cells().map((r) => r[0]), ["Mes", "Mar", "Ene", "Feb"]));
});

test("styles a table and its cells, with colors of one's own", async () => {
  await app.click("[role=tab]", "Tabla");
  await app.click(".toolbar button", "Estilo de la tabla");
  await app.click("[popover] button", "Verde");
  await app.see(".tiptap table[data-striped][data-borders=rows]");
  await app.click(".tiptap td", "Ene");
  await app.click(".toolbar button", "Color de la celda");
  await app.click("[popover] button", "Otro color");
  await app.fill("[popover] .hex", "#123456");
  await app.click("[popover] button", "Usar");
  await app.until(() => {
    const cell = [...document.querySelectorAll(".tiptap td")].find((c) => c.innerText.includes("Ene"));
    const { backgroundColor, color } = getComputedStyle(cell);
    return backgroundColor === "rgb(18, 52, 86)" && color === "rgb(255, 255, 255)";
  });
  await eventually(() => assert.equal(find(read(), "table").attrs.color, "#1f8a54"));
  // It is offered again as a recent color.
  await app.click(".toolbar button", "Color de la celda");
  await app.see("[popover] button[aria-label='#123456']");
  await app.press("Escape");
});

test("does not overwrite a file that another program changed", async () => {
  await app.see("[role=status]", "Guardado");
  const file = `${app.library}/Informe.nxdoc`;
  const other = readFileSync(file, "utf8").replace("Compras", "Pérdidas");
  writeFileSync(file, other);
  await app.click(".tiptap h1");
  await app.type("X");
  await app.see(".toast", "cambió en el disco");
  assert.equal(readFileSync(file, "utf8"), other);
  await app.click(".toast button", "Guardar la mía");
  await app.see("[role=status]", "Guardado");
  await eventually(() => assert.match(text(read()), /Compras/));
});

test("renames from the title and embeds images", async () => {
  await app.click("h1 button", "Informe");
  await app.fill("dialog input", "Memoria");
  await app.press("Enter");
  await app.see("h1 button", "Memoria");
  assert.ok(existsSync(`${app.library}/Memoria.nxdoc`));
  await app.run(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 20;
    canvas.getContext("2d").fillRect(0, 0, 20, 20);
    canvas.toBlob((blob) => {
      const data = new DataTransfer();
      data.items.add(new File([blob], "a.png", { type: "image/png" }));
      document.querySelector(".tiptap").dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
  });
  await app.see(".tiptap img");
  await eventually(() => assert.match(readFileSync(`${app.library}/Memoria.nxdoc`, "utf8"), /data:image\/png/));
});

test("starts from a template", async () => {
  await app.click("aside a", "Writer");
  await app.click("header button", "Nuevo documento");
  await app.click("dialog [role=radio]", "Factura");
  await app.click("dialog button", "Crear");
  await app.see(".tiptap p[data-look=title]", "Factura");
  await app.see(".tiptap td", "100,00 €");
  await eventually(() => assert.match(readFileSync(`${app.library}/Factura.nxdoc`, "utf8"), /"look":"subtitle"/));
});
