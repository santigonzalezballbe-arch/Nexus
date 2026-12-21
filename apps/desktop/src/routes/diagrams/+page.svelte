<script lang="ts">
  import { page } from "$app/state";
  import AppHome from "$lib/documents/AppHome.svelte";
  import DocumentPage from "$lib/documents/DocumentPage.svelte";

  const id = $derived(Number(page.url.searchParams.get("id")));
</script>

{#if id}
  <DocumentPage {id} home="/diagrams" editor={() => import("$lib/features/diagrams/Diagrams.svelte")} />
{:else}
  <AppHome title="Diagrams" kind="diagram" create="Nuevo diagrama" />
{/if}
