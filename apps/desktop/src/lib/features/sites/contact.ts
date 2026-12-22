/** Contact data that the templates come with, to change it in every page at once. */
export interface Contact {
  phone: string;
  email: string;
  address: string;
}
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

/** Digits with the country code. Numbers without one are taken as Spanish. */
export function digits(phone: string): string {
  const clean = phone.replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (clean.startsWith("+")) return clean.replaceAll("+", "");
  return /^[6-9]\d{8}$/.test(clean) ? `34${clean}` : clean.replaceAll("+", "");
}

export const hasSampleContact = (html: string) => /34600000000|600 000 000|nombre@ejemplo\.com|Calle y número, ciudad/.test(html);

/** Puts real data where the example is. What is empty stays as it was. */
export function fillContact(html: string, { phone, email, address }: Contact): string {
  if (phone.trim()) html = html.replaceAll("34600000000", digits(phone)).replaceAll("600 000 000", () => escape(phone.trim()));
  if (email.trim()) html = html.replaceAll("nombre@ejemplo.com", () => escape(email.trim()));
  if (address.trim()) {
    html = html
      .replaceAll("Calle y número, ciudad", () => escape(address.trim()))
      .replaceAll("search?query=Plaza%20Mayor%2C%20Madrid", () => `search?query=${encodeURIComponent(address.trim())}`);
  }
  return html;
}
