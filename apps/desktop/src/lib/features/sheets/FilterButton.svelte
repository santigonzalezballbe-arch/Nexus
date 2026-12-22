<script lang="ts">
  import ArrowDownAZ from "@lucide/svelte/icons/arrow-down-a-z";
  import ArrowUpAZ from "@lucide/svelte/icons/arrow-up-a-z";
  import ListFilter from "@lucide/svelte/icons/list-filter";
  import Button from "$lib/design-system/Button.svelte";
  import Popover from "$lib/design-system/Popover.svelte";
  import { filterOptions, type Edit, type Filter } from "./api";
  import { columnName } from "./cells";

  interface Props {
    sheet: number;
    filter: Filter;
    col: number;
    onedit: (edit: Edit) => void;
  }
  let { sheet, filter, col, onedit }: Props = $props();
  const active = $derived(filter.columns.some(([c]) => c === col));

  async function load() {
    const options = await filterOptions(sheet, filter.range, col);
    const allowed = filter.columns.find(([c]) => c === col)?.[1];
    return { options, checked: new Set(allowed ?? options) };
  }

  function apply(options: string[], form: HTMLFormElement) {
    const checked = [...form.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => options[Number(i.value)]);
    const columns = filter.columns.filter(([c]) => c !== col);
    if (checked.length < options.length) columns.push([col, checked]);
    onedit({ type: "filter", sheet, filter: { ...filter, columns } });
  }

  const sort = (descending: boolean) =>
    onedit({ type: "sort", sheet, range: { ...filter.range, top: filter.range.top + 1 }, col, descending });
</script>

<span class={{ active }}>
  <Popover label="Filtrar columna {columnName(col)}" icon>
    {#snippet trigger()}<ListFilter size={13} />{/snippet}
    {#snippet children(close)}
      <div class="panel">
        <button onclick={() => (close(), sort(false))}><ArrowDownAZ size={15} />Ordenar de menor a mayor</button>
        <button onclick={() => (close(), sort(true))}><ArrowUpAZ size={15} />Ordenar de mayor a menor</button>
        <hr />
        {#await load() then { options, checked }}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              close();
              apply(options, e.currentTarget);
            }}
          >
            <div class="options">
              {#each options as option, i (i)}
                <label><input type="checkbox" value={i} checked={checked.has(option)} />{option || "(Vacías)"}</label>
              {/each}
            </div>
            <Button variant="primary" type="submit">Aplicar</Button>
          </form>
        {/await}
      </div>
    {/snippet}
  </Popover>
</span>

<style>
  span :global(button[popovertarget]) {
    width: 20px;
    height: 20px;
    border-radius: 4px;
    background: var(--bg-raised);
    border-color: var(--border);
  }
  .active :global(button[popovertarget]) {
    background: var(--app-sheets);
    color: var(--bg);
  }
  .panel {
    width: 230px;
  }
  .panel > button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
  }
  .panel > button:hover {
    background: var(--bg-hover);
  }
  hr {
    margin: 4px 0;
    border: 0;
    border-top: 1px solid var(--border);
  }
  form {
    display: grid;
    gap: 8px;
    padding: 4px 8px 8px;
  }
  .options {
    display: grid;
    max-height: 200px;
    overflow-y: auto;
  }
  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 26px;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
</style>
