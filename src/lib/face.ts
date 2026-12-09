import * as faceapi from "@vladmandic/face-api";

export type Box = { x: number; y: number; width: number; height: number };
export type DetectedFace = { box: Box; score: number; descriptor: Float32Array };
export type FaceInput = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

const MODEL_URL = "/models";
let loading: Promise<void> | null = null;

/** Carrega os três modelos uma única vez (detector, pontos do rosto, descritor). */
export function loadModels(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      await (faceapi.tf as unknown as { ready: () => Promise<void> }).ready();
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      // Primeira execução compila os shaders da GPU: faz agora, na tela de carregamento,
      // em vez de travar a câmera na primeira leitura.
      const warm = document.createElement("canvas");
      warm.width = 640;
      warm.height = 480;
      warm.getContext("2d")?.fillRect(0, 0, 640, 480);
      await detectFaces(warm, "fast");
      const crop = document.createElement("canvas");
      crop.width = crop.height = 150;
      await faceapi.nets.faceLandmark68Net.detectLandmarks(crop);
      await faceapi.nets.faceRecognitionNet.computeFaceDescriptor(crop);
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

/** Preciso e pesado: usado em fotos enviadas. */
const accurate = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
/** Leve: usado na câmera ao vivo, onde a velocidade importa mais. */
const fast = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 });

/**
 * Detecta todos os rostos e devolve caixa + descritor de 128 dimensões.
 * "fast" para vídeo ao vivo, "accurate" para fotos.
 */
export async function detectFaces(input: FaceInput, mode: "fast" | "accurate" = "fast"): Promise<DetectedFace[]> {
  const results = await faceapi
    .detectAllFaces(input, mode === "fast" ? fast : accurate)
    .withFaceLandmarks()
    .withFaceDescriptors();
  return results.map((r) => ({
    box: {
      x: r.detection.box.x,
      y: r.detection.box.y,
      width: r.detection.box.width,
      height: r.detection.box.height,
    },
    score: r.detection.score,
    descriptor: r.descriptor,
  }));
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível abrir a imagem."));
    };
    img.src = url;
  });
}
