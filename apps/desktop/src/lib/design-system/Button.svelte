<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";

  interface Props extends HTMLButtonAttributes {
    variant?: "primary" | "secondary" | "ghost";
    /** Square button holding only an icon. Pass aria-label too. */
    icon?: boolean | "small";
  }
  let { variant = "secondary", icon = false, type = "button", children, ...rest }: Props = $props();
</script>

<button {type} class={[variant, { icon, small: icon === "small" }]} {...rest}>{@render children?.()}</button>

<style>
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    height: var(--control-height);
    padding: 0 var(--space-3);
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    font-weight: 520;
    white-space: nowrap;
    transition: background var(--speed);
  }
  .icon {
    width: var(--control-height);
    padding: 0;
  }
  .small {
    width: 18px;
    height: 30px;
    border-radius: 0 var(--radius-md) var(--radius-md) 0;
  }
  .primary {
    background: var(--primary);
    color: var(--on-primary);
  }
  .primary:hover:enabled {
    background: var(--primary-hover);
  }
  .secondary {
    border-color: var(--border);
    background: var(--bg-raised);
  }
  .secondary:hover:enabled,
  .ghost:hover:enabled {
    background: var(--bg-hover);
  }
  [aria-pressed="true"] {
    background: var(--bg-active);
  }
  .ghost {
    color: var(--text-muted);
  }
  .ghost:hover:enabled {
    color: var(--text);
  }
  button:disabled {
    opacity: 0.5;
  }
</style>
