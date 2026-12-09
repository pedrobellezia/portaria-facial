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
