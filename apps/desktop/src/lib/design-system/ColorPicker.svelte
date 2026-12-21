<script lang="ts" module>
  /** Document colors. They are saved in files, so they do not depend on the theme. */
  export const palette = [
    { value: "#1b1c1f", label: "Negro" },
    { value: "#6b7280", label: "Gris" },
    { value: "#c0392b", label: "Rojo" },
    { value: "#c2571a", label: "Naranja" },
    { value: "#a87900", label: "Mostaza" },
    { value: "#1f8a54", label: "Verde" },
    { value: "#0f7f8c", label: "Turquesa" },
    { value: "#2a5fd0", label: "Azul" },
    { value: "#6d4bc3", label: "Violeta" },
    { value: "#b82f6b", label: "Rosa" },
  ];
  export const softPalette = [
    { value: "#ffffff", label: "Blanco" },
    { value: "#e8e9ec", label: "Gris claro" },
    { value: "#fbd9d5", label: "Rojo claro" },
    { value: "#fde0cb", label: "Naranja claro" },
    { value: "#fdf0b5", label: "Amarillo" },
    { value: "#d2f0dc", label: "Verde claro" },
    { value: "#cdeef1", label: "Turquesa claro" },
    { value: "#d9e5fd", label: "Azul claro" },
    { value: "#e5dcfa", label: "Violeta claro" },
    { value: "#fbd9e6", label: "Rosa claro" },
  ];
</script>

<script lang="ts">
  import type { Component } from "svelte";
  import Ban from "@lucide/svelte/icons/ban";
  import Popover from "./Popover.svelte";

  interface Props {
    label: string;
    icon: Component<{ size?: number }>;
    colors: typeof palette;
    value: string | null;
    onchange: (color: string | null) => void;
    /** Label of the "no color" choice. Leave out if a color is required. */
    none?: string;
    disabled?: boolean;
  }
  let { label, icon: Icon, colors, value, onchange, none, disabled }: Props = $props();
</script>

<Popover {label} {disabled} icon>
  {#snippet trigger()}
    <span class="trigger"><Icon size={16} /><i style:background={value ?? "transparent"}></i></span>
  {/snippet}
  {#snippet children(close)}
    {const pick = (color: string | null) => {
      close();
      onchange(color);
    }}
    <div>
      {#if none}
        <button title={none} aria-label={none} onclick={() => pick(null)}><Ban size={16} /></button>
      {/if}
      {#each colors as color (color.value)}
        <button
          title={color.label}
          aria-label={color.label}
          aria-pressed={color.value === value}
          style:background={color.value}
          onclick={() => pick(color.value)}
        ></button>
      {/each}
    </div>
  {/snippet}
</Popover>

<style>
  .trigger {
    display: grid;
    justify-items: center;
    gap: 2px;
  }
  i {
    width: 16px;
    height: 3px;
    border-radius: 2px;
  }
  div {
    display: grid;
    grid-template-columns: repeat(6, 24px);
    gap: 6px;
    padding: 6px;
  }
  button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: none;
  }
  [aria-pressed="true"] {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
</style>
