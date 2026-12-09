import { useEffect, useRef, useState } from "react";
import { detectFaces, loadImageFromFile, type DetectedFace } from "../lib/face";
import { match, confidenceLabel, type MatchSettings, type Person } from "../lib/matcher";
import { classifyScene, sceneKey, type Scene } from "../lib/scene";
import { drawOverlays, type Overlay } from "../lib/draw";
import { useCamera } from "../hooks/useCamera";
import { Door } from "./Door";

type Props = {
  people: Person[];
  settings: MatchSettings;
  onEnroll: (seed: Float32Array) => void;
};

type LogEntry = { id: number; time: Date; names: string[] | null; granted: boolean };

const INTERVAL_MS = 250;
/** Mesma leitura em quadros seguidos antes de mexer na porta (~0,75 s). */
const STABLE_FRAMES = 3;
/** Depois de um desconhecido sair, espera isso antes de reabrir. */
const REOPEN_MS = 4000;

function overlaysFor(faces: DetectedFace[], people: Person[], settings: MatchSettings): Overlay[] {
  return faces.map((f) => {
    const r = match(f.descriptor, people, settings);
    return r.status === "match"
      ? { box: f.box, label: r.person.name, tone: "ok" }
      : { box: f.box, label: "Não reconhecido", tone: "bad" };
  });
}

/**
 * A porta fica aberta por padrão e fecha se houver qualquer rosto não reconhecido.
 * Quando o desconhecido sai, ela só reabre depois de REOPEN_MS.
 */
export function Gate({ people, settings, onEnroll }: Props) {
  const [still, setStill] = useState<HTMLImageElement | null>(null);
  const { videoRef, ready, error, mirrored, flip } = useCamera(still === null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [scene, setScene] = useState<Scene>({ kind: "empty" });
  const [reopening, setReopening] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [faceCount, setFaceCount] = useState(0);
  const [stillError, setStillError] = useState<string | null>(null);

  // Valores atuais acessíveis ao laço sem reiniciá-lo.
  const peopleRef = useRef(people);
  const settingsRef = useRef(settings);
  peopleRef.current = people;
  settingsRef.current = settings;

  const streak = useRef({ key: "", count: 0 });
  const shownKey = useRef("empty");
  const latest = useRef<Scene>({ kind: "empty" });
  const reopenTimer = useRef<number | null>(null);
  const logId = useRef(0);

  function addLog(names: string[] | null, granted: boolean) {
    setLog((prev) => [{ id: ++logId.current, time: new Date(), names, granted }, ...prev].slice(0, 30));
  }

  function cancelReopen() {
    if (reopenTimer.current !== null) {
      clearTimeout(reopenTimer.current);
      reopenTimer.current = null;
    }
    setReopening(false);
  }

  /** Mostra a cena e registra no histórico quando muda quem está na porta. */
  function show(next: Scene) {
    const key = sceneKey(next);
    if (key === shownKey.current) return;
    shownKey.current = key;
    setScene(next);
    if (next.kind === "stranger") addLog(null, false);
    if (next.kind === "residents") addLog(next.residents.map((r) => r.person.name), true);
  }

  /** Recebe uma cena já estável e decide o que fazer com a porta. */
  function commit(next: Scene, immediate = false) {
    latest.current = next;
    if (next.kind === "stranger") {
      cancelReopen();
      show(next);
      return;
    }
    if (shownKey.current === "stranger" && !immediate) {
      // Porta fechada por desconhecido: reabre só depois do intervalo.
      if (reopenTimer.current === null) {
        setReopening(true);
        reopenTimer.current = window.setTimeout(() => {
          reopenTimer.current = null;
          setReopening(false);
          show(latest.current);
        }, REOPEN_MS);
      }
      return;
    }
    show(next);
  }

  // Laço de reconhecimento ao vivo.
  useEffect(() => {
    if (still || !ready) return;
    let stopped = false;
    let timer = 0;

    const tick = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (stopped) return;
      if (!video || !canvas || video.readyState < 2) {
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

        const next = classifyScene(faces.map((f) => f.descriptor), people, settings);
        const key = sceneKey(next);
        streak.current = key === streak.current.key ? { key, count: streak.current.count + 1 } : { key, count: 1 };
        if (streak.current.count >= STABLE_FRAMES) commit(next);
      } catch (e) {
        console.error(e);
      }
      timer = window.setTimeout(tick, Math.max(0, INTERVAL_MS - (performance.now() - started)));
    };
    tick();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [still, ready, mirrored]);

  useEffect(() => cancelReopen, []);

  function resetState() {
    cancelReopen();
    streak.current = { key: "", count: 0 };
    shownKey.current = "empty";
    latest.current = { kind: "empty" };
    setScene({ kind: "empty" });
  }

  async function analyzeFile(file: File) {
    setStillError(null);
    try {
      const img = await loadImageFromFile(file);
      resetState();
      setStill(img);
      const faces = await detectFaces(img);
      const canvas = canvasRef.current;
      if (canvas) drawOverlays(canvas, img.naturalWidth, img.naturalHeight, overlaysFor(faces, people, settings), false);
      setFaceCount(faces.length);
      if (faces.length === 0) setStillError("Nenhum rosto encontrado na foto.");
      commit(classifyScene(faces.map((f) => f.descriptor), people, settings), true);
    } catch (e) {
      setStillError(e instanceof Error ? e.message : "Falha ao analisar a foto.");
    }
  }

  function backToCamera() {
    setStill(null);
    setStillError(null);
    resetState();
    const c = canvasRef.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  }

  const open = scene.kind !== "stranger";

  return (
    <div className="gate">
      <section className="stage-col">
        <div className={`stage${mirrored && !still ? " mirrored" : ""}`}>
          {still ? <img src={still.src} alt="Foto enviada para análise" /> : <video ref={videoRef} playsInline muted />}
          <canvas ref={canvasRef} />
          {!still && !ready && !error && <p className="stage-msg">Abrindo câmera…</p>}
          {!still && error && <p className="stage-msg">{error}</p>}
        </div>
        <div className="stage-bar">
          <span className="muted">
            {still
              ? (stillError ?? `${faceCount} rosto(s) na foto`)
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

        <div className={`status status-${scene.kind}`} role="status" aria-live="polite">
          {scene.kind === "empty" && (
            <>
              <p className="status-title">Porta aberta</p>
              <p className="muted">Ninguém em frente à câmera.</p>
            </>
          )}
          {scene.kind === "residents" && (
            <>
              <p className="status-title">Porta aberta</p>
              {scene.residents.map((r) => (
                <div key={r.person.id}>
                  <p className="status-name">{r.person.name}</p>
                  <p className="muted mono">
                    distância {r.distance.toFixed(3)} · confiança {confidenceLabel(r.distance, settings)}
                  </p>
                </div>
              ))}
            </>
          )}
          {scene.kind === "stranger" && (
            <>
              <p className="status-title">Porta fechada</p>
              <p>
                {scene.reason === "ambiguous"
                  ? "Um rosto ficou parecido com mais de um morador. Tente de novo, de frente e com boa luz."
                  : "Há um rosto não reconhecido em frente à câmera."}
              </p>
              {reopening && <p className="muted small">Reabrindo em alguns segundos…</p>}
              <button className="btn btn-primary" onClick={() => onEnroll(Float32Array.from(scene.descriptor))}>
                Cadastrar esta pessoa
              </button>
            </>
          )}
        </div>

        <div className="log">
          <h2>Registro</h2>
          {log.length === 0 ? (
            <p className="muted">Nenhum rosto visto nesta sessão.</p>
          ) : (
            <ol>
              {log.map((e) => (
                <li key={e.id}>
                  <span className="mono muted">{e.time.toLocaleTimeString("pt-BR")}</span>
                  <span className="log-name">{e.names ? e.names.join(", ") : "Desconhecido"}</span>
                  <span className={e.granted ? "tag tag-ok" : "tag tag-bad"}>{e.granted ? "aberta" : "fechada"}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}
