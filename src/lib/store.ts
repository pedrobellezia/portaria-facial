import { get, set } from "idb-keyval";
import { DEFAULT_SETTINGS, type MatchSettings, type Person } from "./matcher";

const PEOPLE_KEY = "portaria:moradores";
const SETTINGS_KEY = "portaria:ajustes";

export async function loadPeople(): Promise<Person[]> {
  return (await get<Person[]>(PEOPLE_KEY)) ?? [];
}

export async function savePeople(people: Person[]): Promise<void> {
  await set(PEOPLE_KEY, people);
}

export async function loadSettings(): Promise<MatchSettings> {
  return { ...DEFAULT_SETTINGS, ...((await get<MatchSettings>(SETTINGS_KEY)) ?? {}) };
}

export async function saveSettings(settings: MatchSettings): Promise<void> {
  await set(SETTINGS_KEY, settings);
}

type ExportFile = { format: "portaria-facial"; version: 1; people: Person[] };

export function exportPeople(people: Person[]): Blob {
  const data: ExportFile = { format: "portaria-facial", version: 1, people };
  return new Blob([JSON.stringify(data)], { type: "application/json" });
}

/** Valida o arquivo importado: só nome e vetores de 128 números são aceitos. */
export function parseImport(text: string): Person[] {
  const data = JSON.parse(text) as Partial<ExportFile>;
  if (data.format !== "portaria-facial" || !Array.isArray(data.people)) {
    throw new Error("Arquivo não reconhecido.");
  }
  return data.people.map((p) => {
    if (typeof p.name !== "string" || !p.name.trim() || !Array.isArray(p.descriptors)) {
      throw new Error("Arquivo com cadastro inválido.");
    }
    const descriptors = p.descriptors.filter(
      (d) => Array.isArray(d) && d.length === 128 && d.every((n) => typeof n === "number" && Number.isFinite(n)),
    );
    if (descriptors.length === 0) throw new Error(`Cadastro de ${p.name} sem amostras válidas.`);
    return {
      id: typeof p.id === "string" ? p.id : crypto.randomUUID(),
      name: p.name.trim().slice(0, 80),
      descriptors,
      createdAt: typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
    };
  });
}
