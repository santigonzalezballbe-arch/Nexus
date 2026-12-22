<script lang="ts">
  import { digits } from "./contact";
  import { inSite } from "./page";

  interface Props {
    value: string;
    /** The page that has the link, and the pages of the site. */
    from: string;
    files: string[];
    /** Titles of the parts of this page, and the id of each one that has it. */
    parts: { label: string; id: string }[];
    onchange: (href: string) => void;
    /** For a part of the page, which may need an id first. */
    onpart: (index: number) => void;
  }
  let { value, from, files, parts, onchange, onpart }: Props = $props();

  const kinds = { page: "Una página de este sitio", part: "Una parte de esta página", web: "Otra web", mail: "Escribir un correo", phone: "Llamar por teléfono", whatsapp: "Mensaje de WhatsApp" };
  type Kind = keyof typeof kinds;

  const page = $derived(value && !value.startsWith("#") ? inSite(value, from) : null);
  const kindOf = (href: string): Kind => {
    if (href.startsWith("mailto:")) return "mail";
    if (href.startsWith("tel:")) return "phone";
    if (/^https:\/\/wa\.me\//.test(href)) return "whatsapp";
    if (href.length > 1 && href.startsWith("#")) return "part";
    return page !== null && files.includes(page) ? "page" : "web";
  };
  /** What the user chose, until its address is written. */
  let chosen = $state<Kind | null>(null);
  const kind = $derived(chosen ?? kindOf(value));
  const pages = $derived(files.filter((f) => /\.html?$/i.test(f)));

  const whatsapp = $derived.by(() => {
    const url = kindOf(value) === "whatsapp" && URL.canParse(value) ? new URL(value) : null;
    return { phone: url?.pathname.slice(1) ?? "", text: url?.searchParams.get("text") ?? "" };
  });
  const setWhatsapp = (phone: string, text: string) =>
    onchange(`https://wa.me/${digits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`);
  const own = $derived(kindOf(value) === kind);
  /** "www.ejemplo.com" without its start would be a file of the site. */
  const web = (text: string) => (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(text) && !/\.html?$/i.test(text) ? `https://${text}` : text);
  const relative = (file: string) => "../".repeat(from.split("/").length - 1) + file;
</script>

<label>
  Este enlace lleva a
  <select value={kind} onchange={(e) => (chosen = e.currentTarget.value as Kind)}>
    {#each Object.entries(kinds) as [id, label] (id)}<option value={id}>{label}</option>{/each}
  </select>
</label>
{#if kind === "page"}
  <label>
    Página
    <select value={own ? page : ""} onchange={(e) => onchange(relative(e.currentTarget.value))}>
      <option value="" disabled>Elige una página</option>
      {#each pages as file (file)}<option value={file}>{file === "index.html" ? "Inicio" : file}</option>{/each}
    </select>
  </label>
{:else if kind === "part"}
  <label>
    Parte de la página
    <select
      value={String(own ? parts.findIndex((p) => p.id && `#${p.id}` === value) : -1)}
      onchange={(e) => onpart(Number(e.currentTarget.value))}
    >
      <option value="-1" disabled>Elige una parte</option>
      {#each parts as part, i (i)}<option value={String(i)}>{part.label}</option>{/each}
    </select>
  </label>
{:else if kind === "mail"}
  <label>
    Correo
    <input value={own ? value.slice(7) : ""} placeholder="nombre@ejemplo.com" onchange={(e) => onchange(`mailto:${e.currentTarget.value.trim()}`)} />
  </label>
{:else if kind === "phone"}
  <label>
    Teléfono
    <input value={own ? value.slice(4) : ""} placeholder="600 000 000" onchange={(e) => onchange(`tel:+${digits(e.currentTarget.value)}`)} />
  </label>
{:else if kind === "whatsapp"}
  <label>
    Teléfono con WhatsApp
    <input value={whatsapp.phone && `+${whatsapp.phone}`} placeholder="600 000 000" onchange={(e) => setWhatsapp(e.currentTarget.value, whatsapp.text)} />
  </label>
  <label>
    Mensaje ya escrito, si quieres
    <input value={whatsapp.text} placeholder="Hola, quiero información" onchange={(e) => setWhatsapp(whatsapp.phone, e.currentTarget.value.trim())} />
  </label>
{:else}
  <label>
    Dirección
    <input class="href" value={own ? value : ""} placeholder="https://ejemplo.com" oninput={(e) => onchange(e.currentTarget.value.trim())} onchange={(e) => onchange(web(e.currentTarget.value.trim()))} />
  </label>
{/if}
