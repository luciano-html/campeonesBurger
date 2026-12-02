import { describe, expect, it } from "vitest";
import {
  DEFAULT_WEEKLY_SCHEDULE,
  isScheduledOpen,
  nextScheduleChange,
  normalizeWeeklySchedule,
  overrideUntilForToggle,
  resolveStoreOpen,
  suggestScheduleLabel,
  validateWeeklySchedule,
} from "@/lib/store-schedule";

// Argentina = UTC-3. Miércoles 2026-12-02 a las 20:30 AR = 23:30 UTC.
const ar = (iso: string) => new Date(`${iso}-03:00`);

describe("horario semanal", () => {
  const schedule = DEFAULT_WEEKLY_SCHEDULE; // mié a dom 20:30 a 23:30

  it("abre dentro del tramo y cierra fuera", () => {
    expect(isScheduledOpen(schedule, ar("2026-12-02T20:29:00"))).toBe(false);
    expect(isScheduledOpen(schedule, ar("2026-12-02T20:30:00"))).toBe(true);
    expect(isScheduledOpen(schedule, ar("2026-12-02T23:29:00"))).toBe(true);
    expect(isScheduledOpen(schedule, ar("2026-12-02T23:30:00"))).toBe(false);
  });

  it("los días deshabilitados están cerrados (lunes y martes)", () => {
    expect(isScheduledOpen(schedule, ar("2026-11-30T21:00:00"))).toBe(false); // lunes
    expect(isScheduledOpen(schedule, ar("2026-12-01T21:00:00"))).toBe(false); // martes
  });

  it("un tramo que cruza la medianoche sigue abierto al día siguiente", () => {
    const night = normalizeWeeklySchedule(
      DEFAULT_WEEKLY_SCHEDULE.map((d, i) =>
        i === 5 ? { enabled: true, open: "20:00", close: "02:00" } : { ...d, enabled: false }
      )
    );
    expect(isScheduledOpen(night, ar("2026-12-04T23:00:00"))).toBe(true); // viernes
    expect(isScheduledOpen(night, ar("2026-12-05T01:30:00"))).toBe(true); // sábado de madrugada
    expect(isScheduledOpen(night, ar("2026-12-05T02:00:00"))).toBe(false);
    expect(isScheduledOpen(night, ar("2026-12-05T21:00:00"))).toBe(false); // sábado no abre
  });

  it("calcula el próximo cambio", () => {
    expect(nextScheduleChange(schedule, ar("2026-12-02T18:00:00"))?.toISOString()).toBe(
      ar("2026-12-02T20:30:00").toISOString()
    );
    expect(nextScheduleChange(schedule, ar("2026-12-02T21:00:00"))?.toISOString()).toBe(
      ar("2026-12-02T23:30:00").toISOString()
    );
    // domingo de noche: el próximo cambio es el miércoles (lunes y martes cerrado)
    expect(nextScheduleChange(schedule, ar("2026-12-06T23:45:00"))?.toISOString()).toBe(
      ar("2026-12-09T20:30:00").toISOString()
    );
  });

  it("sin días activos nunca cambia", () => {
    const none = DEFAULT_WEEKLY_SCHEDULE.map((d) => ({ ...d, enabled: false }));
    expect(nextScheduleChange(none, ar("2026-12-02T12:00:00"))).toBeNull();
  });

  it("valida el horario", () => {
    expect(validateWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE)).toBeNull();
    expect(validateWeeklySchedule([])).not.toBeNull();
    const bad = DEFAULT_WEEKLY_SCHEDULE.map((d, i) => (i === 3 ? { ...d, open: "25:00" } : d));
    expect(validateWeeklySchedule(bad)).toMatch(/Miércoles/);
    const same = DEFAULT_WEEKLY_SCHEDULE.map((d, i) => (i === 3 ? { ...d, close: d.open } : d));
    expect(validateWeeklySchedule(same)).toMatch(/iguales/);
  });

  it("sugiere el texto público agrupando días", () => {
    expect(suggestScheduleLabel(DEFAULT_WEEKLY_SCHEDULE)).toBe("Mié a Dom · 20:30 a 23:30 hs");
  });
});

describe("estado del local", () => {
  const base = { is_open: true, weekly_schedule: DEFAULT_WEEKLY_SCHEDULE };

  it("sin horario automático manda el switch manual", () => {
    expect(resolveStoreOpen({ ...base, auto_schedule: false, is_open: false }).open).toBe(false);
    expect(resolveStoreOpen({ ...base, auto_schedule: false, is_open: true }).source).toBe("manual");
  });

  it("con horario automático manda el horario", () => {
    const s = { ...base, auto_schedule: true, is_open: false };
    expect(resolveStoreOpen(s, ar("2026-12-02T21:00:00")).open).toBe(true);
    expect(resolveStoreOpen(s, ar("2026-12-02T12:00:00")).open).toBe(false);
  });

  it("el switch manual pisa al horario hasta el próximo cambio y después vuelve solo", () => {
    const now = ar("2026-12-02T12:00:00"); // cerrado por horario
    const until = overrideUntilForToggle({ auto_schedule: true, weekly_schedule: base.weekly_schedule }, true, now);
    expect(until).toBe(ar("2026-12-02T20:30:00").toISOString());
    const s = { ...base, auto_schedule: true, is_open: true, manual_override_until: until };
    expect(resolveStoreOpen(s, ar("2026-12-02T15:00:00"))).toMatchObject({ open: true, source: "override" });
    expect(resolveStoreOpen(s, ar("2026-12-02T20:31:00"))).toMatchObject({ open: true, source: "schedule" });
    expect(resolveStoreOpen(s, ar("2026-12-02T23:45:00"))).toMatchObject({ open: false, source: "schedule" });
  });

  it("cerrar a mano en pleno horario dura hasta el cierre programado", () => {
    const now = ar("2026-12-02T22:00:00");
    const until = overrideUntilForToggle({ auto_schedule: true, weekly_schedule: base.weekly_schedule }, false, now);
    expect(until).toBe(ar("2026-12-02T23:30:00").toISOString());
  });

  it("si el switch coincide con el horario no hay nada que pisar", () => {
    const now = ar("2026-12-02T21:00:00");
    expect(overrideUntilForToggle({ auto_schedule: true, weekly_schedule: base.weekly_schedule }, true, now)).toBeNull();
    expect(overrideUntilForToggle({ auto_schedule: false, weekly_schedule: base.weekly_schedule }, false, now)).toBeNull();
  });
});
