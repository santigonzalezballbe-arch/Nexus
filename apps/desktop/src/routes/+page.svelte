<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { onMount } from "svelte";

  type Theme = "light" | "dark";

  let theme = $state<Theme | null>(null);
  let error = $state<string | null>(null);

  onMount(async () => {
    try {
      const saved = await invoke<string | null>("get_setting", { key: "theme" });
      theme = saved === "dark" ? "dark" : "light";
    } catch (e) {
      error = String(e);
    }
  });

  $effect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  });

  async function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    try {
      await invoke("set_setting", { key: "theme", value: next });
      theme = next;
    } catch (e) {
      error = String(e);
    }
  }
</script>

<main class="container">
  <h1>Nexus Office</h1>
  {#if error}
    <p role="alert">Database error: {error}</p>
  {/if}
  {#if theme}
    <button onclick={toggleTheme}>
      Switch to {theme === "dark" ? "light" : "dark"} theme
    </button>
  {/if}
</main>

<style>
  :global(:root) {
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 16px;
    line-height: 1.5;
  }
  :global(:root[data-theme="light"]) { color-scheme: light; color: #0f0f0f; background: #f6f6f6; }
  :global(:root[data-theme="dark"])  { color-scheme: dark;  color: #f6f6f6; background: #1f1f1f; }
  :global(body) { margin: 0; }
  .container { padding: 10vh 2rem 0; display: flex; flex-direction: column; align-items: center; gap: 1rem; }
  button {
    font: inherit; padding: 0.6em 1.2em; border-radius: 8px; cursor: pointer;
    border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
    background: color-mix(in srgb, currentColor 6%, transparent); color: inherit;
  }
</style>
