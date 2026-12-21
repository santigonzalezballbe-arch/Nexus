<script lang="ts">
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import { addDays, addMonths, formatLongDay, formatMonth, formatWeekday, monthStart, range, today, weekStart } from "$lib/dates";
  import Button from "./Button.svelte";
  import ToolButton from "./ToolButton.svelte";

  interface Props {
    value: string | null;
    onpick: (day: string | null) => void;
    /** Label of the "no date" choice. Leave out if a date is required. */
    none?: string;
  }
  let { value, onpick, none }: Props = $props();

  /** Day with the keyboard focus. It also decides the month shown. */
  // svelte-ignore state_referenced_locally
  let cursor = $state(value ?? today());
  let grid = $state<HTMLDivElement>();
  const first = $derived(weekStart(monthStart(cursor)));

  function onkeydown(e: KeyboardEvent) {
    const next = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    }[e.key];
    if (!next) return;
    e.preventDefault();
    cursor = next();
    requestAnimationFrame(() => grid?.querySelector<HTMLElement>("[tabindex='0']")?.focus());
  }
</script>

<div class="calendar">
  <header>
    <ToolButton label="Mes anterior" icon={ChevronLeft} onclick={() => (cursor = addMonths(cursor, -1))} />
    <strong>{formatMonth(cursor)}</strong>
    <ToolButton label="Mes siguiente" icon={ChevronRight} onclick={() => (cursor = addMonths(cursor, 1))} />
  </header>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions: the arrow keys move between its buttons -->
  <div class="grid" role="group" aria-label={formatMonth(cursor)} bind:this={grid} {onkeydown}>
    {#each range(first, 7) as day (day)}<abbr title={formatWeekday(day)}>{formatWeekday(day)[0].toUpperCase()}</abbr>{/each}
    {#each range(first, 42) as day (day)}
      <button
        type="button"
        class={{ other: day.slice(0, 7) !== cursor.slice(0, 7), today: day === today() }}
        aria-label={formatLongDay(day)}
        aria-pressed={day === value}
        tabindex={day === cursor ? 0 : -1}
        onclick={() => onpick(day)}
      >
        {Number(day.slice(8))}
      </button>
    {/each}
  </div>
  <footer>
    <Button variant="ghost" onclick={() => onpick(today())}>Hoy</Button>
    {#if none}<Button variant="ghost" onclick={() => onpick(null)}>{none}</Button>{/if}
  </footer>
</div>

<style>
  .calendar {
    width: 244px;
    padding: 6px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
    font-size: var(--text-sm);
  }
  strong::first-letter {
    text-transform: uppercase;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
  }
  abbr {
    height: 24px;
    font-size: var(--text-xs);
    line-height: 24px;
    color: var(--text-muted);
    text-align: center;
    text-decoration: none;
  }
  .grid button {
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  .grid button:hover {
    background: var(--bg-hover);
  }
  .grid .other {
    color: var(--text-muted);
    opacity: 0.7;
  }
  .grid .today {
    color: var(--app-calendar);
    font-weight: 650;
  }
  .grid [aria-pressed="true"] {
    background: var(--primary);
    color: var(--on-primary);
  }
  footer {
    display: flex;
    justify-content: space-between;
  }
</style>
