<script lang="ts">
  import { page } from "$app/state";
  import FileInput from "@lucide/svelte/icons/file-input";
  import Button from "$lib/design-system/Button.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import AppHome from "$lib/documents/AppHome.svelte";
  import DocumentPage from "$lib/documents/DocumentPage.svelte";
  import { importDocument } from "$lib/features/writer/import";

  const id = $derived(Number(page.url.searchParams.get("id")));
</script>

{#if id}
  <DocumentPage {id} home="/writer" editor={() => import("$lib/features/writer/Writer.svelte")} />
{:else}
  <AppHome title="Writer" kind="document" create="Nuevo documento">
    {#snippet actions()}
      <Button onclick={() => importDocument().catch(toastError)}><FileInput size={15} />Importar</Button>
    {/snippet}
  </AppHome>
{/if}
