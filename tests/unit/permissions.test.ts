import { describe, expect, it } from "vitest";
import { can, outranksOrEquals, permissionsOf } from "@/lib/permissions/roles";

describe("Rol tabanlı yetkilendirme", () => {
  it("ADMIN tüm yetkilere sahiptir", () => {
    expect(can("ADMIN", "member:invite")).toBe(true);
    expect(can("ADMIN", "ai:budget-manage")).toBe(true);
    expect(can("ADMIN", "audit:read")).toBe(true);
  });

  it("MANAGER görev atayabilir ama çalışan davet edemez ve AI bütçesini yönetemez", () => {
    expect(can("MANAGER", "task:assign")).toBe(true);
    expect(can("MANAGER", "report:team")).toBe(true);
    expect(can("MANAGER", "member:invite")).toBe(false);
    expect(can("MANAGER", "ai:budget-manage")).toBe(false);
    expect(can("MANAGER", "report:company")).toBe(false);
  });

  it("EMPLOYEE yalnızca temel yetkilere sahiptir", () => {
    expect(can("EMPLOYEE", "ai:use")).toBe(true);
    expect(can("EMPLOYEE", "report:own")).toBe(true);
    expect(can("EMPLOYEE", "task:assign")).toBe(false);
    expect(can("EMPLOYEE", "member:update-role")).toBe(false);
    expect(can("EMPLOYEE", "company:update")).toBe(false);
  });

  it("Yetki kümeleri hiyerarşiktir (EMPLOYEE ⊂ MANAGER ⊂ ADMIN)", () => {
    const employee = permissionsOf("EMPLOYEE");
    const manager = permissionsOf("MANAGER");
    const admin = permissionsOf("ADMIN");
    expect(employee.every((p) => manager.includes(p))).toBe(true);
    expect(manager.every((p) => admin.includes(p))).toBe(true);
  });

  it("Rol sıralaması doğru karşılaştırılır", () => {
    expect(outranksOrEquals("ADMIN", "MANAGER")).toBe(true);
    expect(outranksOrEquals("MANAGER", "ADMIN")).toBe(false);
    expect(outranksOrEquals("EMPLOYEE", "EMPLOYEE")).toBe(true);
  });
});
