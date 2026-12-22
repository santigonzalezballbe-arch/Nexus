<script lang="ts">
  import Plus from "@lucide/svelte/icons/plus";
  import DateField from "$lib/design-system/DateField.svelte";
  import { addDays, formatShortDay, today } from "$lib/dates";
  import type { Task } from "./api";

  interface Props {
    tasks: Task[];
    onsave: (task: Task) => Promise<boolean>;
    onopen: (task: Task) => void;
  }
  let { tasks, onsave, onopen }: Props = $props();

  let title = $state("");
  let due = $state<string | null>(null);

  const groups = $derived.by(() => {
    const now = today();
    const pending = tasks.filter((t) => !t.done);
    return [
      { label: "Atrasadas", tasks: pending.filter((t) => t.due && t.due < now) },
      { label: "Hoy", tasks: pending.filter((t) => t.due === now) },
      { label: "Próximas", tasks: pending.filter((t) => t.due && t.due > now) },
      { label: "Sin fecha", tasks: pending.filter((t) => !t.due) },
      { label: "Hechas", tasks: tasks.filter((t) => t.done) },
    ].filter((g) => g.tasks.length);
  });
  const when = (day: string) =>
    day === today() ? "hoy" : day === addDays(today(), 1) ? "mañana" : formatShortDay(day);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (await onsave({ id: 0, title: title.trim(), due, done: false, notes: "" })) {
      title = "";
      due = null;
    }
  }
</script>

<aside aria-label="Tareas">
  <h2>Tareas</h2>
  <form onsubmit={submit}>
    <input placeholder="Añadir una tarea" aria-label="Nueva tarea" bind:value={title} />
    <button aria-label="Añadir tarea" title="Añadir tarea" disabled={!title.trim()}><Plus size={16} /></button>
    {#if title.trim()}<div class="due"><DateField label="Fecha" value={due} none="Sin fecha" onchange={(d) => (due = d)} /></div>{/if}
  </form>
  {#each groups as group (group.label)}
    <section aria-label={group.label}>
      <h3 class={{ late: group.label === "Atrasadas" }}>{group.label}</h3>
      {#each group.tasks as task (task.id)}
        <div class={["task", { done: task.done }]}>
          <input
            type="checkbox"
            aria-label="Hecha: {task.title}"
            checked={task.done}
            onchange={(e) => onsave({ ...task, done: e.currentTarget.checked })}
          />
          <button onclick={() => onopen(task)}>
            {task.title}{#if task.due && group.label !== "Hoy"}<small>{when(task.due)}</small>{/if}
          </button>
        </div>
      {/each}
    </section>
  {:else}
    <p>No tienes tareas. Escribe la primera arriba.</p>
  {/each}
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 248px;
    padding: var(--space-4) var(--space-3);
    border-left: 1px solid var(--border);
    overflow-y: auto;
  }
  form {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  form input {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    font-size: var(--text-sm);
    user-select: text;
    -webkit-user-select: text;
  }
  form > button {
    display: grid;
    place-items: center;
    width: 32px;
    border: 0;
    border-radius: var(--radius-md);
    background: var(--primary);
    color: var(--on-primary);
  }
  form > button:disabled {
    opacity: 0.4;
  }
  .due {
    width: 100%;
  }
  h3 {
    margin: 0 0 2px;
    font-size: var(--text-xs);
    font-weight: 560;
    color: var(--text-muted);
  }
  h3.late {
    color: var(--danger);
  }
  .task {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 0 4px;
    border-radius: var(--radius-md);
  }
  .task:hover {
    background: var(--bg-hover);
  }
  .task input {
    flex: none;
    width: 15px;
    height: 15px;
    margin: 8px 0;
  }
  .task button {
    flex: 1;
    min-width: 0;
    padding: 6px 0;
    border: 0;
    background: none;
    font-size: var(--text-sm);
    text-align: left;
    overflow-wrap: anywhere;
  }
  small {
    display: block;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .done button {
    color: var(--text-muted);
    text-decoration: line-through;
  }
  p {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  @media (max-width: 900px) {
    aside {
      display: none;
    }
  }
</style>
