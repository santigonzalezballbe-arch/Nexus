/** Functions offered while typing a formula. The engine knows these and more. */
export const functions: { name: string; args: string; help: string }[] = [
  { name: "SUMA", args: "número1; número2; …", help: "Suma números o rangos" },
  { name: "PROMEDIO", args: "número1; número2; …", help: "Media de los números" },
  { name: "CONTAR", args: "valor1; valor2; …", help: "Cuántas celdas tienen números" },
  { name: "CONTARA", args: "valor1; valor2; …", help: "Cuántas celdas no están vacías" },
  { name: "MAX", args: "número1; número2; …", help: "El mayor de los números" },
  { name: "MIN", args: "número1; número2; …", help: "El menor de los números" },
  { name: "MEDIANA", args: "número1; número2; …", help: "El valor del medio" },
  { name: "SI", args: "condición; si se cumple; si no", help: "Elige entre dos valores" },
  { name: "SI.CONJUNTO", args: "condición1; valor1; condición2; valor2; …", help: "El valor de la primera condición que se cumple" },
  { name: "SI.ERROR", args: "valor; si hay error", help: "Cambia los errores por otro valor" },
  { name: "Y", args: "condición1; condición2; …", help: "Verdadero si se cumplen todas" },
  { name: "O", args: "condición1; condición2; …", help: "Verdadero si se cumple alguna" },
  { name: "NO", args: "condición", help: "Lo contrario" },
  { name: "SUMAR.SI", args: "rango; criterio; rango a sumar", help: "Suma las celdas que cumplen un criterio" },
  { name: "SUMAR.SI.CONJUNTO", args: "rango a sumar; rango1; criterio1; …", help: "Suma con varios criterios" },
  { name: "CONTAR.SI", args: "rango; criterio", help: "Cuántas celdas cumplen un criterio" },
  { name: "CONTAR.SI.CONJUNTO", args: "rango1; criterio1; …", help: "Cuántas cumplen varios criterios" },
  { name: "PROMEDIO.SI", args: "rango; criterio; rango a promediar", help: "Media de las que cumplen un criterio" },
  { name: "SUMAPRODUCTO", args: "rango1; rango2; …", help: "Multiplica por parejas y suma" },
  { name: "BUSCARV", args: "valor; tabla; columna; aproximado", help: "Busca en la primera columna de una tabla" },
  { name: "BUSCARX", args: "valor; dónde buscar; qué devolver; si no está", help: "Busca un valor y devuelve otro de su fila" },
  { name: "INDICE", args: "rango; fila; columna", help: "La celda en una posición" },
  { name: "COINCIDIR", args: "valor; rango; tipo", help: "La posición de un valor" },
  { name: "REDONDEAR", args: "número; decimales", help: "Redondea al más cercano" },
  { name: "REDONDEAR.MAS", args: "número; decimales", help: "Redondea hacia arriba" },
  { name: "REDONDEAR.MENOS", args: "número; decimales", help: "Redondea hacia abajo" },
  { name: "ENTERO", args: "número", help: "Quita los decimales" },
  { name: "RAIZ", args: "número", help: "Raíz cuadrada" },
  { name: "POTENCIA", args: "número; exponente", help: "Eleva un número" },
  { name: "RESIDUO", args: "número; divisor", help: "El resto de dividir" },
  { name: "HOY", args: "", help: "La fecha de hoy" },
  { name: "AHORA", args: "", help: "La fecha y la hora de ahora" },
  { name: "FECHA", args: "año; mes; día", help: "Crea una fecha" },
  { name: "AÑO", args: "fecha", help: "El año de una fecha" },
  { name: "MES", args: "fecha", help: "El mes de una fecha" },
  { name: "DIA", args: "fecha", help: "El día de una fecha" },
  { name: "DIAS", args: "fecha final; fecha inicial", help: "Días entre dos fechas" },
  { name: "FECHA.MES", args: "fecha; meses", help: "La misma fecha unos meses después" },
  { name: "CONCATENAR", args: "texto1; texto2; …", help: "Une textos" },
  { name: "UNIRCADENAS", args: "separador; ignorar vacías; texto1; …", help: "Une textos con un separador" },
  { name: "LARGO", args: "texto", help: "Cuántos caracteres tiene" },
  { name: "IZQUIERDA", args: "texto; cuántos", help: "Los primeros caracteres" },
  { name: "DERECHA", args: "texto; cuántos", help: "Los últimos caracteres" },
  { name: "EXTRAE", args: "texto; desde; cuántos", help: "Una parte del texto" },
  { name: "MAYUSC", args: "texto", help: "En mayúsculas" },
  { name: "MINUSC", args: "texto", help: "En minúsculas" },
  { name: "ESPACIOS", args: "texto", help: "Quita los espacios que sobran" },
  { name: "SUSTITUIR", args: "texto; antes; después", help: "Cambia unas letras por otras" },
  { name: "PAGO", args: "interés; pagos; préstamo", help: "La cuota de un préstamo" },
];

/** Functions that start like the word being typed at the end of a formula. */
export function suggest(formula: string): { typed: string; list: typeof functions } {
  const typed = /^=(?:.*[=+\-*/^&(;,<>\s])?([a-zñáéíóú][\wñáéíóú.]*)$/i.exec(formula)?.[1] ?? "";
  // Inside quotes it is text.
  const open = (formula.match(/"/g)?.length ?? 0) % 2;
  if (!typed || open) return { typed, list: [] };
  const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u0302\u0304-\u036f]/g, "").toUpperCase();
  const list = functions.filter((f) => plain(f.name).startsWith(plain(typed)));
  return { typed, list: list.slice(0, 7) };
}

/** The function whose arguments are being typed. */
export function enclosing(formula: string) {
  if (!formula.startsWith("=")) return;
  const open: string[] = [];
  for (const [token] of formula.replace(/"[^"]*"?/g, "").matchAll(/[\wñ.]*\(|\)/gi)) {
    if (token === ")") open.pop();
    else open.push(token.slice(0, -1).toUpperCase());
  }
  return functions.find((f) => f.name === open.at(-1));
}
