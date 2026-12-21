<script lang="ts">
  import type { Component } from "svelte";
  import { DocumentSession } from "./session.svelte";

  interface Props {
    id: number;
    home: string;
    /** Loads the editor, so its code is not part of the app's startup. */
    editor: () => Promise<{ default: Component<{ session: DocumentSession }> }>;
  }
  let { id, home, editor }: Props = $props();

  const loading = $derived(Promise.all([DocumentSession.open(id), editor()]));
</script>

{#await loading then [session, { default: Editor }]}
  {#key session}
    <svelte:boundary>
      <Editor {session} />
      {#snippet failed(error)}{@render problem(error)}{/snippet}
    </svelte:boundary>
  {/key}
{:catch error}
  {@render problem(error)}
{/await}

{#snippet problem(error: unknown)}
  <div role="alert">
    <h1>No se pudo abrir</h1>
    <p>{error instanceof Error ? error.message : String(error)}</p>
    <p><a href={home}>Volver</a></p>
  </div>
{/snippet}

<style>
  p {
    margin-top: var(--space-3);
    color: var(--text-muted);
  }
  a {
    color: inherit;
  }
</style>
