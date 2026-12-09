import { useRef, useState } from "react";
import { DEFAULT_SETTINGS, type MatchSettings, type Person } from "../lib/matcher";
import { exportPeople, parseImport } from "../lib/store";

type Props = {
  people: Person[];
  settings: MatchSettings;
  onRemove: (id: string) => Promise<void>;
  onClear: () => Promise<void>;
  onImport: (people: Person[]) => Promise<void>;
  onSettings: (s: MatchSettings) => Promise<void>;
  onNew: () => void;
};

export function Residents({ people, settings, onRemove, onClear, onImport, onSettings, onNew }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  function download() {
    const url = URL.createObjectURL(exportPeople(people));
    const a = document.createElement("a");
    a.href = url;
    a.download = `moradores-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importFile(file: File) {
    try {
      const imported = parseImport(await file.text());
      await onImport(imported);
      setMessage(`${imported.length} cadastro(s) importado(s).`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha ao importar.");
    }
  }

  return (
    <div className="residents">
      <section>
        <div className="section-head">
          <h2>Moradores</h2>
          <button className="btn btn-primary" onClick={onNew}>
            Novo cadastro
          </button>
        </div>

        {people.length === 0 ? (
          <p className="muted">Ninguém cadastrado. A porta não abre para ninguém até o primeiro cadastro.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th className="num">Amostras</th>
                <th>Cadastrado em</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {[...people]
                .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
                .map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="num mono">{p.descriptors.length}</td>
                    <td className="muted">{new Date(p.createdAt).toLocaleDateString("pt-BR")}</td>
                    <td className="actions">
                      <button
                        className="btn btn-quiet"
                        onClick={() => {
                          if (confirm(`Excluir o cadastro de ${p.name}?`)) onRemove(p.id);
                        }}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>Dados</h2>
        <p className="muted">
          Os cadastros ficam apenas neste navegador (IndexedDB) e contêm só nome e vetores numéricos do rosto, sem
          fotos. Para usar em outro aparelho, exporte e importe o arquivo. Não publique esse arquivo.
        </p>
        <div className="row">
          <button className="btn" onClick={download} disabled={people.length === 0}>
            Exportar
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Importar
          </button>
          <button
            className="btn btn-danger"
            disabled={people.length === 0}
            onClick={() => {
              if (confirm("Apagar todos os cadastros deste navegador?")) onClear();
            }}
          >
            Apagar tudo
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) importFile(f);
            }}
          />
        </div>
        {message && <p className="small">{message}</p>}
      </section>

      <section>
        <h2>Ajustes do reconhecimento</h2>
        <label className="field">
          <span>
            Limiar de distância <span className="mono">{settings.threshold.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={0.35}
            max={0.6}
            step={0.01}
            value={settings.threshold}
            onChange={(e) => onSettings({ ...settings, threshold: Number(e.target.value) })}
          />
          <small className="muted">Menor = mais rigoroso (nega mais). Maior = mais permissivo.</small>
        </label>
        <label className="field">
          <span>
            Margem para o segundo mais parecido <span className="mono">{settings.margin.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={0}
            max={0.15}
            step={0.01}
            value={settings.margin}
            onChange={(e) => onSettings({ ...settings, margin: Number(e.target.value) })}
          />
          <small className="muted">Nega o acesso quando dois moradores ficam parecidos demais com o rosto.</small>
        </label>
        <button className="btn btn-quiet" onClick={() => onSettings(DEFAULT_SETTINGS)}>
          Restaurar padrão
        </button>
      </section>
    </div>
  );
}
