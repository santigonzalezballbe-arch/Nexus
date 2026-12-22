<script lang="ts">
  import { page } from "$app/state";
  import Keyboard from "@lucide/svelte/icons/keyboard";
  import Search from "@lucide/svelte/icons/search";
  import Logo from "./Logo.svelte";
  import { shell } from "./shell.svelte";
  import { keysHere } from "./shortcuts";
  import { views } from "./views";
</script>

<aside>
  <div class="brand"><Logo /><span class="text">Nexus Office</span></div>

  <button class="search" title="Buscar archivos y acciones" onclick={() => (shell.panel = "commands")}>
    <span class="icon"><Search size={15} /></span><span class="text">Buscar</span><kbd class="text">{keysHere("Ctrl+K")}</kbd>
  </button>

  <nav aria-label="Principal">
    {#each views as { href, label, icon: Icon, color } (href)}
      <a
        {href}
        title={label}
        draggable="false"
        aria-current={page.url.pathname === href ? "page" : undefined}
      >
        <span class="icon" style:color><Icon size={17} /></span><span class="text">{label}</span>
      </a>
    {/each}
  </nav>

  <button class="keys" title="Atajos de teclado (F1)" onclick={() => (shell.panel = "shortcuts")}>
    <span class="icon"><Keyboard size={17} /></span><span class="text">Atajos de teclado</span>
  </button>
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 216px;
    padding: var(--space-4) var(--space-3);
    border-right: 1px solid var(--border);
    background: var(--bg-sidebar);
    overflow-y: auto;
  }
  .brand,
  button,
  a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 var(--space-2);
  }
  .brand {
    height: 32px;
    font-weight: 620;
    letter-spacing: -0.01em;
  }
  button {
    height: 32px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
  }
  button:hover {
    background: var(--bg-hover);
    color: var(--text);
  }
  .search {
    border: 1px solid var(--border);
    background: var(--bg);
  }
  .search kbd {
    margin-left: auto;
    font: inherit;
    font-size: var(--text-xs);
  }
  .keys {
    margin-top: auto;
  }
  nav {
    display: grid;
    gap: 2px;
  }
  a {
    height: 32px;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
    border-radius: var(--radius-md);
    text-decoration: none;
    cursor: default;
    transition: background var(--speed);
  }
  a:hover {
    background: var(--bg-hover);
    color: var(--text);
  }
  a[aria-current] {
    background: var(--bg-active);
    color: var(--text);
  }
  .icon {
    display: flex;
  }

  /* Narrow window: collapse to an icon rail. Labels stay available to screen readers. */
  @media (max-width: 760px) {
    aside {
      width: 57px;
    }
    .text {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .brand {
      padding: 0 5px;
    }
  }
</style>
