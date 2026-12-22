const MAX_SIDE = 2400;

/** Turns a picked or pasted image into a data URL that both the editor and the PDF export support. */
export async function toDataUrl(file: Blob): Promise<{ src: string; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error("No se pudo leer la imagen.");
    });
    // SVG images may have no size of their own.
    const natural = { width: image.naturalWidth || 600, height: image.naturalHeight || 600 };
    const scale = Math.min(1, MAX_SIDE / Math.max(natural.width, natural.height));
    const width = Math.round(natural.width * scale);
    const height = Math.round(natural.height * scale);
    if (scale === 1 && (file.type === "image/png" || file.type === "image/jpeg")) {
      return { src: await readAsDataUrl(file), width, height };
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(image, 0, 0, width, height);
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    return { src: canvas.toDataURL(type, 0.9), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** An image as PNG or JPEG, for the exports, which read nothing else. Null if it is damaged. */
export async function printable(src: string): Promise<{ src: string; width: number; height: number } | null> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const { naturalWidth: width, naturalHeight: height } = image;
  if (/^data:image\/(png|jpeg);/.test(src)) return { src, width, height };
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  return { src: canvas.toDataURL("image/png"), width, height };
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Opens the system picker for one image. Resolves to null if the user cancels. */
export function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
