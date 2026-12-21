<script lang="ts" module>
  import { systemFonts } from "$lib/ipc";

  let asked: Promise<string[]> | undefined;
  /** Asked once, the first time that a list is opened. */
  const installed = () => (asked ??= systemFonts());
</script>

<script lang="ts">
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import { typefaces } from "$lib/typefaces";
  import Popover from "./Popover.svelte";

  interface Props {
    label: string;
    /** Value of `font-family`. Empty for the font of the document. */
    value: string;
    /** Name of the current font, and of the one that an empty value stands for. */
    name: string;
    base: string;
    /** More fonts for the first group. */
    more?: { label: string; css: string }[];
    onchange: (css: string) => void;
  }
  let { label, value, name, base, more = [], onchange }: Props = $props();
  let search = $state("");

  const groups = [...new Set(typefaces.map((t) => t.group))].map((title) => ({
    title,
    fonts: typefaces.filter((t) => t.group === title).map((t) => ({ label: t.name, css: t.css })),
  }));
  const bundled = new Set(typefaces.map((t) => t.name));
  const matching = <T extends { label: string }>(fonts: T[]) =>
    fonts.filter((f) => f.label.toLowerCase().includes(search.trim().toLowerCase()));
</script>

{#snippet option(font: { label: string; css: string }, close: () => void)}
  <button
    class="font"
    aria-pressed={font.css === value}
    style:font-family={font.css}
    onclick={() => {
      close();
      search = "";
      onchange(font.css);
    }}
  >
    {font.label}
  </button>
{/snippet}

<Popover {label} variant="secondary">
  {#snippet trigger()}<span class="name">{name}</span><ChevronDown size={12} />{/snippet}
  {#snippet children(close)}
    <div class="fonts">
      <input placeholder="Buscar un tipo de letra" aria-label="Buscar un tipo de letra" bind:value={search} {@attach (box) => box.focus()} />
      <div class="list">
        {#each matching([{ label: base, css: "" }, ...more]) as font (font.label)}{@render option(font, close)}{/each}
        {#each groups as { title, fonts } (title)}
          {const found = $derived(matching(fonts))}
          {#if found.length}
            <h3>{title}</h3>
            {#each found as font (font.label)}{@render option(font, close)}{/each}
          {/if}
        {/each}
        {#await installed() then names}
          {const found = $derived(matching(names.filter((n) => !bundled.has(n)).map((n) => ({ label: n, css: JSON.stringify(n) }))))}
          {#if found.length}
            <h3>De este ordenador</h3>
            {#each found as font (font.label)}{@render option(font, close)}{/each}
          {/if}
        {/await}
      </div>
    </div>
  {/snippet}
</Popover>

<style>
  .name {
    width: 104px;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
  }
  .fonts {
    width: 260px;
    padding: 4px;
  }
  input {
    width: 100%;
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
  }
  .list {
    max-height: min(420px, 60vh);
    margin-top: 6px;
    overflow-y: auto;
  }
  h3 {
    margin: 10px 8px 2px;
    font-size: var(--text-xs);
    font-weight: 520;
    color: var(--text-muted);
  }
  .font {
    display: block;
    width: 100%;
    height: 34px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: 17px;
    line-height: 34px;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    /* There can be hundreds, and only the ones in sight are drawn. */
    content-visibility: auto;
    contain-intrinsic-height: 34px;
  }
  .font:hover,
  .font:focus-visible {
    background: var(--bg-hover);
  }
  [aria-pressed="true"] {
    background: var(--bg-active);
  }
</style>
