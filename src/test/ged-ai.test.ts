import { describe, expect, it } from "vitest";
import { normalizeProductFields } from "@/lib/ged/ai.functions";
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
    expect(normalizeProductFields({ produto: 12, lote: null, validade: "03/2027" })).toEqual({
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
