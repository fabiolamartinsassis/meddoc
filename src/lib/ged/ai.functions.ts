import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ProductFields = { produto: string; lote: string; validade: string };
type Result = { ok: true; fields: ProductFields } | { ok: false; message: string };

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
/** Tried in order; a model the gateway rejects (400/404) falls through to the next one. */
const FALLBACK_MODELS = [
  "google/gemini-3.7-flash",
  "google/gemini-3-flash-preview",
  "openai/gpt-5.5",
];
/** Base64 of a file sent when the browser could not read its text (scanned PDF, photo). About 7.5 MB of file. */
const MAX_FILE_BASE64 = 10_000_000;
const MAX_TEXT = 30_000;

const PROMPT = `Você extrai dados de documentos farmacêuticos (certificados de análise, laudos, rótulos, notas fiscais).
Responda somente com JSON no formato {"produto": string, "lote": string, "validade": string}.
- produto: nome do produto/medicamento/insumo como aparece no documento.
- lote: número do lote (Lote, Lot, Batch).
- validade: data de validade (Validade, Val., Exp., Expiry) no formato AAAA-MM-DD. Se só houver mês/ano, use o último dia do mês.
Use "" para qualquer campo que não esteja claramente no documento. Não invente valores.`;

/** Converts the model answer into safe form values; invalid dates become empty. */
export function normalizeProductFields(raw: unknown): ProductFields {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const text = (key: string) =>
    typeof value[key] === "string" ? (value[key] as string).trim().slice(0, 250) : "";
  const validade = text("validade");
  return {
    produto: text("produto"),
    lote: text("lote"),
    validade:
      /^\d{4}-\d{2}-\d{2}$/.test(validade) && !Number.isNaN(Date.parse(validade)) ? validade : "",
  };
}

type FileInput = { name: string; type: string; base64: string };
type Input = { text: string; file?: FileInput | null };
type Part =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "file"; file: { filename: string; file_data: string } };

function validateInput(input: Input): Input {
  const text = String(input?.text ?? "").slice(0, MAX_TEXT);
  const f = input?.file;
  const file =
    f &&
    typeof f.base64 === "string" &&
    f.base64.length <= MAX_FILE_BASE64 &&
    /^(application\/pdf|image\/(png|jpe?g|webp))$/.test(String(f.type))
      ? { name: String(f.name).slice(0, 200), type: String(f.type), base64: f.base64 }
      : null;
  return { text, file };
}

function userContent(data: Input): string | Part[] {
  const text = data.text.trim();
  if (!data.file) return `Texto do documento:\n\n${text}`;
  const url = `data:${data.file.type};base64,${data.file.base64}`;
  const filePart: Part =
    data.file.type === "application/pdf"
      ? { type: "file", file: { filename: data.file.name, file_data: url } }
      : { type: "image_url", image_url: { url } };
  return [
    {
      type: "text",
      text: text ? `Documento anexo. Texto já extraído:\n\n${text}` : "Leia o documento anexo.",
    },
    filePart,
  ];
}

export const extractProductFields = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(validateInput)
  .handler(async ({ data, context }): Promise<Result> => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_permission", {
      _uid: context.userId,
      _module: "ged_criar",
    });
    if (permissionError || !allowed)
      return { ok: false, message: "Seu perfil não permite cadastrar documentos." };
    if (!data.text.trim() && !data.file)
      return { ok: false, message: "não foi possível ler o conteúdo deste formato de arquivo." };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey)
      return {
        ok: false,
        message: "a IA não está configurada neste ambiente (LOVABLE_API_KEY ausente).",
      };
    const configured = process.env["GED_AI_MODEL"];
    const models = configured
      ? [configured, ...FALLBACK_MODELS.filter((m) => m !== configured)]
      : FALLBACK_MODELS;
    const messages = [
      { role: "system", content: PROMPT },
      { role: "user", content: userContent(data) },
    ];
    let lastStatus = 0;
    for (const model of models) {
      try {
        const response = await fetch(GATEWAY_URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages }),
        });
        if (response.status === 429)
          return { ok: false, message: "muitas solicitações à IA. Tente novamente em instantes." };
        if (response.status === 402)
          return { ok: false, message: "os créditos de IA do projeto se esgotaram." };
        if (!response.ok) {
          lastStatus = response.status;
          console.error(
            `[ged-ai] ${model}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`,
          );
          continue;
        }
        const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
        const content = body.choices?.[0]?.message?.content ?? "";
        const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
        return { ok: true, fields: normalizeProductFields(JSON.parse(json || "{}")) };
      } catch (error) {
        console.error(`[ged-ai] ${model}:`, error);
      }
    }
    return {
      ok: false,
      message: lastStatus
        ? `a IA recusou a solicitação (HTTP ${lastStatus}).`
        : "a IA não respondeu. Tente novamente.",
    };
  });
