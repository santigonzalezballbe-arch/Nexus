<script lang="ts">
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { createItem, type NewItemKind, type RecentItem } from "$lib/ipc";

  interface Props {
    kind: NewItemKind;
    title: string;
    hint: string;
    oncreated: (item: RecentItem) => void;
    onclose: () => void;
  }
  let { kind, title, hint, oncreated, onclose }: Props = $props();

  let name = $state("");
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    try {
      oncreated(await createItem(kind, name));
    } catch (err) {
      error = String(err);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog {title} {onclose}>
  <form onsubmit={submit}>
    <!-- svelte-ignore a11y_autofocus -->
    <TextField label="Nombre" bind:value={name} {error} {hint} oninput={() => (error = null)} autofocus />
    <div class="actions">
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={busy || !name.trim()}>Crear</Button>
    </div>
  </form>
</Dialog>

<style>
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-6);
  }
</style>
