import { artFile, type Scene } from "./art";
import { icon, type IconName } from "./icons";

// Pieces that the templates and the list of sections share. Each one is plain HTML, that anyone can edit later.

const lines = (items: string[]) => items.join("\n");
export const picture = (scene: Scene, alt: string, shape = "") =>
  `<img class="foto ${shape && `${shape} `}ilustracion" src="${artFile(scene)}" alt="${alt}">`;
export type Link = [text: string, href: string];
/** The first button stands out, and the others only have a line. */
export const buttons = (links: Link[]) =>
  `<div class="botones">\n${lines(links.map(([text, href], i) => `<a class="boton${i ? " linea" : ""}" href="${href}">${text}</a>`))}\n</div>`;

interface Options {
  /** "suave", "color" or "oscura", and "centrada". */
  look?: string;
  id?: string;
  tag?: string;
}
const section = (html: string, { look = "", id }: Options = {}) =>
  `<section${look && ` class="${look}"`}${id ? ` id="${id}"` : ""}>\n${html}\n</section>`;
const head = (title: string, intro = "", { tag }: Options = {}) =>
  `${tag ? `<p class="etiqueta">${tag}</p>\n` : ""}<h2>${title}</h2>${intro && `\n<p class="intro">${intro}</p>`}`;

export const hero = (tag: string, title: string, text: string, links: Link[], look = "portada centrada") =>
  section(`<p class="etiqueta">${tag}</p>\n<h1>${title}</h1>\n<p>${text}</p>\n${buttons(links)}`, { look });
export const heroBeside = (tag: string, title: string, text: string, links: Link[], scene: Scene, alt: string) =>
  section(
    `<div class="columnas">\n<div>\n<p class="etiqueta">${tag}</p>\n<h1>${title}</h1>\n<p>${text}</p>\n${buttons(links)}\n</div>\n${picture(scene, alt)}\n</div>`,
    { look: "portada" },
  );
export const heroPhoto = (tag: string, title: string, text: string, links: Link[], scene: Scene, alt: string) =>
  section(
    `<img class="ilustracion" src="${artFile(scene)}" alt="${alt}">\n<p class="etiqueta">${tag}</p>\n<h1>${title}</h1>\n<p>${text}</p>\n${buttons(links)}`,
    { look: "portada-foto" },
  );

export const text = (title: string, paragraphs: string[], options: Options = {}) =>
  section(`${head(title, "", options)}\n${lines(paragraphs.map((p) => `<p>${p}</p>`))}`, options);
export const textAndPicture = (title: string, paragraphs: string[], scene: Scene, alt: string, options: Options & { first?: "picture"; list?: string[]; link?: Link } = {}) => {
  const words = lines([
    "<div>",
    head(title, "", options),
    ...paragraphs.map((p) => `<p>${p}</p>`),
    ...(options.list ? [`<ul class="lista-si">\n${lines(options.list.map((i) => `<li>${i}</li>`))}\n</ul>`] : []),
    ...(options.link ? [buttons([options.link])] : []),
    "</div>",
  ]);
  const image = picture(scene, alt);
  return section(`<div class="columnas">\n${options.first ? `${image}\n${words}` : `${words}\n${image}`}\n</div>`, options);
};

export const cards = (title: string, intro: string, items: [IconName, string, string][], options: Options = {}) =>
  section(
    `${head(title, intro, options)}\n<div class="tarjetas">\n${lines(items.map(([i, name, about]) => `<div class="tarjeta">\n${icon(i)}\n<h3>${name}</h3>\n<p>${about}</p>\n</div>`))}\n</div>`,
    options,
  );
export const products = (title: string, intro: string, items: [Scene, string, string, Link?][], options: Options = {}) =>
  section(
    `${head(title, intro, options)}\n<div class="tarjetas">\n${lines(
      items.map(([scene, name, about, link]) => `<div class="tarjeta">\n${picture(scene, name)}\n<h3>${name}</h3>\n<p>${about}</p>${link ? `\n<p><a href="${link[1]}">${link[0]}</a></p>` : ""}\n</div>`),
    )}\n</div>`,
    options,
  );
export const steps = (title: string, items: [string, string][], options: Options = {}) =>
  section(`${head(title, "", options)}\n<ol class="pasos">\n${lines(items.map(([name, about]) => `<li>\n<h3>${name}</h3>\n<p>${about}</p>\n</li>`))}\n</ol>`, options);
export const figures = (items: [string, string][], options: Options = {}) =>
  section(`<div class="cifras">\n${lines(items.map(([n, about]) => `<div>\n<strong>${n}</strong>\n<p>${about}</p>\n</div>`))}\n</div>`, options);
export const prices = (title: string, intro: string, items: { name: string; price: string; list: string[]; link: Link; best?: boolean }[], options: Options = {}) =>
  section(
    `${head(title, intro, options)}\n<div class="precios">\n${lines(
      items.map(
        ({ name, price, list, link, best }) =>
          `<div class="precio${best ? " destacado" : ""}">\n<h3>${name}</h3>\n<p class="cantidad">${price}</p>\n<ul class="lista-si">\n${lines(list.map((i) => `<li>${i}</li>`))}\n</ul>\n<a class="boton${best ? "" : " linea"}" href="${link[1]}">${link[0]}</a>\n</div>`,
      ),
    )}\n</div>`,
    options,
  );
export const menu = (title: string, groups: [string, [string, string, string][]][], options: Options = {}) =>
  section(
    `${head(title, "", options)}\n<div class="carta">\n${lines(
      groups.map(([name, dishes]) => `<div>\n<h3>${name}</h3>\n${lines(dishes.map(([dish, price, about]) => `<div class="plato">\n<strong>${dish}</strong>\n<span>${price}</span>\n<p>${about}</p>\n</div>`))}\n</div>`),
    )}\n</div>`,
    options,
  );
export const gallery = (title: string, items: [Scene, string][], options: Options = {}) =>
  section(
    `${head(title, "", options)}\n<div class="galeria">\n${lines(items.map(([scene, caption]) => `<figure>\n${picture(scene, caption)}\n<figcaption>${caption}</figcaption>\n</figure>`))}\n</div>`,
    options,
  );
export const team = (title: string, people: [string, string][], options: Options = {}) =>
  section(`${head(title, "", options)}\n<div class="equipo">\n${lines(people.map(([name, job]) => `<div>\n${picture("retrato", name)}\n<h3>${name}</h3>\n<p>${job}</p>\n</div>`))}\n</div>`, options);
export const reviews = (title: string, items: [string, string][], options: Options = {}) =>
  section(
    `${head(title, "", options)}\n<div class="tarjetas">\n${lines(items.map(([words, who]) => `<blockquote class="opinion">\n<p>${words}</p>\n<footer>${who}</footer>\n</blockquote>`))}\n</div>`,
    options,
  );
export const questions = (title: string, items: [string, string][], options: Options = {}) =>
  section(`${head(title, "", options)}\n${lines(items.map(([q, a]) => `<details>\n<summary>${q}</summary>\n<p>${a}</p>\n</details>`))}`, options);
export const agenda = (title: string, items: [string, string, string][], options: Options = {}) =>
  section(
    `${head(title, "", options)}\n<ol class="agenda">\n${lines(items.map(([when, what, about]) => `<li>\n<strong>${when}</strong>\n<div>\n<h3>${what}</h3>\n<p>${about}</p>\n</div>\n</li>`))}\n</ol>`,
    options,
  );
export const call = (title: string, words: string, links: Link[], look = "color centrada") =>
  section(`<h2>${title}</h2>\n<p class="intro">${words}</p>\n${buttons(links)}`, { look });
export const hours = (title: string, rows: [string, string][], address: string, scene: Scene = "ciudad", options: Options = {}) =>
  section(
    `<div class="columnas">\n<div>\n${head(title, "", options)}\n<table class="horario">\n<tbody>\n${lines(rows.map(([day, time]) => `<tr><td>${day}</td><td>${time}</td></tr>`))}\n</tbody>\n</table>\n<p></p>\n<p>${address}</p>\n<p><a href="https://www.openstreetmap.org/search?query=Plaza%20Mayor%2C%20Madrid">Ver en el mapa</a></p>\n</div>\n${picture(scene, "Dónde estamos")}\n</div>`,
    options,
  );
export const contact = (title: string, intro: string, options: Options = {}) =>
  section(
    `${head(title, intro, options)}\n<div class="contacto">\n${lines(
      (
        [
          ["telefono", "Teléfono", "600 000 000", "tel:+34600000000"],
          ["correo", "Correo", "nombre@ejemplo.com", "mailto:nombre@ejemplo.com"],
          ["mensaje", "WhatsApp", "Escríbeme un mensaje", "https://wa.me/34600000000"],
        ] as [IconName, string, string, string][]
      ).map(([i, name, words, href]) => `<div class="tarjeta">\n${icon(i)}\n<h3>${name}</h3>\n<p><a href="${href}">${words}</a></p>\n</div>`),
    )}\n</div>`,
    { id: "contacto", ...options },
  );

const [say, more]: Link[] = [["Escríbeme", "#contacto"], ["Saber más", "#"]];
const SAMPLE = "Explica esta idea en un par de frases, como se la contarías a un amigo.";

export interface Block {
  label: string;
  group: string;
  html: string;
}
/** Sections that can be added to any page. */
export const blocks: Block[] = [
  { group: "Portadas", label: "Portada", html: hero("Para quién es", "Un titular claro", "Una frase que explique qué ofreces y por qué es bueno para quien te lee.", [say, more]) },
  { group: "Portadas", label: "Portada con imagen", html: heroBeside("Para quién es", "Un titular claro", "Una frase que explique qué ofreces.", [say, more], "formas", "Describe la imagen") },
  { group: "Portadas", label: "Portada sobre foto", html: heroPhoto("Bienvenida", "Un titular sobre tu mejor foto", "Una frase corta que invite a seguir leyendo.", [say], "paisaje", "Describe la imagen") },
  { group: "Textos", label: "Texto", html: text("Título", ["Escribe aquí tu texto."]) },
  { group: "Textos", label: "Texto e imagen", html: textAndPicture("Cuenta algo importante", [SAMPLE], "mesa", "Describe la imagen", { list: ["Primera ventaja", "Segunda ventaja", "Tercera ventaja"] }) },
  { group: "Textos", label: "Imagen y texto", html: textAndPicture("Cuenta algo importante", [SAMPLE, "Añade otro párrafo si hace falta."], "jarron", "Describe la imagen", { first: "picture", look: "suave" }) },
  {
    group: "Textos",
    label: "Dos columnas",
    html: section(`<div class="columnas">\n<div>\n<h2>Título</h2>\n<p>Texto de la primera columna.</p>\n</div>\n<div>\n<h2>Título</h2>\n<p>Texto de la segunda columna.</p>\n</div>\n</div>`),
  },
  { group: "Textos", label: "Preguntas frecuentes", html: questions("Preguntas frecuentes", [["¿Primera pregunta?", "Responde aquí con claridad."], ["¿Segunda pregunta?", "Responde aquí con claridad."], ["¿Tercera pregunta?", "Responde aquí con claridad."]]) },
  { group: "Qué ofreces", label: "Tarjetas", html: cards("Qué ofrezco", "", [["estrella", "Primera", SAMPLE], ["corazon", "Segunda", SAMPLE], ["rayo", "Tercera", SAMPLE]]) },
  { group: "Qué ofreces", label: "Productos", html: products("Productos", "", [["producto", "Primer producto", "20 €. Qué tiene de especial."], ["jarron", "Segundo producto", "35 €. Qué tiene de especial."], ["mesa", "Tercer producto", "12 €. Qué tiene de especial."]]) },
  { group: "Qué ofreces", label: "Pasos", html: steps("Cómo funciona", [["Me escribes", "Cuéntame qué necesitas."], ["Lo preparamos", "Te envío una propuesta."], ["Listo", "Lo recibes en la fecha acordada."]]) },
  {
    group: "Qué ofreces",
    label: "Precios",
    html: prices("Precios", "Sin sorpresas.", [
      { name: "Básico", price: "20 €", list: ["Lo primero que incluye", "Lo segundo"], link: say },
      { name: "Completo", price: "45 €", list: ["Todo lo del básico", "Algo más", "Y algo más"], link: say, best: true },
      { name: "A medida", price: "Pregunta", list: ["Para casos especiales", "Con presupuesto propio"], link: say },
    ]),
  },
  { group: "Qué ofreces", label: "Carta", html: menu("La carta", [["Entrantes", [["Nombre del plato", "8 €", "Ingredientes principales"], ["Nombre del plato", "9 €", "Ingredientes principales"]]], ["Principales", [["Nombre del plato", "16 €", "Ingredientes principales"], ["Nombre del plato", "18 €", "Ingredientes principales"]]]]) },
  { group: "Imágenes", label: "Galería", html: gallery("Galería", [["paisaje", "Primera foto"], ["mesa", "Segunda foto"], ["ciudad", "Tercera foto"]]) },
  { group: "Imágenes", label: "Imagen grande", html: section(picture("paisaje", "Describe la imagen", "ancha")) },
  { group: "Confianza", label: "Equipo", html: team("Quiénes somos", [["Nombre", "Qué hace"], ["Nombre", "Qué hace"], ["Nombre", "Qué hace"]]) },
  { group: "Confianza", label: "Opiniones", html: reviews("Qué dicen", [["Pega aquí la opinión de un cliente, con sus palabras.", "Nombre del cliente"], ["Pega aquí la opinión de otro cliente.", "Nombre del cliente"]]) },
  { group: "Confianza", label: "Cifras", html: figures([["10", "años de experiencia"], ["250", "clientes"], ["24 h", "para responderte"]], { look: "suave" }) },
  { group: "Confianza", label: "Cita", html: section("<blockquote>Una frase que te representa, tuya o de alguien que te recomienda.</blockquote>\n<p>Nombre, empresa</p>") },
  { group: "Contacto", label: "Llamada a la acción", html: call("¿Hablamos?", "Cuéntame qué necesitas y te respondo pronto.", [say]) },
  { group: "Contacto", label: "Contacto", html: contact("Contacto", "Elige lo que te sea más cómodo.") },
  { group: "Contacto", label: "Horario y dirección", html: hours("Ven a vernos", [["Lunes a viernes", "10:00 a 20:00"], ["Sábado", "10:00 a 14:00"], ["Domingo", "Cerrado"]], "Calle y número, ciudad") },
  { group: "Contacto", label: "Programa o agenda", html: agenda("Programa", [["10:00", "Bienvenida", "Una línea con los detalles."], ["11:00", "Primera actividad", "Una línea con los detalles."], ["13:00", "Comida", "Una línea con los detalles."]]) },
  { group: "Contacto", label: "Botón", html: section('<a class="boton" href="#">Texto del botón</a>') },
];
