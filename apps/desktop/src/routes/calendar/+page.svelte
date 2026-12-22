<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Plus from "@lucide/svelte/icons/plus";
  import Button from "$lib/design-system/Button.svelte";
  import Tabs from "$lib/design-system/Tabs.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import { addDays, addMinutes, addMonths, at, dayOf, daysBetween, formatLongDay, formatMonth, monthStart, timeOf, today, toMoment, weekStart } from "$lib/dates";
  import * as api from "$lib/features/calendar/api";
  import EventDialog from "$lib/features/calendar/EventDialog.svelte";
  import MonthView from "$lib/features/calendar/MonthView.svelte";
  import TaskDialog from "$lib/features/calendar/TaskDialog.svelte";
  import Tasks from "$lib/features/calendar/Tasks.svelte";
  import TimeGrid from "$lib/features/calendar/TimeGrid.svelte";
  import { isTyping } from "$lib/shell/shell.svelte";

  type View = "month" | "week" | "day";
  const views: { value: View; label: string }[] = [
    { value: "month", label: "Mes" },
    { value: "week", label: "Semana" },
    { value: "day", label: "Día" },
  ];

  let view = $state<View>("month");
  let day = $state(today());
  let occurrences = $state.raw<api.Occurrence[]>([]);
  let tasks = $state.raw<api.Task[]>([]);
  let editing = $state.raw<{ event: api.Event; start: string; end: string } | null>(null);
  let editingTask = $state.raw<api.Task | null>(null);

  const span = $derived(
    view === "month"
      ? { first: weekStart(monthStart(day)), count: 42 }
      : view === "week"
        ? { first: weekStart(day), count: 7 }
        : { first: day, count: 1 },
  );
  const pending = $derived(tasks.filter((t) => !t.done));
  const heading = $derived(view === "day" ? formatLongDay(day) : formatMonth(view === "week" ? addDays(span.first, 3) : day));

  let latest = 0;
  async function load() {
    const { first, count } = span;
    const request = ++latest;
    const [events, all] = await Promise.all([api.listEvents(at(first), at(addDays(first, count))), api.listTasks()]);
    if (request === latest) [occurrences, tasks] = [events, all];
  }
  const refresh = () => load().catch(toastError);
  $effect(() => {
    void span;
    untrack(refresh);
  });

  // Links from reminders and from the dashboard.
  $effect(() => {
    const { searchParams } = page.url;
    const to = searchParams.get("day");
    untrack(() => {
      if (to) day = to;
      if (searchParams.get("view") === "day") view = "day";
      if (searchParams.has("new")) create(nextHour(today()));
    });
  });

  /** Runs a command, reports failures, and refreshes either way. */
  async function run(command: Promise<unknown>): Promise<boolean> {
    let ok = true;
    try {
      await command;
    } catch (e) {
      ok = false;
      toastError(e);
    }
    await refresh();
    return ok;
  }

  function nextHour(on: string) {
    const now = toMoment(new Date());
    return at(on, timeOf(addMinutes(at(dayOf(now), `${now.slice(11, 13)}:00`), 60)));
  }
  function create(start: string, end = addMinutes(start, 60), allDay = false) {
    editing = {
      event: { id: 0, title: "", allDay, start, end, repeat: null, until: null, reminder: allDay ? null : 10, color: 0, location: "", notes: "" },
      start,
      end,
    };
  }
  async function move({ event, start }: api.Occurrence, newStart: string, newEnd: string) {
    const only = event.repeat ? dayOf(start) : null;
    if (await run(api.saveEvent({ ...event, start: newStart, end: newEnd }, only))) {
      if (only) toast("Se cambió solo este día de la serie.");
    }
  }
  function moveToDay(o: api.Occurrence, to: string) {
    const shift = (moment: string) => at(addDays(dayOf(moment), daysBetween(dayOf(o.start), to)), timeOf(moment));
    move(o, shift(o.start), shift(o.end));
  }
  function step(n: number) {
    day = view === "month" ? addMonths(day, n) : addDays(day, view === "week" ? 7 * n : n);
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    const actions: Record<string, () => void> = {
      n: () => create(nextHour(view === "month" ? today() : day)),
      h: () => (day = today()),
      m: () => (view = "month"),
      s: () => (view = "week"),
      d: () => (view = "day"),
      arrowleft: () => step(-1),
      arrowright: () => step(1),
    };
    // On the tabs, the arrows change the view.
    if (e.key.startsWith("Arrow") && (e.target as Element).closest?.("[role=tablist]")) return;
    const action = actions[e.key.toLowerCase()];
    if (!action) return;
    e.preventDefault();
    action();
  }
  function showDay(d: string) {
    day = d;
    view = "day";
  }
</script>

<!-- The day can change, and reminders can pass, while another program is in front. -->
<svelte:window onfocus={refresh} {onkeydown} />

<div class="editor">
  <header>
    <h1>{heading}</h1>
    <ToolButton label="Anterior" icon={ChevronLeft} onclick={() => step(-1)} />
    <ToolButton label="Siguiente" icon={ChevronRight} onclick={() => step(1)} />
    <Button onclick={() => (day = today())}>Hoy</Button>
    <span></span>
    <Tabs label="Vista" tabs={views} bind:value={view} panel="calendar" />
    <Button variant="primary" onclick={() => create(nextHour(view === "month" ? today() : day))}><Plus size={15} />Nuevo evento</Button>
  </header>
  <div class="content">
    <div class="view" id="calendar" role="tabpanel" aria-label={heading}>
      {#if view === "month"}
        <MonthView
          first={span.first}
          month={day.slice(0, 7)}
          {occurrences}
          tasks={pending}
          onnew={(d) => create(nextHour(d))}
          onopen={(o) => (editing = o)}
          onopentask={(t) => (editingTask = t)}
          onmove={moveToDay}
          onday={showDay}
        />
      {:else}
        <TimeGrid
          {...span}
          {occurrences}
          tasks={pending}
          onnew={create}
          onopen={(o) => (editing = o)}
          onopentask={(t) => (editingTask = t)}
          onmove={move}
          onday={showDay}
        />
      {/if}
    </div>
    <Tasks {tasks} onsave={(t) => run(api.saveTask(t))} onopen={(t) => (editingTask = t)} />
  </div>
</div>

{#if editing}
  <EventDialog
    {...editing}
    onsaved={() => {
      editing = null;
      refresh();
    }}
    onclose={() => (editing = null)}
  />
{/if}
{#if editingTask}
  {const task = $derived(editingTask)}
  <TaskDialog
    {task}
    onsave={(t) => {
      editingTask = null;
      run(api.saveTask(t));
    }}
    ondelete={() => {
      editingTask = null;
      run(api.deleteTask(task.id));
    }}
    onclose={() => (editingTask = null)}
  />
{/if}

<style>
  .editor {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: 56px;
    padding: 0 var(--space-4);
    border-bottom: 1px solid var(--border);
  }
  h1 {
    margin-right: var(--space-2);
    font-size: 1.125rem;
    white-space: nowrap;
  }
  h1::first-letter {
    text-transform: uppercase;
  }
  span {
    flex: 1;
  }
  .content {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .view {
    display: flex;
    flex: 1;
    min-width: 0;
  }
</style>
