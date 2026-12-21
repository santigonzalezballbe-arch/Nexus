/** Converts other formats to HTML that the editor can read. Word files need no network. */
export async function toHtml(name: string, data: ArrayBuffer): Promise<string> {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "docx") {
    const { default: mammoth } = await import("mammoth");
    return (await mammoth.convertToHtml({ arrayBuffer: data })).value;
  }
  const text = new TextDecoder().decode(data);
  if (extension === "html" || extension === "htm") return text;
  if (extension === "txt" || extension === "md") {
    const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return text
      .split(/\r?\n/)
      .map((line) => `<p>${escape(line)}</p>`)
      .join("");
  }
  throw new Error("Writer puede importar archivos .docx, .html, .txt y .md.");
}

export function toHtmlFile(title: string, body: string): string {
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${escaped}</title>
<style>
body { max-width: 720px; margin: 48px auto; padding: 0 24px; font: 16px/1.6 system-ui, sans-serif; color: #1b1c1f }
img { max-width: 100%; height: auto }
table { border-collapse: collapse; width: 100% }
td, th { border: 1px solid #c9cbd0; padding: 6px 10px; text-align: left; vertical-align: top }
blockquote { margin-left: 0; padding-left: 16px; border-left: 3px solid #c9cbd0; color: #5f6167 }
ul[data-type="taskList"] { list-style: none; padding: 0 }
ul[data-type="taskList"] li { display: flex; gap: 8px }
</style>
</head>
<body>
${body}
</body>
</html>
`;
}
