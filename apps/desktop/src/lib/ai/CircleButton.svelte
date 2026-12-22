<script lang="ts">
  import Lasso from "@lucide/svelte/icons/lasso";
  import Button from "$lib/design-system/Button.svelte";
  import { isCircleKey } from "./circle";

  let { active, onclick }: { active: boolean; onclick: () => void } = $props();
</script>

<svelte:window
  onkeydown={(e) => {
    if (!isCircleKey(e) || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    onclick();
  }}
/>

<Button aria-pressed={active} title="Rodea lo que quieras cambiar, y pídeselo a la IA o cámbialo a mano (Ctrl+J)" {onclick}>
  <Lasso size={15} />Rodear
</Button>
