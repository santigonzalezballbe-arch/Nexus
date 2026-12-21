<script lang="ts">
  import { page } from "$app/state";
  import CalendarDays from "@lucide/svelte/icons/calendar-days";
  import FileText from "@lucide/svelte/icons/file-text";
  import Folder from "@lucide/svelte/icons/folder";
  import Globe from "@lucide/svelte/icons/globe";
  import House from "@lucide/svelte/icons/house";
  import Presentation from "@lucide/svelte/icons/presentation";
  import Settings from "@lucide/svelte/icons/settings";
  import Sheet from "@lucide/svelte/icons/sheet";
  import Logo from "./Logo.svelte";

  const views = [
    { href: "/", label: "Inicio", icon: House },
    { href: "/writer", label: "Writer", icon: FileText, color: "var(--app-writer)" },
    { href: "/sheets", label: "Sheets", icon: Sheet, color: "var(--app-sheets)" },
    { href: "/slides", label: "Slides", icon: Presentation, color: "var(--app-slides)" },
    { href: "/calendar", label: "Calendar", icon: CalendarDays, color: "var(--app-calendar)" },
    { href: "/files", label: "Files", icon: Folder, color: "var(--app-files)" },
    { href: "/settings", label: "Ajustes", icon: Settings },
  ];

  // Plain text, not links: an app moves up to `views` in the milestone that builds it.
  const upcoming = [
    { label: "Sites", icon: Globe, color: "var(--app-sites)" },
  ];
</script>

<aside>
  <div class="brand"><Logo /><span class="text">Nexus Office</span></div>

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

  <section aria-labelledby="upcoming">
    <p id="upcoming" class="text">En desarrollo</p>
    <ul>
      {#each upcoming as { label, icon: Icon, color } (label)}
        <li title="{label}, en desarrollo">
          <span class="icon" style:color><Icon size={17} /></span><span class="text">{label}</span>
        </li>
      {/each}
    </ul>
  </section>
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    width: 216px;
    padding: var(--space-4) var(--space-3);
    border-right: 1px solid var(--border);
    background: var(--bg-sidebar);
    overflow-y: auto;
  }
  .brand,
  a,
  li {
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
  nav,
  ul {
    display: grid;
    gap: 2px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  a,
  li {
    height: 32px;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
  }
  a {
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
  section p {
    padding: 0 var(--space-2) var(--space-1);
    font-size: var(--text-xs);
    color: var(--text-muted);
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
    section {
      padding-top: var(--space-4);
      border-top: 1px solid var(--border);
    }
  }
</style>
