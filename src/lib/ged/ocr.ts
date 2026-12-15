export type OcrProgress = (percent: number, label: string) => void;

/** Browser-only, lazy OCR. Originals are never modified. */
export async function extractDocumentText(file: File, progress: OcrProgress = () => {}): Promise<{ text: string; supported: boolean }> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "txt" || file.type === "text/plain") return { text: (await file.text()).slice(0, 2_000_000), supported: true };
  if (["png", "jpg", "jpeg"].includes(extension) || file.type.startsWith("image/")) {
    progress(5, "Preparando OCR da imagem");
    const { recognize } = await import("tesseract.js");
    const result = await recognize(file, "por", { logger: (m) => { if (m.status === "recognizing text") progress(Math.round(m.progress * 100), "Reconhecendo texto"); } });
    return { text: result.data.text, supported: true };
  }
  if (extension !== "pdf" && file.type !== "application/pdf") return { text: "", supported: false };
  progress(5, "Abrindo PDF");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  const pageLimit = Math.min(pdf.numPages, 50);
  for (let number = 1; number <= pageLimit; number++) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
    progress(5 + Math.round(number / pageLimit * 45), `Extraindo texto — página ${number}/${pageLimit}`);
  }
  const embedded = pages.join("\n").trim();
  if (embedded.length >= 30) return { text: embedded.slice(0, 2_000_000), supported: true };
  const { recognize } = await import("tesseract.js");
  const ocrPages: string[] = [];
  const ocrLimit = Math.min(pdf.numPages, 10);
  for (let number = 1; number <= ocrLimit; number++) {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas"); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a página para OCR.");
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const result = await recognize(canvas, "por", { logger: (m) => { if (m.status === "recognizing text") progress(50 + Math.round((number - 1 + m.progress) / ocrLimit * 50), `OCR — página ${number}/${ocrLimit}`); } });
    ocrPages.push(result.data.text);
    canvas.width = 0; canvas.height = 0;
  }
  return { text: ocrPages.join("\n").slice(0, 2_000_000), supported: true };
}
