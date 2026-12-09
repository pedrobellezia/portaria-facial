import { describe, expect, it } from "vitest";
import { match, type Person } from "./matcher";

/** Vetor de 128 posições com valor `v` na posição `i`. */
function vec(i: number, v = 1): number[] {
  const a = new Array(128).fill(0);
  a[i] = v;
  return a;
}

const ana: Person = { id: "a", name: "Ana", descriptors: [vec(0), vec(0, 0.9)], createdAt: "" };
const bia: Person = { id: "b", name: "Bia", descriptors: [vec(1)], createdAt: "" };
const settings = { threshold: 0.5, margin: 0.06 };

describe("match", () => {
  it("nega quando não há ninguém cadastrado", () => {
    expect(match(vec(0), [], settings)).toEqual({ status: "unknown", reason: "empty" });
  });

  it("reconhece pela amostra mais próxima", () => {
    const r = match(vec(0, 0.95), [ana, bia], settings);
    expect(r.status).toBe("match");
    if (r.status === "match") {
      expect(r.person.name).toBe("Ana");
      expect(r.distance).toBeCloseTo(0.05);
    }
  });

  it("nega quando o rosto está longe de todos", () => {
    const r = match(vec(5), [ana, bia], settings);
    expect(r).toMatchObject({ status: "unknown", reason: "far" });
  });

  it("nega quando dois moradores ficam parecidos demais", () => {
    const quaseAna: Person = { id: "c", name: "Clara", descriptors: [vec(0, 0.97)], createdAt: "" };
    const r = match(vec(0, 0.99), [ana, quaseAna], settings);
    expect(r).toMatchObject({ status: "unknown", reason: "ambiguous" });
  });

  it("ignora pessoas sem amostras", () => {
    const vazio: Person = { id: "x", name: "X", descriptors: [], createdAt: "" };
    expect(match(vec(0), [vazio], settings)).toMatchObject({ reason: "empty" });
  });
});
