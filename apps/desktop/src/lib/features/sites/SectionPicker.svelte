<script lang="ts">
  import Dialog from "$lib/design-system/Dialog.svelte";
  import PageThumb from "$lib/shell/PageThumb.svelte";
  import { artAddress, artFile, artIn } from "./art";
  import { blocks, type Block } from "./sections";

  interface Props {
    /** Start of a page with the look of this site. */
    head: string;
    onpick: (block: Block) => void;
    onclose: () => void;
  }
  let { head, onpick, onclose }: Props = $props();

  function example(html: string): string {
    for (const scene of artIn(html)) html = html.replaceAll(artFile(scene), artAddress(scene));
    return `<!DOCTYPE html><html lang="es"><head>${head}</head><body><main>${html}</main></body></html>`;
  }
</script>

<Dialog title="Añadir una sección" size="large" {onclose}>
  <div class="list">
    {#each [...new Set(blocks.map((b) => b.group))] as group (group)}
      <h3>{group}</h3>
      <div class="grid">
        {#each blocks.filter((b) => b.group === group) as block (block.label)}
          <button type="button" onclick={() => onpick(block)}>
            <PageThumb html={example(block.html)} width={1200} ratio={0.56} />
            <span>{block.label}</span>
          </button>
        {/each}
      </div>
    {/each}
  </div>
</Dialog>

<style>
  .list {
    height: min(70vh, 700px);
    margin: 0 calc(-1 * var(--space-6)) calc(-1 * var(--space-6));
    padding: 0 var(--space-6) var(--space-6);
    overflow-y: auto;
  }
  h3 {
    margin: var(--space-4) 0 var(--space-2);
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  h3:first-child {
    margin-top: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: var(--space-4);
  }
  button {
    display: block;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    font-weight: 520;
    text-align: left;
    overflow: hidden;
  }
  button:hover {
    border-color: var(--focus);
  }
  span {
    display: block;
    padding: 8px 10px;
    border-top: 1px solid var(--border);
  }
</style>
