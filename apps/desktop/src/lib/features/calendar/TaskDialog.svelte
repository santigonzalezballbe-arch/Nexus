<script lang="ts">
  import { untrack } from "svelte";
  import Button from "$lib/design-system/Button.svelte";
  import DateField from "$lib/design-system/DateField.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import type { Task } from "./api";

  interface Props {
    task: Task;
    onsave: (task: Task) => void;
    ondelete: () => void;
    onclose: () => void;
  }
  let { task, onsave, ondelete, onclose }: Props = $props();
  const original = untrack(() => task);

  let title = $state(original.title);
  let due = $state(original.due);
  let done = $state(original.done);
  let notes = $state(original.notes);
</script>

<Dialog title="Editar tarea" {onclose}>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      if (title.trim()) onsave({ ...original, title: title.trim(), due, done, notes: notes.trim() });
    }}
  >
    <!-- svelte-ignore a11y_autofocus -->
    <TextField label="Título" bind:value={title} autofocus />
    <div class="field">Fecha<DateField label="Fecha" value={due} none="Sin fecha" onchange={(d) => (due = d)} /></div>
    <label class="field">Notas<textarea rows="3" bind:value={notes}></textarea></label>
    <label class="check"><input type="checkbox" bind:checked={done} />Hecha</label>
    <div class="buttons">
      <Button variant="ghost" onclick={ondelete}>Eliminar</Button>
      <span></span>
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={!title.trim()}>Guardar</Button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: var(--space-4);
  }
  .field {
    display: grid;
    justify-items: start;
    gap: 6px;
    font-size: var(--text-sm);
    font-weight: 520;
  }
  .check {
    display: flex;
    gap: 8px;
    font-size: var(--text-sm);
  }
  textarea {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    color: inherit;
    font: inherit;
    font-weight: 400;
    resize: vertical;
    user-select: text;
    -webkit-user-select: text;
  }
  .buttons {
    display: flex;
    gap: var(--space-2);
  }
  .buttons span {
    flex: 1;
  }
</style>
