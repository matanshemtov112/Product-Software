import { describe, expect, it } from "vitest";
import { distanceKm, insideAny, insideArea, isNearIsrael, polygonBounds, polygonPoints, servesCustomer } from "./geo";

const telAviv = { lat: 32.0853, lng: 34.7818 };
const jerusalem = { lat: 31.7683, lng: 35.2137 };
const haifa = { lat: 32.794, lng: 34.9896 };

describe("distanceKm", () => {
  it("measures real distances between cities", () => {
    expect(distanceKm(telAviv, jerusalem)).toBeGreaterThan(50);
    expect(distanceKm(telAviv, jerusalem)).toBeLessThan(57);
    expect(distanceKm(telAviv, telAviv)).toBe(0);
  });
});

describe("insideAny", () => {
  it("a point is inside a circle when it is within its radius", () => {
    expect(insideAny([{ ...telAviv, radiusKm: 20 }], { lat: 32.0, lng: 34.8 })).toBe(true);
    expect(insideAny([{ ...telAviv, radiusKm: 20 }], jerusalem)).toBe(false);
    expect(
      insideAny(
        [
          { ...telAviv, radiusKm: 20 },
          { ...jerusalem, radiusKm: 5 },
        ],
        jerusalem,
      ),
    ).toBe(true);
    expect(insideAny([], telAviv)).toBe(false);
  });
});

describe("isNearIsrael", () => {
  it("accepts Israeli cities and rejects points far away", () => {
    expect(isNearIsrael(haifa)).toBe(true);
    expect(isNearIsrael({ lat: 29.55, lng: 34.95 })).toBe(true); // אילת
    expect(isNearIsrael({ lat: 48.85, lng: 2.35 })).toBe(false);
  });
});

describe("servesCustomer", () => {
  const center = { regionId: "center", point: telAviv };
  it("a supplier with map areas serves only customers inside them", () => {
    const supplier = { areas: [{ ...haifa, radiusKm: 30 }], regionIds: ["center"] };
    expect(servesCustomer(supplier, center)).toBe(false);
    expect(servesCustomer(supplier, { regionId: "north", point: haifa })).toBe(true);
  });
  it("a supplier without map areas serves by general region", () => {
    expect(servesCustomer({ areas: [], regionIds: ["center"] }, center)).toBe(true);
    expect(servesCustomer({ areas: [], regionIds: ["north"] }, center)).toBe(false);
  });
  it("a customer not yet on the map is matched by general region", () => {
    const supplier = { areas: [{ ...haifa, radiusKm: 30 }], regionIds: ["center"] };
    expect(servesCustomer(supplier, { regionId: "center", point: null })).toBe(true);
  });
});

describe("drawn delivery areas", () => {
  // משולש סביב תל אביב
  const triangle: [number, number][] = [
    [32.15, 34.75],
    [32.0, 34.95],
    [31.95, 34.7],
  ];
  const telAviv = { lat: 32.07, lng: 34.79 };
  const haifa = { lat: 32.79, lng: 34.99 };

  it("finds points inside and outside a polygon", () => {
    const area = { shape: "POLYGON" as const, polygon: triangle, lat: 0, lng: 0, radiusKm: 0 };
    expect(insideArea(area, telAviv)).toBe(true);
    expect(insideArea(area, haifa)).toBe(false);
  });

  it("ignores broken polygons instead of matching everything", () => {
    expect(insideArea({ shape: "POLYGON", polygon: [[32, 34]], lat: 32, lng: 34, radiusKm: 50 }, telAviv)).toBe(false);
    expect(polygonPoints("nope")).toBeNull();
  });

  it("serves a customer inside a drawn area alongside circles", () => {
    const areas = [
      { lat: haifa.lat, lng: haifa.lng, radiusKm: 1 },
      { shape: "POLYGON" as const, polygon: triangle, lat: 0, lng: 0, radiusKm: 0 },
    ];
    expect(servesCustomer({ areas, regionIds: [] }, { regionId: "x", point: telAviv })).toBe(true);
  });

  it("computes a center and bounding radius for a polygon", () => {
    const b = polygonBounds(triangle.map(([lat, lng]) => ({ lat, lng })));
    expect(b.lat).toBeCloseTo(32.033, 2);
    expect(b.radiusKm).toBeGreaterThan(10);
    expect(b.radiusKm).toBeLessThan(20);
  });
});
