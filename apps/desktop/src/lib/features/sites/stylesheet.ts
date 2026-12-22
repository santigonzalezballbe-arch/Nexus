/** Values that give a site its look. The design panel changes them. */
export const ROOT = `/* Cambia estos valores para dar otro aspecto a todo el sitio. */
:root {
  --fondo: #ffffff;
  --suave: #f4f5f7;
  --texto: #1b1c1f;
  --secundario: #5f6167;
  --borde: #e2e4e8;
  --principal: #0b7480;
  --sobre-principal: #ffffff;
  --enlace: var(--principal);
  --fuente: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --titulares: var(--fuente);
  --radio: 14px;
}
`;

export const BASE = `
* {
  box-sizing: border-box;
}
html {
  scroll-behavior: smooth;
}
body {
  margin: 0;
  background: var(--fondo);
  color: var(--texto);
  font: 18px/1.6 var(--fuente);
}
h1,
h2,
h3 {
  margin: 0 0 0.5em;
  font-family: var(--titulares);
  line-height: 1.15;
  letter-spacing: -0.015em;
  text-wrap: balance;
}
h1 {
  font-size: clamp(2.2rem, 6vw, 4rem);
}
h2 {
  font-size: clamp(1.6rem, 4vw, 2.4rem);
}
h3 {
  font-size: 1.2rem;
}
p {
  margin: 0 0 1em;
}
img {
  display: block;
  max-width: 100%;
  border-radius: var(--radio);
}
a {
  color: var(--enlace);
}

section,
.barra,
footer {
  padding: 80px max(24px, calc(50vw - 540px));
}
.barra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 32px;
  padding-block: 20px;
}
.barra nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 26px;
}
.barra a:not(.boton) {
  color: inherit;
  text-decoration: none;
}
.barra nav a:not(.boton):hover {
  color: var(--enlace);
}
.marca {
  font-family: var(--titulares);
  font-size: 1.2em;
  font-weight: 700;
}
.portada {
  padding-block: 120px;
  background: var(--suave);
}
.portada p {
  max-width: 34em;
  color: var(--secundario);
  font-size: 1.2em;
}
.boton {
  display: inline-block;
  padding: 12px 22px;
  border: 2px solid var(--principal);
  border-radius: min(var(--radio), 28px);
  background: var(--principal);
  color: var(--sobre-principal);
  font-weight: 600;
  text-decoration: none;
}
.boton:hover {
  filter: brightness(1.08);
}
.columnas {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: 32px 56px;
  align-items: center;
}
.tarjetas {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 20px;
}
.tarjeta {
  padding: 26px;
  border-radius: var(--radio);
  background: var(--suave);
}
blockquote {
  margin: 0;
  font-size: 1.4em;
}
footer {
  padding-block: 44px;
  color: var(--secundario);
}
`;

/** Marks this part, to know if a style sheet has it. */
const MARK = "/* Piezas de las secciones */";

/** What the ready-made sections need. The values after a comma are for sites that do not define them. */
export const PARTS = `
${MARK}
.centrada {
  text-align: center;
}
.centrada p {
  margin-inline: auto;
}
.suave {
  background: var(--suave);
}
.suave .tarjeta {
  background: var(--fondo);
}
/* Inside a section with color, the values change, and everything in it follows. */
.color {
  --texto: var(--sobre-principal, #fff);
  --secundario: color-mix(in srgb, var(--sobre-principal, #fff) 84%, transparent);
  --suave: color-mix(in srgb, var(--sobre-principal, #fff) 14%, transparent);
  --borde: color-mix(in srgb, var(--sobre-principal, #fff) 30%, transparent);
  --enlace: currentColor;
  background: var(--principal);
  color: var(--texto);
}
.oscura {
  --texto: #ffffff;
  --secundario: #c3c6cd;
  --suave: #ffffff1a;
  --borde: #ffffff38;
  --enlace: currentColor;
  background: #15171b;
  color: var(--texto);
}
.color .boton {
  border-color: var(--sobre-principal, #fff);
  background: var(--sobre-principal, #fff);
  color: var(--principal);
}
.color .boton.linea {
  background: none;
  color: var(--sobre-principal, #fff);
}
.color .etiqueta,
.color .icono,
.color a:not(.boton) {
  color: inherit;
}
.color .tarjeta,
.oscura .tarjeta {
  background: var(--suave);
}
.etiqueta {
  margin-bottom: 0.8em;
  color: var(--enlace, var(--principal));
  font-size: 0.8em !important;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.intro {
  max-width: 36em;
  color: var(--secundario);
  font-size: 1.12em;
}
.botones {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
}
.centrada .botones {
  justify-content: center;
}
.boton.linea {
  background: none;
  color: var(--enlace, var(--principal));
}
.icono {
  display: block;
  width: 34px;
  height: 34px;
  margin-bottom: 14px;
  color: var(--enlace, var(--principal));
}
/* Remove this class when a picture is a photo. */
.ilustracion {
  background: linear-gradient(140deg, color-mix(in srgb, var(--principal) 72%, #fff), var(--principal) 60%, color-mix(in srgb, var(--principal) 78%, #000));
}
.foto {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
}
.foto.alta {
  aspect-ratio: 4 / 5;
}
.foto.ancha {
  aspect-ratio: 21 / 9;
}
.portada-foto {
  position: relative;
  display: grid;
  align-content: center;
  min-height: min(720px, 86vh);
  overflow: hidden;
  isolation: isolate;
  color: #fff;
}
.portada-foto > img {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  border-radius: 0;
  object-fit: cover;
}
.portada-foto::before {
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(90deg, #000000b0, #00000055);
  content: "";
  pointer-events: none;
}
.portada-foto p {
  max-width: 32em;
  font-size: 1.2em;
}
.portada-foto .etiqueta {
  color: inherit;
}
.portada-foto .boton.linea {
  border-color: #fff;
  color: #fff;
}
.tarjeta > :last-child,
.precio > :last-child {
  margin-bottom: 0;
}
.tarjeta p {
  color: var(--secundario);
}
.tarjeta > img {
  width: calc(100% + 52px);
  max-width: none;
  margin: -26px -26px 20px;
  border-radius: var(--radio) var(--radio) 0 0;
}
.lista-si {
  margin: 0 0 1em;
  padding: 0;
  list-style: none;
}
.lista-si li {
  position: relative;
  margin-bottom: 0.6em;
  padding-left: 1.9em;
}
.lista-si li::before {
  position: absolute;
  top: 0.42em;
  left: 0.2em;
  width: 0.85em;
  height: 0.45em;
  border: solid var(--principal);
  border-width: 0 0 3px 3px;
  content: "";
  rotate: -45deg;
}
.color .lista-si li::before {
  border-color: currentColor;
}
.pasos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 32px;
  margin: 0;
  padding: 0;
  counter-reset: paso;
  list-style: none;
}
.pasos li {
  counter-increment: paso;
}
.pasos li::before {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-bottom: 16px;
  border-radius: 50%;
  background: var(--principal);
  color: var(--sobre-principal, #fff);
  content: counter(paso);
  font-weight: 700;
}
.pasos p {
  color: var(--secundario);
}
.cifras {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 32px;
  text-align: center;
}
.cifras strong {
  display: block;
  font-family: var(--titulares, inherit);
  font-size: clamp(2.2rem, 5vw, 3.4rem);
  line-height: 1.1;
}
.cifras p {
  margin: 0;
  color: var(--secundario);
}
.precios {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
  gap: 20px;
  align-items: stretch;
}
.precio {
  display: flex;
  flex-direction: column;
  padding: 30px;
  border: 1px solid var(--borde, #e2e4e8);
  border-radius: var(--radio, 14px);
  background: var(--fondo);
}
.precio.destacado {
  border: 2px solid var(--principal);
}
.precio .cantidad {
  margin-bottom: 0.5em;
  font-family: var(--titulares, inherit);
  font-size: 2.4em;
  font-weight: 700;
  line-height: 1.1;
}
.precio .boton {
  margin-top: auto;
  text-align: center;
}
.carta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
  gap: 40px 64px;
}
.plato {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0 20px;
  padding: 12px 0;
  border-bottom: 1px solid var(--borde, #e2e4e8);
}
.plato strong,
.plato span {
  font-weight: 650;
}
.plato p {
  grid-column: 1;
  margin: 0;
  color: var(--secundario);
  font-size: 0.9em;
}
.galeria {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 14px;
}
.galeria figure {
  margin: 0;
}
.galeria figcaption {
  padding-top: 8px;
  color: var(--secundario);
  font-size: 0.9em;
}
.equipo {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 32px;
}
.equipo .foto {
  margin-bottom: 14px;
  aspect-ratio: 1;
}
.equipo h3 {
  margin-bottom: 0;
}
.equipo p {
  color: var(--secundario);
}
.opinion {
  margin: 0;
  padding: 28px;
  border: 1px solid var(--borde, #e2e4e8);
  border-radius: var(--radio, 14px);
  font-size: 1em;
}
.opinion footer {
  padding: 0;
  font-size: 0.9em;
}
.opinion::before {
  display: block;
  height: 0.55em;
  color: var(--principal);
  content: "“";
  font: 700 3.6em/1 Georgia, serif;
}
details {
  padding: 18px 0;
  border-bottom: 1px solid var(--borde, #e2e4e8);
}
summary {
  font-size: 1.08em;
  font-weight: 650;
  cursor: pointer;
}
details p {
  margin: 12px 0 0;
  color: var(--secundario);
}
.agenda {
  margin: 0;
  padding: 0;
  list-style: none;
}
.agenda li {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 20px;
  padding: 20px 0;
  border-bottom: 1px solid var(--borde, #e2e4e8);
}
.agenda strong {
  color: var(--enlace, var(--principal));
}
.color .agenda strong,
.oscura .agenda strong {
  color: inherit;
}
.agenda :is(h3, p) {
  margin: 0;
}
.agenda p {
  color: var(--secundario);
}
.horario {
  width: 100%;
  border-collapse: collapse;
}
.horario td {
  padding: 10px 0;
  border-bottom: 1px solid var(--borde, #e2e4e8);
}
.horario td:last-child {
  text-align: right;
}
.contacto {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 20px;
}
.contacto a {
  overflow-wrap: anywhere;
}
.entrada {
  max-width: 720px;
  margin-inline: auto;
}
.pie {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px 40px;
  border-top: 1px solid var(--borde, #e2e4e8);
}
.pie p {
  margin: 0;
}
.pie nav {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 22px;
}
.pie a {
  color: inherit;
}
@media (max-width: 640px) {
  section {
    padding-block: 56px;
  }
  .portada {
    padding-block: 72px;
  }
  .agenda li {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
`;

export const STYLESHEET = ROOT + BASE + PARTS;

/** The style sheet with what the ready-made sections need. Sites made elsewhere, or long ago, do not have it. */
export const withParts = (css: string) => (css.includes(MARK) ? css : `${css.trimEnd()}\n${PARTS}`);
