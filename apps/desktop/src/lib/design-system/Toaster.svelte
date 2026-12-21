<script lang="ts">
  import Bell from "@lucide/svelte/icons/bell";
  import CircleAlert from "@lucide/svelte/icons/circle-alert";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import X from "@lucide/svelte/icons/x";
  import Button from "./Button.svelte";
  import { dismiss, toasts } from "./toast.svelte";
</script>

<div class="stack" aria-live="polite">
  {#each toasts as t (t.id)}
    <div class="toast" role={t.tone !== "success" ? "alert" : undefined}>
      <span class={t.tone}>
        {#if t.tone === "error"}<CircleAlert size={16} />{:else if t.tone === "reminder"}<Bell size={16} />{:else}<CircleCheck size={16} />{/if}
      </span>
      <p>{t.message}</p>
      {#if t.action}
        {const action = $derived(t.action)}
        <Button
          onclick={() => {
            dismiss(t.id);
            action.run();
          }}>{action.label}</Button
        >
      {/if}
      <Button variant="ghost" icon aria-label="Cerrar aviso" onclick={() => dismiss(t.id)}>
        <X size={15} />
      </Button>
    </div>
  {/each}
</div>

<style>
  .stack {
    position: fixed;
    right: var(--space-4);
    bottom: var(--space-4);
    display: grid;
    gap: var(--space-2);
    width: min(400px, calc(100vw - 32px));
  }
  .toast {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    box-shadow: var(--shadow-overlay);
  }
  span {
    display: flex;
  }
  .success {
    color: var(--app-sheets);
  }
  .reminder {
    color: var(--app-calendar);
  }
  .error {
    color: var(--danger);
  }
  p {
    flex: 1;
    min-width: 0;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
</style>
