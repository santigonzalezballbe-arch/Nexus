import type { Template } from "$lib/shell/gallery";
import { box, newSlide, table, type Box, type Color, type Deck, type Element, type Slide, type ThemeId } from "./deck";

interface DeckTemplate extends Template {
  deck: () => Deck;
}

// ---- Kinds of slides

type Place = [x: number, y: number, w: number, h: number];
const at = ([x, y, w, h]: Place, values: Partial<Box> = {}) => box({ x, y, w, h, ...values });
const words = (place: Place, text: string, size: number, values: Partial<Box> = {}) => at(place, { text, size, ...values });
const shape = (place: Place, kind: Box["shape"], fill: Color, values: Partial<Box> = {}) => at(place, { shape: kind, fill, ...values });
const slide = (notes: string, elements: Element[], background: Color = "background"): Slide => ({ ...newSlide(elements), notes, background });
const title = (text: string) => words([56, 34, 848, 64], text, 34, { bold: true, valign: "middle" });

/** Three covers, so that the templates do not all begin the same. */
const covers = {
  bar: (name: string, about: string) => [
    shape([0, 0, 28, 540], "rect", "accent"),
    words([84, 150, 780, 160], name, 60, { bold: true, valign: "bottom" }),
    words([84, 324, 780, 60], about, 24, { color: "muted" }),
  ],
  circles: (name: string, about: string) => [
    shape([610, -120, 480, 480], "ellipse", "soft"),
    shape([770, 270, 230, 230], "ellipse", "accent"),
    words([56, 170, 640, 170], name, 58, { bold: true, valign: "bottom" }),
    words([56, 354, 600, 60], about, 24, { color: "muted" }),
  ],
  full: (name: string, about: string) => [
    shape([0, 0, 960, 540], "rect", "accent"),
    shape([0, 430, 960, 110], "rect", "text"),
    words([64, 130, 832, 190], name, 64, { bold: true, valign: "middle", align: "center", color: "background" }),
    words([64, 458, 832, 54], about, 22, { align: "center", valign: "middle", color: "background" }),
  ],
};
const cover = (kind: keyof typeof covers, name: string, about: string, notes = "Preséntate en una frase y di qué se van a llevar.") => slide(notes, covers[kind](name, about));

const index = (items: string[]) =>
  slide("Pasa rápido por aquí. Solo sirve para que sepan qué viene.", [
    title("Índice"),
    ...items.flatMap((text, i) => {
      const y = 128 + i * 66;
      return [
        shape([64, y, 46, 46], "ellipse", "accent", { text: String(i + 1), size: 18, bold: true, align: "center", valign: "middle", color: "background" }),
        words([128, y, 760, 46], text, 24, { valign: "middle" }),
      ];
    }),
  ]);
const list = (name: string, items: string[], notes = "") =>
  slide(notes, [title(name), words([56, 124, 848, 360], items.join("\n"), 26, { bullets: true })]);
const compare = (name: string, [left, right]: [string, string[]][], notes = "") =>
  slide(notes, [
    title(name),
    ...[left, right].flatMap(([label, items], i) => {
      const x = 56 + i * 436;
      return [
        shape([x, 124, 412, 356], "round", "soft"),
        words([x + 20, 140, 372, 48], label, 24, { bold: true, color: "accent", valign: "middle" }),
        words([x + 20, 196, 372, 270], items.join("\n"), 20, { bullets: true }),
      ];
    }),
  ]);
const cards = (name: string, items: [string, string][], notes = "") => {
  const w = (848 - (items.length - 1) * 24) / items.length;
  return slide(notes, [
    title(name),
    ...items.flatMap(([label, about], i) => {
      const x = 56 + i * (w + 24);
      return [
        shape([x, 140, w, 300], "round", "soft"),
        shape([x + 24, 166, 44, 6], "rect", "accent"),
        words([x + 16, 186, w - 32, 70], label, 24, { bold: true, valign: "middle" }),
        words([x + 16, 262, w - 32, 160], about, 18, { color: "muted" }),
      ];
    }),
  ]);
};
const figures = (name: string, items: [string, string][], notes = "Di qué hay detrás de cada cifra, no solo la cifra.") => {
  const w = 848 / items.length;
  return slide(notes, [
    title(name),
    ...items.flatMap(([number, about], i) => [
      words([56 + i * w, 170, w, 120], number, 66, { bold: true, align: "center", valign: "middle", color: "accent" }),
      words([66 + i * w, 300, w - 20, 100], about, 20, { align: "center", color: "muted" }),
    ]),
  ]);
};
const path = (name: string, items: [string, string][], notes = "") => {
  const w = 848 / items.length;
  return slide(notes, [
    title(name),
    at([56 + w / 2, 216, 848 - w, 0], { shape: "line", stroke: "accent" }),
    ...items.flatMap(([when, what], i) => [
      shape([56 + i * w + w / 2 - 12, 204, 24, 24], "ellipse", "accent"),
      words([56 + i * w, 142, w, 44], when, 20, { bold: true, align: "center", valign: "middle" }),
      words([62 + i * w, 246, w - 12, 150], what, 18, { align: "center", color: "muted" }),
    ]),
  ]);
};
const quote = (text: string, who: string) =>
  slide("Haz una pausa después de leerla.", [
    words([80, 60, 160, 140], "“", 160, { bold: true, color: "accent" }),
    words([100, 170, 760, 190], text, 36, { valign: "middle" }),
    words([100, 380, 760, 44], who, 20, { color: "muted" }),
  ]);
const grid = (name: string, cells: string[][], notes = "") =>
  slide(notes, [title(name), { ...table(cells.length, cells[0].length), x: 56, y: 130, w: 848, h: cells.length * 54, cells }]);
const section = (number: string, name: string) =>
  slide("", [
    shape([0, 0, 960, 540], "rect", "soft"),
    words([64, 150, 300, 90], number, 64, { bold: true, color: "accent", valign: "bottom" }),
    words([64, 250, 832, 100], name, 48, { bold: true }),
  ]);
const end = (text: string, contact: string) =>
  slide("Deja esta diapositiva puesta durante las preguntas.", [
    shape([0, 0, 960, 540], "rect", "accent"),
    words([64, 170, 832, 120], text, 56, { bold: true, align: "center", valign: "middle", color: "background" }),
    words([64, 310, 832, 50], contact, 22, { align: "center", color: "background" }),
  ]);

const make = (theme: ThemeId, slides: () => Slide[]) => (): Deck => ({ theme, slides: slides() });

// ---- Templates

export const templates: DeckTemplate[] = [
  { id: "blank", label: "En blanco", group: "Trabajo", name: "", deck: () => ({ theme: "paper", slides: [] }) },
  {
    id: "propuesta", label: "Propuesta a un cliente", group: "Trabajo", name: "Propuesta",
    deck: make("ocean", () => [
      cover("bar", "Propuesta para [cliente]", "Tu empresa, enero de 2027"),
      index(["Qué necesitas", "Qué proponemos", "Cómo lo haremos", "Cuánto cuesta"]),
      list("Qué necesitas", ["Describe su problema con sus palabras", "Qué les cuesta hoy no resolverlo", "Qué cambiaría si estuviera resuelto"], "Empieza por ellos, no por ti."),
      cards("Qué proponemos", [["Primera parte", "Qué incluye y qué consigue."], ["Segunda parte", "Qué incluye y qué consigue."], ["Tercera parte", "Qué incluye y qué consigue."]]),
      path("Cómo lo haremos", [["Semana 1", "Reunión y objetivos"], ["Semanas 2 y 3", "Primera versión"], ["Semana 4", "Cambios"], ["Semana 5", "Entrega"]]),
      grid("Cuánto cuesta", [["Concepto", "Incluye", "Precio"], ["Básico", "Lo imprescindible", "1.200 €"], ["Completo", "Todo lo anterior y formación", "2.100 €"], ["Mantenimiento", "Un mes de ayuda", "150 €"]]),
      end("¿Empezamos?", "nombre@ejemplo.com, 600 000 000"),
    ]),
  },
  {
    id: "resultados", label: "Informe de resultados", group: "Trabajo", name: "Resultados",
    deck: make("paper", () => [
      cover("circles", "Resultados del trimestre", "Equipo, fecha"),
      figures("En resumen", [["+18 %", "ventas respecto al trimestre anterior"], ["312", "clientes nuevos"], ["4,6", "valoración media sobre 5"]]),
      compare("Qué fue bien y qué no", [["Bien", ["Un logro, con su cifra", "Otro logro", "Algo que repetiremos"]], ["A mejorar", ["Algo que no salió", "Por qué pasó", "Qué haremos distinto"]]]),
      grid("Por canal", [["Canal", "Objetivo", "Real", "Diferencia"], ["Tienda", "40.000 €", "43.500 €", "+9 %"], ["Web", "25.000 €", "31.200 €", "+25 %"], ["Mayorista", "20.000 €", "18.100 €", "-9 %"]]),
      list("Próximo trimestre", ["Primera prioridad y quién la lleva", "Segunda prioridad y quién la lleva", "Qué necesitamos para conseguirlo"]),
      end("Gracias", "¿Preguntas?"),
    ]),
  },
  {
    id: "idea", label: "Presentar una idea", group: "Trabajo", name: "Mi idea",
    deck: make("ink", () => [
      cover("circles", "Nombre de la idea", "Qué es, en una sola frase"),
      list("El problema", ["Quién lo tiene", "Cada cuánto le pasa", "Cómo lo resuelve hoy, y por qué no basta"]),
      cards("La solución", [["Más rápido", "Explica cuánto, con un ejemplo."], ["Más barato", "Compara con lo que pagan hoy."], ["Más fácil", "Cuenta qué pasos desaparecen."]]),
      figures("El mercado", [["2 M", "personas con este problema"], ["40 €", "gasto medio al año"], ["3 %", "que queremos alcanzar"]]),
      path("Qué viene ahora", [["Hoy", "Primera versión"], ["Marzo", "Cien usuarios"], ["Junio", "Primeros ingresos"], ["Diciembre", "Mil clientes"]]),
      grid("El equipo", [["Nombre", "Qué hace", "Experiencia"], ["Nombre", "Producto", "Qué ha hecho antes"], ["Nombre", "Tecnología", "Qué ha hecho antes"]]),
      end("Qué pedimos", "Di la cantidad o la ayuda que necesitas, y para qué"),
    ]),
  },
  {
    id: "reunion", label: "Reunión de equipo", group: "Trabajo", name: "Reunión",
    deck: make("forest", () => [
      cover("bar", "Reunión de equipo", "Fecha, 30 minutos"),
      index(["Cómo vamos", "Qué nos frena", "Decisiones de hoy", "Quién hace qué"]),
      compare("Cómo vamos", [["Hecho", ["Tarea terminada", "Tarea terminada"]], ["En curso", ["Tarea y fecha prevista", "Tarea y fecha prevista"]]]),
      list("Qué nos frena", ["El bloqueo, y a quién afecta", "Qué haría falta para resolverlo"]),
      grid("Quién hace qué", [["Tarea", "Responsable", "Para cuándo"], ["Primera tarea", "Nombre", "Viernes"], ["Segunda tarea", "Nombre", "Lunes"], ["Tercera tarea", "Nombre", "Día 15"]]),
    ]),
  },
  {
    id: "trabajo", label: "Trabajo de clase", group: "Estudios", name: "Trabajo de clase",
    deck: make("plum", () => [
      cover("full", "Título del trabajo", "Tu nombre, asignatura, curso"),
      index(["Introducción", "Desarrollo", "Ejemplo", "Conclusiones", "Fuentes"]),
      list("Introducción", ["De qué trata el trabajo", "Por qué es interesante", "Qué pregunta quieres responder"]),
      section("1", "Desarrollo"),
      compare("Dos puntos de vista", [["El primero", ["Quién lo defiende", "En qué se basa"]], ["El segundo", ["Quién lo defiende", "En qué se basa"]]]),
      quote("Una cita breve de una de tus fuentes.", "Autor, obra, año"),
      list("Conclusiones", ["La respuesta a tu pregunta", "Qué has aprendido", "Qué quedaría por investigar"]),
      list("Fuentes", ["Apellido, N. (año). Título del libro. Editorial.", "Apellido, N. (año). Título del artículo. Dirección web."]),
    ]),
  },
  {
    id: "clase", label: "Dar una clase", group: "Estudios", name: "Clase",
    deck: make("ocean", () => [
      cover("circles", "Tema de hoy", "Asignatura, curso", "Empieza con una pregunta que puedan contestar todos."),
      list("Al terminar sabrás", ["Explicar la idea principal", "Resolver un ejercicio sencillo", "Reconocer el error más común"]),
      cards("Tres ideas", [["Primera", "Defínela en una frase."], ["Segunda", "Relaciónala con la primera."], ["Tercera", "Pon un ejemplo cercano."]]),
      path("Paso a paso", [["1", "Lee el enunciado"], ["2", "Escribe los datos"], ["3", "Elige el método"], ["4", "Comprueba"]]),
      section("?", "Ahora tú: resuelve este ejercicio"),
      list("Para casa", ["Ejercicios de la página…", "Fecha de entrega", "Dónde preguntar dudas"]),
    ]),
  },
  {
    id: "fotos", label: "Celebración con fotos", group: "Personal", name: "Celebración",
    deck: make("plum", () => {
      const photo = (place: Place) => shape(place, "round", "soft", { text: "Pon aquí una foto", size: 18, align: "center", valign: "middle", color: "muted" });
      return [
        cover("full", "Feliz cumpleaños, [nombre]", "De parte de todos"),
        slide("Añade tus fotos con el botón Imagen y borra los recuadros.", [title("Cómo empezó todo"), photo([56, 124, 412, 360]), photo([492, 124, 412, 168]), photo([492, 316, 412, 168])]),
        slide("", [title("Los mejores momentos"), photo([56, 124, 267, 300]), photo([347, 124, 267, 300]), photo([638, 124, 266, 300]), words([56, 440, 848, 50], "Escribe un recuerdo de cada foto.", 20, { align: "center", color: "muted" })]),
        quote("Una frase que siempre dice, y que todos reconocemos.", "Quién la dice"),
        end("¡Por muchos más!", "Firmad todos aquí"),
      ];
    }),
  },
  {
    id: "viaje", label: "Contar un viaje", group: "Personal", name: "Viaje",
    deck: make("forest", () => [
      cover("circles", "Nuestro viaje a [lugar]", "Cuándo y con quién"),
      path("La ruta", [["Día 1", "Llegada"], ["Día 2", "La ciudad"], ["Día 3", "La montaña"], ["Día 4", "La playa"], ["Día 5", "Vuelta"]]),
      cards("Lo que más nos gustó", [["Un sitio", "Por qué volveríamos."], ["Una comida", "Dónde y qué pedir."], ["Una sorpresa", "Lo que no esperábamos."]]),
      figures("En cifras", [["5", "días"], ["640", "kilómetros"], ["212", "fotos"]]),
      list("Si vas tú", ["Mejor época para ir", "Qué llevar en la maleta", "Qué no merece la pena"]),
    ]),
  },
];
