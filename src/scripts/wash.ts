import { createNoiseGrid, washTransforms } from "../lib/wash";
import { backgrounds } from "../lib/backgrounds";
import fragmentSource from "./wash.frag?raw";

const vertexSource = `#version 300 es
out vec2 coords;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  coords = (corner - 0.5) * vec2(1.5, -1.0);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

function renderWash(target: HTMLElement) {
  const name = backgrounds.find(name => target.classList.contains("wash--" + name));
  if (!name) return;

  // Keep the single rendered frame available across browser repaints.
  const surface = document.createElement("canvas");
  surface.width = 1440;
  surface.height = 960;
  const gl = surface.getContext("webgl2", {
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return;

  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (import.meta.env.DEV) console.warn(gl.getProgramInfoLog(program));
    return;
  }
  gl.useProgram(program);

  const noise = Uint8Array.from(createNoiseGrid(), value => Math.round((value + 1) * 127.5));
  const texture = gl.createTexture();
  if (!texture) return;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise);

  const { angle, offset } = washTransforms[name];
  gl.uniform1f(gl.getUniformLocation(program, "angle"), angle);
  gl.uniform1f(gl.getUniformLocation(program, "offset"), offset);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.deleteTexture(texture);
  gl.deleteProgram(program);
  if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) return;

  surface.addEventListener("webglcontextlost", () => {
    surface.remove();
    delete target.dataset.rendered;
    if (target.isConnected) scheduleRetry(target);
  }, { once: true });
  target.append(surface);
  target.dataset.rendered = "";
}

const retries = new WeakMap<HTMLElement, number>();

function scheduleRetry(target: HTMLElement) {
  const attempt = retries.get(target) ?? 0;
  if (attempt >= 3) return;
  retries.set(target, attempt + 1);
  window.setTimeout(() => {
    if (target.isConnected && !target.hasAttribute("data-rendered")) startWash(target);
  }, 250 * 2 ** attempt);
}

function startWash(target: HTMLElement) {
  renderWash(target);
  if (!target.hasAttribute("data-rendered")) scheduleRetry(target);
}

function renderWashes() {
  for (const target of document.querySelectorAll<HTMLElement>(".wash:not([data-rendered])")) {
    if (retries.has(target)) continue;
    // Keep the solid pigment hidden until the mask or the WebGL frame is ready.
    const fallback = new Image();
    fallback.src = "/backgrounds/wash-mask.webp";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!target.isConnected || target.hasAttribute("data-rendered") || retries.has(target)) return;
      fallback.decode().then(() => {
        target.dataset.fallbackReady = "";
      }).catch(() => { /* Keep the white background if both render paths fail. */ });
      startWash(target);
    }));
  }
}

renderWashes();
document.addEventListener("astro:page-load", renderWashes);
