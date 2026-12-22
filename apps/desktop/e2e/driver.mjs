// Drives the real app window through WebKitWebDriver (Linux only), with its own empty home folder.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const binary = new URL("../src-tauri/target/debug/nexus-office", import.meta.url).pathname;
const keys = { Enter: "\uE007", Escape: "\uE00C", Control: "\uE009", Shift: "\uE008", Alt: "\uE00A", Tab: "\uE004", Backspace: "\uE003", Delete: "\uE017", ArrowLeft: "\uE012", ArrowUp: "\uE013", ArrowRight: "\uE014", ArrowDown: "\uE015", F1: "\uE031", F2: "\uE032", F5: "\uE035", End: "\uE010", Home: "\uE011" };
const ELEMENT = "element-6066-11e4-a52e-4f735466cecf";

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  await once(server, "close");
  return port;
}

/** A screen for one app. On a shared one, a window that opens takes the focus of the others, which closes their menus. */
async function openScreen() {
  const server = spawn("Xvfb", ["-displayfd", "1", "-screen", "0", "1280x900x24", "-nolisten", "tcp"], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  const [display] = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => Promise.reject(new Error("Xvfb did not start"))),
  ]);
  return { server, display: `:${String(display).trim()}` };
}

export async function launch({ env = {} } = {}) {
  const port = await freePort();
  const home = mkdtempSync(join(tmpdir(), "nexus-e2e-"));
  const documents = join(home, "Documentos");
  for (const dir of ["bin", ".config", "Documentos/Nexus Office"]) mkdirSync(join(home, dir), { recursive: true });
  writeFileSync(join(home, ".config/user-dirs.dirs"), 'XDG_DOCUMENTS_DIR="$HOME/Documentos"\n');
  // Records what the app opens in other programs instead of opening it.
  const opened = join(home, "opened.log");
  writeFileSync(join(home, "bin/xdg-open"), `#!/bin/sh\necho "$@" >> "${opened}"\n`, { mode: 0o755 });

  const screen = await openScreen();
  const driver = spawn("WebKitWebDriver", [`--port=${port}`], {
    stdio: "ignore",
    env: {
      ...process.env,
      DISPLAY: screen.display,
      HOME: home,
      XDG_DATA_HOME: join(home, ".local/share"),
      XDG_CONFIG_HOME: join(home, ".config"),
      PATH: `${join(home, "bin")}:${process.env.PATH}`,
      // Written on its own after the app ends, while its folder is being deleted.
      MESA_SHADER_CACHE_DISABLE: "true",
      TAURI_AUTOMATION: "true",
      TAURI_WEBVIEW_AUTOMATION: "true",
      ...env,
    },
  });

  process.once("exit", () => {
    driver.kill();
    screen.server.kill();
  });

  let session = "";
  async function call(method, path, body) {
    const res = await fetch(`http://127.0.0.1:${port}${session}${path}`, {
      method,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const { value } = await res.json();
    if (!res.ok) throw new Error(`${path}: ${value.error}: ${value.message}`);
    return value;
  }

  const app = {
    home,
    library: join(documents, "Nexus Office"),
    opened: () => (existsSync(opened) ? readFileSync(opened, "utf8").trim().split("\n") : []),

    async start() {
      session = "";
      for (let i = 0; ; i++) {
        try {
          const { sessionId } = await call("POST", "/session", {
            capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary } } },
          });
          session = `/session/${sessionId}`;
          break;
        } catch (e) {
          if (i > 20) throw e;
          await sleep(250);
        }
      }
      await app.see("h1");
    },
    async stop() {
      await call("DELETE", "");
      await sleep(300);
    },
    async quit() {
      await app.stop().catch(() => {});
      driver.kill();
      screen.server.kill();
      // The web process may still be writing its cache when the window has closed.
      rmSync(home, { recursive: true, force: true, maxRetries: 20 });
    },

    /** Runs a function in the page and returns its result. */
    run: (fn, ...args) =>
      call("POST", "/execute/sync", { script: `return (${fn}).apply(null, arguments)`, args }),
    /** Waits until a function returns something truthy in the page. */
    async until(fn, ...args) {
      const end = Date.now() + 6000;
      for (;;) {
        const value = await app.run(fn, ...args);
        if (value) return value;
        if (Date.now() > end) {
          const shown = await app.run(() => `${location.pathname}${location.search}, focus on ${document.activeElement?.outerHTML.slice(0, 120)}\n${document.body.innerText.slice(-900)}`);
          throw new Error(`Timed out waiting for ${fn} ${JSON.stringify(args)}\nThe page was ${shown}`);
        }
        await sleep(50);
      }
    },
    /** Finds a visible element by CSS and, optionally, by text or label it contains. */
    async see(css, text = "") {
      const element = await app.until(
        (css, text) =>
          [...document.querySelectorAll(css)].find(
            (e) =>
              e.getClientRects().length &&
              [e.innerText ?? e.textContent, e.ariaLabel, e.title, e.value].some((t) => String(t ?? "").replaceAll("\u00a0", " ").includes(text)),
          ),
        css,
        text,
      );
      return element[ELEMENT];
    },
    gone: (css, text = "") =>
      app.until(
        (css, text) => ![...document.querySelectorAll(css)].some((e) => e.innerText.includes(text)),
        css,
        text,
      ),
    async click(css, text) {
      await call("POST", `/element/${await app.see(css, text)}/click`, {});
    },
    /** Opens a context menu. After a real right click, the driver keeps the button as held. */
    async rightClick(css, text) {
      const [clientX, clientY] = await app.center(css, text);
      await app.run(
        (init) => document.elementFromPoint(init.clientX, init.clientY).dispatchEvent(new MouseEvent("contextmenu", init)),
        { clientX, clientY, button: 2, bubbles: true, cancelable: true },
      );
    },
    async doubleClick(css, text) {
      const origin = { [ELEMENT]: await app.see(css, text) };
      const tap = [{ type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }];
      await app.pointer([{ type: "pointerMove", origin, x: 0, y: 0 }, ...tap, ...tap]);
    },
    /** Mouse drag between viewport points. */
    drag: ([x, y], ...points) =>
      app.pointer([
        { type: "pointerMove", x, y },
        { type: "pointerDown", button: 0 },
        ...points.map(([x, y]) => ({ type: "pointerMove", x, y, duration: 60 })),
        { type: "pointerUp", button: 0 },
      ]),
    pointer: (actions) =>
      call("POST", "/actions", {
        actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions }],
      }),
    /** Chooses an option of a list by its value. */
    choose: async (css, value) =>
      app.run(
        (e, value) => {
          e.value = value;
          e.dispatchEvent(new Event("change", { bubbles: true }));
        },
        { [ELEMENT]: await app.see(css) },
        value,
      ),
    /** Center of an element, for `drag`. */
    async center(css, text) {
      const id = await app.see(css, text);
      return app.run((e) => {
        const r = e.getBoundingClientRect();
        return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
      }, { [ELEMENT]: id });
    },
    async fill(css, text) {
      const id = await app.see(css);
      await call("POST", `/element/${id}/clear`, {});
      await call("POST", `/element/${id}/value`, { text });
    },
    /** Types into whatever has the focus. */
    type: (text) =>
      call("POST", "/actions", {
        actions: [
          {
            type: "key",
            id: "keyboard",
            actions: [...text].flatMap((value) => [{ type: "keyDown", value }, { type: "keyUp", value }]),
          },
        ],
      }),
    /** Presses a key combination, such as press("Control", "s"). */
    press(...combo) {
      const values = combo.map((k) => keys[k] ?? k);
      const actions = [
        ...values.map((value) => ({ type: "keyDown", value })),
        ...values.toReversed().map((value) => ({ type: "keyUp", value })),
      ];
      return call("POST", "/actions", { actions: [{ type: "key", id: "keyboard", actions }] });
    },
    /** Works inside an iframe until the function ends. */
    async inFrame(css, work) {
      await app.until((css) => {
        const page = document.querySelector(css)?.contentDocument;
        return page?.readyState === "complete" && page.body?.childElementCount > 0;
      }, css);
      await call("POST", "/frame", { id: { [ELEMENT]: await app.see(css) } });
      try {
        return await work();
      } finally {
        await call("POST", "/frame", { id: null });
      }
    },
    async screenshot(path) {
      // What is on screen can be older than the page.
      await sleep(300);
      writeFileSync(path, Buffer.from(await call("GET", "/screenshot"), "base64"));
    },
  };
  await app.start();
  return app;
}

/** Retries an assertion about something outside the page, such as a file. */
export async function eventually(check) {
  const end = Date.now() + 5000;
  for (;;) {
    try {
      return await check();
    } catch (e) {
      if (Date.now() > end) throw e;
      await sleep(50);
    }
  }
}
