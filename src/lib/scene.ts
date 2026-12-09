import { match, type Descriptor, type MatchResult, type MatchSettings, type Person } from "./matcher";

export type UnknownReason = Extract<MatchResult, { status: "unknown" }>["reason"];

/** O que a câmera mostra num instante, já resumido para decidir a porta. */
export type Scene =
  | { kind: "empty" }
  | { kind: "residents"; residents: { person: Person; distance: number }[] }
  | { kind: "stranger"; descriptor: Descriptor; reason: UnknownReason };

/** Chave estável da cena, usada para exigir a mesma leitura em quadros seguidos. */
export function sceneKey(scene: Scene): string {
  if (scene.kind === "residents") {
    return "residents:" + scene.residents.map((r) => r.person.id).sort().join(",");
  }
  return scene.kind;
}

/**
 * Qualquer rosto não reconhecido manda a cena para "stranger", mesmo que haja
 * moradores junto: ninguém entra de carona.
 */
export function classifyScene(
  descriptors: Descriptor[],
  people: Person[],
  settings: MatchSettings,
): Scene {
  if (descriptors.length === 0) return { kind: "empty" };
  const residents: { person: Person; distance: number }[] = [];
  for (const d of descriptors) {
    const r = match(d, people, settings);
    if (r.status !== "match") return { kind: "stranger", descriptor: d, reason: r.reason };
    if (!residents.some((x) => x.person.id === r.person.id)) {
      residents.push({ person: r.person, distance: r.distance });
    }
  }
  return { kind: "residents", residents };
}

/** Quantas leituras recentes são consideradas para decidir a porta. */
export const WINDOW = 3;

/**
 * Decide a cena a partir das últimas leituras (mais recente no fim).
 * Fechar tem prioridade: basta o desconhecido aparecer em 2 das últimas 3,
 * mesmo que o rosto tenha sumido num quadro. Abrir exige 3 leituras iguais.
 */
export function decide(history: Scene[]): Scene | null {
  const recent = history.slice(-WINDOW);
  const strangers = recent.filter((s) => s.kind === "stranger");
  if (strangers.length >= 2) return strangers[strangers.length - 1];
  if (recent.length < WINDOW) return null;
  const key = sceneKey(recent[0]);
  return recent.every((s) => sceneKey(s) === key) ? recent[recent.length - 1] : null;
}
