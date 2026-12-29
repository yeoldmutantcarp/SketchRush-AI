import { env, pipeline } from "@huggingface/transformers";

// Hugging Face's documented Transformers.js image-feature model.
// CLIP's image-feature-extraction pipeline is explicitly documented for this runtime.
const MODEL_ID = "Xenova/clip-vit-base-patch32";
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;

let extractorPromise = null;
let activeDevice = "wasm";

function report(callback, message) {
  if (typeof callback === "function") callback(message);
}
function clamp01(n) {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
}
function cosine(a, b) {
  let dot = 0, aa = 0, bb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  const d = Math.sqrt(aa * bb);
  return d > 1e-12 ? dot / d : 0;
}
function progressText(event) {
  if (event?.status === "progress" && Number.isFinite(event.progress)) {
    return "Downloading Hugging Face CLIP model… " + Math.round(event.progress) + "%";
  }
  return event?.file ? "Loading " + event.file + "…" : "Loading Hugging Face CLIP vision model…";
}
async function loadForDevice(device, callback) {
  return pipeline("image-feature-extraction", MODEL_ID, {
    device,
    progress_callback: event => report(callback, progressText(event))
  });
}
async function getExtractor(callback) {
  if (extractorPromise) return extractorPromise;
  extractorPromise = (async () => {
    if (typeof pipeline !== "function") {
      throw new Error("Hugging Face Transformers.js did not expose its pipeline function. The app bundle may be cached; refresh after deployment.");
    }
    if (navigator.gpu) {
      try {
        report(callback, "Loading Hugging Face CLIP with WebGPU…");
        const p = await loadForDevice("webgpu", callback);
        activeDevice = "webgpu";
        return p;
      } catch (error) {
        console.warn("CLIP WebGPU load failed; retrying with WASM.", error);
        report(callback, "WebGPU model loading failed; switching to the WASM backend…");
      }
    }
    report(callback, "Loading Hugging Face CLIP with WASM…");
    const p = await loadForDevice("wasm", callback);
    activeDevice = "wasm";
    return p;
  })();
  try {
    return await extractorPromise;
  } catch (error) {
    extractorPromise = null;
    const detail = error?.message || String(error);
    throw new Error("Hugging Face CLIP could not load. Details: " + detail);
  }
}
function squareCanvas(source, xPart = 0, yPart = 0, widthPart = 1, heightPart = 1) {
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  if (!w || !h) throw new Error("The reference or drawing image is empty.");
  const side = Math.min(w * widthPart, h * heightPart);
  const cx = w * (xPart + widthPart / 2);
  const cy = h * (yPart + heightPart / 2);
  const sx = Math.max(0, Math.min(w - side, cx - side / 2));
  const sy = Math.max(0, Math.min(h - side, cy - side / 2));
  const c = document.createElement("canvas");
  c.width = 224; c.height = 224;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 224, 224);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, 224, 224);
  return c;
}
function asUrl(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) return reject(new Error("Could not prepare an image for AI analysis."));
    resolve(URL.createObjectURL(blob));
  }, "image/png"));
}
async function embedding(extractor, canvas) {
  const url = await asUrl(canvas);
  try {
    const tensor = await extractor(url);
    if (!tensor?.data || !tensor?.dims) {
      throw new Error("Hugging Face returned no image features.");
    }
    return new Float32Array(tensor.data);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function activity(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, 224, 224);
  let sum = 0, n = 0;
  for (let y = 0; y < 224; y += 4) for (let x = 0; x < 224; x += 4) {
    const i = (y * 224 + x) * 4;
    const d = Math.hypot(255-data[i], 255-data[i+1], 255-data[i+2]);
    sum += clamp01((d - 14) / 180); n++;
  }
  return n ? sum / n : 0;
}
function calibrated(sim, blank) {
  // Convert cosine similarity to a bounded distance above the blank-image baseline.
  const baseline = Math.max(-0.95, Math.min(0.95, blank));
  return clamp01((sim - baseline) / Math.max(0.08, 1 - baseline));
}
async function getMultiCropFeatures(extractor, source, callback, label) {
  const crops = [
    [0,0,1,1],
    [0,0,0.68,0.68],
    [0.32,0,0.68,0.68],
    [0,0.32,0.68,0.68],
    [0.32,0.32,0.68,0.68]
  ];
  const vectors = [];
  for (let i = 0; i < crops.length; i++) {
    report(callback, label + " · analysing region " + (i + 1) + "/" + crops.length + "…");
    vectors.push(await embedding(extractor, squareCanvas(source, ...crops[i])));
  }
  return vectors;
}
export async function compareDrawingImages(referenceSource, drawingSource, onStatus) {
  if (!referenceSource || !drawingSource) {
    throw new Error("Both the reference image and drawing are required.");
  }
  const extractor = await getExtractor(onStatus);
  const blank = document.createElement("canvas");
  blank.width = 224; blank.height = 224;
  const bctx = blank.getContext("2d");
  bctx.fillStyle = "#fff"; bctx.fillRect(0,0,224,224);
  report(onStatus, "Hugging Face CLIP is analysing the reference image…");
  const refFeatures = await getMultiCropFeatures(extractor, referenceSource, onStatus, "Reference");
  report(onStatus, "Hugging Face CLIP is analysing your drawing…");
  const drawFeatures = await getMultiCropFeatures(extractor, drawingSource, onStatus, "Drawing");
  report(onStatus, "Comparing whole-image and regional AI features…");
  const blankFeature = await embedding(extractor, blank);
  const refBlank = calibrated(cosine(refFeatures[0], blankFeature), cosine(blankFeature, blankFeature));
  const drawBlank = calibrated(cosine(drawFeatures[0], blankFeature), cosine(blankFeature, blankFeature));
  const globalScore = calibrated(cosine(refFeatures[0], drawFeatures[0]), cosine(refFeatures[0], blankFeature));
  let regional = 0;
  for (let i = 1; i < refFeatures.length; i++) {
    regional += calibrated(cosine(refFeatures[i], drawFeatures[i]), cosine(refFeatures[i], blankFeature));
  }
  regional /= 4;
  const refCoverage = activity(squareCanvas(referenceSource));
  const drawCoverage = activity(squareCanvas(drawingSource));
  const coverageScore = clamp01(1 - Math.abs(refCoverage - drawCoverage) / Math.max(0.12, refCoverage));
  const score = Math.round(100 * clamp01(0.68 * globalScore + 0.27 * regional + 0.05 * coverageScore));
  return {
    score,
    global: Math.round(globalScore * 100),
    regional: Math.round(regional * 100),
    coverage: Math.round(coverageScore * 100),
    device: activeDevice,
    model: MODEL_ID,
    referenceCoverage: Math.round(refCoverage * 100),
    drawingCoverage: Math.round(drawCoverage * 100)
  };
}
