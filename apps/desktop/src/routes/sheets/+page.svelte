<script lang="ts">
  import { page } from "$app/state";
  import FileInput from "@lucide/svelte/icons/file-input";
  import Button from "$lib/design-system/Button.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import AppHome from "$lib/documents/AppHome.svelte";
  import DocumentPage from "$lib/documents/DocumentPage.svelte";
  import { importSheet } from "$lib/features/sheets/api";
  import { openItem } from "$lib/open";

  const id = $derived(Number(page.url.searchParams.get("id")));
</script>

{#if id}
  <DocumentPage {id} home="/sheets" editor={() => import("$lib/features/sheets/Sheets.svelte")} />
{:else}
  <AppHome title="Sheets" kind="sheet" create="Nueva hoja de cálculo">
    {#snippet actions()}
      <Button onclick={() => importSheet().then((item) => item && openItem(item)).catch(toastError)}>
        <FileInput size={15} />Importar Excel o CSV
      </Button>
    {/snippet}
  </AppHome>
{/if}
