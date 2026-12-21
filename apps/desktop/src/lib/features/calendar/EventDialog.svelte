<script lang="ts">
  import { untrack } from "svelte";
  import Button from "$lib/design-system/Button.svelte";
  import DateField from "$lib/design-system/DateField.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { addDays, addMinutes, at, dayOf, daysBetween, minutesBetween, parseTime, timeOf } from "$lib/dates";
  import { deleteEvent, eventColors, saveEvent, type Event, type Repeat } from "./api";

  interface Props {
    event: Event;
    /** Times of the occurrence that was opened. */
    start: string;
    end: string;
    onsaved: () => void;
    onclose: () => void;
  }
  let props: Props = $props();

  const { event, onsaved, onclose } = untrack(() => props);
  const original = { ...event, start: untrack(() => props.start), end: untrack(() => props.end) };
  /** Day of the occurrence, when it is one of a series. */
  const series = original.id !== 0 && original.repeat ? dayOf(original.start) : null;

  let title = $state(original.title);
  let allDay = $state(original.allDay);
  let day = $state(dayOf(original.start));
  let start = $state(original.allDay ? "09:00" : timeOf(original.start));
  let end = $state(original.allDay ? "10:00" : timeOf(original.end));
  // All-day events show their last day, but are saved with the day after it.
  let lastDay = $state(original.allDay ? addDays(dayOf(original.end), -1) : dayOf(original.end));
  let repeat = $state<Repeat | "">(original.repeat ?? "");
  let until = $state(original.until);
  let reminder = $state(original.reminder === null ? "" : String(original.reminder));
  let color = $state(original.color);
  let location = $state(original.location);
  let notes = $state(original.notes);
  let scope = $state<"day" | "series">("day");
  let error = $state<string | null>(null);
  let busy = $state(false);
  const only = $derived(series && scope === "day" ? series : null);

  const repeats: { value: Repeat; label: string }[] = [
    { value: "daily", label: "Cada día" },
    { value: "weekdays", label: "De lunes a viernes" },
    { value: "weekly", label: "Cada semana" },
    { value: "monthly", label: "Cada mes" },
    { value: "yearly", label: "Cada año" },
  ];
  const reminders = $derived([
    ...(allDay
      ? [
          { value: "-540", label: "Ese día a las 9:00" },
          { value: "900", label: "El día antes a las 9:00" },
          { value: "9540", label: "Una semana antes" },
        ]
      : [
          { value: "0", label: "Al empezar" },
          { value: "5", label: "5 minutos antes" },
          { value: "10", label: "10 minutos antes" },
          { value: "30", label: "30 minutos antes" },
          { value: "60", label: "1 hora antes" },
          { value: "1440", label: "1 día antes" },
        ]),
  ]);
  // The options depend on the kind of event.
  $effect(() => {
    if (reminder && !reminders.some((r) => r.value === reminder)) reminder = allDay ? "-540" : "10";
  });

  function setDay(value: string | null) {
    if (!value) return;
    lastDay = addDays(value, daysBetween(day, lastDay));
    day = value;
  }
  /** Last start that could be read, to know the length after a typing mistake. */
  let readable = untrack(() => start);
  /** Tidies the time, and keeps the length of the event when its start changes. */
  function setStart(text: string) {
    const time = parseTime(text);
    const to = parseTime(end);
    if (time && to) {
      const next = addMinutes(at(day, time), Math.max(0, minutesBetween(at(day, readable), at(lastDay, to))));
      end = timeOf(next);
      lastDay = dayOf(next);
    }
    if (time) readable = time;
    start = time ?? text;
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const [from, to] = [parseTime(start), parseTime(end)];
    if (!allDay && (!from || !to)) return void (error = "Escribe las horas como 9:30.");
    const next: Event = {
      ...original,
      title: title.trim() || "Sin título",
      allDay,
      start: allDay ? at(day) : at(day, from!),
      end: allDay ? at(addDays(lastDay, 1)) : at(lastDay, to!),
      repeat: repeat || null,
      until: repeat ? until : null,
      reminder: reminder === "" ? null : Number(reminder),
      color,
      location: location.trim(),
      notes: notes.trim(),
    };
    if (next.end < next.start) return void (error = "El final tiene que ser posterior al inicio.");
    if (next.repeat && next.until && next.until < day) return void (error = "La repetición termina antes de empezar.");
    if (series && !only) {
      // The whole series moves as much as this occurrence did.
      const shift = daysBetween(series, day);
      const length = daysBetween(dayOf(next.start), dayOf(next.end));
      const first = addDays(dayOf(event.start), shift);
      next.start = at(first, timeOf(next.start));
      next.end = at(addDays(first, length), timeOf(next.end));
    }
    await finish(saveEvent(next, only));
  }

  async function finish(command: Promise<unknown>) {
    busy = true;
    try {
      await command;
      onsaved();
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={original.id ? "Editar evento" : "Nuevo evento"} {onclose}>
  <form onsubmit={submit} oninput={() => (error = null)}>
    <!-- svelte-ignore a11y_autofocus -->
    <TextField label="Título" bind:value={title} autofocus />
    <label class="check"><input type="checkbox" bind:checked={allDay} />Todo el día</label>
    <div class="when">
      <span>Empieza</span>
      <DateField label="Empieza" value={day} onchange={setDay} />
      {#if !allDay}<input aria-label="Hora de inicio" value={start} onchange={(e) => setStart(e.currentTarget.value)} />{/if}
      <span>Termina</span>
      <DateField label="Termina" value={lastDay} onchange={(d) => d && (lastDay = d)} />
      {#if !allDay}
        <input aria-label="Hora de fin" value={end} onchange={(e) => (end = parseTime(e.currentTarget.value) ?? e.currentTarget.value)} />
      {/if}
    </div>
    {#if series}
      <div class="scope" role="radiogroup" aria-label="Aplicar a">
        <label><input type="radio" name="scope" value="day" bind:group={scope} />Solo este día</label>
        <label><input type="radio" name="scope" value="series" bind:group={scope} />Toda la serie</label>
      </div>
    {/if}
    {#if !only}
      <div class="row">
        <label>
          Repetir
          <select bind:value={repeat}>
            <option value="">No se repite</option>
            {#each repeats as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
          </select>
        </label>
        {#if repeat}
          <div class="field">
            Hasta
            <DateField label="Hasta" value={until} none="Sin fin" onchange={(d) => (until = d)} />
          </div>
        {/if}
      </div>
    {/if}
    <label>
      Recordatorio
      <select bind:value={reminder}>
        <option value="">Ninguno</option>
        {#each reminders as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
      </select>
      {#if reminder}<small>Avisa mientras Nexus Office esté abierto, o al volver a abrirlo si el evento no ha terminado.</small>{/if}
    </label>
    <TextField label="Lugar" bind:value={location} />
    <label>Notas<textarea rows="2" bind:value={notes}></textarea></label>
    <div class="colors" role="radiogroup" aria-label="Color">
      {#each eventColors as name, i (name)}
        <input type="radio" name="color" title={name} aria-label={name} value={i} bind:group={color} style:--color="var(--series-{i + 1})" />
      {/each}
    </div>
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="buttons">
      {#if original.id}
        <Button variant="ghost" disabled={busy} onclick={() => finish(deleteEvent(original.id, only))}>
          {only ? "Eliminar este día" : series ? "Eliminar la serie" : "Eliminar"}
        </Button>
      {/if}
      <span></span>
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={busy}>Guardar</Button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: var(--space-3);
  }
  label,
  .field {
    display: grid;
    justify-items: start;
    gap: 6px;
    font-size: var(--text-sm);
    font-weight: 520;
  }
  .check,
  .scope label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .when {
    display: grid;
    grid-template-columns: 64px auto 1fr;
    align-items: center;
    gap: 6px;
    font-size: var(--text-sm);
  }
  .when > span {
    grid-column: 1;
    color: var(--text-muted);
  }
  .when input {
    width: 72px;
  }
  .row,
  .scope {
    display: flex;
    gap: var(--space-4);
  }
  .scope {
    padding: 8px 10px;
    border-radius: var(--radius-md);
    background: var(--bg-hover);
  }
  select,
  textarea,
  .when input {
    height: 32px;
    padding: 0 8px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    color: inherit;
    font: inherit;
    font-weight: 400;
    user-select: text;
    -webkit-user-select: text;
  }
  textarea {
    width: 100%;
    height: auto;
    padding: 6px 8px;
    resize: vertical;
  }
  small {
    font-weight: 400;
    color: var(--text-muted);
  }
  .colors {
    display: flex;
    gap: 8px;
  }
  .colors input {
    width: 22px;
    height: 22px;
    margin: 0;
    border-radius: 50%;
    background: var(--color);
    appearance: none;
    -webkit-appearance: none;
  }
  .colors input:checked {
    box-shadow: 0 0 0 2px var(--bg-raised), 0 0 0 4px var(--color);
  }
  p {
    color: var(--danger);
    font-size: var(--text-sm);
  }
  .buttons {
    display: flex;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .buttons span {
    flex: 1;
  }
</style>
