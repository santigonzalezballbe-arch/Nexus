/**
 * Pictures to start with, until the user puts their own photos. They only have black and white with
 * transparency, and the page paints their background, so they always match the colors of the site.
 */
const light = (o: number) => `fill="#fff" fill-opacity="${o}"`;
const dark = (o: number) => `fill="#000" fill-opacity="${o}"`;
const line = (o: number, w: number) => `fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const range = (n: number) => [...Array(n).keys()];

const scenes = {
  paisaje: `<circle cx="880" cy="250" r="95" ${light(0.85)}/><path d="M0 620 260 330 430 520 640 260 1200 700V900H0Z" ${light(0.22)}/><path d="M0 720Q300 560 620 690T1200 640V900H0Z" ${light(0.3)}/><path d="M0 810Q360 700 700 800T1200 770V900H0Z" ${dark(0.22)}/>`,
  retrato: `<circle cx="600" cy="450" r="380" ${light(0.13)}/><path d="M230 900C240 690 400 600 600 600S960 690 970 900Z" ${light(0.85)}/><rect x="525" y="500" width="150" height="170" rx="70" ${light(0.7)}/><ellipse cx="600" cy="390" rx="142" ry="170" ${light(0.95)}/><path d="M440 400C420 210 540 170 620 180 740 190 790 280 760 420 740 330 680 300 600 310 520 315 470 330 440 400Z" ${dark(0.55)}/>`,
  mesa: `<rect y="640" width="1200" height="260" ${dark(0.18)}/><ellipse cx="600" cy="650" rx="330" ry="46" ${dark(0.16)}/><path d="M390 380H770V500C770 600 690 650 580 650S390 600 390 500Z" ${light(0.92)}/><path d="M770 415C860 405 880 545 755 555" ${line(0.92, 34)}/><ellipse cx="580" cy="382" rx="190" ry="34" ${dark(0.4)}/><path d="M500 310C470 260 530 230 500 170M590 310C560 260 620 230 590 170M680 310C650 260 710 230 680 170" ${line(0.45, 14)}/>`,
  plato: `<circle cx="600" cy="450" r="330" ${light(0.95)}/><circle cx="600" cy="450" r="240" ${dark(0.07)}/><path d="M470 470C450 350 590 300 690 350S780 540 670 580 485 590 470 470Z" ${dark(0.3)}/><circle cx="560" cy="430" r="46" ${light(0.8)}/><circle cx="660" cy="500" r="34" ${light(0.65)}/><path d="M600 370Q690 320 720 400 640 440 600 370Z" ${dark(0.35)}/><path d="M160 230V440M120 230V360Q160 400 200 360V230M160 440V690" ${line(0.8, 18)}/><path d="M1040 690V230Q980 300 990 470H1040" ${line(0.8, 18)}/>`,
  producto: `<rect y="680" width="1200" height="220" ${dark(0.16)}/><ellipse cx="600" cy="690" rx="260" ry="34" ${dark(0.2)}/><rect x="430" y="300" width="340" height="390" rx="26" ${light(0.94)}/><rect x="430" y="300" width="340" height="96" rx="26" ${dark(0.14)}/><rect x="495" y="470" width="210" height="110" rx="10" ${dark(0.12)}/><path d="M520 300V240Q600 160 680 240V300" ${line(0.9, 20)}/>`,
  jarron: `<rect y="690" width="1200" height="210" ${dark(0.16)}/><path d="M520 690C420 640 430 500 540 450V400H660V450C770 500 780 640 680 690Z" ${light(0.94)}/><path d="M600 400C600 300 590 230 560 140M600 400C610 300 680 260 720 190M600 390C580 320 520 300 460 270" ${line(0.7, 10)}/><ellipse cx="555" cy="130" rx="34" ry="62" ${light(0.7)}/><ellipse cx="735" cy="175" rx="30" ry="58" transform="rotate(40 735 175)" ${light(0.6)}/><ellipse cx="440" cy="258" rx="28" ry="54" transform="rotate(-60 440 258)" ${light(0.55)}/>`,
  ciudad: `<circle cx="250" cy="220" r="70" ${light(0.75)}/><path d="M80 900V480H240V900ZM300 900V340H470V900ZM700 900V280H880V900ZM950 900V460H1130V900Z" ${light(0.24)}/><path d="M200 900V600H350V900ZM440 900V430L540 360 640 430V900ZM820 900V560H1000V900Z" ${light(0.85)}/>${range(12).map((i) => `<rect x="${475 + (i % 3) * 48}" y="${480 + Math.floor(i / 3) * 90}" width="28" height="44" ${dark(0.28)}/>`).join("")}`,
  concierto: `<path d="M250 0 60 900H500ZM600 0 420 900H780ZM950 0 700 900H1140Z" ${light(0.14)}/><rect y="760" width="1200" height="140" ${dark(0.35)}/>${range(13).map((i) => `<circle cx="${40 + i * 94}" cy="${735 - (i % 3) * 26}" r="44" ${dark(0.45)}/><rect x="${2 + i * 94}" y="${770 - (i % 3) * 26}" width="76" height="160" rx="36" ${dark(0.45)}/>`).join("")}<rect x="560" y="430" width="80" height="150" rx="40" ${light(0.9)}/><path d="M600 580V690" ${line(0.9, 14)}/>`,
  herramientas: `<rect y="700" width="1200" height="200" ${dark(0.18)}/><rect x="300" y="440" width="600" height="260" rx="24" ${light(0.93)}/><rect x="300" y="530" width="600" height="26" ${dark(0.18)}/><rect x="560" y="505" width="80" height="76" rx="10" ${dark(0.45)}/><path d="M480 440V390Q480 340 530 340H670Q720 340 720 390V440" ${line(0.93, 26)}/><path d="M210 700 330 250M990 700 880 270" ${line(0.4, 26)}/>`,
  equipo: `${[300, 900, 600].map((x, i) => `<path d="M${x - 190} 900C${x - 180} 720 ${x - 100} 650 ${x} 650S${x + 180} 720 ${x + 190} 900Z" ${light(i === 2 ? 0.95 : 0.5)}/><circle cx="${x}" cy="${i === 2 ? 480 : 520}" r="${i === 2 ? 120 : 100}" ${light(i === 2 ? 0.95 : 0.5)}/>`).join("")}<circle cx="600" cy="420" r="360" ${light(0.08)}/>`,
  pantalla: `<ellipse cx="600" cy="760" rx="420" ry="36" ${dark(0.18)}/><rect x="230" y="200" width="740" height="480" rx="28" ${light(0.95)}/><rect x="230" y="200" width="740" height="58" rx="28" ${dark(0.12)}/><rect x="285" y="315" width="250" height="34" rx="17" ${dark(0.35)}/><rect x="285" y="375" width="190" height="20" rx="10" ${dark(0.15)}/><rect x="285" y="412" width="220" height="20" rx="10" ${dark(0.15)}/><rect x="285" y="470" width="130" height="46" rx="23" ${dark(0.4)}/><path d="M600 600V500H665V600ZM690 600V420H755V600ZM780 600V460H845V600ZM870 600V340H920V600Z" ${dark(0.24)}/><rect x="180" y="680" width="840" height="52" rx="26" ${light(0.7)}/>`,
  formas: `<circle cx="330" cy="330" r="230" ${light(0.2)}/><circle cx="820" cy="560" r="300" ${light(0.13)}/><rect x="500" y="180" width="330" height="330" rx="60" transform="rotate(18 665 345)" ${light(0.75)}/><path d="M170 760 400 470 630 760Z" ${dark(0.2)}/><circle cx="900" cy="250" r="66" ${light(0.9)}/>`,
};
export type Scene = keyof typeof scenes;

export const art = (scene: Scene) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice">${scenes[scene]}</svg>\n`;

/** Address of a picture inside a site. */
export const artFile = (scene: Scene) => `imagenes/ejemplo-${scene}.svg`;
/** The pictures that a page uses. */
export const artIn = (html: string) => (Object.keys(scenes) as Scene[]).filter((scene) => html.includes(artFile(scene)));
export const artAddress = (scene: Scene) => `data:image/svg+xml,${encodeURIComponent(art(scene))}`;
