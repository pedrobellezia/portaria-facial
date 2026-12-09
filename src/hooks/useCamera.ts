import { useCallback, useEffect, useRef, useState } from "react";

export type Facing = "user" | "environment";

function describeError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Permissão de câmera negada. Libere o acesso nas configurações do navegador.";
  if (name === "NotFoundError") return "Nenhuma câmera encontrada neste aparelho.";
  if (name === "NotReadableError") return "A câmera está sendo usada por outro aplicativo.";
  if (!window.isSecureContext) return "A câmera só funciona em HTTPS ou localhost.";
  return "Não foi possível abrir a câmera.";
}

/** Abre a câmera, liga ao <video> e libera o dispositivo ao desmontar. */
export function useCamera(enabled = true) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    setReady(false);
    setError(null);

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
          audio: false,
        });
        if (cancelled) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (!cancelled) setReady(true);
      } catch (e) {
        if (!cancelled) setError(describeError(e));
      }
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [enabled, facing]);

  const flip = useCallback(() => setFacing((f) => (f === "user" ? "environment" : "user")), []);

  return { videoRef, ready, error, facing, mirrored: facing === "user", flip };
}
