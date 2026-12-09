export type Descriptor = ArrayLike<number>;

export type Person = {
  id: string;
  name: string;
  descriptors: number[][];
  createdAt: string;
};

export type MatchSettings = {
  /** Distância máxima para considerar a mesma pessoa. */
  threshold: number;
  /** Diferença mínima entre a 1ª e a 2ª pessoa mais próximas. */
  margin: number;
};

export const DEFAULT_SETTINGS: MatchSettings = { threshold: 0.5, margin: 0.06 };

export type MatchResult =
  | { status: "match"; person: Person; distance: number }
  | { status: "unknown"; reason: "empty" | "far" | "ambiguous"; nearest?: Person; distance?: number };

export function euclidean(a: Descriptor, b: Descriptor): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/** Menor distância entre o descritor e qualquer amostra da pessoa. */
export function personDistance(descriptor: Descriptor, person: Person): number {
  let best = Infinity;
  for (const sample of person.descriptors) {
    const d = euclidean(descriptor, sample);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Compara com todas as pessoas. Só reconhece se a mais próxima estiver abaixo do
 * limiar E houver folga suficiente para a segunda — evita confundir pessoas parecidas.
 */
export function match(
  descriptor: Descriptor,
  people: Person[],
  settings: MatchSettings = DEFAULT_SETTINGS,
): MatchResult {
  const ranked = people
    .filter((p) => p.descriptors.length > 0)
    .map((person) => ({ person, distance: personDistance(descriptor, person) }))
    .sort((a, b) => a.distance - b.distance);

  if (ranked.length === 0) return { status: "unknown", reason: "empty" };

  const [best, second] = ranked;
  if (best.distance >= settings.threshold) {
    return { status: "unknown", reason: "far", nearest: best.person, distance: best.distance };
  }
  if (second && second.distance - best.distance < settings.margin) {
    return { status: "unknown", reason: "ambiguous", nearest: best.person, distance: best.distance };
  }
  return { status: "match", person: best.person, distance: best.distance };
}

/** Rótulo honesto de confiança a partir da distância (sem porcentagens infladas). */
export function confidenceLabel(distance: number, settings: MatchSettings = DEFAULT_SETTINGS): string {
  if (distance < settings.threshold * 0.7) return "alta";
  return "média";
}
