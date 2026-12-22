import { fonts } from "./marks";
import { newSetup, type PageSetup } from "./schema";

export interface DocumentTemplate {
  id: string;
  label: string;
  group: string;
  /** Name offered for the file. */
  name: string;
  setup: PageSetup;
  /** Read by the editor, like a web page that is imported. */
  html: string;
}

const font = (label: string) => fonts.find((f) => f.label === label)?.css ?? "";
const page = (values: Partial<PageSetup>): PageSetup => ({ ...newSetup, ...values });

const table = (rows: string[][], look = "", head = true) =>
  `<table ${look}><tbody>${rows
    .map((row, r) => `<tr>${row.map((c) => (r === 0 && head ? `<th><p>${c}</p></th>` : `<td><p>${c}</p></td>`)).join("")}</tr>`)
    .join("")}</tbody></table>`;
const tasks = (items: string[]) =>
  `<ul data-type="taskList">${items.map((i) => `<li data-type="taskItem" data-checked="false"><p>${i}</p></li>`).join("")}</ul>`;
const list = (items: string[]) => `<ul>${items.map((i) => `<li><p>${i}</p></li>`).join("")}</ul>`;
const box = (color: string, html: string) => `<div data-callout="${color}" style="background-color: ${color}; color: #1b1c1f">${html}</div>`;
const p = (look: string, text: string) => `<p data-look="${look}">${text}</p>`;
const right = (text: string) => `<p style="text-align: right">${text}</p>`;
/** Money goes to the right, to compare amounts. */
const money = (rows: string[][], color: string) =>
  table(rows, `data-borders="rows" data-striped data-color="${color}"`).replace(/<p>((?:[\d.,]+ (?:€|%))|Precio|Importe|Total)<\/p>/g, '<p style="text-align: right">$1</p>');

export const templates: DocumentTemplate[] = [
  { id: "blank", label: "En blanco", group: "Personal", name: "", setup: newSetup, html: "" },
  {
    id: "letter",
    label: "Carta formal",
    group: "Personal",
    name: "Carta",
    setup: page({ font: font("Lora"), titles: font("Lora"), accent: "#35507a", margin: 30 }),
    html: `<h3>Tu nombre y apellidos</h3><p>Calle y número, código postal y ciudad<br>600 000 000 · nombre@ejemplo.com</p><hr>
<p>Nombre de la persona o empresa<br>Dirección</p>${right("Ciudad, día de mes de año")}
<p><strong>Asunto: motivo de la carta</strong></p>
<p>Estimado señor o estimada señora:</p>
<p>En el primer párrafo, explica quién eres y por qué escribes. Una o dos frases son suficientes.</p>
<p>En el segundo, da los detalles que necesita la otra persona: fechas, números de referencia y lo que ha pasado hasta ahora.</p>
<p>Para terminar, di con claridad qué pides y para cuándo, y cómo pueden contactar contigo.</p>
<p>Atentamente,</p><p></p><p><strong>Tu nombre y apellidos</strong></p>`,
  },
  {
    id: "resume",
    label: "Currículum",
    group: "Personal",
    name: "Currículum",
    setup: page({ font: font("Open Sans"), titles: font("Montserrat"), accent: "#0f7f8c", margin: 18 }),
    html: `${p("title", "Nombre Apellido")}${p("subtitle", "Tu profesión en pocas palabras")}
<p>Ciudad · 600 000 000 · nombre@ejemplo.com · linkedin.com/in/tu-nombre</p><hr>
${p("lead", "Dos o tres frases sobre tu experiencia, lo que se te da mejor y lo que buscas ahora.")}
<h2>Experiencia</h2>
<h3>Puesto, empresa</h3>${p("note", "Enero de 2023 hasta hoy")}${list(["Un logro con números: cuánto, en cuánto tiempo.", "Una responsabilidad importante del puesto.", "Una herramienta o un método que usas a diario."])}
<h3>Puesto anterior, empresa</h3>${p("note", "2019 a 2022")}${list(["Qué conseguiste para el equipo o los clientes.", "Qué aprendiste que ahora aplicas."])}
<h2>Formación</h2><p><strong>Título, centro de estudios.</strong> 2015 a 2019</p><p><strong>Curso o certificado.</strong> 2021</p>
<h2>Idiomas y habilidades</h2>${table([["Español", "Lengua materna"], ["Inglés", "Nivel alto (C1)"], ["Programas", "Hojas de cálculo, presentaciones, edición de fotos"]], 'data-borders="rows"', false)}`,
  },
  {
    id: "invoice",
    label: "Factura",
    group: "Trabajo",
    name: "Factura",
    setup: page({ font: font("DM Sans"), titles: font("DM Sans"), accent: "#2a5fd0", margin: 20 }),
    html: `${p("title", "Factura")}${p("subtitle", "N.º 2027-001 · Fecha: 1 de enero de 2027")}
${table([["De", "Para"], ["Tu nombre o empresa<br>NIF 00000000X<br>Dirección completa<br>nombre@ejemplo.com", "Nombre del cliente<br>NIF 00000000X<br>Dirección completa"]], 'data-borders="none"')}
${money([["Concepto", "Cantidad", "Precio", "Importe"], ["Descripción del trabajo o producto", "1", "100,00 €", "100,00 €"], ["Otro concepto", "2", "50,00 €", "100,00 €"]], "#2a5fd0")}
${right("Base imponible: 200,00 €")}${right("IVA (21 %): 42,00 €")}<p style="text-align: right"><strong><span style="font-size: 20px">Total: 242,00 €</span></strong></p>
${box("#d9e5fd", "<p><strong>Forma de pago</strong></p><p>Transferencia a la cuenta ES00 0000 0000 0000 0000 0000, en un plazo de 30 días.</p>")}
${p("note", "Los importes son un ejemplo: cambia cada cantidad y revisa la suma y el IVA que te corresponde.")}`,
  },
  {
    id: "quote",
    label: "Presupuesto",
    group: "Trabajo",
    name: "Presupuesto",
    setup: page({ font: font("Nunito"), titles: font("Nunito"), accent: "#c2571a", margin: 20 }),
    html: `${p("label", "Presupuesto")}${p("title", "Nombre del proyecto")}${p("subtitle", "Preparado para Nombre del cliente · Válido 30 días")}
${p("lead", "Resume en dos frases qué necesita el cliente y qué va a conseguir con este trabajo.")}
<h2>Qué incluye</h2>${list(["Primera parte del trabajo, con lo que se entrega.", "Segunda parte, con lo que se entrega.", "Número de revisiones o visitas incluidas."])}
<h2>Precio</h2>${money([["Partida", "Precio"], ["Primera parte", "300,00 €"], ["Segunda parte", "450,00 €"], ["<strong>Total sin IVA</strong>", "750,00 €"]], "#c2571a")}
<h2>Plazos</h2><p>El trabajo empieza una semana después de aceptar el presupuesto y dura unas tres semanas.</p>
${box("#fde0cb", "<p><strong>Para aceptarlo</strong>, responde a este documento firmado. Se paga la mitad al empezar y la otra mitad al terminar.</p>")}
<p>Firma y fecha:</p>`,
  },
  {
    id: "cover",
    label: "Con portada e índice",
    group: "Trabajo",
    name: "Documento",
    setup: page({ font: "", titles: font("Montserrat"), accent: "#0f7f8c", numbers: true, header: "Título del documento" }),
    html: `<p></p><p></p><p></p>${box("#d2eef0", `<p></p>${p("label", "Nombre de la empresa o del equipo")}${p("title", "Título del documento")}${p("subtitle", "Una línea que explique de qué trata")}<p></p>`)}<p></p>
${table([["Autor", "Nombre y apellidos"], ["Fecha", "1 de enero de 2027"], ["Versión", "1.0"]], 'data-borders="rows"', false)}
<div data-page-break></div>${p("title", "Índice")}<div data-toc></div><div data-page-break></div>
<h1>Introducción</h1>${p("lead", "Resume en dos frases qué se va a encontrar quien lea este documento.")}<p>Explica el motivo del documento y a quién va dirigido.</p><h2>Objetivo</h2><p>Qué quieres conseguir.</p><h2>Alcance</h2><p>Qué queda dentro, y qué queda fuera.</p>
<h1>Contenido</h1><h2>Primer apartado</h2><p>Escribe aquí. El índice se actualiza solo cuando cambias los títulos.</p>${table([["Concepto", "Descripción", "Responsable"], ["Primero", "Qué es", "Nombre"], ["Segundo", "Qué es", "Nombre"], ["Tercero", "Qué es", "Nombre"]], 'data-borders="rows" data-striped data-color="#0f7f8c"')}
<h2>Segundo apartado</h2>${list(["Una idea importante.", "Otra idea importante."])}${box("#fdf0b5", "<p><strong>Importante:</strong> usa un cuadro como este para lo que nadie debe pasar por alto.</p>")}
<h1>Conclusiones</h1><p>Qué se ha decidido y cuál es el siguiente paso.</p>`,
  },
  {
    id: "report",
    label: "Informe",
    group: "Trabajo",
    name: "Informe",
    setup: page({ font: "", titles: font("Montserrat"), accent: "#2a5fd0", numbers: true, header: "Informe" }),
    html: `${p("label", "Informe · Primer trimestre")}${p("title", "Título del informe")}${p("subtitle", "Autor o equipo · Fecha")}
${box("#d9e5fd", "<h3>En resumen</h3><p>La conclusión más importante va aquí, en dos o tres frases. Quien solo lea este cuadro tiene que saber qué ha pasado y qué propones.</p>")}
<div data-toc></div>
<h1>Situación</h1><p>Explica de dónde partimos y qué pregunta responde el informe.</p>
<h1>Resultados</h1><p>Empieza por el dato que más importa, y después da el detalle.</p>
${table([["Indicador", "Antes", "Ahora", "Cambio"], ["Primer indicador", "100", "120", "+20 %"], ["Segundo indicador", "80", "76", "−5 %"], ["Tercer indicador", "35", "42", "+20 %"]], 'data-borders="rows" data-striped data-color="#2a5fd0"')}
<h2>Qué significan</h2><p>Interpreta los datos: por qué han cambiado y qué parte depende de nosotros.</p>
<h1>Recomendaciones</h1><ol><li><p>Primera acción, con responsable y fecha.</p></li><li><p>Segunda acción.</p></li><li><p>Qué conviene dejar de hacer.</p></li></ol>`,
  },
  {
    id: "minutes",
    label: "Acta de reunión",
    group: "Trabajo",
    name: "Acta de reunión",
    setup: page({ font: font("Lato"), titles: font("Lato"), accent: "#6d4bc3" }),
    html: `${p("title", "Acta de reunión")}${p("subtitle", "Tema de la reunión")}
${table([["Fecha y hora", "1 de enero de 2027, 10:00"], ["Lugar", "Sala o videollamada"], ["Asisten", "Nombres"], ["No pueden venir", "Nombres"]], 'data-borders="rows"', false)}
<h2>Temas tratados</h2><h3>1. Primer tema</h3><p>Qué se habló, en pocas líneas.</p><h3>2. Segundo tema</h3><p>Qué se habló, en pocas líneas.</p>
<h2>Decisiones</h2>${box("#e5dcfa", `${list(["Primera decisión tomada.", "Segunda decisión tomada."])}`)}
<h2>Tareas pendientes</h2>${tasks(["Tarea, persona responsable y fecha", "Tarea, persona responsable y fecha", "Fijar la próxima reunión"])}`,
  },
  {
    id: "plan",
    label: "Plan de proyecto",
    group: "Trabajo",
    name: "Plan de proyecto",
    setup: page({ font: font("DM Sans"), titles: font("Roboto Slab"), accent: "#1c6b45", numbers: true }),
    html: `${p("label", "Plan de proyecto")}${p("title", "Nombre del proyecto")}${p("lead", "Qué queremos conseguir, para quién y para cuándo, en una sola frase.")}
<h2>Objetivos</h2>${list(["Un resultado que se pueda medir.", "Otro resultado que se pueda medir."])}
<h2>Fuera del proyecto</h2><p>Lo que no vamos a hacer, para evitar malentendidos.</p>
<h2>Fases</h2>${table([["Fase", "Qué se entrega", "Responsable", "Fecha"], ["Preparación", "Plan aprobado", "Nombre", "15 ene"], ["Desarrollo", "Primera versión", "Nombre", "28 feb"], ["Entrega", "Versión final", "Nombre", "31 mar"]], 'data-borders="rows" data-striped data-color="#1c6b45"')}
<h2>Riesgos</h2>${box("#fdf0b5", "<p><strong>Qué puede salir mal</strong> y qué haremos si pasa.</p>")}
<h2>Próximos pasos</h2>${tasks(["Aprobar este plan", "Reservar al equipo", "Primera reunión de seguimiento"])}`,
  },
  {
    id: "paper",
    label: "Trabajo de clase",
    group: "Estudios",
    name: "Trabajo",
    setup: page({ font: font("EB Garamond"), titles: font("EB Garamond"), accent: "#7d2540", numbers: true, margin: 28 }),
    html: `<p></p><p></p><p style="text-align: center" data-look="label">Asignatura · Centro de estudios</p><p style="text-align: center" data-look="title">Título del trabajo</p><p style="text-align: center" data-look="subtitle">Tu nombre y apellidos · Curso · Fecha</p>
<div data-page-break></div><p data-look="label">Índice</p><div data-toc></div><div data-page-break></div>
<h1>Introducción</h1><p>Presenta el tema, por qué es interesante y cómo está organizado el trabajo.</p>
<h1>Desarrollo</h1><h2>Primer apartado</h2><p>Una idea principal por párrafo, con un ejemplo o un dato que la apoye.</p>
<blockquote><p>Una cita textual de un autor, con su apellido, el año y la página.</p></blockquote>
<h2>Segundo apartado</h2><p>Compara, explica las causas o cuenta los hechos en orden.</p>
<h1>Conclusión</h1><p>Responde a la pregunta del principio con lo que has aprendido.</p>
<h1>Bibliografía</h1><p>Apellido, N. (año). <em>Título del libro</em>. Editorial.</p>`,
  },
  {
    id: "notes",
    label: "Apuntes",
    group: "Estudios",
    name: "Apuntes",
    setup: page({ font: font("Nunito"), titles: font("Caveat"), accent: "#c0392b", paper: "#fffdf5" }),
    html: `${p("title", "Tema de hoy")}${p("note", "Asignatura · Fecha")}
<h2>Ideas principales</h2>${list(["Primera idea, con <mark data-color=\"#fdf0b5\" style=\"background-color: #fdf0b5\">lo importante resaltado</mark>.", "Segunda idea.", "Tercera idea."])}
${box("#fbd9d5", "<p><strong>Para no olvidar:</strong> la definición o la fórmula que cae en el examen.</p>")}
<h2>Preguntas</h2>${table([["Pregunta", "Respuesta"], ["¿Qué es…?", ""], ["¿Por qué…?", ""], ["¿En qué se diferencian…?", ""]], 'data-borders="rows" data-color="#c0392b"')}
<h2>Para repasar</h2>${tasks(["Leer el capítulo", "Hacer los ejercicios", "Preguntar las dudas"])}`,
  },
  {
    id: "newsletter",
    label: "Boletín",
    group: "Personal",
    name: "Boletín",
    setup: page({ font: font("Poppins"), titles: font("Bebas Neue"), accent: "#b82f6b", margin: 18 }),
    html: `<p data-look="label" style="text-align: center">Número 1 · Enero de 2027</p><p data-look="title" style="text-align: center">El boletín del barrio</p>
<p data-look="subtitle" style="text-align: center">Lo que ha pasado este mes y lo que viene</p><hr>
<h1>La noticia principal</h1>${p("lead", "Cuenta lo más importante en el primer párrafo: qué, quién, cuándo y dónde.")}
<p>Después añade los detalles y alguna frase de las personas que han participado.</p>
${p("pull", "«Una frase que resuma cómo lo vivió alguien.»")}
<h2>En breve</h2>${list(["Una noticia corta.", "Otra noticia corta.", "Un agradecimiento."])}
${box("#fbd9e6", "<h3>Próximas fechas</h3><p><strong>10 de enero.</strong> Reunión de vecinos.</p><p><strong>24 de enero.</strong> Taller para niños.</p>")}`,
  },
  {
    id: "recipe",
    label: "Receta",
    group: "Personal",
    name: "Receta",
    setup: page({ font: font("Lora"), titles: font("Pacifico"), accent: "#c2571a", paper: "#fffaf3" }),
    html: `${p("title", "Nombre del plato")}${p("subtitle", "4 personas · 45 minutos · Fácil")}
${p("lead", "Por qué te gusta esta receta o de quién la aprendiste.")}
<h2>Ingredientes</h2>${tasks(["500 g de…", "2 cucharadas de aceite de oliva", "Sal y pimienta"])}
<h2>Pasos</h2><ol><li><p>Prepara y corta los ingredientes.</p></li><li><p>Cocina a fuego medio durante 20 minutos.</p></li><li><p>Deja reposar 5 minutos y sirve.</p></li></ol>
${box("#fde0cb", "<p><strong>Truco:</strong> lo que marca la diferencia en esta receta.</p>")}`,
  },
];
