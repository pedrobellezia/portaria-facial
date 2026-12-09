import { useEffect, useRef, useState } from "react";
import { detectFaces, loadImageFromFile } from "../lib/face";
import { euclidean, match, type MatchSettings, type Person } from "../lib/matcher";
import { drawOverlays } from "../lib/draw";
import { useCamera } from "../hooks/useCamera";

type Props = {
  people: Person[];
  settings: MatchSettings;
  seed: Float32Array | null;
  onSave: (person: Person) => Promise<void>;
  onAddSamples: (personId: string, descriptors: number[][]) => Promise<void>;
  onDone: () => void;
};

const TARGET = 5;
const MIN_TO_SAVE = 3;
const PROMPTS = [
  "Olhe de frente para a câmera",
  "Vire o rosto levemente para a esquerda",
  "Vire o rosto levemente para a direita",
  "Levante um pouco o queixo",
  "Olhe de frente novamente",
];
/** Segundos para a pessoa se posicionar antes de cada amostra. */
const COUNTDOWN = 3;
/** Amostras quase idênticas não acrescentam informação. */
const MIN_DIVERSITY = 0.04;
/** Acima disso, provavelmente outra pessoa entrou na frente. */
const MAX_FROM_FIRST = 0.55;

export function Enroll({ people, settings, seed, onSave, onAddSamples, onDone }: Props) {
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [samples, setSamples] = useState<number[][]>(() => (seed ? [Array.from(seed)] : []));
  /** idle: parado · countdown: pessoa se posicionando · seeking: esperando um quadro bom. */
  const [phase, setPhase] = useState<"idle" | "countdown" | "seeking">("idle");
  const [count, setCount] = useState(COUNTDOWN);
  const capturing = phase !== "idle";
  const [hint, setHint] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { videoRef, ready, error: camError, mirrored, flip } = useCamera(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const samplesRef = useRef(samples);
  samplesRef.current = samples;

  /** Confere uma amostra nova; devolve o motivo da recusa ou null se aceitar. */
  function checkSample(d: Float32Array, current: number[][]): string | null {
    if (current.length > 0 && euclidean(d, current[0]) > MAX_FROM_FIRST) {
      return "Este rosto não parece ser o mesmo das amostras anteriores.";
    }
    if (current.some((s) => euclidean(d, s) < MIN_DIVERSITY)) {
      return "Mude levemente a posição do rosto.";
    }
    return null;
  }

  function startCountdown() {
    setHint(null);
    setCount(COUNTDOWN);
    setPhase("countdown");
  }

  // Contagem regressiva antes de cada pose.
  useEffect(() => {
    if (phase !== "countdown") return;
    if (count <= 0) {
      setPhase("seeking");
      return;
    }
    const t = window.setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, count]);

  // Fim da contagem: guarda o primeiro quadro com um único rosto bem enquadrado.
  useEffect(() => {
    if (phase !== "seeking" || !ready) return;
    let stopped = false;
    let timer = 0;

    const tick = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (stopped) return;
      if (!video || !canvas || video.readyState < 2) {
        timer = window.setTimeout(tick, 300);
        return;
      }
      let wait = 300;
      try {
        const faces = await detectFaces(video);
        if (stopped) return;
        const w = video.videoWidth;
        drawOverlays(canvas, w, video.videoHeight, faces.map((f) => ({ box: f.box, tone: "neutral" as const })), mirrored);

        if (faces.length === 0) setHint("Nenhum rosto visível.");
        else if (faces.length > 1) setHint("Deixe apenas uma pessoa em frente à câmera.");
        else if (faces[0].box.width < w * 0.18) setHint("Aproxime-se um pouco da câmera.");
        else if (faces[0].score < 0.6) setHint("Melhore a iluminação do rosto.");
        else {
          const problem = checkSample(faces[0].descriptor, samplesRef.current);
          if (problem) setHint(problem);
          else {
            const next = [...samplesRef.current, Array.from(faces[0].descriptor)];
            samplesRef.current = next;
            setSamples(next);
            canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
            if (next.length >= TARGET) {
              setHint(null);
              setPhase("idle");
            } else {
              startCountdown();
            }
            return;
          }
        }
      } catch (e) {
        console.error(e);
      }
      timer = window.setTimeout(tick, wait);
    };
    tick();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [phase, ready, mirrored, videoRef]);

  async function addFromFiles(files: FileList) {
    setError(null);
    let current = samplesRef.current;
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const img = await loadImageFromFile(file);
        const faces = await detectFaces(img, "accurate");
        if (faces.length !== 1) {
          problems.push(`${file.name}: ${faces.length === 0 ? "nenhum rosto" : "mais de um rosto"}.`);
          continue;
        }
        const problem = checkSample(faces[0].descriptor, current);
        if (problem) {
          problems.push(`${file.name}: ${problem}`);
          continue;
        }
        current = [...current, Array.from(faces[0].descriptor)];
      } catch {
        problems.push(`${file.name}: não foi possível abrir.`);
      }
    }
    samplesRef.current = current;
    setSamples(current);
    if (problems.length) setError(problems.join(" "));
  }

  function resetSamples() {
    setSamples([]);
    samplesRef.current = [];
    setPhase("idle");
    setDuplicate(null);
  }

  const trimmed = name.trim();
  const canSave = trimmed.length > 0 && consent && samples.length >= MIN_TO_SAVE && !saving;

  async function save(force = false) {
    if (!canSave) return;
    if (!force) {
      // Se as amostras já batem com alguém, pergunta antes de criar uma pessoa duplicada.
      const hits = samples.map((s) => match(s, people, settings)).filter((r) => r.status === "match");
      if (hits.length * 2 >= samples.length && hits[0]?.status === "match") {
        setDuplicate(hits[0].person);
        return;
      }
    }
    setSaving(true);
    try {
      await onSave({ id: crypto.randomUUID(), name: trimmed, descriptors: samples, createdAt: new Date().toISOString() });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar.");
      setSaving(false);
    }
  }

  async function addToExisting(person: Person) {
    setSaving(true);
    try {
      await onAddSamples(person.id, samples);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar.");
      setSaving(false);
    }
  }

  const prompt = PROMPTS[Math.min(samples.length, PROMPTS.length - 1)];

  return (
    <div className="enroll">
      <section className="stage-col">
        <div className={`stage${mirrored ? " mirrored" : ""}`}>
          <video ref={videoRef} playsInline muted />
          <canvas ref={canvasRef} />
          {!ready && !camError && <p className="stage-msg">Abrindo câmera…</p>}
          {camError && <p className="stage-msg">{camError}</p>}
          {phase === "countdown" && (
            <div className="countdown" aria-live="assertive">
              <p className="countdown-prompt">{prompt}</p>
              <p className="countdown-num mono">{count}</p>
            </div>
          )}
        </div>
        <div className="stage-bar">
          <span className={capturing ? "" : "muted"}>
            {phase === "seeking"
              ? (hint ?? `${prompt}: segure a posição`)
              : phase === "countdown"
                ? `Amostra ${samples.length + 1} de ${TARGET}`
                : samples.length >= TARGET
                  ? "Amostras completas."
                  : `Próxima pose: ${prompt.toLowerCase()}`}
          </span>
          <div className="row">
            <button className="btn" onClick={flip} disabled={!!camError}>
              Trocar câmera
            </button>
          </div>
        </div>
      </section>

      <aside className="panel">
        <h2>Cadastrar morador</h2>
        <p className="muted">
          Só o nome e as medidas do rosto são guardados, neste navegador. Nenhuma foto é salva.
        </p>

        <label className="field">
          <span>Nome</span>
          <input
            type="text"
            value={name}
            maxLength={80}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            placeholder="Como a portaria deve chamar a pessoa"
          />
        </label>

        <div className="samples">
          <div className="samples-head">
            <span>Amostras do rosto</span>
            <span className="mono">
              {samples.length}/{TARGET}
            </span>
          </div>
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={TARGET} aria-valuenow={samples.length}>
            {Array.from({ length: TARGET }, (_, i) => (
              <span key={i} className={i < samples.length ? "on" : ""} />
            ))}
          </div>
          {seed && samples.length > 0 && <p className="muted small">A primeira amostra veio da tentativa na portaria.</p>}
          <div className="row">
            {samples.length < TARGET && (
              <button
                className={capturing ? "btn" : "btn btn-primary"}
                onClick={() => (capturing ? setPhase("idle") : startCountdown())}
                disabled={!ready}
              >
                {capturing ? "Pausar captura" : samples.length ? "Continuar captura" : "Iniciar captura"}
              </button>
            )}
            <button className="btn" onClick={() => fileRef.current?.click()}>
              Enviar fotos
            </button>
            {samples.length > 0 && (
              <button className="btn btn-quiet" onClick={resetSamples}>
                Recomeçar
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) addFromFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>A pessoa autorizou o uso do próprio rosto para este cadastro.</span>
        </label>

        {error && <p className="error">{error}</p>}

        {duplicate ? (
          <div className="notice">
            <p>
              Este rosto parece ser de <strong>{duplicate.name}</strong>, que já está cadastrado.
            </p>
            <div className="row">
              <button className="btn btn-primary" onClick={() => addToExisting(duplicate)} disabled={saving}>
                Adicionar amostras a {duplicate.name}
              </button>
              <button className="btn" onClick={() => save(true)} disabled={saving}>
                Salvar como nova pessoa
              </button>
            </div>
          </div>
        ) : (
          <div className="row">
            <button className="btn btn-primary" onClick={() => save()} disabled={!canSave}>
              {saving ? "Salvando…" : "Salvar cadastro"}
            </button>
            <button className="btn btn-quiet" onClick={onDone}>
              Cancelar
            </button>
          </div>
        )}
        {!canSave && !duplicate && (
          <p className="muted small">
            {!trimmed
              ? "Informe o nome."
              : samples.length < MIN_TO_SAVE
                ? `Capture pelo menos ${MIN_TO_SAVE} amostras.`
                : !consent
                  ? "Confirme a autorização."
                  : ""}
          </p>
        )}
      </aside>
    </div>
  );
}
