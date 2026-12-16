import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ProductFields = { produto: string; lote: string; validade: string };
type Result = { ok: true; fields: ProductFields } | { ok: false; message: string };

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-3.7-flash";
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

export const extractProductFields = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { text: string }) => ({ text: String(input?.text ?? "").slice(0, MAX_TEXT) }))
  .handler(async ({ data, context }): Promise<Result> => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_permission", {
      _uid: context.userId,
      _module: "ged_criar",
    });
    if (permissionError || !allowed)
      return { ok: false, message: "Seu perfil não permite cadastrar documentos." };
    if (!data.text.trim())
      return { ok: false, message: "Não foi possível ler texto deste arquivo para a IA." };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return { ok: false, message: "A IA não está configurada neste ambiente." };
    try {
      const response = await fetch(GATEWAY_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env["GED_AI_MODEL"] || DEFAULT_MODEL,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: PROMPT },
            { role: "user", content: `Texto do documento:\n\n${data.text}` },
          ],
        }),
      });
      if (response.status === 429)
        return { ok: false, message: "Muitas solicitações à IA. Tente novamente em instantes." };
      if (response.status === 402)
        return { ok: false, message: "Os créditos de IA do projeto se esgotaram." };
      if (!response.ok) return { ok: false, message: "A IA não respondeu. Tente novamente." };
      const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const content = body.choices?.[0]?.message?.content ?? "";
      const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
      return { ok: true, fields: normalizeProductFields(JSON.parse(json || "{}")) };
    } catch {
      return { ok: false, message: "Não foi possível interpretar a resposta da IA." };
    }
  });
