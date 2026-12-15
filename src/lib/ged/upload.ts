import { gedDb, GED_BUCKET, rpc } from "./data";
import { extractDocumentText, type OcrProgress } from "./ocr";
import { safeFileName, sha256Hex } from "./logic";

export async function runOcr(versionId: string, file: File, progress?: OcrProgress) {
  try {
    await rpc("ged_complete_ocr", { _version: versionId, _status: "processando", _text: "", _error: null });
    const result = await extractDocumentText(file, progress);
    await rpc("ged_complete_ocr", { _version: versionId, _status: result.supported ? "concluido" : "nao_suportado", _text: result.text, _error: result.supported ? null : "Este formato não possui OCR local suportado. O arquivo original foi preservado." });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha no OCR";
    await rpc("ged_complete_ocr", { _version: versionId, _status: "falhou", _text: "", _error: message }).catch(() => undefined);
    throw error;
  }
}

export async function uploadNewVersion(versionId: string, file: File) {
  const path = `ged/${versionId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  return { path, upload: () => gedDb.storage.from(GED_BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false }) };
}

export async function finalizeUploadedFile(versionId: string, file: File, path: string) {
  const { error } = await gedDb.storage.from(GED_BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw error;
  try { await rpc("ged_finalize_upload", { _version: versionId, _sha256: await sha256Hex(await file.arrayBuffer()) }); }
  catch (error) { await gedDb.storage.from(GED_BUCKET).remove([path]); throw error; }
}

export async function cancelIncomplete(versionId: string, path: string) {
  await gedDb.storage.from(GED_BUCKET).remove([path]).catch(() => undefined);
  await rpc("ged_cancel_incomplete", { _version: versionId }).catch(() => undefined);
}
