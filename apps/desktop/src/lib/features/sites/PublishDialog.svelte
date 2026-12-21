<script lang="ts">
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import { toastError } from "$lib/design-system/toast.svelte";
  import { openHost, revealSite } from "./api";

  interface Props {
    id: number;
    /** What is left to do in each page. */
    pending: Promise<{ file: string; count: number }[]>;
    onopen: (file: string) => void;
    onclose: () => void;
  }
  let { id, pending, onopen, onclose }: Props = $props();
</script>

<Dialog title="Publicar tu web" wide {onclose}>
  {#await pending then list}
    {const left = list.filter((p) => p.count)}
    {#if left.length}
      <section class="left">
        <h3>Antes de publicar</h3>
        <p>Todavía hay textos, fotos o datos de ejemplo:</p>
        <ul>
          {#each left as { file, count } (file)}
            <li><button onclick={() => onopen(file)}>{file === "index.html" ? "Inicio" : file}</button> {count === 1 ? "1 cosa" : `${count} cosas`}</li>
          {/each}
        </ul>
      </section>
    {/if}
  {/await}
  <p>Tu web es una carpeta. Para que se vea en Internet, súbela a un alojamiento. Estos dos tienen un plan gratuito, y basta con arrastrarla.</p>
  <div class="hosts">
    <section>
      <h3>Netlify, lo más rápido</h3>
      <ol>
        <li>Abre la carpeta y la página de Netlify, una al lado de la otra.</li>
        <li>Arrastra la carpeta de tu web al recuadro de la página.</li>
        <li>Crea una cuenta o entra en ella. Sin cuenta, la web queda protegida con una contraseña temporal.</li>
      </ol>
      <Button onclick={() => openHost("netlify").catch(toastError)}>Abrir Netlify</Button>
    </section>
    <section>
      <h3>Cloudflare Pages</h3>
      <ol>
        <li>Entra con tu cuenta, o crea una.</li>
        <li>Pulsa «Create application», después «Get started» y «Drag and drop your files».</li>
        <li>Pon un nombre y arrastra la carpeta de tu web.</li>
      </ol>
      <Button onclick={() => openHost("cloudflare").catch(toastError)}>Abrir Cloudflare</Button>
    </section>
  </div>
  <p>Si ya tienes un alojamiento con tu dominio, sube allí el contenido de la carpeta. Cuando cambies algo, vuelve a subirla.</p>
  <div class="actions">
    <Button onclick={onclose}>Cerrar</Button>
    <Button variant="primary" onclick={() => revealSite(id).catch(toastError)}>Abrir la carpeta</Button>
  </div>
</Dialog>

<style>
  p,
  li {
    font-size: var(--text-sm);
  }
  p {
    margin-block: var(--space-3);
    color: var(--text-muted);
  }
  h3 {
    margin: 0;
    font-size: var(--text-md);
  }
  .left {
    margin-bottom: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--bg-hover);
  }
  .left p {
    margin-block: 4px;
  }
  ul,
  ol {
    margin: var(--space-2) 0;
    padding-left: 18px;
  }
  li {
    margin-bottom: 4px;
  }
  li button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
  }
  .hosts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-4);
  }
  .hosts section {
    display: flex;
    flex-direction: column;
    align-items: start;
    padding: var(--space-4);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }
  .hosts ol {
    flex: 1;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
