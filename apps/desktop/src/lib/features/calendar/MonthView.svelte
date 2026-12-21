<script lang="ts">
  import { at, dayOf, formatLongDay, formatWeekday, range, timeOf, today } from "$lib/dates";
  import { colorOf, type Occurrence, type Task } from "./api";

  interface Props {
    /** First of the 42 days shown. */
    first: string;
    /** Month in focus, as "2026-12". */
    month: string;
    occurrences: Occurrence[];
    tasks: Task[];
    onnew: (day: string) => void;
    onopen: (occurrence: Occurrence) => void;
    onopentask: (task: Task) => void;
    onmove: (occurrence: Occurrence, day: string) => void;
    onday: (day: string) => void;
  }
  let { first, month, occurrences, tasks, onnew, onopen, onopentask, onmove, onday }: Props = $props();

  const ROW = 22;
  const days = $derived(range(first, 42));
  let height = $state(600);
  /** Items that fit in a day, under its number. */
  const fits = $derived(Math.max(1, Math.floor(((height - 24) / 6 - 30) / ROW)));
  let dragged = $state.raw<{ occurrence: Occurrence; from: string } | null>(null);
  let over = $state<string | null>(null);

  function itemsOf(day: string) {
    const events = occurrences.filter((o) => dayOf(o.start) <= day && (o.end > at(day) || dayOf(o.start) === day));
    events.sort((a, b) => Number(b.event.allDay) - Number(a.event.allDay));
    const due = tasks.filter((t) => t.due === day);
    const all = [...events.map((o) => ({ occurrence: o, task: null })), ...due.map((t) => ({ occurrence: null, task: t }))];
    // The last place is for "+2 más" when not all fit.
    const shown = all.length > fits ? all.slice(0, fits - 1) : all;
    return { shown, more: all.length - shown.length };
  }
</script>

<div class="month" bind:clientHeight={height}>
  {#each days.slice(0, 7) as day (day)}<div class="weekday">{formatWeekday(day)}</div>{/each}
  {#each days as day (day)}
    {const { shown, more } = $derived(itemsOf(day))}
    <div
      class={["day", { other: day.slice(0, 7) !== month, over: over === day }]}
      role="group"
      aria-label={formatLongDay(day)}
      ondragover={(e) => {
        if (!dragged) return;
        e.preventDefault();
        over = day;
      }}
      ondrop={(e) => {
        e.preventDefault();
        if (dragged && dragged.from !== day) onmove(dragged.occurrence, day);
      }}
    >
      <!-- Under the items, so that clicking anywhere else in the day creates an event. -->
      <button class="new" aria-label="Nuevo evento, {formatLongDay(day)}" onclick={() => onnew(day)}></button>
      <button class={["number", { today: day === today() }]} title="Ver el día" onclick={() => onday(day)}>{Number(day.slice(8))}</button>
      {#each shown as { occurrence: o, task } (o ? `e${o.event.id} ${o.start}` : `t${task?.id}`)}
        {#if o}
          <button
            class={["item", { solid: o.event.allDay }]}
            style:--color={colorOf(o.event)}
            title={o.event.title}
            draggable="true"
            ondragstart={(e) => {
              dragged = { occurrence: o, from: day };
              e.dataTransfer?.setData("text/plain", "");
            }}
            ondragend={() => (dragged = over = null)}
            onclick={() => onopen(o)}
          >
            {#if !o.event.allDay}<i></i>{#if dayOf(o.start) === day}<time>{timeOf(o.start)}</time>{/if}{/if}{o.event.title}
          </button>
        {:else if task}
          <button class="item task" title="Tarea: {task.title}" onclick={() => onopentask(task)}><b></b>{task.title}</button>
        {/if}
      {/each}
      {#if more}<button class="item more" onclick={() => onday(day)}>+{more} más</button>{/if}
    </div>
  {/each}
</div>

<style>
  .month {
    display: grid;
    flex: 1;
    grid-template: 24px repeat(6, minmax(0, 1fr)) / repeat(7, minmax(0, 1fr));
    min-height: 0;
  }
  .weekday {
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .day {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    padding: 3px;
    border: solid var(--border);
    border-width: 0 1px 1px 0;
    overflow: hidden;
  }
  .day.other {
    background: var(--bg-sidebar);
  }
  .day.over {
    background: color-mix(in srgb, var(--app-calendar) 10%, transparent);
  }
  button {
    border: 0;
    background: none;
  }
  .new {
    position: absolute;
    inset: 0;
  }
  .new:focus-visible {
    outline-offset: -2px;
  }
  .number {
    position: relative;
    flex: none;
    align-self: flex-start;
    min-width: 22px;
    height: 22px;
    padding: 0 4px;
    border-radius: 11px;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
  .number:hover {
    background: var(--bg-hover);
  }
  .other .number {
    color: var(--text-muted);
  }
  .number.today {
    background: var(--app-calendar);
    color: var(--bg);
    font-weight: 650;
  }
  .item {
    position: relative;
    display: block;
    flex: none;
    height: 20px;
    margin-top: 2px;
    padding: 0 5px;
    border-radius: 4px;
    font-size: var(--text-xs);
    line-height: 20px;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .item:hover {
    background: var(--bg-hover);
  }
  .item.solid {
    background: color-mix(in srgb, var(--color) 22%, var(--bg));
  }
  .item i {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 5px;
    border-radius: 50%;
    background: var(--color);
  }
  time {
    margin-right: 4px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .task b {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 5px;
    border: 1.5px solid var(--text-muted);
    border-radius: 3px;
    vertical-align: -1px;
  }
  .more {
    color: var(--text-muted);
  }
</style>
