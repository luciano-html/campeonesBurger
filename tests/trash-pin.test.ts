import { afterEach, describe, expect, it } from "vitest";
import { verifyTrashPin } from "@/lib/trash-pin";

describe("verifyTrashPin", () => {
  afterEach(() => {
    delete process.env.CB_TRASH_PIN;
  });
  it("acepta el PIN por defecto", () => {
    expect(verifyTrashPin("campeon")).toBe(true);
  });
  it("rechaza PIN incorrecto o no-string", () => {
    expect(verifyTrashPin("otro")).toBe(false);
    expect(verifyTrashPin(undefined)).toBe(false);
    expect(verifyTrashPin(1234)).toBe(false);
  });
  it("usa CB_TRASH_PIN si está definido", () => {
    process.env.CB_TRASH_PIN = "nuevo";
    expect(verifyTrashPin("nuevo")).toBe(true);
    expect(verifyTrashPin("campeon")).toBe(false);
  });
});
