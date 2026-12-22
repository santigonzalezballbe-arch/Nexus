<script lang="ts">
  import { untrack } from "svelte";
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import * as ipc from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { galleries } from "./gallery";
  import NameDialog from "./NameDialog.svelte";
  import PageThumb from "./PageThumb.svelte";
  import type { creations } from "./views";

  interface Props {
    creation: Pick<(typeof creations)[number], "kind" | "title">;
    hint?: string;
    /** After creating something that does not open by itself, such as a folder. */
    oncreated?: () => void;
    onclose: () => void;
  }
  let { creation, hint, oncreated, onclose }: Props = $props();
  const { kind, title } = untrack(() => creation);
  const loading = galleries[kind]?.();

  let chosen = $state("blank");
  let name = $state("");
  /** The name offered with a template changes with it until the user writes one. */
  let offered = "";
  let error = $state<string | null>(null);
  let busy = $state(false);
  let field = $state<HTMLElement>();

  function choose(id: string, suggestion: string) {
    chosen = id;
    if (name === offered) name = offered = suggestion;
    field?.querySelector("input")?.focus();
  }

  async function open(item: ipc.RecentItem) {
    onclose();
    // This dialog is gone by now, so it cannot show an error.
    if (item.native) return openItem(item).catch(toastError);
    toast(`«${item.name}» creado`, { label: "Abrir", run: () => openItem(item).catch(toastError) });
    oncreated?.();
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    busy = true;
    try {
      const gallery = await loading!;
      await open(await gallery.create(ipc.LIBRARY, name, chosen));
    } catch (err) {
      error = String(err);
    } finally {
      busy = false;
    }
  }
</script>

{#if loading}
  <Dialog {title} size="large" {onclose}>
    <form onsubmit={submit}>
      <div class="templates">
        {#await loading then gallery}
          {const { templates } = gallery}
          {#each [...new Set(templates.map((t) => t.group))] as group (group)}
            <section>
              <h3>{group}</h3>
              <div class="grid" role="radiogroup" aria-label={group}>
                {#each templates.filter((t) => t.group === group) as template (template.id)}
                  <button
                    type="button"
                    role="radio"
                    aria-label={template.label}
                    aria-checked={template.id === chosen}
                    onclick={() => choose(template.id, template.name)}
                    ondblclick={(e) => name.trim() && e.currentTarget.form?.requestSubmit()}
                  >
                    {#if "thumb" in gallery}
                      {const Thumb = gallery.thumb}
                      <Thumb id={template.id} />
                    {:else}
                      <PageThumb html={gallery.preview(template.id)} width={gallery.width} ratio={gallery.ratio} />
                    {/if}
                    <span>{template.label}</span>
                  </button>
                {/each}
              </div>
            </section>
          {/each}
        {/await}
      </div>
      <div class="bottom" bind:this={field}>
        <!-- svelte-ignore a11y_autofocus -->
        <TextField label="Nombre" bind:value={name} {error} {hint} oninput={() => (error = null)} autofocus />
        <Button onclick={onclose}>Cancelar</Button>
        <Button variant="primary" type="submit" disabled={busy || !name.trim()}>Crear</Button>
      </div>
    </form>
  </Dialog>
{:else}
  <NameDialog {title} {hint} onsubmit={async (name) => open(await ipc.createItem(ipc.LIBRARY, kind, name))} {onclose} />
{/if}

<style>
  .templates {
    height: min(62vh, 620px);
    margin-inline: calc(-1 * var(--space-6));
    padding: 0 var(--space-6) var(--space-4);
    border-bottom: 1px solid var(--border);
    overflow-y: auto;
  }
  section {
    margin-bottom: var(--space-6);
  }
  h3 {
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: var(--space-4);
  }
  .grid button {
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
  .grid button:hover {
    border-color: var(--border-strong);
  }
  .grid [aria-checked="true"] {
    border-color: var(--focus);
    box-shadow: 0 0 0 2px var(--focus);
  }
  .grid span {
    display: block;
    padding: 8px 10px;
    border-top: 1px solid var(--border);
  }
  .bottom {
    display: flex;
    align-items: start;
    gap: var(--space-2);
    padding-top: var(--space-4);
  }
  .bottom > :global(.field) {
    flex: 1;
  }
  /* Beside the field, below its label. */
  .bottom > :global(button) {
    margin-top: 27px;
  }
</style>
