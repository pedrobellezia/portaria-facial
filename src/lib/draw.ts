import type { Box } from "./face";

export type Overlay = { box: Box; label?: string; tone: "ok" | "bad" | "neutral" };

const COLORS = { ok: "#127a3a", bad: "#c4291c", neutral: "#1f4fd1" };

/** Desenha as caixas sobre o vídeo; espelha as coordenadas quando a imagem é espelhada. */
export function drawOverlays(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  overlays: Overlay[],
  mirrored: boolean,
) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  const line = Math.max(2, Math.round(width / 320));
  const font = Math.max(14, Math.round(width / 40));
  ctx.lineWidth = line;
  ctx.font = `600 ${font}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textBaseline = "bottom";

  for (const { box, label, tone } of overlays) {
    const x = mirrored ? width - box.x - box.width : box.x;
    ctx.strokeStyle = COLORS[tone];
    ctx.strokeRect(x, box.y, box.width, box.height);
    if (label) {
      const pad = Math.round(font * 0.35);
      const tw = ctx.measureText(label).width;
      const ty = Math.max(font + pad * 2, box.y);
      ctx.fillStyle = COLORS[tone];
      ctx.fillRect(x - line / 2, ty - font - pad * 2, tw + pad * 2, font + pad * 2);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x + pad - line / 2, ty - pad);
    }
  }
}
