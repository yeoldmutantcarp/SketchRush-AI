import { env, pipeline } from "@huggingface/transformers";

// DINOv2-small is a Transformers.js-compatible ONNX model hosted on Hugging Face.
// It is used locally in the browser; no inference API key or paid endpoint is involved.
const MODEL_ID = "Xenova/dinov2-small";
const INPUT_SIZE = 518;
const GRID_SIZE = 16;

env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;

let extractorPromise = null;
let activeDevice = "wasm";

function status(callback, message) {
  if (typeof callback === "function") callback(message);
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function cosine(a, aOffset, b, bOffset, length) {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < length; i++) {
    const av = a[aOffset + i];
    const bv = b[bOffset + i];
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }

  const denominator = Math.sqrt(normA * normB);
  return denominator > 1e-12 ? dot / denominator : 0;
}

function normaliseAgainstBlank(similarity, blankSimilarity) {
  const range = 1 - blankSimilarity;
  if (range < 0.025) return 0;
  return clamp01((similarity - blankSimilarity) / range);
}

function formatLoadProgress(event) {
  if (!event) return "Loading the Hugging Face vision model…";
  if (event.status === "progress" && Number.isFinite(event.progress)) {
    return "Downloading DINOv2 model files… " + Math.round(event.progress) + "%";
  }
  if (event.file) return "Loading " + event.file + "…";
  return "Loading DINOv2 model files…";
}

async function createExtractor(device, onStatus) {
  return pipeline("image-feature-extraction", MODEL_ID, {
    device,
    dtype: "q4",
    progress_callback: event => status(onStatus, formatLoadProgress(event))
  });
}

async function getExtractor(onStatus) {
  if (extractorPromise) return extractorPromise;

  extractorPromise = (async () => {
    if (typeof pipeline !== "function") {
      throw new Error("The Hugging Face Transformers.js pipeline export did not load. Refresh the page after deployment.");
    }

    if (typeof navigator !== "undefined" && navigator.gpu) {
      try {
        status(onStatus, "Loading Hugging Face DINOv2-small with WebGPU…");
        const model = await createExtractor("webgpu", onStatus);
        activeDevice = "webgpu";
        return model;
      } catch (webgpuError) {
        console.warn("DINOv2 WebGPU initialisation failed; trying WASM.", webgpuError);
        status(onStatus, "WebGPU could not initialise the model. Switching to the compatible WASM backend…");
      }
    }

    status(onStatus, "Loading Hugging Face DINOv2-small with the WASM backend…");
    const model = await createExtractor("wasm", onStatus);
    activeDevice = "wasm";
    return model;
  })();

  try {
    return await extractorPromise;
  } catch (error) {
    extractorPromise = null;
    const details = error && error.message ? error.message : String(error);
    if (details.includes("from_pretrained")) {
      throw new Error(
        "Hugging Face could not initialise the DINOv2 model. The app now uses the Transformers.js-compatible Xenova/dinov2-small model. Refresh the page after the latest deployment and try again. Loader detail: " + details
      );
    }
    throw new Error("Could not load the Hugging Face DINOv2 model: " + details);
  }
}

function makeSquareInput(source) {
  const width = source.naturalWidth || source.videoWidth || source.width;
  const height = source.naturalHeight || source.videoHeight || source.height;

  if (!width || !height) {
    throw new Error("The reference image or drawing has no readable dimensions.");
  }

  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = INPUT_SIZE;
  canvas.height = INPUT_SIZE;

  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  context.drawImage(source, sx, sy, side, side, 0, 0, INPUT_SIZE, INPUT_SIZE);
  return canvas;
}

function makeBlankInput() {
  const canvas = document.createElement("canvas");
  canvas.width = INPUT_SIZE;
  canvas.height = INPUT_SIZE;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  return canvas;
}

function canvasToObjectUrl(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error("The browser could not prepare an image for Hugging Face analysis."));
        return;
      }
      resolve(URL.createObjectURL(blob));
    }, "image/png");
  });
}

function readModelTokens(tensor) {
  if (!tensor || !tensor.dims || !tensor.data) {
    throw new Error("DINOv2 returned an empty feature tensor.");
  }

  const dims = Array.from(tensor.dims);
  if (dims.length !== 3 || dims[0] !== 1 || dims[1] < 2 || dims[2] < 8) {
    throw new Error("Unexpected DINOv2 output shape: " + dims.join(" × "));
  }

  const tokenCount = dims[1];
  const featureSize = dims[2];
  const patchCount = tokenCount - 1; // DINOv2 token 0 is the CLS token.
  const sourceGrid = Math.round(Math.sqrt(patchCount));

  if (sourceGrid * sourceGrid !== patchCount) {
    throw new Error("DINOv2 returned " + patchCount + " spatial patches; a square feature grid was expected.");
  }

  const data = tensor.data;
  const cls = new Float32Array(featureSize);
  for (let i = 0; i < featureSize; i++) cls[i] = data[i];

  // Pool the model's native patch grid down to a consistent 16×16 grid.
  // This preserves regional structure while keeping comparison inexpensive.
  const patches = new Float32Array(GRID_SIZE * GRID_SIZE * featureSize);

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const y0 = Math.floor((gy * sourceGrid) / GRID_SIZE);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * sourceGrid) / GRID_SIZE));

    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const x0 = Math.floor((gx * sourceGrid) / GRID_SIZE);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * sourceGrid) / GRID_SIZE));
      const outputOffset = (gy * GRID_SIZE + gx) * featureSize;
      let count = 0;

      for (let sy = y0; sy < Math.min(y1, sourceGrid); sy++) {
        for (let sx = x0; sx < Math.min(x1, sourceGrid); sx++) {
          const inputOffset = (1 + sy * sourceGrid + sx) * featureSize;
          for (let k = 0; k < featureSize; k++) {
            patches[outputOffset + k] += data[inputOffset + k];
          }
          count++;
        }
      }

      if (count) {
        for (let k = 0; k < featureSize; k++) {
          patches[outputOffset + k] /= count;
        }
      }
    }
  }

  return { cls, patches, featureSize };
}

function makeActivityMap(canvas) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const pixels = context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;
  const activity = new Float32Array(GRID_SIZE * GRID_SIZE);

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const x0 = Math.floor((gx * INPUT_SIZE) / GRID_SIZE);
      const x1 = Math.floor(((gx + 1) * INPUT_SIZE) / GRID_SIZE);
      const y0 = Math.floor((gy * INPUT_SIZE) / GRID_SIZE);
      const y1 = Math.floor(((gy + 1) * INPUT_SIZE) / GRID_SIZE);
      let total = 0;
      let samples = 0;

      // Sample every second pixel to measure how much of this region contains
      // non-white drawing/image content. This is only a small coverage term;
      // the learned DINOv2 features provide the main similarity measurement.
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const offset = (y * INPUT_SIZE + x) * 4;
          const dr = 255 - pixels[offset];
          const dg = 255 - pixels[offset + 1];
          const db = 255 - pixels[offset + 2];
          const distance = Math.sqrt(dr * dr + dg * dg + db * db);
          total += clamp01((distance - 12) / 190);
          samples++;
        }
      }

      activity[gy * GRID_SIZE + gx] = samples ? total / samples : 0;
    }
  }

  return activity;
}

function localPatchSimilarity(source, target, index, dimension) {
  const x = index % GRID_SIZE;
  const y = Math.floor(index / GRID_SIZE);
  const sourceOffset = index * dimension;
  const aligned = cosine(source, sourceOffset, target, sourceOffset, dimension);
  let bestNearby = aligned;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;

      const nearbyIndex = ny * GRID_SIZE + nx;
      const nearbyOffset = nearbyIndex * dimension;
      bestNearby = Math.max(
        bestNearby,
        cosine(source, sourceOffset, target, nearbyOffset, dimension)
      );
    }
  }

  // Exact location remains the main signal; the small neighbourhood allows
  // for ordinary hand-drawing placement differences.
  return aligned * 0.82 + bestNearby * 0.18;
}

function directionalPatchScore(source, target, blank, sourceActivity, dimension) {
  let weightedScore = 0;
  let totalWeight = 0;

  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    const activity = sourceActivity[i];
    if (activity < 0.025) continue;

    const actual = localPatchSimilarity(source, target, i, dimension);
    const blankBaseline = localPatchSimilarity(source, blank, i, dimension);
    const calibrated = normaliseAgainstBlank(actual, blankBaseline);
    const weight = 0.12 + activity * 1.4;

    weightedScore += calibrated * weight;
    totalWeight += weight;
  }

  return totalWeight ? weightedScore / totalWeight : 0;
}

function calculateComparison(reference, drawing, blank, referenceActivity, drawingActivity) {
  const dimension = reference.featureSize;
  if (drawing.featureSize !== dimension || blank.featureSize !== dimension) {
    throw new Error("DINOv2 returned inconsistent feature dimensions.");
  }

  const forward = directionalPatchScore(
    reference.patches,
    drawing.patches,
    blank.patches,
    referenceActivity,
    dimension
  );
  const backward = directionalPatchScore(
    drawing.patches,
    reference.patches,
    blank.patches,
    drawingActivity,
    dimension
  );

  // The reference-to-drawing direction matters most: it checks whether the
  // drawing contains the same visual elements in the expected image regions.
  const spatial = clamp01(forward * 0.7 + backward * 0.3);

  const semanticActual = cosine(reference.cls, 0, drawing.cls, 0, dimension);
  const semanticBlank = cosine(reference.cls, 0, blank.cls, 0, dimension);
  const semantic = normaliseAgainstBlank(semanticActual, semanticBlank);

  let coverageError = 0;
  for (let i = 0; i < referenceActivity.length; i++) {
    coverageError += Math.abs(referenceActivity[i] - drawingActivity[i]);
  }
  const coverage = clamp01(1 - coverageError / referenceActivity.length);

  // Blank-canvas calibration prevents a blank drawing from receiving a
  // high score simply because the two images share a white background.
  const score = Math.round(
    100 * (0.78 * spatial + 0.17 * semantic + 0.05 * coverage)
  );

  return {
    score: Math.max(0, Math.min(100, score)),
    spatial: Math.round(spatial * 100),
    semantic: Math.round(semantic * 100),
    coverage: Math.round(coverage * 100)
  };
}

export async function compareDrawingImages(referenceSource, drawingSource, onStatus) {
  if (!referenceSource || !drawingSource) {
    throw new Error("Both the AI reference and your drawing are required for comparison.");
  }

  const referenceCanvas = makeSquareInput(referenceSource);
  const drawingCanvas = makeSquareInput(drawingSource);
  const blankCanvas = makeBlankInput();

  const extractor = await getExtractor(onStatus);
  status(onStatus, "Preparing reference, drawing and blank baseline for AI analysis…");

  const urls = [];
  try {
    const referenceUrl = await canvasToObjectUrl(referenceCanvas);
    urls.push(referenceUrl);
    const drawingUrl = await canvasToObjectUrl(drawingCanvas);
    urls.push(drawingUrl);
    const blankUrl = await canvasToObjectUrl(blankCanvas);
    urls.push(blankUrl);

    status(onStatus, "DINOv2 is analysing the reference image…");
    const referenceTensor = await extractor(referenceUrl, { pool: false });

    status(onStatus, "DINOv2 is analysing your drawing…");
    const drawingTensor = await extractor(drawingUrl, { pool: false });

    status(onStatus, "Calibrating against a blank canvas and comparing image regions…");
    const blankTensor = await extractor(blankUrl, { pool: false });

    const result = calculateComparison(
      readModelTokens(referenceTensor),
      readModelTokens(drawingTensor),
      readModelTokens(blankTensor),
      makeActivityMap(referenceCanvas),
      makeActivityMap(drawingCanvas)
    );

    return { ...result, device: activeDevice, model: MODEL_ID };
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}
