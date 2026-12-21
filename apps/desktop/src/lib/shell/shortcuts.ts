type Shortcut = [keys: string, action: string];

const editing: Shortcut[] = [
  ["Ctrl+Z", "Deshacer"],
  ["Ctrl+Y", "Rehacer"],
  ["Ctrl+S", "Guardar ya (se guarda solo)"],
];

/** Every shortcut, by app, for the list that shows them. */
export const shortcuts: { title: string; href?: string; keys: Shortcut[] }[] = [
  {
    title: "En toda la app",
    keys: [
      ["Ctrl+K", "Buscar archivos y acciones"],
      ["Ctrl+Mayús+P", "Lo mismo, también en Writer"],
      ["Ctrl+J", "Rodear y editar, en Writer, Slides y Sites"],
      ["Ctrl+N", "Crear algo nuevo"],
      ["Ctrl+O", "Abrir un archivo"],
      ["Ctrl+1 a Ctrl+9", "Ir a cada app"],
      ["F1", "Ver los atajos"],
    ],
  },
  {
    title: "Writer",
    href: "/writer",
    keys: [
      ...editing,
      ["Ctrl+B, Ctrl+I, Ctrl+U", "Negrita, cursiva, subrayado"],
      ["Ctrl+Mayús+S", "Tachado"],
      ["Ctrl+Mayús+H", "Resaltar"],
      ["Ctrl+> y Ctrl+<", "Letra más grande o más pequeña"],
      ["Ctrl+Alt+1 a 3", "Título 1 a 3"],
      ["Ctrl+Alt+0", "Texto normal"],
      ["Ctrl+Mayús+L, E, R, J", "Alinear a la izquierda, centro, derecha, justificar"],
      ["Ctrl+Mayús+7, 8, 9", "Lista numerada, con viñetas, de tareas"],
      ["Ctrl+Mayús+B", "Cita"],
      ["Ctrl+K", "Enlace"],
      ["Ctrl+Intro", "Salto de página"],
      ["Ctrl+F", "Buscar y reemplazar"],
      ["Ctrl+Espacio", "Quitar formato"],
      ["Tab y Mayús+Tab", "Más o menos sangría, al principio de un párrafo"],
      ["Ctrl++, Ctrl+- y Ctrl+0", "Ampliar o reducir la página"],
      ["Tab", "Siguiente celda de una tabla"],
    ],
  },
  {
    title: "Sheets",
    href: "/sheets",
    keys: [
      ...editing,
      ["F2", "Editar la celda"],
      ["Tab, y al final Intro", "Rellenar una fila y empezar la siguiente"],
      ["Alt+=", "Sumar"],
      ["Ctrl+flechas", "Ir al borde de los datos"],
      ["Mayús+flechas", "Ampliar la selección"],
      ["Ctrl+Espacio", "Seleccionar la columna"],
      ["Mayús+Espacio", "Seleccionar la fila"],
      ["Ctrl++ y Ctrl+-", "Insertar o eliminar filas o columnas"],
      ["Ctrl+D y Ctrl+R", "Rellenar hacia abajo o a la derecha"],
      ["Ctrl+B, Ctrl+I, Ctrl+U", "Negrita, cursiva, subrayado"],
      ["Ctrl+Mayús+1, 3, 4, 5", "Número, fecha, moneda, porcentaje"],
      ["Ctrl+Mayús+L", "Filtrar"],
      ["Ctrl+;", "Fecha de hoy"],
      ["Ctrl+F", "Buscar y reemplazar"],
      ["Ctrl+Av Pág y Re Pág", "Cambiar de hoja"],
      ["Ctrl+\\", "Borrar formato"],
    ],
  },
  {
    title: "Slides",
    href: "/slides",
    keys: [
      ...editing,
      ["F5", "Presentar desde el principio"],
      ["Mayús+F5", "Presentar desde aquí"],
      ["Ctrl+M", "Diapositiva nueva"],
      ["Ctrl+D", "Duplicar el elemento o la diapositiva"],
      ["Tab", "Seleccionar el elemento siguiente"],
      ["Intro", "Escribir en el elemento"],
      ["Flechas", "Mover el elemento (con Mayús, más deprisa)"],
      ["Ctrl+B, Ctrl+I, Ctrl+U", "Negrita, cursiva, subrayado"],
      ["Ctrl+L, E, R", "Alinear a la izquierda, centro, derecha"],
      ["Ctrl+> y Ctrl+<", "Letra más grande o más pequeña"],
      ["Ctrl+Mayús+Arriba y Abajo", "Traer al frente o enviar al fondo"],
    ],
  },
  {
    title: "Diagrams",
    href: "/diagrams",
    keys: [
      ...editing,
      ["Doble clic o Intro", "Escribir en una forma o en una línea"],
      ["Ctrl+D", "Duplicar"],
      ["Flechas", "Mover (con Mayús, más despacio)"],
      ["Alt al arrastrar", "Mover sin alinear"],
      ["Mayús+clic", "Seleccionar varias formas"],
      ["Espacio y arrastrar", "Mover la vista"],
      ["Ctrl+rueda, Ctrl++ y Ctrl+-", "Ampliar o reducir"],
      ["Ctrl+0", "Ver todo"],
      ["Ctrl+Mayús+Arriba y Abajo", "Traer al frente o enviar al fondo"],
    ],
  },
  {
    title: "Sites",
    href: "/sites",
    keys: [
      ...editing,
      ["Doble clic", "Escribir en un texto"],
      ["Ctrl+B y Ctrl+I", "Negrita y cursiva, al escribir"],
      ["Ctrl+D", "Duplicar el elemento"],
      ["Alt+Arriba y Alt+Abajo", "Mover el elemento"],
      ["Supr", "Eliminar el elemento"],
      ["Esc", "Seleccionar lo que lo contiene"],
      ["Ctrl+E", "Cambiar entre la página y su código"],
    ],
  },
  {
    title: "Calendar",
    href: "/calendar",
    keys: [
      ["N", "Evento nuevo"],
      ["H", "Ir a hoy"],
      ["M, S, D", "Ver el mes, la semana o el día"],
      ["Izquierda y derecha", "Periodo anterior o siguiente"],
    ],
  },
  {
    title: "Files",
    href: "/files",
    keys: [
      ["Arriba y abajo", "Moverse por la lista"],
      ["Intro", "Abrir"],
      ["F2", "Cambiar nombre"],
      ["Supr", "Mover a la papelera"],
      ["Retroceso", "Subir una carpeta"],
      ["Ctrl+Mayús+N", "Carpeta nueva"],
      ["Ctrl+F", "Filtrar"],
    ],
  },
];

const isMac = navigator.platform.startsWith("Mac");
/** The keys as they are called on this computer. */
export const keysHere = (keys: string) => (isMac ? keys.replaceAll("Ctrl", "⌘").replaceAll("Alt", "⌥") : keys);
