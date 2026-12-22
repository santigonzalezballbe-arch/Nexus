<script lang="ts">
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { PdfSession } from "./session.svelte";

  let { id }: { id: number } = $props();

  let asking = $state.raw<{ wrong: boolean; answer: (password: string | null) => void } | null>(null);
  let password = $state("");
  const ask = (wrong: boolean) =>
    new Promise<string | null>((resolve) => {
      password = "";
      asking = {
        wrong,
        answer: (value) => {
          asking = null;
          resolve(value);
        },
      };
    });
  const loading = $derived(Promise.all([PdfSession.open(id, ask), import("./Pdf.svelte")]));
</script>

{#await loading}
  <p class="state" role="status">Abriendo el PDF…</p>
{:then [session, { default: Pdf }]}
  {#if session}
    {#key session}<Pdf {session} />{/key}
  {:else}
    <p class="state">Este PDF necesita su contraseña para abrirse. <a href="/pdf">Volver</a></p>
  {/if}
{:catch error}
  <div class="state" role="alert">
    <h1>No se pudo abrir</h1>
    <p>{error instanceof Error ? error.message : String(error)}</p>
    <p><a href="/pdf">Volver</a></p>
  </div>
{/await}

{#if asking}
  {const { wrong, answer } = $derived(asking)}
  <Dialog title="Este PDF tiene contraseña" onclose={() => answer(null)}>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        answer(password);
      }}
    >
      <!-- svelte-ignore a11y_autofocus -->
      <TextField label="Contraseña" type="password" bind:value={password} error={wrong ? "No es la contraseña de este archivo." : null} autofocus />
      <footer>
        <Button onclick={() => answer(null)}>Cancelar</Button>
        <Button variant="primary" type="submit" disabled={!password}>Abrir</Button>
      </footer>
    </form>
  </Dialog>
{/if}

<style>
  .state {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-8);
    color: var(--text-muted);
  }
  a {
    color: inherit;
  }
  form {
    display: grid;
    gap: var(--space-4);
    margin-top: var(--space-4);
  }
  footer {
    display: flex;
    justify-content: end;
    gap: var(--space-2);
  }
</style>
