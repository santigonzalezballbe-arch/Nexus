<script lang="ts">
  import Table from "@lucide/svelte/icons/table";
  import Popover from "$lib/design-system/Popover.svelte";

  let { onpick }: { onpick: (rows: number, cols: number) => void } = $props();
  const [ROWS, COLS] = [8, 10];
  let size = $state({ rows: 3, cols: 3 });

  function onkeydown(e: KeyboardEvent) {
    const [rows, cols] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key] ?? [0, 0];
    if (!rows && !cols) return;
    e.preventDefault();
    size = {
      rows: Math.max(1, Math.min(ROWS, size.rows + rows)),
      cols: Math.max(1, Math.min(COLS, size.cols + cols)),
    };
  }
</script>

<Popover label="Tabla" {onkeydown}>
  {#snippet trigger()}<Table size={16} />Tabla{/snippet}
  {#snippet children(close)}
    <div>
      <button
        aria-label="Insertar tabla de {size.rows} filas y {size.cols} columnas"
        onclick={() => {
          close();
          onpick(size.rows, size.cols);
        }}
      >
        {#each { length: ROWS * COLS }, i}
          {const [row, col] = [Math.floor(i / COLS), i % COLS]}
          <i
            role="presentation"
            class={{ on: row < size.rows && col < size.cols }}
            onpointerenter={() => (size = { rows: row + 1, cols: col + 1 })}
          ></i>
        {/each}
      </button>
      <p>{size.rows} × {size.cols}</p>
    </div>
  {/snippet}
</Popover>

<style>
  div {
    padding: 8px;
  }
  button {
    display: grid;
    grid-template-columns: repeat(10, 20px);
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
  }
  /* The padding belongs to each square, so that the pointer is always over one. */
  i {
    height: 20px;
    border: 2px solid transparent;
    border-radius: 5px;
    background: var(--bg-active) padding-box;
  }
  .on {
    background-color: var(--app-writer);
  }
  p {
    margin-top: 6px;
    font-size: var(--text-xs);
    color: var(--text-muted);
    text-align: center;
  }
</style>
