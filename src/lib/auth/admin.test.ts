import { beforeEach, describe, expect, it, vi } from "vitest";

const requireRole = vi.fn();
vi.mock("./current", () => ({ requireRole: (role: string) => requireRole(role) }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));

const { adminAction, requireAdmin } = await import("./admin");
const { LIMITS } = await import("@/lib/rate-limit");

beforeEach(() => {
  requireRole.mockReset();
});

describe("admin guard", () => {
  it("checks the ADMIN role (with 2FA, in requireRole) for pages and actions", async () => {
    requireRole.mockResolvedValue({ userId: "adm1", role: "ADMIN", name: "מנהל", v: 0 });
    await requireAdmin();
    await adminAction();
    expect(requireRole).toHaveBeenCalledTimes(2);
    expect(requireRole).toHaveBeenNthCalledWith(1, "ADMIN");
    expect(requireRole).toHaveBeenNthCalledWith(2, "ADMIN");
  });

  it("stops when requireRole refuses (not an admin, or no 2FA)", async () => {
    requireRole.mockRejectedValue(new Error("redirect:/login"));
    await expect(adminAction()).rejects.toThrow("redirect:/login");
    await expect(requireAdmin()).rejects.toThrow("redirect:/login");
  });

  it("limits how many admin actions one admin can do in a short time", async () => {
    requireRole.mockResolvedValue({ userId: "adm-busy", role: "ADMIN", name: "מנהל", v: 0 });
    for (let i = 0; i < LIMITS.adminActions.max; i++) await adminAction();
    await expect(adminAction()).rejects.toThrow("redirect:/admin/busy");
  });
});
