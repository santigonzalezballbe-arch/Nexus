import { inkOn, mix } from "$lib/colors";
import type { Template } from "$lib/shell/gallery";
import type { ChartKind, Edit, FormatPatch, Range } from "./api";
import { parseRange } from "./cells";
import { COL_WIDTH, ROW_HEIGHT } from "./geometry";

interface SheetTemplate extends Template {
  edits: () => Edit[];
}

const euros: FormatPatch = { number: "currency" };
const whole: FormatPatch = { number: "currency", decimals: 0 };
const percent: FormatPatch = { number: "percent" };
const date: FormatPatch = { number: "date" };

/** Writes a sheet with the edits of the editor, so a template can do what the user can. */
class Plan {
  edits: Edit[] = [];
  sheet = 0;
  #charts = 0;
  #widths: number[] = [];

  constructor(readonly color: string) {}

  range = (at: string): Range => parseRange(at)!;
  /** Fills cells from one corner. Empty texts leave a cell alone. */
  put(at: string, rows: string[][]) {
    const { top, left } = this.range(at);
    const cells = rows.flatMap((row, r) => row.flatMap((raw, c) => (raw ? { row: top + r, col: left + c, raw } : [])));
    this.edits.push({ type: "set", sheet: this.sheet, cells });
    return this;
  }
  format(at: string, format: FormatPatch) {
    this.edits.push({ type: "format", sheet: this.sheet, range: this.range(at), format });
    return this;
  }
  title(text: string, note: string) {
    return this.put("A1", [[text], [note]])
      .format("A1", { bold: true, size: 22, color: this.color })
      .format("A2", { color: "#6b7280" })
      .heights([[0, 38]]);
  }
  widths(sizes: number[]) {
    this.#widths = sizes;
    this.edits.push({ type: "widths", sheet: this.sheet, sizes: sizes.map((size, col) => [col, size]) });
    return this;
  }
  heights(sizes: [number, number][]) {
    this.edits.push({ type: "heights", sheet: this.sheet, sizes });
    return this;
  }
  /** Gives a table its colors, and a filter if it is a list. */
  table(at: string, filter = false) {
    const range = this.range(at);
    this.edits.push({ type: "table", sheet: this.sheet, range, color: this.color, ink: inkOn(this.color), stripe: mix("#ffffff", this.color, 0.1) });
    if (filter) this.edits.push({ type: "filter", sheet: this.sheet, filter: { range, columns: [] } });
    return this;
  }
  total(at: string) {
    return this.format(at, { bold: true, bordersOn: 1, fill: mix("#ffffff", this.color, 0.2) });
  }
  /** A figure with its name above. */
  figure(at: string, name: string, formula: string, format: FormatPatch = {}) {
    const { top, left } = this.range(at);
    const cell = (row: number) => ({ top: row, left, bottom: row, right: left });
    this.put(at, [[name], [formula]]);
    this.edits.push(
      { type: "format", sheet: this.sheet, range: cell(top), format: { color: "#6b7280", align: "left" } },
      { type: "format", sheet: this.sheet, range: cell(top + 1), format: { bold: true, size: 18, align: "left", ...format } },
    );
    return this;
  }
  /** Places a chart with its corner in a cell. */
  chart(kind: ChartKind, title: string, data: string, at: string, width = 460, height = 280) {
    const { top, left } = this.range(at);
    const x = Array.from({ length: left }, (_, c) => this.#widths[c] ?? COL_WIDTH).reduce((a, b) => a + b, 0) + 12;
    // The title is taller than the other rows.
    const y = top * ROW_HEIGHT + 12;
    this.edits.push({ type: "putChart", sheet: this.sheet, chart: { id: 0, kind, title, range: this.range(data), x, y, width, height } });
    this.#charts++;
    return this;
  }
  freeze(rows: number, cols = 0) {
    this.edits.push({ type: "freeze", sheet: this.sheet, rows, cols });
    return this;
  }
  name(name: string) {
    this.edits.push({ type: "renameSheet", sheet: this.sheet, name });
    return this;
  }
  next(name: string) {
    this.edits.push({ type: "addSheet" });
    this.sheet++;
    this.#widths = [];
    return this.name(name);
  }
}
const make = (color: string, write: (plan: Plan) => Plan) => () => write(new Plan(color)).edits;
const months = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const rows = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const money: SheetTemplate[] = [
  {
    id: "presupuesto", label: "Presupuesto del mes", group: "Dinero", name: "Presupuesto",
    edits: make("#1f8a54", (p) =>
      p
        .name("Presupuesto")
        .widths([170, 110, 110, 110, 30])
        .title("Presupuesto del mes", "Cambia los números de «Previsto» y «Real». Lo demás se calcula solo.")
        .figure("A4", "Ingresos", "1850", whole)
        .figure("B4", "Gastos", "=SUMA(C8:C16)", whole)
        .figure("C4", "Te queda", "=A5-B5", whole)
        .put("A7", [
          ["Gasto", "Previsto", "Real", "Diferencia"],
          ...[["Vivienda", "650", "650"], ["Comida", "300", "327"], ["Luz, agua e Internet", "120", "108"], ["Transporte", "80", "74"], ["Salud", "40", "25"], ["Ropa", "60", "85"], ["Ocio", "120", "140"], ["Ahorro", "200", "200"], ["Otros", "50", "36"]].map(
            (row, i) => [...row, `=B${8 + i}-C${8 + i}`],
          ),
          ["Total", "=SUMA(B8:B16)", "=SUMA(C8:C16)", "=B17-C17"],
        ])
        .table("A7:D16")
        .total("A17:D17")
        .format("B8:D17", whole)
        .chart("column", "Previsto y real", "A7:C16", "F3", 520, 300)
        .chart("pie", "En qué se va", "A7:B16", "F15", 520, 260),
    ),
  },
  {
    id: "gastos", label: "Registro de gastos", group: "Dinero", name: "Gastos",
    edits: make("#0f7f8c", (p) =>
      p
        .name("Gastos")
        .widths([110, 210, 140, 110, 30, 140, 110])
        .title("Registro de gastos", "Apunta cada gasto en una fila. El resumen suma por categoría.")
        .put("A4", [
          ["Fecha", "Concepto", "Categoría", "Importe"],
          ["02/01/2027", "Supermercado", "Comida", "64,3"], ["03/01/2027", "Abono de transporte", "Transporte", "40"], ["05/01/2027", "Cena", "Ocio", "32,5"],
          ["08/01/2027", "Farmacia", "Salud", "12,8"], ["09/01/2027", "Supermercado", "Comida", "71,2"], ["12/01/2027", "Factura de la luz", "Casa", "58,9"],
          ["15/01/2027", "Cine", "Ocio", "16"], ["18/01/2027", "Gasolina", "Transporte", "45"], ["21/01/2027", "Detergente y limpieza", "Casa", "18,4"],
        ])
        .table("A4:D13", true)
        .format("A5:A200", date)
        .format("D5:D200", euros)
        .put("F4", [
          ["Categoría", "Total"],
          ...["Comida", "Casa", "Transporte", "Ocio", "Salud"].map((c, i) => [c, `=SUMAR.SI(C5:C200;F${5 + i};D5:D200)`]),
          ["Total", "=SUMA(G5:G9)"],
        ])
        .table("F4:G9")
        .total("F10:G10")
        .format("G5:G10", euros)
        .chart("pie", "Gasto por categoría", "F4:G9", "F12", 420, 250)
        .freeze(4),
    ),
  },
  {
    id: "factura", label: "Factura", group: "Dinero", name: "Factura",
    edits: make("#1b1c1f", (p) =>
      p
        .name("Factura")
        .widths([270, 90, 110, 120])
        .title("Factura", "Número 2027-001")
        .put("C1", [["Fecha", "=HOY()"], ["Vence", "=D1+30"]])
        .format("D1:D2", { ...date, align: "right" })
        .put("A4", [["De", "", "Para"], ["Tu nombre o empresa", "", "Nombre del cliente"], ["NIF", "", "NIF"], ["Dirección", "", "Dirección"]])
        .format("A4:C4", { bold: true })
        .put("A9", [
          ["Concepto", "Cantidad", "Precio", "Importe"],
          ["Diseño de la web", "1", "900"], ["Sesión de fotos", "2", "150"], ["Mantenimiento, por mes", "3", "40"],
        ])
        .put("D10", rows(10, 17).map((r) => [`=SI(B${r}="";"";B${r}*C${r})`]))
        .table("A9:D17")
        .format("C10:D17", euros)
        .put("C19", [["Base", "=SUMA(D10:D17)"], ["IVA", "=D19*B20"], ["Total", "=D19+D20"]])
        .put("B20", [["21%"]])
        .format("B20", percent)
        .format("D19:D21", euros)
        .total("C21:D21")
        .put("A23", [["Forma de pago: transferencia a ES00 0000 0000 0000 0000 0000"]])
        .format("A23", { color: "#6b7280" }),
    ),
  },
  {
    id: "prestamo", label: "Hipoteca o préstamo", group: "Dinero", name: "Préstamo",
    edits: make("#2a5fd0", (p) =>
      p
        .name("Préstamo")
        .widths([150, 120, 120, 120, 120, 30])
        .title("Préstamo", "Cambia los tres primeros datos y mira cómo queda la cuota.")
        .put("A4", [["Importe", "150000"], ["Interés anual", "3,2%"], ["Años", "25"], ["Cuota mensual", "=-PAGO(B5/12;B6*12;B4)"], ["Intereses en total", "=B7*B6*12-B4"]])
        .format("A4:A8", { bold: true })
        .format("B4", whole)
        .format("B5", { ...percent, decimals: 2 })
        .format("B7:B8", euros)
        .total("A7:B7")
        .put("A10", [
          ["Año", "Intereses", "Capital", "Pagado", "Pendiente"],
          ...rows(11, 40).map((r) => [
            r === 11 ? "1" : `=SI(A${r - 1}="";"";SI(A${r - 1}<$B$6;A${r - 1}+1;""))`,
            `=SI(A${r}="";"";D${r}-C${r})`,
            `=SI(A${r}="";"";${r === 11 ? "$B$4" : `E${r - 1}`}-E${r})`,
            `=SI(A${r}="";"";$B$7*12)`,
            `=SI(A${r}="";"";REDONDEAR($B$4*(1+$B$5/12)^(12*A${r})-$B$7*((1+$B$5/12)^(12*A${r})-1)/($B$5/12);2))`,
          ]),
        ])
        .table("A10:E40")
        .format("A11:A40", { align: "left" })
        .format("B11:E40", whole)
        .chart("column", "Intereses y capital de cada año", "A10:C35", "G3", 560, 300),
    ),
  },
];

const work: SheetTemplate[] = [
  {
    id: "ventas", label: "Ventas por mes", group: "Trabajo", name: "Ventas",
    edits: make("#c2571a", (p) =>
      p
        .name("Ventas")
        .widths([120, 100, 100, 100, 110, 100, 30])
        .title("Ventas del año", "Escribe las ventas de cada producto. Los totales y las gráficas se actualizan solos.")
        .figure("A4", "Total del año", "=SUMA(E8:E19)", whole)
        .figure("C4", "Media por mes", "=PROMEDIO(E8:E19)", whole)
        .figure("E4", "Mejor mes", "=INDICE(A8:A19;COINCIDIR(MAX(E8:E19);E8:E19;0))")
        .put("A7", [
          ["Mes", "Tienda", "Web", "Mayorista", "Total", "Cambio"],
          ...[[4200, 1800, 2600], [3900, 2100, 2400], [4600, 2300, 2900], [4800, 2500, 2700], [5100, 2900, 3100], [5600, 3200, 3000], [6100, 3500, 2800], [5200, 3100, 2100], [5400, 3600, 3300], [5700, 3900, 3500], [6900, 5200, 3900], [8300, 6100, 4200]].map(
            (row, i) => [months[i], ...row.map(String), `=SUMA(B${8 + i}:D${8 + i})`, i ? `=E${8 + i}/E${7 + i}-1` : ""],
          ),
        ])
        .table("A7:F19")
        .format("B8:E19", whole)
        .format("F8:F19", { ...percent, decimals: 1 })
        .format("E8:E19", { bold: true })
        .chart("line", "Ventas por canal", "A7:D19", "H3", 560, 290)
        .chart("column", "Por canal y mes", "A7:D19", "H15", 560, 280),
    ),
  },
  {
    id: "tareas", label: "Plan de proyecto", group: "Trabajo", name: "Plan de proyecto",
    edits: make("#6d4bc3", (p) =>
      p
        .name("Tareas")
        .widths([230, 120, 110, 110, 80, 120, 30, 120, 90])
        .title("Plan de proyecto", "Escribe el estado como Pendiente, En curso o Hecho.")
        .put("A4", [
          ["Tarea", "Responsable", "Empieza", "Termina", "Días", "Estado"],
          ...[["Definir el objetivo", "Ana", "11/01/2027", "13/01/2027", "Hecho"], ["Hablar con clientes", "Luis", "14/01/2027", "22/01/2027", "Hecho"], ["Primer boceto", "Ana", "25/01/2027", "29/01/2027", "En curso"], ["Presupuesto", "Marta", "25/01/2027", "27/01/2027", "En curso"], ["Desarrollo", "Luis", "01/02/2027", "26/02/2027", "Pendiente"], ["Pruebas", "Marta", "01/03/2027", "10/03/2027", "Pendiente"], ["Lanzamiento", "Ana", "15/03/2027", "15/03/2027", "Pendiente"]].map(
            ([task, who, from, to, state], i) => [task, who, from, to, `=D${5 + i}-C${5 + i}+1`, state],
          ),
        ])
        .table("A4:F11", true)
        .format("C5:D100", date)
        .put("H4", [["Estado", "Tareas"], ...["Pendiente", "En curso", "Hecho"].map((s, i) => [s, `=CONTAR.SI(F5:F100;H${5 + i})`]), ["Avance", "=SI.ERROR(I7/SUMA(I5:I7);0)"]])
        .table("H4:I7")
        .total("H8:I8")
        .format("I8", percent)
        .chart("pie", "Cómo va", "H4:I7", "H9", 380, 230)
        .freeze(4),
    ),
  },
  {
    id: "inventario", label: "Inventario", group: "Trabajo", name: "Inventario",
    edits: make("#a87900", (p) =>
      p
        .name("Inventario")
        .widths([90, 200, 120, 100, 100, 110, 120, 30])
        .title("Inventario", "Cuando quedan pocas unidades, la última columna te avisa.")
        .put("A4", [
          ["Código", "Producto", "Unidades", "Mínimo", "Coste", "Valor", "Aviso"],
          ...[["A-01", "Camiseta blanca", "42", "20", "6,5"], ["A-02", "Camiseta negra", "12", "20", "6,5"], ["B-01", "Sudadera", "18", "10", "14"], ["B-02", "Chaqueta", "4", "5", "32"], ["C-01", "Gorra", "60", "15", "4,2"], ["C-02", "Bolsa de tela", "85", "30", "2,1"], ["D-01", "Taza", "27", "25", "3,4"]].map(
            (row, i) => [...row, `=C${5 + i}*E${5 + i}`, `=SI(C${5 + i}<D${5 + i};"Pedir más";"Bien")`],
          ),
          ["", "Total", "=SUMA(C5:C11)", "", "", "=SUMA(F5:F11)", '=CONTAR.SI(G5:G11;"Pedir más")&" por pedir"'],
        ])
        .table("A4:G11", true)
        .total("A12:G12")
        .format("E5:F12", euros)
        .chart("bar", "Unidades y mínimo", "B4:D11", "I3", 480, 320)
        .freeze(4),
    ),
  },
];

const life: SheetTemplate[] = [
  {
    id: "notas", label: "Notas de clase", group: "Estudios y casa", name: "Notas",
    edits: make("#b82f6b", (p) =>
      p
        .name("Notas")
        .widths([170, 95, 95, 95, 95, 110, 30, 130, 90])
        .title("Notas de clase", "Los pesos de la fila 5 deben sumar 100 %.")
        .put("A4", [
          ["Alumno", "Examen 1", "Examen 2", "Trabajo", "Media", "Resultado"],
          ["Peso", "35%", "35%", "30%", "=SUMA(B5:D5)"],
          ...[["Alba Ruiz", "7,5", "8", "9"], ["Bruno Gil", "5", "4,5", "6"], ["Carla Sanz", "9", "9,5", "8,5"], ["Diego Mora", "3,5", "5", "4"], ["Elena Vidal", "6,5", "7", "8"], ["Hugo Peña", "8", "6,5", "7"]].map((row, i) => [
            ...row,
            `=SUMAPRODUCTO(B${6 + i}:D${6 + i};$B$5:$D$5)`,
            `=SI(E${6 + i}>=5;"Aprobado";"Suspenso")`,
          ]),
        ])
        .table("A4:F11")
        .format("B5:E5", { ...percent, italic: true, color: "#6b7280" })
        .format("A5", { italic: true, color: "#6b7280" })
        .format("B6:E11", { decimals: 1 })
        .format("E6:E11", { bold: true })
        .put("H4", [["Resumen", ""], ["Media", "=PROMEDIO(E6:E11)"], ["Más alta", "=MAX(E6:E11)"], ["Aprobados", '=CONTAR.SI(F6:F11;"Aprobado")']])
        .table("H4:I7")
        .format("I5:I6", { decimals: 1 })
        .put("K4", [["Alumno", "Media"], ...rows(6, 11).map((r) => [`=A${r}`, `=E${r}`])])
        .table("K4:L10")
        .format("L5:L10", { decimals: 1 })
        .chart("column", "Media de cada alumno", "K4:L10", "A12", 610, 270),
    ),
  },
  {
    id: "horario", label: "Horario semanal", group: "Estudios y casa", name: "Horario",
    edits: make("#2a5fd0", (p) => {
      p.name("Horario")
        .widths([90, 130, 130, 130, 130, 130])
        .title("Horario semanal", "Escribe en cada hueco, y usa el color de fondo para distinguir las materias.")
        .put("A4", [["Hora", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes"], ...["8:30", "9:30", "10:30", "11:30", "12:30", "15:00", "16:00", "17:00"].map((h) => [`'${h}`])])
        .table("A4:F12")
        .format("A5:F12", { fill: null, bordersOn: 0, align: "center" })
        .format("A5:A12", { bold: true, color: "#6b7280" });
      const subjects: [string, string, string[]][] = [
        ["Matemáticas", "#d9e5fd", ["B5", "D5", "F6"]], ["Lengua", "#fbd9e6", ["C5", "E6"]], ["Ciencias", "#d2f0dc", ["B6", "D7", "E5"]], ["Historia", "#fdf0b5", ["C6", "F5"]], ["Inglés", "#e5dcfa", ["B8", "D8", "F8"]], ["Deporte", "#fde0cb", ["C10", "E10"]],
      ];
      for (const [name, fill, cells] of subjects) for (const at of cells) p.put(at, [[name]]).format(at, { fill });
      return p.heights([[0, 38], ...rows(4, 11).map((r): [number, number] => [r, 38])]).freeze(4);
    }),
  },
  {
    id: "viaje", label: "Presupuesto de viaje", group: "Estudios y casa", name: "Viaje",
    edits: make("#0f7f8c", (p) =>
      p
        .name("Viaje")
        .widths([170, 110, 110, 120, 30])
        .title("Presupuesto de viaje", "Pon cuántos vais y cuántos días. Los gastos por persona y día se multiplican solos.")
        .put("A4", [["Personas", "2"], ["Días", "5"], ["Máximo", "1200"]])
        .format("A4:A6", { bold: true })
        .format("B6", whole)
        .put("A8", [
          ["Gasto", "Precio", "Veces", "Total"],
          ["Billetes", "120", "=B4"], ["Alojamiento, por noche", "75", "=B5-1"], ["Comida, por persona y día", "35", "=B4*B5"], ["Transporte allí", "8", "=B4*B5"], ["Entradas", "25", "=B4*2"], ["Regalos", "60", "1"],
        ])
        .put("D9", rows(9, 14).map((r) => [`=B${r}*C${r}`]))
        .table("A8:D14")
        .put("A15", [["Total", "", "", "=SUMA(D9:D14)"], ["Por persona", "", "", "=D15/B4"], ["Queda del máximo", "", "", "=B6-D15"]])
        .total("A15:D15")
        .format("B9:B14", whole)
        .format("D9:D17", whole)
        .put("F4", [["Gasto", "Total"], ...rows(9, 14).map((r) => [`=A${r}`, `=D${r}`])])
        .widths([170, 110, 110, 120, 30, 190, 90])
        .table("F4:G10")
        .format("G5:G10", whole)
        .chart("pie", "En qué se va", "F4:G10", "F11", 440, 260),
    ),
  },
];

export const templates: SheetTemplate[] = [
  { id: "blank", label: "En blanco", group: money[0].group, name: "", edits: () => [] },
  ...money,
  ...work,
  ...life,
];
