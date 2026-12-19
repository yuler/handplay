import type { FaceLandmarker, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';

export type DelegateKind = 'GPU' | 'CPU';
export type VisionStage = 'idle' | 'download' | 'init' | 'ready' | 'error';

export interface VisionLoadState {
  stage: VisionStage;
  loaded: number;
  total: number;
  /** Smoothed download rate in bytes/sec (0 when idle or served from cache). */
  bytesPerSec: number;
  /** True when all required files were served from local cache / memory. */
  fromCache: boolean;
}

export const IDLE_VISION_LOAD: VisionLoadState = {
  stage: 'idle',
  loaded: 0,
  total: 1,
  bytesPerSec: 0,
  fromCache: false,
};

const CACHE_NAME = 'handplay-vision-v1';
const WASM_BASE = '/mediapipe/wasm';
const HAND_MODEL_URL = '/models/hand_landmarker.task';
const FACE_MODEL_URL = '/models/face_landmarker.task';
const POSE_MODEL_URL = '/models/pose_landmarker_lite.task';

/** Fallback byte sizes when the server compresses and Content-Length is unusable. */
const SIZE = {
  handModel: 7_819_105,
  faceModel: 3_758_596,
  poseModel: 5_777_746,
  simd: 11_153_617,
  nosimd: 10_481_398,
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec <= 0) return '';
  if (bytesPerSec < 1024 * 1024) return `${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
}

interface CachedWasm {
  wasmName: string;
  wasmBytes: Uint8Array;
}

let cachedWasm: CachedWasm | null = null;
let wasmDownloadPromise: Promise<CachedWasm> | null = null;

async function openAssetCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function fetchBytes(
  url: string,
  estimate: number,
  onProgress: (loaded: number, total: number, cached: boolean) => void,
): Promise<{ bytes: Uint8Array; cached: boolean }> {
  const cache = await openAssetCache();
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const buf = new Uint8Array(await hit.arrayBuffer());
        if (buf.length > 0) {
          onProgress(buf.length, buf.length, true);
          return { bytes: buf, cached: true };
        }
      }
    } catch {
      // fall through to network fetch
    }
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`资源下载失败（${res.status}）：${url}`);
  const len = Number(res.headers.get('content-length'));
  const total = !res.headers.get('content-encoding') && len > 0 ? len : estimate;
  onProgress(0, total, false);

  let out: Uint8Array;
  if (!res.body) {
    out = new Uint8Array(await res.arrayBuffer());
    onProgress(out.length, Math.max(total, out.length), false);
  } else {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress(loaded, Math.max(total, loaded), false);
    }
    out = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    onProgress(loaded, loaded, false);
  }

  if (cache && out.length > 0) {
    const contentType = url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
    const copy = new Uint8Array(out);
    void cache
      .put(url, new Response(copy, { headers: { 'content-type': contentType } }))
      .catch(() => undefined);
  }

  return { bytes: out, cached: false };
}

async function loadWasmOnce(
  onProgress: (loaded: number, total: number, cached: boolean) => void,
): Promise<{ wasm: CachedWasm; cached: boolean }> {
  if (cachedWasm) {
    onProgress(cachedWasm.wasmBytes.length, cachedWasm.wasmBytes.length, true);
    return { wasm: cachedWasm, cached: true };
  }
  let wasmWasCached = false;
  if (!wasmDownloadPromise) {
    wasmDownloadPromise = (async () => {
      const { FilesetResolver } = await import('@mediapipe/tasks-vision');
      const simd = await FilesetResolver.isSimdSupported();
      const wasmName = simd ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal';
      const estimate = simd ? SIZE.simd : SIZE.nosimd;
      const { bytes, cached } = await fetchBytes(`${WASM_BASE}/${wasmName}.wasm`, estimate, onProgress);
      wasmWasCached = cached;
      cachedWasm = { wasmName, wasmBytes: bytes };
      return cachedWasm;
    })().catch((err) => {
      wasmDownloadPromise = null;
      throw err;
    });
  }
  const result = await wasmDownloadPromise;
  onProgress(result.wasmBytes.length, result.wasmBytes.length, wasmWasCached || true);
  return { wasm: result, cached: wasmWasCached };
}

/** Shared loader for WASM + one model file with Cache API persistence and smoothed download speed. */
async function loadVisionAssets(
  modelUrl: string,
  modelEstimate: number,
  onState: (s: VisionLoadState) => void,
): Promise<{ wasm: CachedWasm; modelBytes: Uint8Array; fromCache: boolean }> {
  const wasmAlreadyLoaded = Boolean(cachedWasm);
  const parts = {
    wasm: { loaded: 0, total: wasmAlreadyLoaded ? 0 : SIZE.simd, cached: wasmAlreadyLoaded },
    model: { loaded: 0, total: modelEstimate, cached: false },
  };

  // Sliding window for download speed (only counts non-cached network bytes)
  const samples: Array<{ t: number; bytes: number }> = [];
  let smoothedRate = 0;

  const emit = (stage: VisionStage) => {
    const netLoaded =
      (parts.wasm.cached ? 0 : parts.wasm.loaded) + (parts.model.cached ? 0 : parts.model.loaded);
    const loaded = parts.wasm.loaded + parts.model.loaded;
    const total = Math.max(1, parts.wasm.total + parts.model.total);
    const allCached = parts.wasm.cached && parts.model.cached;

    if (stage === 'download' && !allCached && netLoaded > 0) {
      const now = performance.now();
      samples.push({ t: now, bytes: netLoaded });
      while (samples.length > 2 && now - samples[0].t > 1200) {
        samples.shift();
      }
      const first = samples[0];
      const dt = (now - first.t) / 1000;
      if (dt >= 0.12) {
        const inst = (netLoaded - first.bytes) / dt;
        smoothedRate = smoothedRate > 0 ? smoothedRate * 0.65 + inst * 0.35 : inst;
      }
    }

    onState({
      stage,
      loaded,
      total,
      bytesPerSec: stage === 'download' && !allCached ? smoothedRate : 0,
      fromCache: allCached,
    });
  };

  emit('download');

  const [wasmRes, modelRes] = await Promise.all([
    loadWasmOnce((l, t, cached) => {
      if (!wasmAlreadyLoaded) {
        parts.wasm = { loaded: l, total: t, cached };
        emit('download');
      }
    }),
    fetchBytes(modelUrl, modelEstimate, (l, t, cached) => {
      parts.model = { loaded: l, total: t, cached };
      emit('download');
    }),
  ]);

  const fromCache = (wasmAlreadyLoaded || wasmRes.cached) && modelRes.cached;
  parts.wasm.cached = wasmAlreadyLoaded || wasmRes.cached;
  parts.model.cached = modelRes.cached;
  parts.model.loaded = modelRes.bytes.length;
  parts.model.total = modelRes.bytes.length;

  emit('init');
  return { wasm: wasmRes.wasm, modelBytes: modelRes.bytes, fromCache };
}

export async function createHandLandmarker(
  onState: (s: VisionLoadState) => void,
  initialNumHands: 1 | 2 = 1,
): Promise<{ landmarker: HandLandmarker; delegate: DelegateKind }> {
  const { HandLandmarker } = await import('@mediapipe/tasks-vision');
  const { wasm, modelBytes } = await loadVisionAssets(HAND_MODEL_URL, SIZE.handModel, onState);

  const wasmUrl = URL.createObjectURL(
    new Blob([wasm.wasmBytes as BlobPart], { type: 'application/wasm' }),
  );
  const fileset = { wasmLoaderPath: `${WASM_BASE}/${wasm.wasmName}.js`, wasmBinaryPath: wasmUrl };
  const create = (delegate: DelegateKind) =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: modelBytes, delegate },
      runningMode: 'VIDEO',
      numHands: initialNumHands,
      minHandDetectionConfidence: 0.58,
      minHandPresenceConfidence: 0.58,
      minTrackingConfidence: 0.58,
    });

  try {
    try {
      return { landmarker: await create('GPU'), delegate: 'GPU' };
    } catch (err) {
      console.warn('[HandEngine] GPU unavailable, falling back to CPU:', err);
      return { landmarker: await create('CPU'), delegate: 'CPU' };
    }
  } finally {
    URL.revokeObjectURL(wasmUrl);
  }
}

export async function createFaceLandmarker(
  onState: (s: VisionLoadState) => void,
): Promise<{ landmarker: FaceLandmarker; delegate: DelegateKind }> {
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
  const { wasm, modelBytes } = await loadVisionAssets(FACE_MODEL_URL, SIZE.faceModel, onState);

  const wasmUrl = URL.createObjectURL(
    new Blob([wasm.wasmBytes as BlobPart], { type: 'application/wasm' }),
  );
  const fileset = { wasmLoaderPath: `${WASM_BASE}/${wasm.wasmName}.js`, wasmBinaryPath: wasmUrl };
  const create = (delegate: DelegateKind) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: modelBytes, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: false,
      minFaceDetectionConfidence: 0.52,
      minFacePresenceConfidence: 0.52,
      minTrackingConfidence: 0.52,
    });

  try {
    try {
      return { landmarker: await create('GPU'), delegate: 'GPU' };
    } catch (err) {
      console.warn('[FaceEngine] GPU unavailable, falling back to CPU:', err);
      return { landmarker: await create('CPU'), delegate: 'CPU' };
    }
  } finally {
    URL.revokeObjectURL(wasmUrl);
  }
}

export async function createPoseLandmarker(
  onState: (s: VisionLoadState) => void,
): Promise<{ landmarker: PoseLandmarker; delegate: DelegateKind }> {
  const { PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const { wasm, modelBytes } = await loadVisionAssets(POSE_MODEL_URL, SIZE.poseModel, onState);

  const wasmUrl = URL.createObjectURL(
    new Blob([wasm.wasmBytes as BlobPart], { type: 'application/wasm' }),
  );
  const fileset = { wasmLoaderPath: `${WASM_BASE}/${wasm.wasmName}.js`, wasmBinaryPath: wasmUrl };
  const create = (delegate: DelegateKind) =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: modelBytes, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

  try {
    try {
      return { landmarker: await create('GPU'), delegate: 'GPU' };
    } catch (err) {
      console.warn('[PoseEngine] GPU unavailable, falling back to CPU:', err);
      return { landmarker: await create('CPU'), delegate: 'CPU' };
    }
  } finally {
    URL.revokeObjectURL(wasmUrl);
  }
}
