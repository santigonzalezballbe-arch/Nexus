<script lang="ts" module>
  import * as s from "./sections";

  const find = (label: string) => s.blocks.find((b) => b.label === label)!.html;
  /** Pages that many sites have, with the sections they need. */
  const kinds: { label: string; name: string; html: string }[] = [
    { label: "Vacía", name: "", html: "" },
    { label: "Sobre nosotros", name: "Sobre nosotros", html: [find("Texto e imagen"), find("Equipo")].join("\n") },
    { label: "Servicios", name: "Servicios", html: [find("Tarjetas"), find("Pasos"), find("Llamada a la acción")].join("\n") },
    { label: "Precios", name: "Precios", html: [find("Precios"), find("Preguntas frecuentes")].join("\n") },
    { label: "Productos", name: "Productos", html: [find("Productos"), find("Contacto")].join("\n") },
    { label: "Galería", name: "Galería", html: find("Galería") },
    { label: "Carta", name: "La carta", html: find("Carta") },
    { label: "Agenda", name: "Agenda", html: find("Programa o agenda") },
    { label: "Contacto", name: "Contacto", html: [find("Contacto"), find("Horario y dirección")].join("\n") },
  ];
</script>

<script lang="ts">
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";

  interface Props {
    /** Whether the page has a menu for the link. */
    menu: boolean;
    /** Errors it throws are shown under the field and keep the dialog open. */
    onsubmit: (name: string, html: string, inMenu: boolean) => Promise<void>;
    onclose: () => void;
  }
  let { menu, onsubmit, onclose }: Props = $props();
  let kind = $state.raw(kinds[0]);
  let name = $state("");
  let inMenu = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);

  function choose(next: (typeof kinds)[number]) {
    if (name === kind.name) name = next.name;
    kind = next;
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    busy = true;
    try {
      await onsubmit(name.trim(), kind.html, menu && inMenu);
    } catch (err) {
      error = String(err);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title="Nueva página" {onclose}>
  <form onsubmit={submit}>
    <div class="kinds" role="radiogroup" aria-label="Qué tendrá la página">
      {#each kinds as k (k.label)}
        <button type="button" role="radio" aria-checked={k === kind} onclick={() => choose(k)}>{k.label}</button>
      {/each}
    </div>
    <!-- svelte-ignore a11y_autofocus -->
    <TextField label="Nombre" hint="Tendrá la cabecera y el pie de esta." bind:value={name} {error} oninput={() => (error = null)} autofocus />
    {#if menu}<label><input type="checkbox" bind:checked={inMenu} />Ponerla en el menú de todas las páginas</label>{/if}
    <div class="actions">
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={busy || !name.trim()}>Crear</Button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: var(--space-4);
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .kinds button {
    padding: 5px 11px;
    border: 1px solid var(--border);
    border-radius: 99px;
    background: none;
    color: var(--text);
    font-size: var(--text-sm);
  }
  .kinds button:hover {
    background: var(--bg-hover);
  }
  .kinds [aria-checked="true"] {
    border-color: var(--focus);
    box-shadow: 0 0 0 1px var(--focus);
  }
  label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--text-sm);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
