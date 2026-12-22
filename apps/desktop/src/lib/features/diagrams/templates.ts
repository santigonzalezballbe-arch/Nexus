import type { Template } from "$lib/shell/gallery";
import { arrange, type Order } from "./arrange";
import { fit, LINE_COLOR, measure, newId, newLink, relations, type Diagram, type Item, type Kind, type Link } from "./diagram";

interface DiagramTemplate extends Template {
  diagram: () => Diagram;
}

const [WHITE, BLUE, GREEN, YELLOW, ORANGE, TEAL, VIOLET, PINK, GRAY] = ["#ffffff", "#d9e5fd", "#d2f0dc", "#fdf0b5", "#fde0cb", "#cdeef1", "#e5dcfa", "#fbd9e6", "#e8e9ec"];
const STRONG = ["#2a5fd0", "#1f8a54", "#c2571a", "#6d4bc3", "#0f7f8c", "#b82f6b"];

/** Writes a diagram with short names for its shapes. */
class Sketch {
  items: Item[] = [];
  links: Link[] = [];
  #ids = new Map<string, string>();

  add(name: string, kind: Kind, text: string, fill: string | null, w: number, h: number, values: Partial<Item> = {}) {
    const item = fit({ id: newId(), kind, x: 0, y: 0, w, h, text, fill, ...values });
    this.#ids.set(name, item.id);
    this.items.push(item);
    return this;
  }
  class(name: string, attributes: string[], methods: string[], fill = BLUE, stereotype?: string) {
    return this.add(name, "class", name, fill, 170, 0, { sections: [attributes.join("\n"), methods.join("\n")], ...(stereotype && { stereotype }) });
  }
  entity(name: string, columns: string[], fill = GREEN) {
    return this.add(name, "entity", name, fill, 180, 0, { sections: [columns.join("\n")] });
  }
  link(from: string, to: string, text = "", values: Partial<Link> | string = {}) {
    const style = typeof values === "string" ? relation(values) : values;
    this.links.push(newLink({ item: this.#ids.get(from)! }, { item: this.#ids.get(to)! }, { text, ...style }));
    return this;
  }
  /** Links each shape with the next one. */
  chain(...names: string[]) {
    for (const [i, name] of names.slice(1).entries()) this.link(names[i], name);
    return this;
  }
  at(places: Record<string, [x: number, y: number]>) {
    for (const [name, [x, y]] of Object.entries(places)) {
      const item = this.items.find((i) => i.id === this.#ids.get(name))!;
      [item.x, item.y] = [x, y];
    }
    return this;
  }
  done = (flow: Diagram["flow"] = "down"): Diagram => ({ flow, items: this.items, links: this.links });
  arranged = (order: Order) => arrange(this.done(), order);
}
const relation = (label: string): Partial<Link> => {
  const { label: _, ...style } = relations.flatMap((g) => g.relations).find((r) => r.label === label)!;
  return style;
};
const counts = (label: string, fromText: string, toText: string): Partial<Link> => ({ ...relation(label), fromText, toText });

function mindMap(center: string, branches: [string, string[]][]): Diagram {
  const s = new Sketch().add("center", "round", center, "#1b1c1f", 190, 64, { bold: true, size: 17 });
  for (const [i, [name, ideas]] of branches.entries()) {
    const color = STRONG[i % STRONG.length];
    const look: Partial<Link> = { route: "curve", end: "none", color };
    s.add(name, "pill", name, color, 150, 40, { bold: true }).link("center", name, "", look);
    for (const idea of ideas) s.add(`${name}/${idea}`, "text", idea, null, Math.ceil(measure(idea, 14)) + 22, 30).link(name, `${name}/${idea}`, "", look);
  }
  return s.arranged("around");
}

const software: DiagramTemplate[] = [
  {
    id: "clases", label: "Diagrama de clases", group: "Programación y datos", name: "Diagrama de clases",
    diagram: () =>
      new Sketch()
        .class("Persona", ["# nombre: String", "# email: String"], ["+ contactar(): void"], TEAL, "«abstracta»")
        .class("Cliente", ["- direccion: String"], ["+ comprar(p: Pedido): void"])
        .class("Empleado", ["- puesto: String", "- salario: double"], ["+ prepararPedido(): void"])
        .class("Pedido", ["- fecha: Date", "- estado: Estado"], ["+ total(): double", "+ cancelar(): void"])
        .class("LineaPedido", ["- cantidad: int", "- precio: double"], ["+ subtotal(): double"])
        .class("Producto", ["- nombre: String", "- precio: double", "- unidades: int"], ["+ hayUnidades(): boolean"])
        .add("Estado", "class", "Estado", ORANGE, 150, 0, { stereotype: "«enumeración»", sections: ["PENDIENTE\nENVIADO\nENTREGADO"] })
        .link("Cliente", "Persona", "", "Herencia")
        .link("Empleado", "Persona", "", "Herencia")
        .link("Cliente", "Pedido", "hace", counts("Asociación", "1", "0..*"))
        .link("Empleado", "Pedido", "prepara", counts("Asociación", "1", "0..*"))
        .link("Pedido", "LineaPedido", "", counts("Composición", "1", "1..*"))
        .link("Pedido", "Estado", "", "Dependencia")
        .link("LineaPedido", "Producto", "", counts("Asociación", "0..*", "1"))
        .arranged("down"),
  },
  {
    id: "interfaz", label: "Interfaz y sus clases", group: "Programación y datos", name: "Interfaz y clases",
    diagram: () =>
      new Sketch()
        .class("MedioDePago", [], ["+ pagar(importe: double): boolean", "+ devolver(id: String): void"], VIOLET, "«interfaz»")
        .class("Tarjeta", ["- numero: String", "- caducidad: Date"], ["+ pagar(importe: double): boolean"])
        .class("Transferencia", ["- iban: String"], ["+ pagar(importe: double): boolean"])
        .class("Efectivo", ["- entregado: double"], ["+ cambio(): double"])
        .class("Caja", ["- medio: MedioDePago"], ["+ cobrar(p: Pedido): void"], GREEN)
        .link("Tarjeta", "MedioDePago", "", "Implementación")
        .link("Transferencia", "MedioDePago", "", "Implementación")
        .link("Efectivo", "MedioDePago", "", "Implementación")
        .link("Caja", "MedioDePago", "usa", "Agregación")
        .arranged("down"),
  },
  {
    id: "tablas", label: "Tablas de una base de datos", group: "Programación y datos", name: "Base de datos",
    diagram: () =>
      new Sketch()
        .entity("socios", ["PK id: int", "nombre: varchar", "email: varchar", "alta: date"])
        .entity("prestamos", ["PK id: int", "FK socio_id: int", "FK ejemplar_id: int", "desde: date", "hasta: date"], YELLOW)
        .entity("ejemplares", ["PK id: int", "FK libro_id: int", "estado: varchar"], BLUE)
        .entity("libros", ["PK id: int", "FK autor_id: int", "titulo: varchar", "isbn: varchar"], BLUE)
        .entity("autores", ["PK id: int", "nombre: varchar"], BLUE)
        .link("socios", "prestamos", "", "Uno a cero o muchos")
        .link("ejemplares", "prestamos", "", "Uno a cero o muchos")
        .link("libros", "ejemplares", "", "Uno a muchos")
        .link("autores", "libros", "", "Uno a muchos")
        .arranged("right"),
  },
  {
    id: "secuencia", label: "Diagrama de secuencia", group: "Programación y datos", name: "Secuencia",
    diagram: () => {
      const s = new Sketch();
      const names = ["Usuario", "Página web", "Servidor", "Base de datos"];
      for (const [i, name] of names.entries()) s.add(name, "lifeline", name, i ? BLUE : GREEN, 140, 430).at({ [name]: [i * 210, 0] });
      const messages: [string, string, string, boolean?][] = [
        ["Usuario", "Página web", "Escribe su correo y su clave"], ["Página web", "Servidor", "Entrar"], ["Servidor", "Base de datos", "Buscar usuario"], ["Base de datos", "Servidor", "Datos del usuario", true],
        ["Servidor", "Servidor", "Comprobar clave"], ["Servidor", "Página web", "Sesión iniciada", true], ["Página web", "Usuario", "Muestra su cuenta", true],
      ];
      for (const [i, [from, to, text, back]] of messages.entries()) s.link(from, to, text, { line: back ? "dashed" : "solid", end: back ? "arrow" : "filled", route: "straight" });
      for (const [i, link] of s.links.entries()) link.from.at = link.to.at = 90 + i * 46;
      return s.done("right");
    },
  },
  {
    id: "casos", label: "Casos de uso", group: "Programación y datos", name: "Casos de uso",
    diagram: () => {
      const s = new Sketch()
        .add("sistema", "frame", "Tienda en línea", GRAY, 480, 440, { bold: true })
        .add("cliente", "actor", "Cliente", null, 70, 100)
        .add("empleado", "actor", "Empleado", null, 70, 100);
      const line = { ...relation("Línea"), route: "straight" as const };
      const include = { ...relation("Dependencia"), route: "straight" as const };
      for (const [id, text] of [["buscar", "Buscar productos"], ["comprar", "Comprar"], ["pagar", "Pagar"], ["stock", "Actualizar el inventario"], ["enviar", "Enviar pedidos"]]) s.add(id, "ellipse", text, BLUE, 170, 64);
      return s
        .at({ sistema: [160, 0], cliente: [0, 130], empleado: [730, 230], buscar: [185, 60], comprar: [185, 190], pagar: [450, 90], stock: [450, 235], enviar: [320, 350] })
        .link("cliente", "buscar", "", line).link("cliente", "comprar", "", line)
        .link("comprar", "pagar", "«incluye»", include)
        .link("empleado", "stock", "", line).link("empleado", "enviar", "", line)
        .done("right");
    },
  },
  {
    id: "estados", label: "Estados de un pedido", group: "Programación y datos", name: "Estados",
    diagram: () => {
      const s = new Sketch().add("inicio", "ellipse", "", "#1b1c1f", 26, 26);
      for (const [id, fill] of [["Pendiente", YELLOW], ["Pagado", BLUE], ["Enviado", BLUE], ["Entregado", GREEN], ["Cancelado", PINK]]) s.add(id, "round", id, fill, 130, 52);
      s.link("inicio", "Pendiente").link("Pendiente", "Pagado", "pagar").link("Pagado", "Enviado", "enviar").link("Enviado", "Entregado", "entregar")
        .link("Pendiente", "Cancelado", "cancelar").link("Pagado", "Cancelado", "devolver")
        .at({ inicio: [0, 13], Pendiente: [90, 0], Pagado: [310, 0], Enviado: [530, 0], Entregado: [750, 0], Cancelado: [310, 140] });
      s.links[4].from.side = "bottom";
      s.links[4].to.side = "left";
      return s.done("right");
    },
  },
  {
    id: "sistema", label: "Partes de un sistema", group: "Programación y datos", name: "Sistema",
    diagram: () =>
      new Sketch()
        .add("nube", "frame", "Servidores", GRAY, 440, 330, { bold: true })
        .add("web", "component", "Página web", BLUE, 160, 64).add("movil", "component", "App del móvil", BLUE, 160, 64)
        .add("api", "component", "Servicio principal", VIOLET, 170, 64).add("avisos", "component", "Avisos", VIOLET, 150, 64)
        .add("datos", "database", "Pedidos", TEAL, 120, 88).add("copias", "database", "Copias", TEAL, 120, 88)
        .add("correo", "cloud", "Correo", WHITE, 140, 90)
        .at({ web: [0, 40], movil: [0, 200], nube: [240, 0], api: [270, 120], avisos: [500, 60], datos: [510, 210], copias: [740, 210], correo: [740, 46] })
        .link("web", "api").link("movil", "api").link("api", "avisos").link("api", "datos").link("datos", "copias", "", "Flecha discontinua").link("avisos", "correo")
        .done("right"),
  },
];

const work: DiagramTemplate[] = [
  {
    id: "flujo", label: "Diagrama de flujo", group: "Trabajo", name: "Diagrama de flujo",
    diagram: () => {
      const s = new Sketch()
        .add("inicio", "pill", "Llega un pedido", GREEN, 160, 48).add("hay", "diamond", "¿Hay unidades?", YELLOW, 190, 110)
        .add("preparar", "rect", "Preparar el paquete", BLUE, 170, 60).add("pedir", "rect", "Pedir al proveedor", BLUE, 170, 60)
        .add("avisar", "document", "Avisar al cliente", ORANGE, 170, 76).add("enviar", "rect", "Enviar", BLUE, 170, 60).add("fin", "pill", "Pedido entregado", GREEN, 160, 48)
        .at({ inicio: [115, 0], hay: [100, 100], preparar: [110, 270], pedir: [390, 125], avisar: [390, 262], enviar: [110, 390], fin: [115, 510] })
        .chain("inicio", "hay").link("hay", "preparar", "Sí").link("hay", "pedir", "No").chain("pedir", "avisar").link("avisar", "preparar").chain("preparar", "enviar", "fin");
      s.links[2].from.side = "right";
      s.links[2].to.side = "left";
      return s.done();
    },
  },
  {
    id: "carriles", label: "Proceso por departamentos", group: "Trabajo", name: "Proceso",
    diagram: () => {
      const s = new Sketch();
      for (const [i, [name, fill]] of [["Cliente", GREEN], ["Ventas", BLUE], ["Almacén", ORANGE]].entries()) s.add(name, "frame", name, fill, 900, 140, { bold: true }).at({ [name]: [0, i * 148] });
      s.add("pide", "pill", "Hace el pedido", GREEN, 140, 48).add("revisa", "rect", "Revisa el pedido", BLUE, 140, 56).add("ok", "diamond", "¿Correcto?", YELLOW, 140, 90)
        .add("prepara", "rect", "Prepara el paquete", ORANGE, 150, 56).add("envia", "rect", "Lo envía", ORANGE, 130, 56).add("recibe", "pill", "Recibe el pedido", GREEN, 150, 48)
        .at({ pide: [40, 58], revisa: [40, 204], ok: [260, 187], prepara: [455, 352], envia: [680, 352], recibe: [670, 58] })
        .chain("pide", "revisa").link("revisa", "ok").link("ok", "prepara", "Sí").link("ok", "pide", "No").chain("prepara", "envia", "recibe");
      s.links[2].to.side = "left";
      s.links[3].to.side = "right";
      return s.done();
    },
  },
  {
    id: "organigrama", label: "Organigrama", group: "Trabajo", name: "Organigrama",
    diagram: () => {
      const s = new Sketch().add("d", "round", "Nombre\nDirección", "#1b1c1f", 170, 60, { bold: true });
      const line = relation("Línea");
      for (const [i, [area, people]] of ([["Ventas", 2], ["Producto", 2], ["Administración", 1]] as const).entries()) {
        s.add(area, "round", `Nombre\n${area}`, STRONG[i], 160, 56).link("d", area, "", line);
        for (let p = 0; p < people; p++) s.add(`${area}${p}`, "round", "Nombre\nPuesto", [BLUE, GREEN, ORANGE][i], 130, 52).link(area, `${area}${p}`, "", line);
      }
      return s.arranged("down");
    },
  },
  {
    id: "dafo", label: "Análisis DAFO", group: "Trabajo", name: "DAFO",
    diagram: () => {
      const s = new Sketch();
      const parts: [string, string, string, string][] = [["Debilidades", PINK, "Qué hacemos peor que otros", "Qué nos falta"], ["Amenazas", ORANGE, "Qué puede perjudicarnos", "Qué hace la competencia"], ["Fortalezas", GREEN, "Qué hacemos mejor que nadie", "Qué valoran los clientes"], ["Oportunidades", BLUE, "Qué cambio podemos aprovechar", "Qué piden y nadie ofrece"]];
      for (const [i, [name, fill, ...ideas]] of parts.entries()) {
        const [x, y] = [(i % 2) * 380, Math.floor(i / 2) * 260];
        s.add(name, "frame", name, fill, 360, 240, { bold: true, size: 17 }).at({ [name]: [x, y] });
        for (const [j, idea] of ideas.entries()) s.add(`${name}${j}`, "note", idea, YELLOW, 150, 90).at({ [`${name}${j}`]: [x + 20 + j * 170, y + 80] });
      }
      return s.done();
    },
  },
];

const ideas: DiagramTemplate[] = [
  {
    id: "mapa", label: "Mapa mental", group: "Ideas y estudio", name: "Mapa mental",
    diagram: () => mindMap("Mi proyecto", [["Objetivo", ["Qué quiero lograr", "Para cuándo"]], ["Personas", ["Quién ayuda", "Quién decide"]], ["Dinero", ["Cuánto cuesta", "De dónde sale"]], ["Tareas", ["Lo primero", "Lo que puede esperar"]], ["Riesgos", ["Qué puede fallar", "Plan B"]]]),
  },
  {
    id: "esquema", label: "Esquema de un tema", group: "Ideas y estudio", name: "Esquema",
    diagram: () => {
      const s = new Sketch().add("t", "round", "La célula", "#0f7f8c", 160, 56, { bold: true, size: 17 });
      const parts: [string, string, string[]][] = [["Procariota", ORANGE, ["Sin núcleo", "Bacterias"]], ["Eucariota", BLUE, ["Animal: sin pared", "Vegetal: con pared y cloroplastos"]]];
      for (const [name, fill, points] of parts) {
        s.add(name, "round", name, fill, 150, 48, { bold: true }).link("t", name, "puede ser");
        for (const point of points) s.add(point, "rect", point, WHITE, 150, 48).link(name, point);
      }
      return s.arranged("down");
    },
  },
  {
    id: "familia", label: "Árbol genealógico", group: "Ideas y estudio", name: "Familia",
    diagram: () => {
      const s = new Sketch();
      const people: [string, string, number, number][] = [["Abuelo", BLUE, 0, 0], ["Abuela", PINK, 170, 0], ["Abuelo ", BLUE, 400, 0], ["Abuela ", PINK, 570, 0], ["Padre", BLUE, 85, 150], ["Madre", PINK, 485, 150], ["Hermano", BLUE, 175, 300], ["Yo", GREEN, 285, 300], ["Hermana", PINK, 395, 300]];
      for (const [name, fill, x, y] of people) s.add(name, "round", name.trim(), fill, name === "Yo" ? 100 : 100 + (y ? 0 : 30), 52, { bold: name === "Yo" }).at({ [name]: [x, y] });
      const line = relation("Línea");
      for (const [a, b] of [["Abuelo", "Padre"], ["Abuela", "Padre"], ["Abuelo ", "Madre"], ["Abuela ", "Madre"], ["Padre", "Hermano"], ["Padre", "Yo"], ["Padre", "Hermana"], ["Madre", "Hermano"], ["Madre", "Yo"], ["Madre", "Hermana"]]) s.link(a, b, "", line);
      return s.done();
    },
  },
  {
    id: "web", label: "Mapa de un sitio web", group: "Ideas y estudio", name: "Mapa del sitio web",
    diagram: () => {
      const s = new Sketch().add("Inicio", "rect", "Inicio", "#0b7480", 150, 50, { bold: true });
      const line = relation("Línea");
      for (const [page, fill, below] of [["Quiénes somos", TEAL, ["Equipo", "Historia"]], ["Servicios", BLUE, ["Servicio 1", "Servicio 2"]], ["Blog", VIOLET, ["Artículo"]], ["Contacto", GREEN, []]] as [string, string, string[]][]) {
        s.add(page, "rect", page, fill, 140, 46).link("Inicio", page, "", line);
        for (const name of below) s.add(name, "rect", name, WHITE, 110, 42).link(page, name, "", { ...line, color: LINE_COLOR });
      }
      return s.arranged("down");
    },
  },
];

export const templates: DiagramTemplate[] = [
  { id: "blank", label: "En blanco", group: software[0].group, name: "", diagram: () => ({ flow: "down", items: [], links: [] }) },
  ...software,
  ...work,
  ...ideas,
];
