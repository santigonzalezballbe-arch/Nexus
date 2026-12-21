<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";

  interface Props extends HTMLInputAttributes {
    label: string;
    value: string;
    error?: string | null;
    hint?: string;
  }
  let { label, value = $bindable(), error = null, hint, ...rest }: Props = $props();
  const id = $props.id();
</script>

<div class="field">
  <label for={id}>{label}</label>
  <input
    {id}
    bind:value
    type="text"
    autocomplete="off"
    spellcheck="false"
    aria-invalid={!!error}
    aria-describedby={error || hint ? `${id}-note` : undefined}
    {...rest}
  />
  {#if error}
    <p id="{id}-note" class="error" role="alert">{error}</p>
  {:else if hint}
    <p id="{id}-note">{hint}</p>
  {/if}
</div>

<style>
  .field {
    display: grid;
    gap: 6px;
  }
  label {
    font-size: var(--text-sm);
    font-weight: 520;
  }
  input {
    width: 100%;
    height: 36px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg);
    user-select: text;
    -webkit-user-select: text;
  }
  input:focus {
    outline: 2px solid var(--focus);
    outline-offset: -1px;
    border-color: transparent;
  }
  input[aria-invalid="true"] {
    border-color: var(--danger);
  }
  p {
    font-size: var(--text-xs);
    color: var(--text-muted);
    overflow-wrap: anywhere;
  }
  .error {
    color: var(--danger);
  }
</style>
