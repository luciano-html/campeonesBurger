/**
 * Horario automático de apertura y cierre del local.
 *
 * - Hay un horario semanal (un tramo por día, puede cruzar la medianoche: 20:00 -> 02:00).
 * - Si el horario automático está activado, el estado del local sale del horario.
 * - El switch manual del panel PISA al horario hasta el próximo cambio programado
 *   (`manual_override_until`); pasado ese momento vuelve solo al horario.
 * - El estado se calcula al leer (no hay cron): funciona igual en servidor y navegador.
 *
 * Argentina no tiene horario de verano (UTC-3 fijo), así que se calcula con desplazamiento fijo.
 */

export interface DaySchedule {
  enabled: boolean;
  /** "HH:MM" 24 hs */
  open: string;
  /** "HH:MM" 24 hs. Si es menor o igual a `open`, el tramo cruza la medianoche. */
  close: string;
}

/** Índice 0 = domingo ... 6 = sábado (igual que Date.getDay). */
export type WeeklySchedule = DaySchedule[];

export interface ScheduleSettings {
  is_open: boolean;
  auto_schedule?: boolean | null;
  weekly_schedule?: WeeklySchedule | null;
  manual_override_until?: string | null;
}

export type StoreOpenSource = "manual" | "schedule" | "override";

export interface StoreOpenState {
  open: boolean;
  source: StoreOpenSource;
  /** Próximo cambio programado (ISO) si el horario automático está activo. */
  nextChangeAt: string | null;
}

export const DAY_NAMES = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

const AR_OFFSET_MS = -3 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const DAY_MS = 24 * 60 * MIN;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = [
  { enabled: true, open: "20:30", close: "23:30" }, // domingo
  { enabled: false, open: "20:30", close: "23:30" }, // lunes
  { enabled: false, open: "20:30", close: "23:30" }, // martes
  { enabled: true, open: "20:30", close: "23:30" }, // miércoles
  { enabled: true, open: "20:30", close: "23:30" }, // jueves
  { enabled: true, open: "20:30", close: "23:30" }, // viernes
  { enabled: true, open: "20:30", close: "23:30" }, // sábado
];

export function parseTime(value: string): number | null {
  const m = TIME_RE.exec(value ?? "");
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Normaliza lo que venga del cliente o de la base a un horario semanal válido de 7 días. */
export function normalizeWeeklySchedule(raw: unknown): WeeklySchedule {
  const list = Array.isArray(raw) ? raw : [];
  return DEFAULT_WEEKLY_SCHEDULE.map((fallback, i) => {
    const d = (list[i] ?? {}) as Partial<DaySchedule>;
    const open = typeof d.open === "string" && parseTime(d.open) !== null ? d.open : fallback.open;
    const close =
      typeof d.close === "string" && parseTime(d.close) !== null ? d.close : fallback.close;
    return {
      enabled: typeof d.enabled === "boolean" ? d.enabled : fallback.enabled,
      open,
      close,
    };
  });
}

/** Valida un horario enviado por el panel. Devuelve un mensaje de error o null. */
export function validateWeeklySchedule(raw: unknown): string | null {
  if (!Array.isArray(raw) || raw.length !== 7) return "El horario semanal debe tener 7 días.";
  for (let i = 0; i < 7; i++) {
    const d = raw[i] as Partial<DaySchedule> | null;
    if (!d || typeof d.enabled !== "boolean") return `Horario inválido para ${DAY_NAMES[i]}.`;
    if (d.enabled) {
      const o = parseTime(String(d.open));
      const c = parseTime(String(d.close));
      if (o === null || c === null) return `Hora inválida para ${DAY_NAMES[i]} (usá HH:MM).`;
      if (o === c) return `${DAY_NAMES[i]}: la apertura y el cierre no pueden ser iguales.`;
    }
  }
  return null;
}

/** Fecha "corrida" a hora Argentina: sus getUTC* devuelven la hora local de Argentina. */
function toArgentina(date: Date): Date {
  return new Date(date.getTime() + AR_OFFSET_MS);
}

function dayIsOpenAt(schedule: WeeklySchedule, dow: number, minutes: number): boolean {
  // Tramo que arranca hoy
  const today = schedule[dow];
  if (today?.enabled) {
    const o = parseTime(today.open);
    const c = parseTime(today.close);
    if (o !== null && c !== null) {
      if (c > o ? minutes >= o && minutes < c : minutes >= o) return true;
    }
  }
  // Tramo de ayer que cruza la medianoche
  const yesterday = schedule[(dow + 6) % 7];
  if (yesterday?.enabled) {
    const o = parseTime(yesterday.open);
    const c = parseTime(yesterday.close);
    if (o !== null && c !== null && c <= o && minutes < c) return true;
  }
  return false;
}

/** ¿El horario semanal dice que a esta hora el local está abierto? */
export function isScheduledOpen(schedule: WeeklySchedule, at: Date = new Date()): boolean {
  const ar = toArgentina(at);
  return dayIsOpenAt(schedule, ar.getUTCDay(), ar.getUTCHours() * 60 + ar.getUTCMinutes());
}

/** Próximo instante en que el horario cambia de estado (abre o cierra). null si nunca cambia. */
export function nextScheduleChange(schedule: WeeklySchedule, at: Date = new Date()): Date | null {
  const current = isScheduledOpen(schedule, at);
  const ar = toArgentina(at);
  const dayStart = Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate());
  const candidates: number[] = [];
  for (let offset = 0; offset <= 8; offset++) {
    const base = dayStart + offset * DAY_MS;
    const dow = new Date(base).getUTCDay();
    const day = schedule[dow];
    if (!day?.enabled) continue;
    const o = parseTime(day.open);
    const c = parseTime(day.close);
    if (o === null || c === null) continue;
    candidates.push(base + o * MIN);
    candidates.push(base + (c > o ? c : c + 24 * 60) * MIN);
  }
  const nowAr = at.getTime() + AR_OFFSET_MS;
  candidates.sort((a, b) => a - b);
  for (const t of candidates) {
    if (t <= nowAr) continue;
    const state = isScheduledOpen(schedule, new Date(t - AR_OFFSET_MS));
    if (state !== current) return new Date(t - AR_OFFSET_MS);
  }
  return null;
}

/** Estado real del local ahora: combina switch manual, horario automático y pisado vigente. */
export function resolveStoreOpen(settings: ScheduleSettings, now: Date = new Date()): StoreOpenState {
  if (!settings.auto_schedule) {
    return { open: Boolean(settings.is_open), source: "manual", nextChangeAt: null };
  }
  const schedule = normalizeWeeklySchedule(settings.weekly_schedule);
  const nextChange = nextScheduleChange(schedule, now);
  const nextChangeAt = nextChange ? nextChange.toISOString() : null;
  const until = settings.manual_override_until ? Date.parse(settings.manual_override_until) : NaN;
  if (Number.isFinite(until) && until > now.getTime()) {
    return { open: Boolean(settings.is_open), source: "override", nextChangeAt: new Date(until).toISOString() };
  }
  return { open: isScheduledOpen(schedule, now), source: "schedule", nextChangeAt };
}

/**
 * Qué `manual_override_until` guardar cuando el equipo toca el switch.
 * Con horario automático: se pisa hasta el próximo cambio programado, salvo que el estado
 * elegido coincida con el del horario (no hay nada que pisar).
 */
export function overrideUntilForToggle(
  settings: Omit<ScheduleSettings, "is_open">,
  wantOpen: boolean,
  now: Date = new Date()
): string | null {
  if (!settings.auto_schedule) return null;
  const schedule = normalizeWeeklySchedule(settings.weekly_schedule);
  if (isScheduledOpen(schedule, now) === wantOpen) return null;
  const next = nextScheduleChange(schedule, now);
  // Sin próximo cambio (horario vacío): el pisado dura hasta que se vuelva a tocar el switch.
  return next ? next.toISOString() : new Date(now.getTime() + 365 * DAY_MS).toISOString();
}

/** Resumen corto para mostrar: "Hoy 20:30 a 23:30" / "Hoy cerrado". */
export function describeDay(day: DaySchedule): string {
  return day.enabled ? `${day.open} a ${day.close}` : "Cerrado";
}

/** "Mié a Dom · 20:30 a 23:30 hs" a partir del horario (para sugerir la etiqueta pública). */
export function suggestScheduleLabel(schedule: WeeklySchedule): string {
  const short = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: { from: number; to: number; range: string }[] = [];
  for (let i = 0; i < order.length; i++) {
    const d = schedule[order[i]];
    if (!d?.enabled) continue;
    const range = `${d.open} a ${d.close}`;
    const last = groups[groups.length - 1];
    if (last && last.to === i - 1 && last.range === range) last.to = i;
    else groups.push({ from: i, to: i, range });
  }
  if (groups.length === 0) return "Cerrado por el momento";
  return groups
    .map((g) =>
      `${g.from === g.to ? short[order[g.from]] : `${short[order[g.from]]} a ${short[order[g.to]]}`} · ${g.range} hs`
    )
    .join(" · ");
}
