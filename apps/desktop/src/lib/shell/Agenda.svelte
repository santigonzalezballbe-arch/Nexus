<script lang="ts">
  import SquareCheck from "@lucide/svelte/icons/square-check";
  import { timeOf, today } from "$lib/dates";
  import { colorOf, type Occurrence, type Task } from "$lib/features/calendar/api";

  /** Events of today and tasks due by today. */
  let { events, tasks }: { events: Occurrence[]; tasks: Task[] } = $props();
  const href = `/calendar?view=day&day=${today()}`;
</script>

<section aria-labelledby="today">
  <h2 id="today">Hoy</h2>
  <ul>
    {#each events as { event, start } (`${event.id} ${start}`)}
      <li>
        <a {href} draggable="false">
          <i style:background={colorOf(event)}></i>
          <time>{event.allDay ? "Todo el día" : timeOf(start)}</time>{event.title}
        </a>
      </li>
    {/each}
    {#each tasks as task (task.id)}
      <li>
        <a {href} draggable="false"><SquareCheck size={14} /><time>{task.due === today() ? "Tarea" : "Atrasada"}</time>{task.title}</a>
      </li>
    {/each}
  </ul>
</section>

<style>
  h2 {
    margin-bottom: var(--space-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  a {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: 34px;
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    color: inherit;
    font-size: var(--text-sm);
    text-decoration: none;
    cursor: default;
  }
  a:hover {
    background: var(--bg-hover);
  }
  i {
    width: 8px;
    height: 8px;
    margin: 0 3px;
    border-radius: 50%;
  }
  time {
    width: 76px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
