<script lang="ts">
  import { onMount } from "svelte";
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import * as api from "./api";

  /** Undefined until it is known. */
  let connection = $state.raw<api.Connection | null>();
  let models = $state.raw<string[]>([]);
  let learned = $state.raw<api.Feedback[]>([]);
  let provider = $state.raw(api.providers[0]);
  let key = $state("");
  let error = $state<string | null>(null);
  let connecting = $state(false);
  /** The user read what the experimental option means. */
  let accepted = $state(false);
  let codeError = $state<string | null>(null);
  let showing = $state(false);

  onMount(() => {
    api.connection().then(use, toastError);
    api.learned().then((list) => (learned = list), toastError);
  });
  function use(next: api.Connection | null) {
    connection = next;
    models = next ? [next.model] : [];
    // Only for the list. Without Internet, the model in use is still there.
    if (next) api.models().then((list) => (models = list.includes(next.model) ? list : [next.model, ...list]), () => {});
  }

  async function connect(e: SubmitEvent) {
    e.preventDefault();
    connecting = true;
    error = null;
    try {
      use(await api.connect(provider.id, key));
      key = "";
      toast(`${provider.name} conectado`);
    } catch (e) {
      error = String(e);
    } finally {
      connecting = false;
    }
  }
  async function connectCode() {
    connecting = true;
    codeError = null;
    try {
      use(await api.connect("claude-code", ""));
      toast("Claude Code conectado");
    } catch (e) {
      codeError = String(e);
    } finally {
      connecting = false;
    }
  }
  const modelName = (model: string) => (model === "default" ? "El que elija Claude Code" : model);
  const disconnect = () => api.disconnect().then(() => use(null), toastError);
  async function setModel(model: string) {
    await api.setModel(model).catch(toastError);
    if (connection) connection = { ...connection, model };
  }
  async function forget() {
    await api.forget().catch(toastError);
    learned = await api.learned();
    showing = false;
  }
</script>

<section>
  <div>
    <h2>Inteligencia artificial</h2>
    <p>
      Para rodear algo en Writer, Slides o Sites y pedir que lo cambie. Usa tu propia cuenta, que cobra por uso. Solo se
      envía lo que rodeas, con lo justo de alrededor, y solo cuando lo pides.
    </p>
  </div>

  {#if connection}
    <div class="line">
      <strong>{api.nameOf(connection.provider)}</strong>
      <select aria-label="Modelo" value={connection.model} onchange={(e) => setModel(e.currentTarget.value)}>
        {#each models as model (model)}<option value={model}>{modelName(model)}</option>{/each}
      </select>
      <Button onclick={disconnect}>Desconectar</Button>
    </div>
    {#if connection.provider === "claude-code"}<p>Experimental y solo para uso personal. Gasta el límite de tu plan.</p>{/if}
  {:else if connection === null}
    <form onsubmit={connect}>
      <div class="providers" role="radiogroup" aria-label="Servicio">
        {#each api.providers as p (p.id)}
          <label>
            <input
              type="radio"
              name="provider"
              checked={p === provider}
              onchange={() => {
                provider = p;
                error = null;
              }}
            />{p.name}
          </label>
        {/each}
      </div>
      <TextField
        label="Clave de API"
        type="password"
        bind:value={key}
        {error}
        hint="Se guarda en el llavero de tu sistema, no en la app. La suscripción al chat no incluye esta clave."
      />
      <div class="line">
        <Button variant="primary" type="submit" disabled={!key.trim() || connecting}>{connecting ? "Comprobando…" : "Conectar"}</Button>
        <Button onclick={() => api.openKeys(provider.id).catch(toastError)}>Crear una clave en {provider.keys}</Button>
      </div>
    </form>
    <details>
      <summary>Experimental: usar tu Claude Code, sin clave</summary>
      <div class="experiment">
        <p>
          Si tienes Claude Code instalado en este ordenador y con tu sesión iniciada, Nexus Office puede pedirle los cambios
          a él. La app no ve tu cuenta ni tu contraseña: solo abre ese programa, sin permiso para tocar tus archivos.
        </p>
        <p>
          <strong>Antes de activarlo:</strong> gasta el límite de tu plan. Las condiciones de Anthropic piden una clave de
          API a las apps de otros y no permiten que usen una suscripción por ti, así que esto puede no estar permitido, y
          Anthropic podría limitar tu cuenta. Es solo para ti, no para compartir la app con esto activado. La opción
          recomendada es la clave de API.
        </p>
        <label><input type="checkbox" bind:checked={accepted} />Lo entiendo y quiero usarlo solo para mí</label>
        {#if codeError}<p class="error" role="alert">{codeError}</p>{/if}
        <div class="line">
          <Button onclick={connectCode} disabled={!accepted || connecting}>{connecting ? "Comprobando…" : "Activar"}</Button>
          <Button onclick={() => api.openKeys("claude-code").catch(toastError)}>Cómo instalar Claude Code</Button>
        </div>
      </div>
    </details>
  {/if}

  {#if learned.length}
    <div class="line">
      <p>Ha aprendido de {learned.length === 1 ? "un cambio que aceptaste o descartaste" : `${learned.length} cambios que aceptaste o descartaste`}.</p>
      <Button onclick={() => (showing = true)}>Ver</Button>
    </div>
  {/if}
</section>

{#if showing}
  <Dialog title="Lo que ha aprendido de ti" wide onclose={() => (showing = false)}>
    <p>Va con cada petición, para que las propuestas se parezcan a lo que te gusta.</p>
    <ul>
      {#each learned as { instruction, result, liked, reason }, i (i)}
        <li>
          <strong>{liked ? "Aceptado" : "Descartado"}: {instruction}</strong>
          <span>{result}</span>
          {#if reason}<span>No te convenció: {reason}</span>{/if}
        </li>
      {/each}
    </ul>
    <div class="line end">
      <Button onclick={forget}>Olvidar todo</Button>
      <!-- svelte-ignore a11y_autofocus -->
      <Button variant="primary" autofocus onclick={() => (showing = false)}>Cerrar</Button>
    </div>
  </Dialog>
{/if}

<style>
  section,
  form {
    display: grid;
    gap: var(--space-4);
  }
  section {
    padding: var(--space-4) 0;
    border-top: 1px solid var(--border);
  }
  form {
    max-width: 460px;
  }
  summary {
    font-size: var(--text-sm);
  }
  .experiment {
    display: grid;
    gap: var(--space-3);
    max-width: 560px;
    margin-top: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }
  .experiment label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--text-sm);
  }
  .experiment .error {
    color: var(--danger);
  }
  p,
  span {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .end {
    justify-content: flex-end;
  }
  select {
    height: var(--control-height);
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font: inherit;
    font-size: var(--text-sm);
    color: inherit;
  }
  .providers {
    display: flex;
    gap: var(--space-4);
  }
  .providers label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .providers input {
    accent-color: var(--focus);
  }
  ul {
    display: grid;
    gap: var(--space-3);
    max-height: 50vh;
    margin: var(--space-4) 0;
    padding: 0;
    list-style: none;
    overflow-y: auto;
  }
  li {
    display: grid;
    gap: 2px;
    overflow-wrap: anywhere;
  }
</style>
