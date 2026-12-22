<script lang="ts">
  import { page } from "$app/state";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Button from "$lib/design-system/Button.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import AppHome from "$lib/documents/AppHome.svelte";
  import DocumentPage from "$lib/documents/DocumentPage.svelte";
  import { pickFile } from "$lib/ipc";
  import { openItem } from "$lib/open";

  const id = $derived(Number(page.url.searchParams.get("id")));
</script>

{#if id}
  <DocumentPage {id} home="/sites" editor={() => import("$lib/features/sites/Sites.svelte")} />
{:else}
  <AppHome title="Sites" kind="site" create="Nuevo sitio web">
    {#snippet actions()}
      <Button onclick={() => pickFile().then((item) => item && openItem(item)).catch(toastError)}>
        <FolderOpen size={15} />Abrir una web
      </Button>
    {/snippet}
  </AppHome>
{/if}
