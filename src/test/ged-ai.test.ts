import { describe, expect, it } from "vitest";
import { normalizeProductFields, toIsoDate } from "@/lib/ged/ai.functions";
import { compareByLote } from "@/lib/ged/logic";

describe("normalizeProductFields", () => {
  it("keeps valid values and trims them", () => {
    expect(
      normalizeProductFields({
        produto: " Dipirona 500 mg ",
        lote: "L2301",
        validade: "2027-03-31",
      }),
    ).toEqual({ produto: "Dipirona 500 mg", lote: "L2301", validade: "2027-03-31" });
  });
  it("drops invalid dates and non-string values", () => {
    expect(normalizeProductFields({ produto: true, lote: null, validade: "sem data" })).toEqual({
      produto: "",
      lote: "",
      validade: "",
    });
    expect(normalizeProductFields(null)).toEqual({ produto: "", lote: "", validade: "" });
  });
});

describe("compareByLote", () => {
  it("orders lots sequentially and leaves documents without lot at the end", () => {
    const docs = [
      { id: "a", lote: "L10", updated_at: "2026-12-16T10:00:00Z" },
      { id: "b", lote: null, updated_at: "2026-12-16T12:00:00Z" },
      { id: "c", lote: "L2", updated_at: "2026-12-16T09:00:00Z" },
      { id: "d", lote: "L1", updated_at: "2026-12-16T08:00:00Z" },
    ];
    expect(docs.sort(compareByLote).map((d) => d.id)).toEqual(["d", "c", "a", "b"]);
  });
});

describe("leitura da resposta da IA", () => {
  it("aceita Fórmula como Produto e datas brasileiras", () => {
    expect(
      normalizeProductFields({
        formula: "Minoxidil 5% Solução",
        lote: 240117,
        validade: "31/12/2027",
      }),
    ).toEqual({ produto: "Minoxidil 5% Solução", lote: "240117", validade: "2027-12-31" });
    expect(toIsoDate("02/2027")).toBe("2027-02-28");
    expect(toIsoDate("05-03-27")).toBe("2027-03-05");
  });
});
