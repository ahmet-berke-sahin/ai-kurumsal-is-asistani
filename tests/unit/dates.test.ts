import { describe, expect, it } from "vitest";
import { dayKey, greetingFor, startOfDay, tzOffsetMinutes } from "@/lib/utils/dates";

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
