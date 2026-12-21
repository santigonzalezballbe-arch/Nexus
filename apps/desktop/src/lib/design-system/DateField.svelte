<script lang="ts">
  import CalendarDays from "@lucide/svelte/icons/calendar-days";
  import { formatDay, formatLongDay } from "$lib/dates";
  import MonthPicker from "./MonthPicker.svelte";
  import Popover from "./Popover.svelte";

  interface Props {
    label: string;
    /** A day such as "2026-12-21", or null. */
    value: string | null;
    onchange: (day: string | null) => void;
    /** Text for no date. Leave out if a date is required. */
    none?: string;
  }
  let { label, value, onchange, none }: Props = $props();
</script>

<Popover label="{label}: {value ? formatLongDay(value) : (none ?? '')}" variant="secondary">
  {#snippet trigger()}<CalendarDays size={15} />{value ? formatDay(value) : none}{/snippet}
  {#snippet children(close)}
    <MonthPicker
      {value}
      {none}
      onpick={(day) => {
        close();
        onchange(day);
      }}
    />
  {/snippet}
</Popover>
