<script lang="ts">
  import { untrack } from "svelte";
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";

  interface Props {
    title: string;
    hint?: string;
    initial?: string;
    action?: string;
    /** Errors it throws are shown under the field and keep the dialog open. */
    onsubmit: (name: string) => Promise<void>;
    onclose: () => void;
  }
  let { title, hint, initial = "", action = "Crear", onsubmit, onclose }: Props = $props();

  let name = $state(untrack(() => initial));
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    try {
      await onsubmit(name);
    } catch (err) {
      error = String(err);
    } finally {
      busy = false;
    }
  }

  /** Selects the name without its extension, as file managers do. */
  function selectStem(e: FocusEvent) {
    const dot = name.lastIndexOf(".");
    (e.currentTarget as HTMLInputElement).setSelectionRange(0, dot > 0 ? dot : name.length);
  }
</script>

<Dialog {title} {onclose}>
  <form onsubmit={submit}>
    <!-- svelte-ignore a11y_autofocus -->
    <TextField
      label="Nombre"
      bind:value={name}
      {error}
      {hint}
      oninput={() => (error = null)}
      onfocus={selectStem}
      autofocus
    />
    <div class="actions">
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={busy || !name.trim()}>{action}</Button>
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
