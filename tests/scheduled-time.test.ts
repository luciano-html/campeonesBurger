import { describe, expect, it } from "vitest";
import { formatScheduledTime, normalizeScheduledTime, safeScheduledTime } from "@/lib/scheduled-time";

describe("horario de entrega", () => {
  it("vacío = lo antes posible (null)", () => {
    expect(normalizeScheduledTime("")).toBeNull();
    expect(normalizeScheduledTime("  ")).toBeNull();
    expect(normalizeScheduledTime(null)).toBeNull();
    expect(normalizeScheduledTime(undefined)).toBeNull();
  });
  it("acepta HH:MM válido", () => {
    expect(normalizeScheduledTime("21:30")).toBe("21:30");
    expect(normalizeScheduledTime(" 00:05 ")).toBe("00:05");
  });
  it("rechaza formatos inválidos", () => {
    for (const bad of ["25:00", "21:60", "9:30", "21-30", "abc", 2130]) {
      expect(() => normalizeScheduledTime(bad)).toThrow();
    }
    expect(safeScheduledTime("zzz")).toBeNull();
  });
  it("formatea con hs", () => {
    expect(formatScheduledTime("21:30")).toBe("21:30 hs");
    expect(formatScheduledTime(null)).toBeNull();
  });
});
