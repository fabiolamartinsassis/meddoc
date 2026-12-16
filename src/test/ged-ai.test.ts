import { describe, expect, it } from "vitest";
import { normalizeProductFields } from "@/lib/ged/ai.functions";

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
