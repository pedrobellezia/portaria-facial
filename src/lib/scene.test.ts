import { describe, expect, it } from "vitest";
import { classifyScene, sceneKey } from "./scene";
import type { Person } from "./matcher";

function vec(i: number, v = 1): number[] {
  const a = new Array(128).fill(0);
  a[i] = v;
  return a;
}
const ana: Person = { id: "a", name: "Ana", descriptors: [vec(0)], createdAt: "" };
const bia: Person = { id: "b", name: "Bia", descriptors: [vec(1)], createdAt: "" };
const people = [ana, bia];
const settings = { threshold: 0.5, margin: 0.06 };

describe("classifyScene", () => {
  it("sem rostos é cena vazia", () => {
    expect(classifyScene([], people, settings)).toEqual({ kind: "empty" });
  });

  it("só moradores libera e lista todos", () => {
    const s = classifyScene([vec(0), vec(1)], people, settings);
    expect(s.kind).toBe("residents");
    expect(sceneKey(s)).toBe("residents:a,b");
  });

  it("um desconhecido junto de um morador fecha a porta", () => {
    const s = classifyScene([vec(0), vec(7)], people, settings);
    expect(s).toMatchObject({ kind: "stranger", reason: "far" });
  });

  it("a chave não depende da ordem dos rostos", () => {
    const a = classifyScene([vec(0), vec(1)], people, settings);
    const b = classifyScene([vec(1), vec(0)], people, settings);
    expect(sceneKey(a)).toBe(sceneKey(b));
  });
});
