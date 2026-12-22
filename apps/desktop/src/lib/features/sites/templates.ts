import type { Template } from "$lib/shell/gallery";
import * as s from "./sections";

export interface SitePage {
  file: string;
  title: string;
  /** Summary for search engines and for links shared in messages. */
  description: string;
  html: string;
}
export interface SiteTemplate extends Template {
  look: { palette: string; letters: string; corners?: string };
  menu: s.Link[];
  /** The first one is index.html. In all of them, {{sitio}} stands for the name of the site. */
  pages: SitePage[];
}

const write: s.Link = ["Escríbenos", "#contacto"];
const day = (words: string) => `<strong>${words}</strong>`;
const home = (description: string, sections: string[]): SitePage => ({ file: "index.html", title: "", description, html: sections.join("\n") });
const page = (file: string, title: string, description: string, sections: string[]): SitePage => ({ file, title, description, html: sections.join("\n") });
const top = (title: string, words: string) => `<section class="portada">\n<h1>${title}</h1>\n<p>${words}</p>\n</section>`;

const post = (title: string, date: string, paragraphs: string[]) =>
  `<section>\n<article class="entrada">\n<p class="etiqueta">${date}</p>\n<h1>${title}</h1>\n${paragraphs.map((p) => (p.startsWith("<") ? p : `<p>${p}</p>`)).join("\n")}\n<p><a href="index.html">Volver al inicio</a></p>\n</article>\n</section>`;

const business: SiteTemplate[] = [
  {
    id: "negocio", label: "Negocio local", group: "Negocios", name: "Mi negocio",
    look: { palette: "Bosque", letters: "Moderna" },
    menu: [["Servicios", "index.html#servicios"], ["Sobre nosotros", "nosotros.html"], ["Contacto", "index.html#contacto"]],
    pages: [
      home("Peluquería, taller, clínica o tienda de barrio: qué hacemos y dónde estamos.", [
        s.heroBeside("En tu barrio", "Un trabajo bien hecho, cerca de casa", "Di aquí qué hacéis, para quién y en qué ciudad. Es lo primero que leerán tus clientes.", [["Pide cita", "#contacto"], ["Ver servicios", "#servicios"]], "herramientas", "Nuestro taller"),
        s.cards("Servicios", "Los más pedidos. Si no encuentras el tuyo, pregúntanos.", [
          ["herramientas", "Reparaciones", "Miramos el problema y te damos un precio cerrado antes de empezar."],
          ["casa", "A domicilio", "Vamos a tu casa a la hora que mejor te venga."],
          ["escudo", "Con garantía", "Si algo no queda bien, lo arreglamos sin coste."],
        ], { id: "servicios" }),
        s.steps("Cómo trabajamos", [["Nos llamas", "Cuéntanos qué necesitas."], ["Te damos precio", "Sin compromiso y por escrito."], ["Nos ponemos a ello", "Y te avisamos cuando esté listo."]], { look: "suave" }),
        s.reviews("Qué dicen los clientes", [["Pega aquí una opinión real de un cliente.", "Nombre del cliente"], ["Pega aquí otra opinión. Pide permiso antes de publicarla.", "Nombre del cliente"]]),
        s.hours("Ven a vernos", [["Lunes a viernes", "9:00 a 19:00"], ["Sábado", "10:00 a 14:00"], ["Domingo", "Cerrado"]], "Calle y número, ciudad", "ciudad", { look: "suave" }),
        s.contact("Pide cita", "Respondemos en el mismo día."),
      ]),
      page("nosotros.html", "Sobre nosotros", "Quiénes somos y cómo empezamos.", [
        top("Sobre nosotros", "La gente que te va a atender."),
        s.textAndPicture("Cómo empezó todo", ["Cuenta en qué año abristeis y por qué. Las historias personales dan confianza.", "Añade qué os hace diferentes de los demás."], "ciudad", "El local"),
        s.team("El equipo", [["Nombre", "Qué hace"], ["Nombre", "Qué hace"], ["Nombre", "Qué hace"]], { look: "suave" }),
        s.call("¿Te ayudamos?", "Escríbenos o pásate por el local.", [["Contacto", "index.html#contacto"]]),
      ]),
    ],
  },
  {
    id: "restaurante", label: "Restaurante o bar", group: "Negocios", name: "Mi restaurante",
    look: { palette: "Terracota", letters: "Elegante", corners: "0px" },
    menu: [["La carta", "carta.html"], ["Horario", "index.html#horario"], ["Reservar", "index.html#contacto"]],
    pages: [
      home("Cocina de temporada. Consulta la carta, el horario y reserva tu mesa.", [
        s.heroPhoto("Cocina de temporada", "{{sitio}}", "Platos sencillos con producto de cerca. Escribe aquí qué se come en tu casa.", [["Reservar mesa", "#contacto"], ["Ver la carta", "carta.html"]], "plato", "Uno de nuestros platos"),
        s.textAndPicture("Nuestra cocina", ["Cuenta de dónde vienen tus productos, quién cocina y qué plato no se puede perder nadie."], "mesa", "Una mesa del restaurante", { link: ["Ver la carta", "carta.html"] }),
        s.gallery("El local", [["mesa", "La sala"], ["plato", "La cocina"], ["ciudad", "La terraza"]], { look: "suave" }),
        s.hours("Horario", [["Martes a jueves", "13:00 a 16:00"], ["Viernes y sábado", "13:00 a 16:00 y 20:30 a 23:30"], ["Domingo", "13:00 a 16:30"], ["Lunes", "Cerrado"]], "Calle y número, ciudad", "ciudad", { id: "horario" }),
        s.contact("Reserva tu mesa", "Llámanos o escríbenos, y dinos cuántos sois y si hay alergias.", { look: "suave" }),
      ]),
      page("carta.html", "La carta", "Entrantes, principales y postres, con sus precios.", [
        top("La carta", "Pregunta por los platos del día y por los alérgenos."),
        s.menu("Para comer", [
          ["Entrantes", [["Croquetas de jamón", "9 €", "Seis unidades"], ["Tomate de temporada", "10 €", "Con ventresca y aceite de oliva"], ["Pan con aceite", "3 €", "De masa madre"]]],
          ["Principales", [["Arroz del día", "17 €", "Mínimo dos personas"], ["Pescado de lonja", "21 €", "Con verduras a la brasa"], ["Berenjena asada", "14 €", "Vegetariano"]]],
          ["Postres", [["Tarta de queso", "6 €", "Hecha en casa"], ["Fruta de temporada", "5 €", "Cortada al momento"]]],
          ["Bebidas", [["Copa de vino", "4 €", "Pregunta por los de la semana"], ["Agua", "2 €", "Con o sin gas"]]],
        ]),
        s.call("¿Te guardamos mesa?", "Mejor con un día de antelación.", [["Reservar", "index.html#contacto"]]),
      ]),
    ],
  },
  {
    id: "tienda", label: "Catálogo con pedidos por WhatsApp", group: "Negocios", name: "Mi tienda",
    look: { palette: "Rosa", letters: "Amable", corners: "28px" },
    menu: [["Productos", "index.html#productos"], ["Cómo comprar", "index.html#comprar"], ["Preguntas", "index.html#preguntas"], ["Contacto", "index.html#contacto"]],
    pages: [
      home("Productos hechos a mano. Pide por WhatsApp y te lo enviamos.", [
        s.heroBeside("Hecho a mano", "Cosas bonitas para tu casa", "Explica qué vendes y qué tiene de especial. Los pedidos te llegan por WhatsApp.", [["Ver productos", "#productos"]], "jarron", "Uno de nuestros productos"),
        s.products("Productos", "Toca en «Pedir» y se abre un mensaje con el producto ya escrito.", ([
          ["jarron", "Jarrón", "35 €. Cerámica esmaltada, 24 cm."],
          ["mesa", "Taza", "14 €. Apta para el lavavajillas."],
          ["producto", "Caja de regalo", "49 €. Jarrón y dos tazas."],
          ["formas", "Encargo", "Desde 60 €. Hecho a tu medida."],
        ] as const).map(([scene, name, about]) => [scene, name, about, ["Pedir", `https://wa.me/34600000000?text=${encodeURIComponent(`Hola, quiero pedir: ${name}`)}`]]), { id: "productos" }),
        s.steps("Cómo comprar", [["Elige", "Toca en «Pedir» en lo que te guste."], ["Confirma", "Te decimos si hay existencias y el coste del envío."], ["Recibe", "Pagas y te lo enviamos."]], { look: "suave", id: "comprar" }),
        s.questions("Preguntas frecuentes", [["¿Cuánto tarda el envío?", "Escribe aquí tus plazos."], ["¿Cómo puedo pagar?", "Escribe aquí las formas de pago que aceptas."], ["¿Puedo devolverlo?", "Escribe aquí tu política de devoluciones."]], { id: "preguntas" }),
        s.contact("¿Tienes dudas?", "Te respondemos por donde prefieras.", { look: "suave" }),
      ]),
    ],
  },
  {
    id: "producto", label: "Presentar un producto o servicio", group: "Negocios", name: "Mi producto",
    look: { palette: "Lavanda", letters: "Limpia" },
    menu: [["Ventajas", "index.html#ventajas"], ["Precios", "index.html#precios"], ["Preguntas", "index.html#preguntas"], ["Empezar", "index.html#contacto"]],
    pages: [
      home("Qué es, qué problema resuelve y cuánto cuesta.", [
        s.hero("Nuevo", "Ahorra una tarde cada semana", "Explica en una frase el problema que resuelves y qué gana quien lo use.", [["Quiero probarlo", "#contacto"], ["Ver precios", "#precios"]]),
        `<section>\n${s.picture("pantalla", "El producto en uso", "ancha")}\n</section>`,
        s.cards("Por qué funciona", "", [
          ["rayo", "Rápido", "Di cuánto tiempo ahorra, con un ejemplo real."],
          ["candado", "Seguro", "Explica cómo cuidas los datos de tus clientes."],
          ["apreton", "Con ayuda", "Cuenta quién responde y en cuánto tiempo."],
        ], { id: "ventajas" }),
        s.textAndPicture("Pensado para el día a día", ["Describe una situación concreta en la que tu cliente se vea reflejado."], "equipo", "Un equipo que lo usa", { first: "picture", look: "suave", list: ["Primera cosa que se puede hacer", "Segunda cosa", "Tercera cosa"] }),
        s.prices("Precios", "Cambia de plan cuando quieras.", [
          { name: "Inicio", price: "0 €", list: ["Para probar", "Un usuario"], link: ["Empezar", "#contacto"] },
          { name: "Profesional", price: "19 € al mes", list: ["Todo lo de Inicio", "Hasta cinco usuarios", "Ayuda por correo"], link: ["Elegir", "#contacto"], best: true },
          { name: "Empresa", price: "A medida", list: ["Usuarios sin límite", "Formación para tu equipo"], link: ["Hablemos", "#contacto"] },
        ], { id: "precios" }),
        s.questions("Preguntas frecuentes", [["¿Necesito instalar algo?", "Responde aquí."], ["¿Puedo cancelar cuando quiera?", "Responde aquí."], ["¿Dais factura?", "Responde aquí."]], { id: "preguntas", look: "suave" }),
        s.contact("Empieza hoy", "Escríbenos y te lo enseñamos."),
      ]),
    ],
  },
];

const personal: SiteTemplate[] = [
  {
    id: "porfolio", label: "Porfolio", group: "Personales", name: "Mi porfolio",
    look: { palette: "Lima", letters: "Cartel", corners: "0px" },
    menu: [["Trabajos", "index.html#trabajos"], ["Sobre mí", "sobre-mi.html"], ["Contacto", "index.html#contacto"]],
    pages: [
      home("Trabajos de diseño, foto o ilustración, y cómo contactar.", [
        s.hero("Diseño, foto, ilustración", "Hago que las ideas se vean", "Di qué haces y con quién te gusta trabajar.", [["Ver trabajos", "#trabajos"], ["Escríbeme", "#contacto"]], "portada"),
        s.gallery("Trabajos", [["formas", "Nombre del proyecto, 2026"], ["producto", "Nombre del proyecto, 2026"], ["paisaje", "Nombre del proyecto, 2025"], ["pantalla", "Nombre del proyecto, 2025"], ["ciudad", "Nombre del proyecto, 2024"], ["jarron", "Nombre del proyecto, 2024"]], { id: "trabajos" }),
        s.cards("Qué puedo hacer por ti", "", [["pincel", "Identidad", "Logotipo, colores y letras para tu marca."], ["camara", "Fotografía", "Producto, retrato y espacios."], ["portatil", "Web", "Páginas claras y rápidas."]], { look: "suave" }),
        s.contact("Trabajemos juntos", "Cuéntame tu idea y te digo cómo la haría."),
      ]),
      page("sobre-mi.html", "Sobre mí", "Quién soy y cómo trabajo.", [
        s.heroBeside("Sobre mí", "Hola, soy {{sitio}}", "Cuenta de dónde vienes, qué te gusta y cómo trabajas.", [["Escríbeme", "index.html#contacto"]], "retrato", "Retrato"),
        s.agenda("Experiencia", [["2024 a hoy", "Tu trabajo actual", "Qué haces y para quién."], ["2020 a 2024", "Trabajo anterior", "De qué estás más orgulloso."], ["2016 a 2020", "Estudios", "Dónde y qué estudiaste."]]),
      ]),
    ],
  },
  {
    id: "curriculum", label: "Currículum", group: "Personales", name: "Tu nombre",
    look: { palette: "Azul", letters: "Limpia" },
    menu: [["Experiencia", "index.html#experiencia"], ["Formación", "index.html#formacion"], ["Contacto", "index.html#contacto"]],
    pages: [
      home("Experiencia, formación y contacto.", [
        s.heroBeside("Tu profesión", "{{sitio}}", "Resume en dos frases qué sabes hacer y qué buscas ahora.", [["Contactar", "#contacto"]], "retrato", "Retrato"),
        s.agenda("Experiencia", [["2023 a hoy", "Puesto, empresa", "Un logro concreto, mejor con una cifra."], ["2020 a 2023", "Puesto, empresa", "Un logro concreto."], ["2018 a 2020", "Puesto, empresa", "Un logro concreto."]], { id: "experiencia" }),
        s.agenda("Formación", [["2018", "Título, centro", "Especialidad o proyecto final."], ["2014", "Título, centro", "Otra información útil."]], { id: "formacion", look: "suave" }),
        s.cards("Qué se me da bien", "", [["personas", "Trabajo en equipo", "Pon un ejemplo."], ["mundo", "Idiomas", "Español nativo, inglés alto."], ["grafico", "Herramientas", "Las que usas cada día."]]),
        s.contact("Contacto", "Te respondo en un día.", { look: "suave" }),
      ]),
    ],
  },
  {
    id: "blog", label: "Blog", group: "Personales", name: "Mi blog",
    look: { palette: "Tinta", letters: "Literaria", corners: "0px" },
    menu: [["Inicio", "index.html"], ["Sobre este blog", "sobre.html"]],
    pages: [
      home("Notas sobre lo que me interesa.", [
        top("{{sitio}}", "Di de qué escribes y cada cuánto publicas."),
        s.agenda("Últimas entradas", [
          ["12 de enero", '<a href="primera-entrada.html">Mi primera entrada</a>', "Un resumen de una línea, para que apetezca leerla."],
          ["5 de enero", '<a href="segunda-entrada.html">Lo que aprendí este mes</a>', "Un resumen de una línea."],
        ]),
      ]),
      page("primera-entrada.html", "Mi primera entrada", "Por qué he abierto este blog.", [
        `${post("Mi primera entrada", "12 de enero", ["Empieza con lo más importante. Quien lee decide en el primer párrafo si sigue.", s.picture("paisaje", "Describe la imagen"), "<h2>Un apartado</h2>", "Los apartados ayudan a encontrar lo que se busca. Escribe párrafos cortos.", "<blockquote>Una frase que quieras destacar.</blockquote>", "Termina con una pregunta o con lo siguiente que vas a contar."])}`,
      ]),
      page("segunda-entrada.html", "Lo que aprendí este mes", "Tres ideas de este mes.", [
        `${post("Lo que aprendí este mes", "5 de enero", ["Presenta el tema en un par de frases.", "<h2>La primera idea</h2>", "Desarróllala aquí.", "<h2>La segunda idea</h2>", "Desarróllala aquí."])}`,
      ]),
      page("sobre.html", "Sobre este blog", "Quién escribe y por qué.", [
        s.textAndPicture("Quién escribe", ["Preséntate en pocas líneas.", 'Si quieres decirme algo, escríbeme a <a href="mailto:nombre@ejemplo.com">nombre@ejemplo.com</a>.'], "retrato", "Retrato"),
      ]),
    ],
  },
];

const events: SiteTemplate[] = [
  {
    id: "boda", label: "Boda o celebración", group: "Eventos y grupos", name: "Ana y Luis",
    look: { palette: "Arena", letters: "Clásica" },
    menu: [["El día", "index.html#programa"], ["Cómo llegar", "index.html#llegar"], ["Confirmar", "index.html#contacto"]],
    pages: [
      home("Todo lo que necesitas saber para acompañarnos.", [
        s.heroPhoto("Nos casamos", "{{sitio}}", `${day("Sábado, 19 de junio")}, a las 12:00. Escribe aquí el lugar.`, [["Confirmar asistencia", "#contacto"]], "paisaje", "El lugar de la celebración"),
        s.text("Nos hace ilusión que vengas", ["Escribe unas palabras para tus invitados."], { look: "centrada" }),
        s.agenda("El día", [["12:00", "Ceremonia", "En el jardín."], ["13:30", "Aperitivo", "En la terraza."], ["15:00", "Comida", "Avísanos si tienes alergias."], ["18:00", "Baile", "Hasta que el cuerpo aguante."]], { id: "programa", look: "suave" }),
        s.textAndPicture("Cómo llegar", ["Escribe la dirección, dónde aparcar y si hay autobús.", '<a href="https://www.openstreetmap.org/search?query=Plaza%20Mayor%2C%20Madrid">Ver en el mapa</a>'], "ciudad", "Cómo llegar", { id: "llegar" }),
        s.questions("Dudas de última hora", [["¿Puedo ir con niños?", "Responde aquí."], ["¿Cómo hay que ir vestido?", "Responde aquí."], ["¿Dónde puedo dormir?", "Recomienda aquí un par de sitios."]], { look: "suave" }),
        s.contact("¿Vienes?", "Confírmalo antes del 1 de mayo, y dinos cuántos sois."),
      ]),
    ],
  },
  {
    id: "evento", label: "Concierto, curso o jornada", group: "Eventos y grupos", name: "Mi evento",
    look: { palette: "Noche", letters: "Con fuerza" },
    menu: [["Programa", "index.html#programa"], ["Lugar", "index.html#lugar"], ["Entradas", "index.html#entradas"]],
    pages: [
      home("Fecha, programa, entradas y lugar.", [
        s.heroPhoto("20 de marzo, Madrid", "{{sitio}}", "Una frase que cuente qué va a pasar y por qué no hay que perdérselo.", [["Conseguir entrada", "#entradas"], ["Ver programa", "#programa"]], "concierto", "Público en un concierto"),
        s.figures([["1", "día"], ["6", "actividades"], ["200", "plazas"]]),
        s.agenda("Programa", [["10:00", "Apertura de puertas", "Recogida de entradas."], ["11:00", "Primera actividad", "Quién y de qué va."], ["13:00", "Pausa", "Comida y bebida en el patio."], ["16:00", "Actividad principal", "Quién y de qué va."]], { id: "programa", look: "suave" }),
        s.team("Quién participa", [["Nombre", "Qué hace"], ["Nombre", "Qué hace"], ["Nombre", "Qué hace"], ["Nombre", "Qué hace"]]),
        s.prices("Entradas", "Reserva por teléfono, correo o WhatsApp.", [
          { name: "General", price: "15 €", list: ["Acceso todo el día"], link: ["Reservar", "#contacto"] },
          { name: "Con comida", price: "25 €", list: ["Acceso todo el día", "Comida y bebida"], link: ["Reservar", "#contacto"], best: true },
        ], { id: "entradas", look: "suave" }),
        s.textAndPicture("El lugar", ["Escribe la dirección y cómo llegar en transporte público."], "ciudad", "El lugar", { id: "lugar" }),
        s.contact("Reservas", "Dinos tu nombre y cuántas entradas quieres.", { look: "suave" }),
      ]),
    ],
  },
  {
    id: "asociacion", label: "Asociación o club", group: "Eventos y grupos", name: "Mi asociación",
    look: { palette: "Sol", letters: "Sólida" },
    menu: [["Qué hacemos", "index.html#hacemos"], ["Actividades", "actividades.html"], ["Únete", "index.html#unete"]],
    pages: [
      home("Quiénes somos, qué hacemos y cómo participar.", [
        s.heroBeside("Asociación vecinal", "Juntos hacemos barrio", "Explica quiénes sois y qué os une.", [["Quiero participar", "#unete"], ["Ver actividades", "actividades.html"]], "equipo", "Personas de la asociación"),
        s.cards("Qué hacemos", "", [["calendario", "Encuentros", "Una reunión abierta cada mes."], ["hoja", "Huerto", "Un espacio compartido para aprender."], ["birrete", "Talleres", "Gratis para quien quiera venir."]], { id: "hacemos" }),
        s.figures([["120", "socios"], ["35", "actividades al año"], ["12", "años juntos"]], { look: "color" }),
        s.steps("Únete", [["Ven a conocernos", "Cualquier actividad abierta es buen momento."], ["Rellena la ficha", "Te la damos allí mismo."], ["Participa", "Tú decides cuánto tiempo das."]], { id: "unete" }),
        s.contact("Escríbenos", "Contestamos entre todos, así que danos un par de días.", { look: "suave" }),
      ]),
      page("actividades.html", "Actividades", "Próximas actividades abiertas.", [
        top("Actividades", "Abiertas a todo el mundo, salvo que se diga otra cosa."),
        s.agenda("Este mes", [["Sábado 7", "Taller de reparación", "Trae ese aparato que no funciona. A las 11:00."], ["Jueves 12", "Asamblea", "En el local, a las 19:00."], ["Domingo 22", "Salida al campo", "Quedamos a las 9:00 en la plaza."]]),
        s.gallery("Así fue lo último", [["paisaje", "Salida de primavera"], ["mesa", "Merienda vecinal"], ["herramientas", "Taller de bicis"]], { look: "suave" }),
        s.call("¿Propones algo?", "Las mejores actividades salen de los socios.", [[write[0], "index.html#contacto"]]),
      ]),
    ],
  },
];

export const templates: SiteTemplate[] = [...business, ...personal, ...events];

/** Puts each element that starts on its own line under the one that has it. */
export function indent(html: string, depth: number): string {
  return html
    .split("\n")
    .map((line) => {
      if (line.startsWith("</")) depth--;
      const text = "  ".repeat(Math.max(0, depth)) + line;
      const tag = /^<([a-z][a-z0-9]*)/.exec(line)?.[1];
      if (tag && !["img", "br", "hr", "input", "link", "meta"].includes(tag) && !line.includes(`</${tag}>`)) depth++;
      return text;
    })
    .join("\n");
}

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

export function pageHtml({ menu, pages }: SiteTemplate, { file, title, description, html }: SitePage, name: string): string {
  const links = menu.map(([text, href], i) => `<a${i === menu.length - 1 && menu.length > 2 ? ' class="boton"' : ""} href="${href}">${text}</a>`);
  const body = `<header class="barra">
<a class="marca" href="index.html">{{sitio}}</a>
<nav>
${links.join("\n")}
</nav>
</header>
<main>
${html}
</main>
<footer class="pie">
<p>{{sitio}}</p>
<nav>
${pages.map((p) => `<a href="${p.file}">${p.title || "Inicio"}</a>`).join("\n")}
</nav>
</footer>`;
  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${file === "index.html" ? "" : `${title} - `}{{sitio}}</title>
    <meta name="description" content="${description}">
    <link rel="stylesheet" href="estilos.css">
  </head>
  <body>
${indent(body, 2)}
  </body>
</html>
`.replaceAll("{{sitio}}", () => escape(name));
}
