import inter from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import { renderPdf } from "$lib/documents/pdf";
import { readFont, toBase64 } from "$lib/typefaces";
import type { Diagram } from "./diagram";
import { toSvg } from "./draw";

/** The font of the text goes in the file, because an image cannot use the ones of the app. */
const withFont = async () => `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${toBase64(await readFont(inter))}) format("woff2")}`;

export async function svgFile(diagram: Diagram): Promise<Uint8Array> {
  return new TextEncoder().encode(toSvg(diagram, { font: "Inter, sans-serif", style: await withFont() }).svg);
}

/** An image with twice the pixels, so that it looks sharp in documents. */
export async function pngFile(diagram: Diagram, background: string | null = "#ffffff"): Promise<Uint8Array> {
  const { svg, width, height } = toSvg(diagram, { font: "Inter, sans-serif", style: await withFont(), background });
  const scale = Math.min(2, 8000 / Math.max(width, height));
  const image = new Image();
  image.src = `data:image/svg+xml;base64,${toBase64(new TextEncoder().encode(svg))}`;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.ceil(width * scale), height: Math.ceil(height * scale) });
  const context = canvas.getContext("2d")!;
  // The first drawing can come before the font of the image is ready.
  for (let i = 0; i < 2; i++) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (!i) await new Promise((r) => setTimeout(r, 60));
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("No se pudo crear la imagen.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** One page with the size of the diagram. */
export function pdfFile(diagram: Diagram, title: string): Promise<Uint8Array> {
  const { svg, width, height } = toSvg(diagram, { font: "Roboto" });
  // Pages cannot be bigger than 200 inches.
  const scale = Math.min(0.75, 14000 / Math.max(width, height));
  return renderPdf({
    info: { title },
    pageSize: { width: width * scale, height: height * scale },
    pageMargins: 0,
    content: [{ svg, width: width * scale }],
  });
}
