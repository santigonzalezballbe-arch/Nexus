<script lang="ts">
  import Monitor from "@lucide/svelte/icons/monitor";
  import Moon from "@lucide/svelte/icons/moon";
  import Sun from "@lucide/svelte/icons/sun";
  import AiSettings from "$lib/ai/AiSettings.svelte";
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import * as ipc from "$lib/ipc";
  import { changeTheme, syncTheme, theme } from "$lib/theme.svelte";

  const themes = [
    { value: "system", label: "Sistema", icon: Monitor },
    { value: "light", label: "Claro", icon: Sun },
    { value: "dark", label: "Oscuro", icon: Moon },
  ] as const;

  let restoring = $state(false);

  async function backup() {
    try {
      if (await ipc.backupDatabase()) toast("Copia guardada");
    } catch (e) {
      toastError(e);
    }
  }

  async function restore() {
    restoring = false;
    try {
      if (!(await ipc.restoreDatabase())) return;
      await syncTheme();
      toast("Datos restaurados");
    } catch (e) {
      toastError(e);
    }
  }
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

  <AiSettings />

  <div class="row">
    <div>
      <h2>Copia de seguridad</h2>
      <p>Incluye los datos de la app: calendario, recientes y ajustes. Tus documentos son archivos aparte.</p>
    </div>
    <div class="buttons">
      <Button onclick={() => (restoring = true)}>Restaurar</Button>
      <Button onclick={backup}>Guardar copia</Button>
    </div>
  </div>
</div>

{#if restoring}
  <Dialog title="Restaurar una copia" onclose={() => (restoring = false)}>
    <p>Los datos actuales de la app se sustituyen por los de la copia que elijas. Tus documentos no cambian.</p>
    <div class="buttons end">
      <Button onclick={() => (restoring = false)}>Cancelar</Button>
      <Button variant="primary" onclick={restore}>Elegir copia</Button>
    </div>
  </Dialog>
{/if}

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
  .buttons {
    display: flex;
    gap: var(--space-2);
  }
  .end {
    justify-content: flex-end;
    margin-top: var(--space-6);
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
