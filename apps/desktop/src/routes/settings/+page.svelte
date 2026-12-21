<script lang="ts">
  import { onMount } from "svelte";
  import Monitor from "@lucide/svelte/icons/monitor";
  import Moon from "@lucide/svelte/icons/moon";
  import Sun from "@lucide/svelte/icons/sun";
  import Button from "$lib/design-system/Button.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import * as ipc from "$lib/ipc";
  import { changeTheme, theme } from "$lib/theme.svelte";

  const themes = [
    { value: "system", label: "Sistema", icon: Monitor },
    { value: "light", label: "Claro", icon: Sun },
    { value: "dark", label: "Oscuro", icon: Moon },
  ] as const;

  let libraryDir = $state("");
  onMount(() => {
    ipc.getLibraryDir().then((dir) => (libraryDir = dir), toastError);
  });
</script>

<div>
  <h1>Ajustes</h1>

  <div class="row">
    <div>
      <h2 id="theme-title">Tema</h2>
      <p>Sistema sigue el modo claro u oscuro de tu equipo.</p>
    </div>
    <div class="themes" role="radiogroup" aria-labelledby="theme-title">
      {#each themes as { value, label, icon: Icon } (value)}
        <label>
          <input
            type="radio"
            name="theme"
            {value}
            checked={theme.current === value}
            onchange={() => changeTheme(value).catch(toastError)}
          />
          <Icon size={15} />{label}
        </label>
      {/each}
    </div>
  </div>

  <div class="row">
    <div>
      <h2>Carpeta de trabajo</h2>
      <p class="path">{libraryDir}</p>
    </div>
    <Button onclick={() => ipc.openLibraryDir().catch(toastError)}>Abrir carpeta</Button>
  </div>
</div>

<style>
  h1 {
    margin-bottom: var(--space-6);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-4) 0;
    border-top: 1px solid var(--border);
  }
  p {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .path {
    overflow-wrap: anywhere;
    user-select: text;
    -webkit-user-select: text;
  }
  .themes {
    display: flex;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }
  label {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
  }
  label:hover,
  label:has(:checked) {
    color: var(--text);
  }
  label:has(:checked) {
    background: var(--bg-active);
  }
  label:has(:focus-visible) {
    outline: 2px solid var(--focus);
  }
  input {
    position: absolute;
    opacity: 0;
  }
</style>
