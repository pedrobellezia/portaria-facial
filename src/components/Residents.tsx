import { DEFAULT_SETTINGS, type MatchSettings, type Person } from "../lib/matcher";

type Props = {
  people: Person[];
  settings: MatchSettings;
  onRemove: (id: string) => Promise<void>;
  onClear: () => Promise<void>;
  onSettings: (s: MatchSettings) => Promise<void>;
  onNew: () => void;
};

export function Residents({ people, settings, onRemove, onClear, onSettings, onNew }: Props) {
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
          <p className="muted">Ninguém cadastrado. Qualquer rosto na câmera fecha a porta.</p>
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
          Os cadastros ficam apenas neste navegador e contêm só o nome e vetores numéricos do rosto, sem fotos.
        </p>
        <button
          className="btn btn-danger"
          disabled={people.length === 0}
          onClick={() => {
            if (confirm("Apagar todos os cadastros deste navegador?")) onClear();
          }}
        >
          Apagar tudo
        </button>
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
