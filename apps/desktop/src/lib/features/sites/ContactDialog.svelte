<script lang="ts">
  import Button from "$lib/design-system/Button.svelte";
  import Dialog from "$lib/design-system/Dialog.svelte";
  import TextField from "$lib/design-system/TextField.svelte";
  import { digits, type Contact } from "./contact";

  let { onsubmit, onclose }: { onsubmit: (contact: Contact) => void; onclose: () => void } = $props();
  const contact = $state<Contact>({ phone: "", email: "", address: "" });
  const phoneError = $derived(contact.phone.trim() && digits(contact.phone).length < 9 ? "Faltan números." : null);
  const emailError = $derived(contact.email.trim() && !/^\S+@\S+\.\S+$/.test(contact.email.trim()) ? "Escribe un correo completo." : null);
  let checked = $state(false);

  function submit(e: SubmitEvent) {
    e.preventDefault();
    checked = true;
    if (!phoneError && !emailError) onsubmit($state.snapshot(contact));
  }
</script>

<Dialog title="Tus datos de contacto" {onclose}>
  <form onsubmit={submit}>
    <p>Se ponen en todas las páginas donde ahora hay datos de ejemplo. Deja vacío lo que no quieras cambiar.</p>
    <!-- svelte-ignore a11y_autofocus -->
    <TextField label="Teléfono" hint="También se usa para WhatsApp. Si no es de España, empieza por + y el prefijo." bind:value={contact.phone} error={checked ? phoneError : null} autofocus />
    <TextField label="Correo" bind:value={contact.email} error={checked ? emailError : null} />
    <TextField label="Dirección" hint="Calle, número y ciudad." bind:value={contact.address} />
    <div class="actions">
      <Button onclick={onclose}>Cancelar</Button>
      <Button variant="primary" type="submit" disabled={!contact.phone.trim() && !contact.email.trim() && !contact.address.trim()}>Poner en la web</Button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: var(--space-4);
  }
  p {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
