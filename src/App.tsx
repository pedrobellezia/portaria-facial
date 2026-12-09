import { useEffect, useState } from "react";
import { loadModels } from "./lib/face";
import { DEFAULT_SETTINGS, type MatchSettings, type Person } from "./lib/matcher";
import { loadPeople, loadSettings, savePeople, saveSettings } from "./lib/store";
import { Gate } from "./components/Gate";
import { Enroll } from "./components/Enroll";
import { Residents } from "./components/Residents";
import { Login } from "./components/Login";
import { isLoggedIn, logout } from "./lib/auth";

type Tab = "portaria" | "cadastro" | "moradores";

const TABS: { id: Tab; label: string }[] = [
  { id: "portaria", label: "Portaria" },
  { id: "cadastro", label: "Cadastrar morador" },
  { id: "moradores", label: "Moradores" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("portaria");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [settings, setSettings] = useState<MatchSettings>(DEFAULT_SETTINGS);
  const [seed, setSeed] = useState<Float32Array | null>(null);
  const [enrollKey, setEnrollKey] = useState(0);
  const [moderator, setModerator] = useState(isLoggedIn);

  useEffect(() => {
    Promise.all([loadModels(), loadPeople(), loadSettings()])
      .then(([, p, s]) => {
        setPeople(p);
        setSettings(s);
        setStatus("ready");
      })
      .catch((e) => {
        console.error(e);
        setLoadError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
  }, []);

  async function updatePeople(next: Person[]) {
    await savePeople(next);
    setPeople(next);
  }

  function goEnroll(fromGate: Float32Array | null) {
    setSeed(fromGate);
    setEnrollKey((k) => k + 1);
    setTab("cadastro");
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <strong>Portaria</strong>
          <span className="muted">acesso por reconhecimento facial</span>
        </div>
        <nav>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "tab active" : "tab"}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => (t.id === "cadastro" ? goEnroll(null) : setTab(t.id))}
            >
              {t.label}
              {t.id === "moradores" && status === "ready" && moderator && <span className="count">{people.length}</span>}
            </button>
          ))}
          {moderator && (
            <button
              className="tab"
              onClick={() => {
                logout();
                setModerator(false);
              }}
            >
              Sair
            </button>
          )}
        </nav>
      </header>

      <main>
        {status === "loading" && (
          <div className="center">
            <p>Carregando modelos de reconhecimento…</p>
            <p className="muted small">Cerca de 12 MB na primeira visita; depois fica em cache.</p>
          </div>
        )}
        {status === "error" && (
          <div className="center">
            <p>Não foi possível carregar os modelos.</p>
            <p className="muted small mono">{loadError}</p>
            <button className="btn" onClick={() => location.reload()}>
              Tentar de novo
            </button>
          </div>
        )}
        {status === "ready" && tab === "portaria" && (
          <Gate people={people} settings={settings} onEnroll={(d) => goEnroll(d)} />
        )}
        {status === "ready" && tab === "cadastro" && (
          <Enroll
            key={enrollKey}
            people={people}
            settings={settings}
            seed={seed}
            onSave={(p) => updatePeople([...people, p])}
            onAddSamples={(id, ds) =>
              updatePeople(people.map((p) => (p.id === id ? { ...p, descriptors: [...p.descriptors, ...ds] } : p)))
            }
            onDone={() => {
              setSeed(null);
              setTab("portaria");
            }}
          />
        )}
        {status === "ready" && tab === "moradores" && !moderator && <Login onSuccess={() => setModerator(true)} />}
        {status === "ready" && tab === "moradores" && moderator && (
          <Residents
            people={people}
            settings={settings}
            onRemove={(id) => updatePeople(people.filter((p) => p.id !== id))}
            onClear={() => updatePeople([])}
            onSettings={async (s) => {
              setSettings(s);
              await saveSettings(s);
            }}
            onNew={() => goEnroll(null)}
          />
        )}
      </main>

      <footer className="foot muted small">
        Tudo é processado no seu navegador. Nenhuma imagem é enviada ou armazenada.
      </footer>
    </div>
  );
}
