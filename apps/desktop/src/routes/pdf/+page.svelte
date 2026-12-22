<script lang="ts">
  import { page } from "$app/state";
  import FilePlus from "@lucide/svelte/icons/file-plus";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Button from "$lib/design-system/Button.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import AppHome from "$lib/documents/AppHome.svelte";
  import { pickFile } from "$lib/ipc";
  import { openItem } from "$lib/open";

  const id = $derived(Number(page.url.searchParams.get("id")));
  async function open() {
    const file = await pickFile();
    if (file) await openItem(file);
  }
  async function create() {
    const { createFromFiles, pickFiles } = await import("$lib/features/pdf/files");
    await createFromFiles(await pickFiles("application/pdf,image/*"));
  }
</script>

{#if id}
  {#await import("$lib/features/pdf/PdfPage.svelte") then { default: PdfPage }}
    {#key id}<PdfPage {id} />{/key}
  {/await}
{:else}
  <AppHome title="PDF" kind="pdf">
    {#snippet actions()}
      <Button onclick={() => create().catch(toastError)}><FilePlus size={15} />Unir PDF o fotos</Button>
      <Button variant="primary" onclick={() => open().catch(toastError)}><FolderOpen size={15} />Abrir un PDF</Button>
    {/snippet}
  </AppHome>
{/if}
