import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { eventually, launch } from "./driver.mjs";

/** Stands for the AI service. `answer` makes the content of the next proposals. */
let answer;
let asked = [];
let held = null;
const service = createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.headers.authorization !== "Bearer buena") {
    return send(401, { type: "error", error: { type: "authentication_error", message: "invalid API key" } });
  }
  if (req.url.includes("/models")) {
    const model = (id) => ({ type: "model", id, display_name: id, created_at: "2026-01-01T00:00:00Z" });
    return send(200, { data: [model("claude-opus-5-6"), model("claude-haiku-5-5")], has_more: false, first_id: "a", last_id: "b" });
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  const request = JSON.parse(body);
  const text = request.messages[0].content;
  const user = typeof text === "string" ? text : text.map((t) => t.text).join("");
  const part = (tag) => user.match(new RegExp(`<${tag}>\\n([\\s\\S]*)\\n</${tag}>`))?.[1] ?? "";
  asked.push({ user, model: request.model, selection: part("selection"), context: part("context"), instruction: part("instruction"), taste: part("taste") });
  if (held) await held;
  send(200, {
    id: "msg_1", type: "message", role: "assistant", model: request.model,
    content: [{ type: "text", text: JSON.stringify(answer(asked.at(-1))) }],
    stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
  });
}).listen(0, "127.0.0.1");

/** Stands for the Claude Code of the computer. It keeps what it was asked. */
const tools = mkdtempSync(join(tmpdir(), "nexus-claude-"));
const program = join(tools, "claude");
const signedIn = (yes) =>
  writeFileSync(
    program,
    `#!/bin/sh
if [ "$1" = auth ]; then echo '{"loggedIn": ${yes}}'; exit; fi
printf '%s\\n' "$@" > "${tools}/args"
cat > "${tools}/input"
echo '{"is_error": false, "result": "", "structured_output": {"summary": "Más corto", "content": "<p>Breve y claro.</p>"}}'
`,
    { mode: 0o755 },
  );

let app;
before(async () => {
  await once(service, "listening");
  app = await launch({ env: { NEXUS_TEST_AI: `http://127.0.0.1:${service.address().port}`, NEXUS_TEST_CLAUDE: program } });
});
after(async () => {
  await app?.quit();
  service.close();
  rmSync(tools, { recursive: true });
});

const shot = (name) => process.env.SHOTS && app.screenshot(`${process.env.SHOTS}/${name}.png`);
/** Draws a circle around an element, in the window or in the page of a site. */
async function circle(css, text, frame) {
  await app.see(".assistant");
  const measure = () =>
    app.until(
      (css, text, frame) => {
        const outer = frame && document.querySelector(frame);
        const root = outer ? outer.contentDocument : document;
        const e = [...(root?.querySelectorAll(css) ?? [])].find((e) => e.textContent.includes(text));
        if (!e) return null;
        const r = e.getBoundingClientRect();
        const o = outer?.getBoundingClientRect() ?? { x: 0, y: 0, width: 1 };
        const scale = outer ? o.width / outer.clientWidth : 1;
        return [o.x + r.x * scale, o.y + r.y * scale, r.width * scale, r.height * scale];
      },
      css, text, frame,
    );
  // The content moves to make room for the panel.
  let box = await measure();
  await eventually(async () => {
    const before = box;
    await sleep(150);
    box = await measure();
    assert.deepEqual(box, before);
  });
  const [x, y, w, h] = box;
  const [left, top, right, bottom] = await app.run(() => {
    const r = document.querySelector(".layer").getBoundingClientRect();
    return [Math.max(0, r.left), Math.max(0, r.top), Math.min(innerWidth, r.right), Math.min(innerHeight, r.bottom)];
  });
  const fit = (value, least, most) => Math.round(Math.min(most - 2, Math.max(least + 2, value)));
  const points = Array.from({ length: 17 }, (_, i) => {
    const angle = (i / 16) * 2 * Math.PI;
    return [
      fit(x + w / 2 + (w * 0.6 + 4) * Math.cos(angle), left, right),
      fit(y + h / 2 + (h * 0.72 + 6) * Math.sin(angle), top, bottom),
    ];
  });
  await app.drag(points[0], ...points.slice(1));
}
const ask = async (text) => {
  await app.fill(".assistant textarea", text);
  await app.press("Enter");
};
async function create(name, title) {
  await app.press("Control", "1");
  await app.click(".tiles button", name);
  await app.fill("dialog input", title);
  await app.press("Enter");
  // The previews of the templates have frames too.
  await app.gone("dialog");
}

test("circles by hand without an AI, and connects one", async () => {
  await create("Documento", "Informe");
  await app.see(".tiptap");
  await app.type("Primer texto");
  await app.press("Enter");
  await app.type("Segundo texto");
  await app.press("Control", "j");
  await circle(".tiptap p", "Segundo");
  await app.see(".assistant", "conecta Claude");
  await app.click(".assistant button", "Editar a mano");
  await app.gone(".assistant");
  await app.type("Cambiado");
  await eventually(() => assert.match(readFileSync(`${app.library}/Informe.nxdoc`, "utf8"), /Primer texto.*Cambiado/));

  await app.press("Control", "j");
  await circle(".tiptap p", "Primer");
  await app.click(".assistant button", "Conectar una IA");
  await app.fill("input[type=password]", "mala");
  await app.click("button", "Conectar");
  await app.see("[role=alert]", "no acepta esta clave");
  await shot("ai-settings");
  await app.fill("input[type=password]", "buena");
  await app.press("Enter");
  await app.see("select", "claude-opus-5-6");
});

const document = () => JSON.parse(readFileSync(`${app.library}/Informe.nxdoc`, "utf8")).content.content;
const texts = () => document().map((b) => b.content?.map((t) => t.text).join("") ?? "");

test("proposes a change in a document, and learns from the answer", async () => {
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const paragraph = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
  writeFileSync(
    `${app.library}/Ventas.nxdoc`,
    JSON.stringify({ format: "nexus-document", version: 1, content: { type: "doc", content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Ventas de otoño" }] },
      paragraph("Las ventas han ido francamente bastante bien durante todo este otoño."),
      { type: "image", attrs: { src: pixel, width: 60, height: 60 } },
      paragraph("Este párrafo se queda como está."),
    ] } }),
  );
  await app.press("Control", "9");
  await app.click("tbody .open", "Ventas");
  await app.see(".tiptap h1", "Ventas de otoño");
  await app.press("Control", "j");
  await circle(".tiptap p", "francamente");
  await app.see(".assistant .picked", "Párrafo");
  answer = () => ({ summary: "Lo he acortado.", content: '<p>Las ventas <strong>suben</strong>.</p><script>x</script><img src="https://x.com/a.png">' });
  await ask("más corto");
  await app.see(".assistant .summary", "Lo he acortado");
  await app.see(".proposed strong", "suben");
  await app.see(".replaced", "francamente");
  await shot("ai-writer");
  assert.match(asked.at(-1).selection, /^<p>Las ventas han ido/);
  assert.match(asked.at(-1).context, /# Ventas de otoño/);
  assert.ok(!asked.at(-1).user.includes("base64"));

  await app.fill(".assistant form input", "demasiado seco");
  await app.click(".assistant button", "Otra vez");
  await eventually(() => assert.match(asked.at(-1).taste, /Discarded\. Asked: más corto\. Got: Lo he acortado\. «Las ventas suben\.».*demasiado seco/));
  await app.see(".proposed strong", "suben");
  await app.click(".assistant button", "Aceptar");
  await app.gone(".proposed");
  const ventas = () => JSON.parse(readFileSync(`${app.library}/Ventas.nxdoc`, "utf8")).content.content;
  await eventually(() => assert.deepEqual(ventas().map((b) => b.type), ["heading", "paragraph", "image", "paragraph"]));
  await eventually(() => assert.ok(!JSON.stringify(ventas()).includes("francamente")));

  // Together with the image, which keeps its content.
  await circle(".tiptap", "Ventas");
  answer = ({ selection }) => ({ summary: "Sin título.", content: selection.replace(/<h1.*<\/h1>/, "") });
  await ask("quita el título");
  await app.see(".proposed img");
  await app.click(".assistant button", "Aceptar");
  await eventually(() => assert.equal(ventas()[1].attrs.src, pixel));
  assert.equal(ventas().length, 3);
  // One undo for each change.
  await app.press("Escape");
  await app.gone(".assistant");
  await app.press("Control", "z");
  await eventually(() => assert.equal(ventas().length, 4));
  await app.press("Control", "z");
  await eventually(() => assert.match(JSON.stringify(ventas()), /francamente/));
});

test("cancels a request, and explains an answer that cannot be used", async () => {
  await app.press("Control", "j");
  await circle(".tiptap h1", "Ventas");
  let release;
  held = new Promise((done) => (release = done));
  await app.click(".assistant button", "Más claro");
  await app.click(".assistant button", "Cancelar");
  held = null;
  release();
  await app.see(".assistant textarea");
  await app.gone(".proposed");
  await app.press("Escape");
  await app.press("Escape");
  await app.gone(".assistant");
});

test("changes elements of a slide", async () => {
  await create("Presentación", "Charla");
  await app.see(".thumbnails");
  await app.press("Control", "m");
  await app.until(() => document.querySelectorAll(".thumbnail").length === 2);
  await app.doubleClick(".frame .placeholder", "Título");
  await app.type("Un título demasiado largo");
  await app.press("Escape");
  await app.press("Control", "j");
  // The slide shrinks to make room for the panel.
  await app.until(() => document.querySelector(".assistant") && document.querySelector(".frame").offsetWidth < document.querySelector(".layer").clientWidth);
  await circle(".frame [data-id] p", "demasiado");
  await app.see(".assistant .picked", "Texto");
  answer = ({ selection }) => {
    const [title] = JSON.parse(selection);
    const base = { ...title, cells: [], accent: "" };
    return {
      summary: "Título corto, con una tabla.",
      content: [
        { ...base, text: "Título corto", color: "accent" },
        { ...base, id: "", type: "table", x: 500, y: 40, w: 400, h: 120, text: "", size: 18, cells: [["Mes", "Total"], ["Enero", "3"]] },
      ],
    };
  };
  await ask("más corto y con una tabla");
  await app.see(".frame .cell", "Enero");
  await app.see(".frame [data-id]", "Título corto");
  await shot("ai-slides");
  const deck = () => JSON.parse(readFileSync(`${app.library}/Charla.nxslides`, "utf8")).slides[1].elements;
  assert.ok(!JSON.stringify(deck()).includes("Enero"));
  await app.click(".assistant label", "Ver cómo estaba");
  await app.see(".frame [data-id]", "demasiado largo");
  await app.click(".assistant label", "Ver cómo estaba");
  await app.click(".assistant button", "Aceptar");
  await eventually(() => assert.equal(deck().find((e) => e.type === "table").cells[1][1], "3"));
  const title = deck().find((e) => e.text === "Título corto");
  assert.equal(title.color, "accent");
  assert.equal(title.placeholder, "Título");
  assert.equal(deck().length, 3);
});

test("changes a part of a web page, without code or files from outside", async () => {
  await create("Sitio web", "Taller");
  await app.inFrame("iframe", () => app.see("h1", "Taller"));
  const file = () => readFileSync(`${app.library}/Taller/index.html`, "utf8");
  const original = file();
  await app.click("header button", "Rodear");
  await app.see(".assistant", "Rodea con el ratón");
  await circle("h1", "Taller", "iframe");
  await app.see(".assistant .picked", "Título 1");
  answer = () => ({
    summary: "Titular nuevo.",
    content: '<h1 onclick="x()">Muebles a medida</h1><p><a href="java\nscript:x()">Ver</a><img src="//x.com/a.png"></p><script>x()</script>',
  });
  await ask("un titular mejor");
  await app.see(".assistant .summary", "Titular nuevo");
  await app.inFrame("iframe", () => app.see("h1", "Muebles a medida"));
  await shot("ai-sites");
  assert.match(asked.at(-1).context, /\.boton/);
  assert.equal(file(), original);
  await app.click(".assistant button", "Descartar");
  await app.inFrame("iframe", () => app.see("h1", "Taller"));
  assert.equal(file(), original);

  await circle("h1", "Taller", "iframe");
  await ask("un titular mejor");
  await app.see(".assistant .summary", "Titular nuevo");
  await app.click(".assistant button", "Aceptar");
  await eventually(() => assert.match(file(), /<h1>Muebles a medida<\/h1><p><a>Ver<\/a><\/p>/));
  assert.ok(!/onclick|script|x\.com/.test(file()));
  await app.click(".assistant button", "Cerrar");
  await app.click(".toolbar button", "Deshacer");
  await app.inFrame("iframe", () => app.see("h1", "Taller"));
});

test("shows what it learned, and forgets it", async () => {
  await app.click("nav a", "Ajustes");
  await app.click("button", "Ver");
  await app.see("dialog li", "demasiado seco");
  await shot("ai-learned");
  await app.click("dialog button", "Olvidar todo");
  await app.gone("dialog");
  await app.gone("section .line", "Ha aprendido");
  await app.click("button", "Desconectar");
  await app.see("input[type=password]");
});

test("uses the Claude Code of the computer, only after accepting it", async () => {
  await app.click("summary", "usar tu Claude Code");
  await app.see(".experiment button:disabled", "Activar");
  await app.click(".experiment input");
  await app.click(".experiment button", "Activar");
  await app.see(".experiment [role=alert]", "No se encontró Claude Code");
  signedIn(false);
  await app.click(".experiment button", "Activar");
  await app.see(".experiment [role=alert]", "no tiene la sesión iniciada");
  await shot("ai-claude-code");
  signedIn(true);
  await app.click(".experiment button", "Activar");
  await app.see("select", "default");

  await create("Documento", "Nota");
  await app.see(".tiptap");
  await app.type("Un texto demasiado largo");
  await app.press("Control", "j");
  await circle(".tiptap p", "demasiado");
  await ask("más corto");
  await app.see(".proposed", "Breve y claro.");
  await app.click(".assistant button", "Aceptar");
  await eventually(() => assert.match(readFileSync(`${app.library}/Nota.nxdoc`, "utf8"), /Breve y claro/));
  // It gets the text, and no tools.
  assert.match(readFileSync(join(tools, "input"), "utf8"), /Un texto demasiado largo/);
  const args = readFileSync(join(tools, "args"), "utf8");
  assert.match(args, /--tools\n\n--strict-mcp-config\n--safe-mode\n/);
  assert.ok(!args.includes("demasiado largo"));
});
