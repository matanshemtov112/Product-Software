import { describe, expect, it } from "vitest";
import {
  awaitingResponse,
  canDecide,
  countsTowardStage,
  penalized,
  reportsToNextStage,
  violationStage,
} from "./price-violations";

describe("violationStage", () => {
  it("moves through the four stages at 7, 15, 25 and 40 reports", () => {
    expect(violationStage(0)).toBe(0);
    expect(violationStage(6)).toBe(0);
    expect(violationStage(7)).toBe(1);
    expect(violationStage(14)).toBe(1);
    expect(violationStage(15)).toBe(2);
    expect(violationStage(25)).toBe(3);
    expect(violationStage(39)).toBe(3);
    expect(violationStage(40)).toBe(4);
    expect(violationStage(100)).toBe(4);
  });
  it("counts what is missing for the next stage", () => {
    expect(reportsToNextStage(5)).toBe(2);
    expect(reportsToNextStage(15)).toBe(10);
    expect(reportsToNextStage(40)).toBeNull();
  });
});

describe("penalized", () => {
  it("lowers reliability but not below the floor", () => {
    expect(penalized(0.9)).toBe(0.6);
    expect(penalized(0.4)).toBe(0.3);
  });
});

describe("supplier response window", () => {
  const now = new Date("2026-12-25T10:00:00Z");
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
  const report = (
    days: number,
    extra: Partial<{
      status: "OPEN" | "CONFIRMED" | "DISMISSED";
      responded: boolean;
    }> = {},
  ) => ({
    status: extra.status ?? ("OPEN" as const),
    createdAt: daysAgo(days),
    supplierRespondedAt: extra.responded
      ? daysAgo(Math.max(0, days - 1))
      : null,
  });

  it("gives the supplier 7 days before a report counts or can be decided", () => {
    expect(awaitingResponse(report(3), now)).toBe(true);
    expect(canDecide(report(3), now)).toBe(false);
    expect(countsTowardStage(report(3), now)).toBe(false);
    expect(awaitingResponse(report(8), now)).toBe(false);
    expect(canDecide(report(8), now)).toBe(true);
    expect(countsTowardStage(report(8), now)).toBe(true);
  });

  it("waits for the admin once the supplier responded", () => {
    expect(canDecide(report(2, { responded: true }), now)).toBe(true);
    expect(awaitingResponse(report(2, { responded: true }), now)).toBe(false);
    expect(countsTowardStage(report(20, { responded: true }), now)).toBe(false);
    expect(
      countsTowardStage(
        report(2, { status: "CONFIRMED", responded: true }),
        now,
      ),
    ).toBe(true);
  });

  it("never counts dismissed or old reports", () => {
    expect(countsTowardStage(report(20, { status: "DISMISSED" }), now)).toBe(
      false,
    );
    expect(countsTowardStage(report(91, { status: "CONFIRMED" }), now)).toBe(
      false,
    );
  });
});
