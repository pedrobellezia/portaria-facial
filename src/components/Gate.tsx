import { useEffect, useRef, useState } from "react";
import { detectFaces, loadImageFromFile, type DetectedFace } from "../lib/face";
import { match, confidenceLabel, type MatchResult, type MatchSettings, type Person } from "../lib/matcher";
import { drawOverlays, type Overlay } from "../lib/draw";
import { useCamera } from "../hooks/useCamera";
import { Door } from "./Door";

type Props = {
  people: Person[];
  settings: MatchSettings;
  onEnroll: (seed: Float32Array) => void;
};

/** Estado da porta depois de estabilizado. */
type Decision =
  | { kind: "idle" }
  | { kind: "granted"; person: Person; distance: number }
  | { kind: "denied"; descriptor: Float32Array; reason: UnknownReason };

type UnknownReason = Extract<MatchResult, { status: "unknown" }>["reason"];

type LogEntry = { id: number; time: Date; name: string | null; granted: boolean };

const INTERVAL_MS = 250;
const STABLE_FRAMES = 3;
const AUTO_CLOSE_MS = 4000;

function primaryFace(faces: DetectedFace[]): DetectedFace | null {
  if (faces.length === 0) return null;
  return faces.reduce((a, b) => (b.box.width * b.box.height > a.box.width * a.box.height ? b : a));
}

function overlaysFor(faces: DetectedFace[], people: Person[], settings: MatchSettings): Overlay[] {
  return faces.map((f) => {
    const r = match(f.descriptor, people, settings);
    return r.status === "match"
      ? { box: f.box, label: r.person.name, tone: "ok" }
      : { box: f.box, label: "Não reconhecido", tone: "bad" };
  });
}

export function Gate({ people, settings, onEnroll }: Props) {
  const [still, setStill] = useState<HTMLImageElement | null>(null);
  const { videoRef, ready, error, mirrored, flip } = useCamera(still === null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [decision, setDecision] = useState<Decision>({ kind: "idle" });
  const [log, setLog] = useState<LogEntry[]>([]);
  const [faceCount, setFaceCount] = useState(0);
  const [stillError, setStillError] = useState<string | null>(null);

  // Mantém valores atuais acessíveis ao laço sem reiniciá-lo.
  const peopleRef = useRef(people);
  const settingsRef = useRef(settings);
  peopleRef.current = people;
  settingsRef.current = settings;

  const streak = useRef<{ key: string; count: number }>({ key: "", count: 0 });
  const committedKey = useRef("idle");
  const closeTimer = useRef<number | null>(null);
  const logId = useRef(0);

  function addLog(name: string | null, granted: boolean) {
    setLog((prev) => [{ id: ++logId.current, time: new Date(), name, granted }, ...prev].slice(0, 30));
  }

  function clearCloseTimer() {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  /** Aplica uma decisão já estável e registra a mudança. */
  function commit(face: DetectedFace | null, result: MatchResult | null) {
    const key = !face || !result ? "none" : result.status === "match" ? `ok:${result.person.id}` : "unknown";
    if (key === committedKey.current) return;

    if (key === "none") {
      // Ninguém na frente: fecha depois de alguns segundos.
      if (closeTimer.current === null) {
        closeTimer.current = window.setTimeout(() => {
          closeTimer.current = null;
          committedKey.current = "idle";
          setDecision({ kind: "idle" });
        }, AUTO_CLOSE_MS);
      }
      committedKey.current = "none";
      return;
    }

    clearCloseTimer();
    committedKey.current = key;
    if (result!.status === "match") {
      setDecision({ kind: "granted", person: result!.person, distance: result!.distance });
      addLog(result!.person.name, true);
    } else {
      setDecision({ kind: "denied", descriptor: face!.descriptor, reason: result!.reason });
      addLog(null, false);
    }
  }

  // Laço de reconhecimento ao vivo.
  useEffect(() => {
    if (still || !ready) return;
    let stopped = false;
    let timer = 0;

    const tick = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (stopped || !video || !canvas || video.readyState < 2) {
        timer = window.setTimeout(tick, INTERVAL_MS);
        return;
      }
      const started = performance.now();
      try {
        const faces = await detectFaces(video);
        if (stopped) return;
        const people = peopleRef.current;
        const settings = settingsRef.current;
        drawOverlays(canvas, video.videoWidth, video.videoHeight, overlaysFor(faces, people, settings), mirrored);
        setFaceCount(faces.length);

        const face = primaryFace(faces);
        const result = face ? match(face.descriptor, people, settings) : null;
        const key = !result ? "none" : result.status === "match" ? `ok:${result.person.id}` : "unknown";
        streak.current = key === streak.current.key ? { key, count: streak.current.count + 1 } : { key, count: 1 };
        if (streak.current.count >= STABLE_FRAMES) commit(face, result);
      } catch (e) {
        console.error(e);
      }
      const elapsed = performance.now() - started;
      timer = window.setTimeout(tick, Math.max(0, INTERVAL_MS - elapsed));
    };
    tick();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [still, ready, mirrored]);

  useEffect(() => clearCloseTimer, []);

  async function analyzeFile(file: File) {
    setStillError(null);
    try {
      const img = await loadImageFromFile(file);
      clearCloseTimer();
      committedKey.current = "photo";
      streak.current = { key: "", count: 0 };
      setStill(img);
      const faces = await detectFaces(img);
      const canvas = canvasRef.current;
      if (canvas) drawOverlays(canvas, img.naturalWidth, img.naturalHeight, overlaysFor(faces, people, settings), false);
      setFaceCount(faces.length);
      const face = primaryFace(faces);
      if (!face) {
        setDecision({ kind: "idle" });
        setStillError("Nenhum rosto encontrado na foto.");
        return;
      }
      committedKey.current = "photo-pending";
      commit(face, match(face.descriptor, people, settings));
    } catch (e) {
      setStillError(e instanceof Error ? e.message : "Falha ao analisar a foto.");
    }
  }

  function backToCamera() {
    setStill(null);
    setStillError(null);
    setDecision({ kind: "idle" });
    committedKey.current = "idle";
    canvasRef.current?.getContext("2d")?.clearRect(0, 0, 99999, 99999);
  }

  const open = decision.kind === "granted";

  return (
    <div className="gate">
      <section className="stage-col">
        <div className={`stage${mirrored && !still ? " mirrored" : ""}`}>
          {still ? (
            <img src={still.src} alt="Foto enviada para análise" />
          ) : (
            <video ref={videoRef} playsInline muted />
          )}
          <canvas ref={canvasRef} />
          {!still && !ready && !error && <p className="stage-msg">Abrindo câmera…</p>}
          {!still && error && <p className="stage-msg">{error}</p>}
        </div>
        <div className="stage-bar">
          <span className="muted">
            {still
              ? stillError ?? `${faceCount} rosto(s) na foto`
              : ready
                ? `${faceCount} rosto(s) em frente à câmera`
                : "Câmera desligada"}
          </span>
          <div className="row">
            {still ? (
              <button className="btn" onClick={backToCamera}>
                Voltar à câmera
              </button>
            ) : (
              <button className="btn" onClick={flip} disabled={!!error}>
                Trocar câmera
              </button>
            )}
            <button className="btn" onClick={() => fileRef.current?.click()}>
              Analisar foto
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) analyzeFile(f);
              }}
            />
          </div>
        </div>
      </section>

      <aside className="panel">
        <Door open={open} />

        <div className={`status status-${decision.kind}`} role="status" aria-live="polite">
          {decision.kind === "idle" && (
            <>
              <p className="status-title">Porta fechada</p>
              <p className="muted">
                {people.length === 0
                  ? "Nenhum morador cadastrado ainda."
                  : "Aproxime o rosto da câmera para entrar."}
              </p>
            </>
          )}
          {decision.kind === "granted" && (
            <>
              <p className="status-title">Acesso liberado</p>
              <p className="status-name">{decision.person.name}</p>
              <p className="muted mono">
                distância {decision.distance.toFixed(3)} · confiança {confidenceLabel(decision.distance, settings)}
              </p>
            </>
          )}
          {decision.kind === "denied" && (
            <>
              <p className="status-title">Acesso negado</p>
              <p>
                {decision.reason === "ambiguous"
                  ? "O rosto ficou parecido com mais de um morador. Tente de novo, de frente e com boa luz."
                  : "Rosto não reconhecido. A porta foi fechada."}
              </p>
              <button className="btn btn-primary" onClick={() => onEnroll(decision.descriptor)}>
                Cadastrar esta pessoa
              </button>
            </>
          )}
        </div>

        <div className="log">
          <h2>Registro de acessos</h2>
          {log.length === 0 ? (
            <p className="muted">Nenhuma tentativa nesta sessão.</p>
          ) : (
            <ol>
              {log.map((e) => (
                <li key={e.id}>
                  <span className="mono muted">{e.time.toLocaleTimeString("pt-BR")}</span>
                  <span className="log-name">{e.name ?? "Desconhecido"}</span>
                  <span className={e.granted ? "tag tag-ok" : "tag tag-bad"}>{e.granted ? "liberado" : "negado"}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}
