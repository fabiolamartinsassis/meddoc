import { signedFileUrl } from "./data";
import type { GedVersion } from "./types";

export async function watermarkedPdf(bytes: ArrayBuffer, text: string) {
  const { PDFDocument, StandardFonts, degrees, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(18, Math.min(38, width / 22));
    page.drawText(text.slice(0, 100), { x: width * 0.08, y: height * 0.42, size, font, color: rgb(0.55, 0.12, 0.12), opacity: 0.18, rotate: degrees(32) });
  }
  return await pdf.save();
}

export async function versionObjectUrl(version: GedVersion, watermark: boolean, watermarkText: string) {
  const url = await signedFileUrl(version.file_path);
  if (watermark && !version.is_published && (version.mime_type === "application/pdf" || version.file_name.toLowerCase().endsWith(".pdf"))) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Não foi possível carregar o PDF.");
    const bytes = await watermarkedPdf(await response.arrayBuffer(), watermarkText);
    const buffer = new Uint8Array(bytes.byteLength); buffer.set(bytes);
    return URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }));
  }
  return url;
}

export async function downloadVersion(version: GedVersion, watermark: boolean, watermarkText: string) {
  const url = await versionObjectUrl(version, watermark, watermarkText);
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = version.file_name; anchor.rel = "noopener";
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 1000);
}
