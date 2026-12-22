<script lang="ts">
  import { untrack } from "svelte";
  import { addDays, addMinutes, at, dayOf, formatLongDay, formatWeekday, minuteOfDay, minutesBetween, range, timeOf, today, toMoment } from "$lib/dates";
  import { colorOf, type Occurrence, type Task } from "./api";

  interface Props {
    first: string;
    count: number;
    occurrences: Occurrence[];
    tasks: Task[];
    onnew: (start: string, end: string, allDay: boolean) => void;
    onopen: (occurrence: Occurrence) => void;
    onopentask: (task: Task) => void;
    onmove: (occurrence: Occurrence, start: string, end: string) => void;
    onday: (day: string) => void;
  }
  let { first, count, occurrences, tasks, onnew, onopen, onopentask, onmove, onday }: Props = $props();

  const HOUR = 48;
  const SNAP = 15;
  const days = $derived(range(first, count));
  const banner = $derived(occurrences.filter((o) => o.event.allDay));
  const timed = $derived(occurrences.filter((o) => !o.event.allDay));

  let now = $state(toMoment(new Date()));
  $effect(() => {
    const timer = setInterval(() => (now = toMoment(new Date())), 30_000);
    return () => clearInterval(timer);
  });

  interface Block {
    occurrence: Occurrence;
    top: number;
    height: number;
    /** Column among the events at the same time, and how many columns there are. */
    lane: number;
    lanes: number;
  }
  /** Events of a day, side by side when they overlap. */
  function layout(day: string): Block[] {
    const blocks: Block[] = [];
    let cluster: Block[] = [];
    let ends: number[] = [];
    const close = () => {
      for (const b of cluster) b.lanes = ends.length;
      cluster = [];
      ends = [];
    };
    for (const occurrence of timed) {
      const from = Math.max(0, minutesBetween(at(day), occurrence.start));
      const to = Math.min(1440, minutesBetween(at(day), occurrence.end));
      if (dayOf(occurrence.start) > day || (to <= 0 && dayOf(occurrence.start) !== day)) continue;
      const height = Math.max(20, to - from);
      if (cluster.length && ends.every((end) => end <= from)) close();
      let lane = ends.findIndex((end) => end <= from);
      if (lane < 0) lane = ends.length;
      ends[lane] = from + height;
      const block = { occurrence, top: from, height, lane, lanes: 1 };
      cluster.push(block);
      blocks.push(block);
    }
    close();
    return blocks;
  }

  let scroller: HTMLDivElement;
  let columns: HTMLDivElement;
  $effect(() => {
    untrack(() => (scroller.scrollTop = 7.5 * HOUR));
  });

  /** What is being created, moved or resized. */
  let draft = $state.raw<{ start: string; end: string; occurrence: Occurrence | null } | null>(null);

  /** Moment under the mouse. */
  function moment(e: PointerEvent): string {
    const rect = columns.getBoundingClientRect();
    const column = Math.max(0, Math.min(count - 1, Math.floor(((e.clientX - rect.left) / rect.width) * count)));
    const minute = Math.max(0, Math.min(1440, ((e.clientY - rect.top) / HOUR) * 60));
    return addMinutes(at(days[column]), Math.floor(minute / SNAP) * SNAP);
  }

  function track(e: PointerEvent, move: (now: string) => void, done: (moved: boolean) => void) {
    const from = { x: e.clientX, y: e.clientY };
    let moved = false;
    columns.setPointerCapture(e.pointerId);
    columns.onpointermove = (event) => {
      if (!moved && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 4) return;
      moved = true;
      move(moment(event));
    };
    const finish = (complete: boolean) => {
      columns.onpointermove = columns.onpointerup = columns.onpointercancel = null;
      if (complete) done(moved);
      draft = null;
    };
    columns.onpointerup = () => finish(true);
    columns.onpointercancel = () => finish(false);
  }

  function create(e: PointerEvent) {
    if (e.button !== 0) return;
    const start = moment(e);
    track(
      e,
      (to) => {
        // Stays in the day where it began.
        const last = addMinutes(to.slice(0, 10) === dayOf(start) ? to : at(dayOf(start), timeOf(to)), SNAP);
        draft = last > start ? { start, end: last, occurrence: null } : { start: addMinutes(last, -SNAP), end: addMinutes(start, SNAP), occurrence: null };
      },
      (moved) => {
        const half = at(dayOf(start), `${start.slice(11, 13)}:${Number(start.slice(14, 16)) < 30 ? "00" : "30"}`);
        if (moved && draft) onnew(draft.start, draft.end, false);
        else onnew(half, addMinutes(half, 60), false);
      },
    );
  }

  function grab(e: PointerEvent, occurrence: Occurrence, resize: boolean) {
    e.stopPropagation();
    if (e.button !== 0) return;
    const length = minutesBetween(occurrence.start, occurrence.end);
    const offset = minutesBetween(occurrence.start, moment(e));
    track(
      e,
      (to) => {
        if (resize) {
          const end = addMinutes(to, SNAP);
          draft = { occurrence, start: occurrence.start, end: end > occurrence.start ? end : addMinutes(occurrence.start, SNAP) };
        } else {
          const start = addMinutes(to, -offset);
          draft = { occurrence, start, end: addMinutes(start, length) };
        }
      },
      (moved) => {
        if (!moved) onopen(occurrence);
        else if (draft && (draft.start !== occurrence.start || draft.end !== occurrence.end)) onmove(occurrence, draft.start, draft.end);
      },
    );
  }

  const isDraft = (o: Occurrence) => draft?.occurrence === o;
</script>

{#snippet label(o: Occurrence, start: string, end: string)}
  <strong>{o.event.title}</strong>
  <span>{timeOf(start)}–{timeOf(end)}{o.event.location && ` · ${o.event.location}`}</span>
{/snippet}

<div class="wrap" style:--days={count}>
  <div class="scroller" bind:this={scroller}>
    <div class="head">
      <div class="corner"></div>
      {#each days as day (day)}
        <div class="column">
          <button class={["name", { today: day === today() }]} title="Ver el día" onclick={() => onday(day)}>
            {formatWeekday(day)} <b>{Number(day.slice(8))}</b>
          </button>
          <button class="add" aria-label="Nuevo evento de todo el día, {formatLongDay(day)}" onclick={() => onnew(at(day), at(addDays(day, 1)), true)}></button>
          {#each banner.filter((o) => dayOf(o.start) <= day && o.end > at(day)) as o (`${o.event.id} ${o.start}`)}
            <button class="chip" style:--color={colorOf(o.event)} title={o.event.title} onclick={() => onopen(o)}>{o.event.title}</button>
          {/each}
          {#each tasks.filter((t) => t.due === day) as task (task.id)}
            <button class="chip task" title="Tarea: {task.title}" onclick={() => onopentask(task)}><i></i>{task.title}</button>
          {/each}
        </div>
      {/each}
    </div>
    <div class="body">
      <div class="hours">
        {#each { length: 23 }, i}<span style:top="{(i + 1) * HOUR}px">{String(i + 1).padStart(2, "0")}:00</span>{/each}
      </div>
      <div class="columns" role="presentation" bind:this={columns} onpointerdown={create}>
        {#each days as day, i (day)}
          <div class="column" role="group" aria-label={formatLongDay(day)}>
            {#each layout(day) as { occurrence: o, top, height, lane, lanes } (`${o.event.id} ${o.start}`)}
              <button
                class={["event", { faded: isDraft(o), short: height < 40 }]}
                style:--color={colorOf(o.event)}
                style:top="{(top * HOUR) / 60}px"
                style:height="{(height * HOUR) / 60 - 2}px"
                style:left="{(lane / lanes) * 100}%"
                style:width="calc({100 / lanes}% - 3px)"
                onpointerdown={(e) => grab(e, o, false)}
                onkeydown={(e) => (e.key === "Enter" || e.key === " ") && onopen(o)}
              >
                {@render label(o, o.start, o.end)}
                <i class="resize" role="presentation" onpointerdown={(e) => grab(e, o, true)}></i>
              </button>
            {/each}
            {#if draft && dayOf(draft.start) === day}
              <div
                class="event draft"
                style:--color={draft.occurrence ? colorOf(draft.occurrence.event) : "var(--app-calendar)"}
                style:top="{(minuteOfDay(draft.start) * HOUR) / 60}px"
                style:height="{(minutesBetween(draft.start, draft.end) * HOUR) / 60 - 2}px"
              >
                {#if draft.occurrence}{@render label(draft.occurrence, draft.start, draft.end)}
                {:else}<span>{timeOf(draft.start)}–{timeOf(draft.end)}</span>{/if}
              </div>
            {/if}
            {#if dayOf(now) === day}<div class="now" style:top="{(minuteOfDay(now) * HOUR) / 60}px"></div>{/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
</div>

<style>
  .wrap {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .scroller {
    flex: 1;
    overflow-y: auto;
  }
  button {
    border: 0;
    background: none;
  }
  .head {
    position: sticky;
    z-index: 3;
    top: 0;
    display: grid;
    grid-template-columns: 52px repeat(var(--days), minmax(0, 1fr));
    border-bottom: 1px solid var(--border);
    background: var(--bg);
  }
  .head .column {
    position: relative;
    display: grid;
    align-content: start;
    gap: 2px;
    min-height: 46px;
    padding: 0 3px 8px 0;
  }
  .name {
    position: relative;
    z-index: 1;
    justify-self: start;
    height: 30px;
    padding: 0 8px;
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .name:hover {
    background: var(--bg-hover);
  }
  .name b {
    color: var(--text);
    font-weight: 600;
  }
  .name.today b {
    color: var(--app-calendar);
  }
  .add {
    position: absolute;
    inset: 30px 0 0;
  }
  .add:hover {
    background: var(--bg-hover);
  }
  .chip {
    position: relative;
    height: 20px;
    padding: 0 6px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--color, transparent) 22%, var(--bg));
    font-size: var(--text-xs);
    line-height: 20px;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip.task i {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 5px;
    border: 1.5px solid var(--text-muted);
    border-radius: 3px;
    vertical-align: -1px;
  }
  .body {
    display: grid;
    grid-template-columns: 52px 1fr;
    height: 1152px;
  }
  .hours {
    position: relative;
  }
  .hours span {
    position: absolute;
    right: 8px;
    font-size: var(--text-xs);
    line-height: 1;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    transform: translateY(-50%);
  }
  .columns {
    display: grid;
    grid-template-columns: repeat(var(--days), minmax(0, 1fr));
    background: linear-gradient(transparent 47px, var(--border) 47px) 0 0 / 100% 48px;
    touch-action: none;
  }
  .columns .column {
    position: relative;
    border-left: 1px solid var(--border);
  }
  .event {
    position: absolute;
    display: flex;
    flex-direction: column;
    padding: 3px 6px 3px 8px;
    border-left: 3px solid var(--color);
    border-radius: 4px;
    background: color-mix(in srgb, var(--color) 18%, var(--bg));
    font-size: var(--text-xs);
    line-height: 1.35;
    text-align: left;
    overflow: hidden;
  }
  .event strong {
    font-weight: 600;
  }
  .event span {
    color: var(--text-muted);
  }
  .event.short {
    flex-direction: row;
    gap: 6px;
    padding-block: 1px;
    white-space: nowrap;
  }
  .faded {
    opacity: 0.4;
  }
  .draft {
    z-index: 2;
    left: 0;
    width: calc(100% - 3px);
    box-shadow: var(--shadow-overlay);
    pointer-events: none;
  }
  .resize {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 6px;
    cursor: ns-resize;
  }
  .now {
    position: absolute;
    z-index: 1;
    right: 0;
    left: -4px;
    height: 2px;
    border-radius: 1px;
    background: var(--app-calendar);
    pointer-events: none;
  }
</style>
