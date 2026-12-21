<script lang="ts">
  import { untrack } from "svelte";
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { table, type Chart, type ChartKind, type Value } from "./api";
  import { parseRange, rangeName } from "./cells";
  import ChartView from "./ChartView.svelte";

  interface Props {
    chart: Chart;
    sheet: number;
    onsave: (chart: Chart) => void;
    onclose: () => void;
  }
  let { chart, sheet, onsave, onclose }: Props = $props();

  const types: { value: ChartKind; label: string }[] = [
    { value: "column", label: "Columnas" },
    { value: "bar", label: "Barras" },
    { value: "line", label: "Líneas" },
    { value: "pie", label: "Circular" },
  ];
  let kind = $state(untrack(() => chart.kind));
  let title = $state(untrack(() => chart.title));
  let rangeText = $state(untrack(() => rangeName(chart.range)));
  const range = $derived(parseRange(rangeText));
  const valid = $derived(range && range.bottom > range.top && range.right > range.left);
  let data = $state.raw<Value[][]>([]);

  $effect(() => {
    if (range && valid) table(sheet, range).then((rows) => (data = rows));
  });

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (range && valid) onsave({ ...chart, kind, title: title.trim(), range });
  }
</script>

<Dialog title={chart.id ? "Editar gráfico" : "Nuevo gráfico"} {onclose}>
  <form onsubmit={submit}>
    <div class="types" role="radiogroup" aria-label="Tipo de gráfico">
      {#each types as t (t.value)}
        <label><input type="radio" name="kind" value={t.value} bind:group={kind} />{t.label}</label>
      {/each}
    </div>
    <TextField label="Título" bind:value={title} />
    <TextField
      label="Datos"
      bind:value={rangeText}
      hint="La primera fila da nombre a las series y la primera columna a las categorías."
      error={valid ? null : "Escribe un rango de al menos dos filas y dos columnas, como A1:C6."}
    />
    <ChartView {kind} {title} {data} width={372} height={210} />
    <div class="buttons">
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={!valid}>{chart.id ? "Guardar" : "Insertar"}</Button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: var(--space-4);
  }
  .types {
    display: flex;
    gap: 2px;
  }
  .types label {
    position: relative;
    flex: 1;
    padding: 6px 0;
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    font-weight: 500;
    text-align: center;
    color: var(--text-muted);
  }
  .types label:has(:checked) {
    background: var(--bg-active);
    color: var(--text);
  }
  .types label:has(:focus-visible) {
    outline: 2px solid var(--focus);
  }
  .types input {
    position: absolute;
    opacity: 0;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
