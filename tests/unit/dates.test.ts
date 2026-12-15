import { describe, expect, it } from "vitest";
import { dateOnlyFromInput, dayKey, endOfDayFromInput, greetingFor, startOfDay, toDateInput, toDateTimeInput, tzOffsetMinutes, zonedToUtc } from "@/lib/utils/dates";

describe("Saat dilimi yardımcıları (Europe/Istanbul)", () => {
  it("İstanbul UTC+3'tür", () => {
    expect(tzOffsetMinutes(new Date("2026-06-01T12:00:00Z"))).toBe(180);
    expect(tzOffsetMinutes(new Date("2026-12-01T12:00:00Z"))).toBe(180);
  });

  it("gün başlangıcı İstanbul gece yarısıdır", () => {
    expect(startOfDay(new Date("2026-12-15T11:00:00Z")).toISOString()).toBe("2026-12-14T21:00:00.000Z");
    // UTC'de hâlâ 14 Aralık ama İstanbul'da 15 Aralık 01:00
    expect(startOfDay(new Date("2026-12-14T22:00:00Z")).toISOString()).toBe("2026-12-14T21:00:00.000Z");
  });

  it("takvim günü anahtarı İstanbul'a göredir", () => {
    expect(dayKey(new Date("2026-12-14T21:30:00Z"))).toBe("2026-12-15");
    expect(dayKey(new Date("2026-12-14T20:30:00Z"))).toBe("2026-12-14");
  });

  it("selamlama saate göre değişir", () => {
    expect(greetingFor(new Date("2026-12-15T06:00:00Z"))).toBe("Günaydın"); // 09:00
    expect(greetingFor(new Date("2026-12-15T11:00:00Z"))).toBe("İyi günler"); // 14:00
    expect(greetingFor(new Date("2026-12-15T17:00:00Z"))).toBe("İyi akşamlar"); // 20:00
  });
});

describe("form tarih yardımcıları (Aşama 3)", () => {
  it("zonedToUtc İstanbul yerel saatini UTC'ye çevirir", () => {
    expect(zonedToUtc("2026-12-20T10:00").toISOString()).toBe("2026-12-20T07:00:00.000Z");
    expect(zonedToUtc("2026-01-01T00:30").toISOString()).toBe("2025-12-31T21:30:00.000Z");
  });

  it("dateOnlyFromInput takvim gününü UTC gece yarısı olarak saklar", () => {
    expect(dateOnlyFromInput("2026-12-15").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("endOfDayFromInput teslim tarihini İstanbul gün sonuna koyar", () => {
    expect(endOfDayFromInput("2026-12-15").toISOString()).toBe("2026-12-15T20:59:59.000Z");
  });

  it("toDateInput / toDateTimeInput İstanbul saatine göre form değeri üretir", () => {
    const d = new Date("2026-12-14T22:30:00Z"); // İstanbul: 15 Aralık 01:30
    expect(toDateInput(d)).toBe("2026-12-15");
    expect(toDateTimeInput(d)).toBe("2026-12-15T01:30");
    expect(toDateInput(null)).toBe("");
  });
});
