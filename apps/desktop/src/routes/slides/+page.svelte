<script lang="ts">
  import { page } from "$app/state";
  import AppHome from "$lib/documents/AppHome.svelte";
  import DocumentPage from "$lib/documents/DocumentPage.svelte";

  const id = $derived(Number(page.url.searchParams.get("id")));
</script>

{#if id}
  <DocumentPage {id} home="/slides" editor={() => import("$lib/features/slides/Slides.svelte")} />
{:else}
  <AppHome title="Slides" kind="slides" create="Nueva presentación" />
{/if}
