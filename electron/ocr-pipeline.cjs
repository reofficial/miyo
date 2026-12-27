// Local PP-OCRv6 pipeline for Miyo: DBNet detection, perspective crop, CTC decode.
// Original implementation following the PP-OCR / RapidOCR flow. Uses onnxruntime-node
// and takes interleaved RGB input; no OpenCV or sharp dependency. Models are Apache-2.0
// (see resources/ocr/README.md).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
// The OCR worker passes an absolute package path so it works unpacked in a packaged app.
let ortRuntime = null;
function getOrt() {
  if (!ortRuntime) ortRuntime = require(process.env.MIYO_OCR_ORT_MODULE || 'onnxruntime-node');
  return ortRuntime;
}

const ROOT = path.join(__dirname, '..');

const PRESETS = {
  v6: {
    label: 'PP-OCRv6 small (multi, incl. japan)',
    det: 'resources/ocr/PP-OCRv6_det_small.onnx',
    rec: 'resources/ocr/PP-OCRv6_rec_small.onnx',
    dict: 'resources/ocr/ppocrv6_dict.txt',
    detLimit: 736,
    detLimitType: 'min',
    detMean: [0.5, 0.5, 0.5],
    detStd: [0.5, 0.5, 0.5],
  },
  v4: {
    label: 'PP-OCRv4: multi PP-OCRv3 det mobile + japan PP-OCRv4 rec mobile',
    det: 'models/ppocrv4/multi_PP-OCRv3_det_mobile.onnx',
    rec: 'models/ppocrv4/japan_PP-OCRv4_rec_mobile.onnx',
    dict: 'models/ppocrv4/japan_dict.txt',
    detLimit: 736,
    detLimitType: 'min',
    detMean: [0.485, 0.456, 0.406],
    detStd: [0.229, 0.224, 0.225],
  },
  'v6det-v4rec': {
    label: 'hybrid: PP-OCRv6 det small + japan PP-OCRv4 rec mobile',
    det: 'models/ppocrv6/PP-OCRv6_det_small.onnx',
    rec: 'models/ppocrv4/japan_PP-OCRv4_rec_mobile.onnx',
    dict: 'models/ppocrv4/japan_dict.txt',
    detLimit: 736,
    detLimitType: 'min',
    detMean: [0.5, 0.5, 0.5],
    detStd: [0.5, 0.5, 0.5],
  },
  'v6det-v5rec': {
    label: 'hybrid: PP-OCRv6 det small + PP-OCRv5 ch rec server',
    det: 'models/ppocrv6/PP-OCRv6_det_small.onnx',
    rec: 'models/ppocrv5/ch_PP-OCRv5_rec_server.onnx',
    dict: 'models/ppocrv5/ppocrv5_dict.txt',
    detLimit: 736,
    detLimitType: 'min',
    detMean: [0.5, 0.5, 0.5],
    detStd: [0.5, 0.5, 0.5],
  },
};

const DEFAULTS = {
  unclipRatio: 1.6,
  detThreshold: 0.3,
  boxThreshold: 0.5,
  maxCandidates: 1000,
  recHeight: 48,
  recMinWidth: 320,
  recBatchSize: 6,
  textScoreThreshold: 0.5,
  maxSideLength: 2000,
  detMaxSideLength: 3200,
  minSideLength: 30,
  enableCpuMemArena: false,
  threads: 4,
};

function roundToEven(value) {
  const lower = Math.floor(value);
  const fraction = value - lower;
  if (fraction < 0.5) return lower;
  if (fraction > 0.5) return lower + 1;
  return lower % 2 === 0 ? lower : lower + 1;
}

function round32(value) {
  return Math.max(32, roundToEven(value / 32) * 32);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Bilinear RGB resize on interleaved RGB24. */
function resizeRgb(src, sw, sh, dw, dh) {
  if (sw === dw && sh === dh) return src;
  const out = Buffer.allocUnsafe(dw * dh * 3);
  const xRatio = sw / dw;
  const yRatio = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = clamp((y + 0.5) * yRatio - 0.5, 0, sh - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = fy - y0;
    const row0 = y0 * sw * 3;
    const row1 = y1 * sw * 3;
    let o = y * dw * 3;
    for (let x = 0; x < dw; x++) {
      const fx = clamp((x + 0.5) * xRatio - 0.5, 0, sw - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = fx - x0;
      const i00 = row0 + x0 * 3;
      const i10 = row0 + x1 * 3;
      const i01 = row1 + x0 * 3;
      const i11 = row1 + x1 * 3;
      for (let c = 0; c < 3; c++) {
        const top = src[i00 + c] * (1 - wx) + src[i10 + c] * wx;
        const bottom = src[i01 + c] * (1 - wx) + src[i11 + c] * wx;
        out[o + c] = Math.round(top * (1 - wy) + bottom * wy);
      }
      o += 3;
    }
  }
  return out;
}

/** Per-channel min/max normalization separated into CHW float32. */
function rgbToTensorBgr(src, w, h, mean, std) {
  const plane = w * h;
  const out = new Float32Array(plane * 3);
  for (let i = 0, p = 0; i < plane; i++, p += 3) {
    out[i] = (src[p + 2] / 255 - mean[0]) / std[0];
    out[plane + i] = (src[p + 1] / 255 - mean[1]) / std[1];
    out[2 * plane + i] = (src[p] / 255 - mean[2]) / std[2];
  }
  return out;
}

function readDictionary(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  if (!lines.length || lines.some((line) => line.length === 0)) {
    throw new Error(`Dictionary ${file} must have one non-empty character per line.`);
  }
  return ['blank', ...lines, ' '];
}

/** 8-connected components on a binary mask. Returns pixel coordinate arrays. */
function components(mask, w, h) {
  const seen = new Uint8Array(w * h);
  const out = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const xs = [];
    const ys = [];
    // Use a plain array for the DFS; components in these images are small.
    const work = [start];
    seen[start] = 1;
    while (work.length) {
      const i = work.pop();
      const x = i % w;
      const y = (i / w) | 0;
      xs.push(x);
      ys.push(y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (mask[j] && !seen[j]) {
            seen[j] = 1;
            work.push(j);
          }
        }
      }
    }
    out.push({ xs, ys });
  }
  return out;
}

/** Oriented rectangle from pixel coordinates (PCA approximation of min-area rect). */
function orientedRect(xs, ys) {
  const n = xs.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let ux = Math.cos(angle);
  let uy = Math.sin(angle);
  // Choose the reading direction: horizontal -> rightwards, vertical -> downwards.
  if (Math.abs(uy) > Math.abs(ux)) {
    if (uy < 0) {
      ux = -ux;
      uy = -uy;
    }
  } else if (ux < 0) {
    ux = -ux;
    uy = -uy;
  }
  // Perpendicular chosen so (u, w) preserves orientation (w = -90deg rotation of u).
  const wx = -uy;
  const wy = ux;
  let minU = Infinity;
  let maxU = -Infinity;
  let minW = Infinity;
  let maxW = -Infinity;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    const u = dx * ux + dy * uy;
    const wv = dx * wx + dy * wy;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (wv < minW) minW = wv;
    if (wv > maxW) maxW = wv;
  }
  return {
    mx,
    my,
    ux,
    uy,
    wx,
    wy,
    minU,
    maxU,
    minW,
    maxW,
    // inclusive pixel extents
    spanU: maxU - minU + 1,
    spanW: maxW - minW + 1,
  };
}

/** Solve an 8x8 linear system: map output (x,y) -> source (u,v). */
function solveHomography(srcPts, dstPts) {
  // srcPts: output quadrilateral points; dstPts: source points. Returns h[8] such that
  // u = (h0*x + h1*y + h2)/(h6*x + h7*y + 1), v = (h3*x + h4*y + h5)/(h6*x + h7*y + 1).
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = srcPts[i];
    const [u, v] = dstPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    }
    if (Math.abs(A[pivot][col]) < 1e-12) throw new Error('Degenerate homography.');
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    const pv = A[col][col];
    for (let c = col; c < n; c++) A[col][c] /= pv;
    b[col] /= pv;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = A[r][col];
      if (!f) continue;
      for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
      b[r] -= f * b[col];
    }
  }
  return b;
}

function sampleBilinear(src, sw, sh, x, y, out, o) {
  const fx = clamp(x, 0, sw - 1);
  const fy = clamp(y, 0, sh - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(sw - 1, x0 + 1);
  const y1 = Math.min(sh - 1, y0 + 1);
  const wx = fx - x0;
  const wy = fy - y0;
  const i00 = (y0 * sw + x0) * 3;
  const i10 = (y0 * sw + x1) * 3;
  const i01 = (y1 * sw + x0) * 3;
  const i11 = (y1 * sw + x1) * 3;
  for (let c = 0; c < 3; c++) {
    const top = src[i00 + c] * (1 - wx) + src[i10 + c] * wx;
    const bottom = src[i01 + c] * (1 - wx) + src[i11 + c] * wx;
    out[o + c] = Math.round(top * (1 - wy) + bottom * wy);
  }
}

/** Warp an oriented quad (p0->p1 text direction, p0->p3 height) to W x H RGB. */
function warpQuad(src, sw, sh, quad, W, H) {
  const dst = Buffer.allocUnsafe(W * H * 3);
  const outPts = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  const h = solveHomography(outPts, quad);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const den = h[6] * x + h[7] * y + 1;
      const u = (h[0] * x + h[1] * y + h[2]) / den;
      const v = (h[3] * x + h[4] * y + h[5]) / den;
      sampleBilinear(src, sw, sh, u, v, dst, (y * W + x) * 3);
    }
  }
  return dst;
}

/** CTC greedy decode for a [time, classes] row. */
function decodeCtc(data, offset, timeSteps, classes, characters) {
  let text = '';
  let confSum = 0;
  let count = 0;
  let prev = -1;
  for (let t = 0; t < timeSteps; t++) {
    let best = 0;
    let bestScore = -Infinity;
    const base = offset + t * classes;
    for (let c = 0; c < classes; c++) {
      const v = data[base + c];
      if (v > bestScore) {
        best = c;
        bestScore = v;
      }
    }
    if (best !== 0 && best !== prev) {
      const ch = characters[best];
      if (ch !== undefined) {
        text += ch;
        confSum += bestScore;
        count++;
      }
    }
    prev = best;
  }
  return { text, confidence: count ? confSum / count : 0 };
}

class PPOCR {
  constructor(config, detSession, recSession, characters) {
    this.cfg = config;
    this.detSession = detSession;
    this.recSession = recSession;
    this.characters = characters;
    this.detInput = detSession.inputNames[0];
    this.detOutput = detSession.outputNames[0];
    this.recInput = recSession.inputNames[0];
    this.recOutput = recSession.outputNames[0];
  }

  static async create(options = {}) {
    const cfg = { ...DEFAULTS, ...PRESETS[options.variant || 'v6'], ...options };
    const detPath = path.isAbsolute(cfg.det) ? cfg.det : path.join(ROOT, cfg.det);
    const recPath = path.isAbsolute(cfg.rec) ? cfg.rec : path.join(ROOT, cfg.rec);
    const dictPath = path.isAbsolute(cfg.dict) ? cfg.dict : path.join(ROOT, cfg.dict);
    const ort = getOrt();
    const sessionOpts = {
      executionProviders: ['cpu'],
      intraOpNumThreads: cfg.threads,
      interOpNumThreads: 1,
      graphOptimizationLevel: 'all',
      // The arena and memory pattern keep several hundred MB alive per session;
      // CPU image inputs gain no measurable speed here, so keep memory modest
      // (measured ~167–200 MB RSS after small images vs ~500–620 MB).
      enableCpuMemArena: cfg.enableCpuMemArena !== false,
      enableMemPattern: false,
    };
    const t0 = performance.now();
    const detSession = await ort.InferenceSession.create(detPath, sessionOpts);
    const t1 = performance.now();
    const recSession = await ort.InferenceSession.create(recPath, sessionOpts);
    const t2 = performance.now();
    const characters = readDictionary(dictPath);
    const model = new PPOCR(cfg, detSession, recSession, characters);
    model.loadTimings = {
      detSessionMs: t1 - t0,
      recSessionMs: t2 - t1,
      totalMs: t2 - t0,
      characters: characters.length - 2,
      det: detPath,
      rec: recPath,
      dict: dictPath,
    };
    return model;
  }

  async close() {
    await this.detSession.release();
    await this.recSession.release();
  }

  preprocessDetect(rgb, w, h) {
    const cfg = this.cfg;
    // RapidOCR pre-resize: cap long side, floor short side.
    let data = rgb;
    let bw = w;
    let bh = h;
    const long = Math.max(w, h);
    if (long > cfg.maxSideLength) {
      const r = cfg.maxSideLength / long;
      bw = round32(Math.trunc(w * r));
      bh = round32(Math.trunc(h * r));
      data = resizeRgb(data, w, h, bw, bh);
    }
    const short = Math.min(bw, bh);
    if (short < cfg.minSideLength) {
      const r = cfg.minSideLength / short;
      const nw = round32(Math.trunc(bw * r));
      const nh = round32(Math.trunc(bh * r));
      data = resizeRgb(data, bw, bh, nw, nh);
      bw = nw;
      bh = nh;
    }
    const limitRatio = cfg.detLimitType === 'min'
      ? (Math.min(bw, bh) < cfg.detLimit ? cfg.detLimit / Math.min(bw, bh) : 1)
      : (Math.max(bw, bh) > cfg.detLimit ? cfg.detLimit / Math.max(bw, bh) : 1);
    // Keep very wide/tall selections from exploding after min-side upscaling.
    const ratio = Math.min(limitRatio, cfg.detMaxSideLength / Math.max(bw, bh));
    const dw = round32(Math.trunc(bw * ratio));
    const dh = round32(Math.trunc(bh * ratio));
    data = resizeRgb(data, bw, bh, dw, dh);
    return {
      data,
      w: dw,
      h: dh,
      baseW: bw,
      baseH: bh,
      ratio,
      baseScaleX: w / bw,
      baseScaleY: h / bh,
    };
  }

  async detect(rgb, w, h) {
    const cfg = this.cfg;
    const t0 = performance.now();
    const pre = this.preprocessDetect(rgb, w, h);
    const t1 = performance.now();
    const tensorData = rgbToTensorBgr(pre.data, pre.w, pre.h, cfg.detMean, cfg.detStd);
    const ort = getOrt();
    const tensor = new ort.Tensor('float32', tensorData, [1, 3, pre.h, pre.w]);
    const t2 = performance.now();
    const outputs = await this.detSession.run({ [this.detInput]: tensor });
    const out = outputs[this.detOutput];
    const t3 = performance.now();
    const dims = out.dims;
    const mapH = dims[dims.length - 2];
    const mapW = dims[dims.length - 1];
    if (!mapW || !mapH || out.data.length !== mapW * mapH) {
      throw new Error(`Unexpected detection output shape ${JSON.stringify(dims)} for ${pre.w}x${pre.h} input.`);
    }
    const probs = out.data;

    // Threshold, 2x2 dilation, connected components.
    const mask = new Uint8Array(mapW * mapH);
    for (let i = 0; i < mask.length; i++) mask[i] = probs[i] > cfg.detThreshold ? 1 : 0;
    const dilated = new Uint8Array(mask.length);
    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const i = y * mapW + x;
        if (mask[i] || (x + 1 < mapW && mask[i + 1]) || (y + 1 < mapH && mask[i + mapW]) || (x + 1 < mapW && y + 1 < mapH && mask[i + mapW + 1])) {
          dilated[i] = 1;
        }
      }
    }
    const comps = components(dilated, mapW, mapH);
    const t4 = performance.now();

    // Map detector-map pixels back to source pixels.
    const mapToBaseX = pre.baseW / mapW;
    const mapToBaseY = pre.baseH / mapH;
    const toSourceX = (x) => x * mapToBaseX * pre.baseScaleX;
    const toSourceY = (y) => y * mapToBaseY * pre.baseScaleY;

    const boxes = [];
    for (const comp of comps) {
      if (comp.xs.length < 10) continue;
      const rect = orientedRect(comp.xs, comp.ys);
      const minSide = Math.min(rect.spanU, rect.spanW);
      if (minSide < 3) continue;
      // Mean probability over the component (including the dilated ring).
      let sum = 0;
      let max = 0;
      for (let k = 0; k < comp.xs.length; k++) {
        const v = probs[comp.ys[k] * mapW + comp.xs[k]];
        sum += v;
        if (v > max) max = v;
      }
      const score = sum / comp.xs.length;
      if (score < cfg.boxThreshold) continue;
      const area = rect.spanU * rect.spanW;
      const perimeter = 2 * (rect.spanU + rect.spanW);
      const offset = (area * cfg.unclipRatio) / perimeter;
      const halfU = rect.spanU / 2 + offset;
      const halfW = rect.spanW / 2 + offset;

      const makeCorner = (su, sw) => {
        const mapX = rect.mx + su * halfU * rect.ux + sw * halfW * rect.wx;
        const mapY = rect.my + su * halfU * rect.uy + sw * halfW * rect.wy;
        return [toSourceX(mapX), toSourceY(mapY)];
      };
      const quad = [makeCorner(-1, -1), makeCorner(1, -1), makeCorner(1, 1), makeCorner(-1, 1)];
      const widthU = 2 * halfU * mapToBaseX * pre.baseScaleX;
      const widthW = 2 * halfW * mapToBaseY * pre.baseScaleY;
      if (Math.min(widthU, widthW) < 5) continue;
      const xs = quad.map((p) => p[0]);
      const ys = quad.map((p) => p[1]);
      const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      // The crop is already unrotated (u = reading direction); remember the source
      // orientation only for reading-order assembly.
      const vertical = Math.abs(rect.uy) > Math.abs(rect.ux);
      boxes.push({
        box: quad,
        bbox,
        score,
        vertical,
        // Keep the raw crop dimensions in source pixels for debugging.
        cropWidth: Math.max(1, Math.round(widthU)),
        cropHeight: Math.max(1, Math.round(widthW)),
      });
    }
    const t5 = performance.now();
    this.lastDetMap = { dims, pre, mapW, mapH };
    return {
      boxes,
      timings: {
        preprocessMs: t1 - t0,
        tensorMs: t2 - t1,
        detMs: t3 - t2,
        postprocessMs: t5 - t4,
        componentsMs: t4 - t3,
        detTotalMs: t5 - t0,
      },
    };
  }

  /** Crop + batch-recognize detection boxes. Returns lines in the same order as boxes. */
  async recognizeBoxes(rgb, w, h, boxes) {
    const cfg = this.cfg;
    const t0 = performance.now();
    const crops = [];
    for (const item of boxes) {
      const W = Math.max(1, Math.min(4096, Math.round(item.cropWidth)));
      const H = Math.max(1, Math.min(4096, Math.round(item.cropHeight)));
      const data = warpQuad(rgb, w, h, item.box, W, H);
      crops.push({ index: crops.length, data, w: W, h: H, box: item });
    }
    const tCrop = performance.now();
    // Sort by aspect ratio to reduce padding, like RapidOCR's batcher.
    const ordered = [...crops].sort((a, b) => (a.w / a.h) - (b.w / b.h));
    const results = new Array(crops.length);
    let recMs = 0;
    let recPreMs = 0;
    for (let off = 0; off < ordered.length; off += cfg.recBatchSize) {
      const batch = ordered.slice(off, off + cfg.recBatchSize);
      const ratios = batch.map((c) => Math.max(cfg.recMinWidth / cfg.recHeight, c.w / c.h));
      const maxRatio = Math.max(...ratios);
      const width = Math.max(cfg.recMinWidth, Math.trunc(cfg.recHeight * maxRatio));
      const batchCount = batch.length;
      const plane = cfg.recHeight * width;
      const input = new Float32Array(batchCount * 3 * plane);
      const pre0 = performance.now();
      for (let b = 0; b < batchCount; b++) {
        const c = batch[b];
        const dstW = Math.min(width, Math.max(1, Math.trunc(cfg.recHeight * c.w / c.h)));
        const resized = resizeRgb(c.data, c.w, c.h, dstW, cfg.recHeight);
        const base = b * 3 * plane;
        for (let y = 0; y < cfg.recHeight; y++) {
          for (let x = 0; x < dstW; x++) {
            const p = (y * dstW + x) * 3;
            const t = y * width + x;
            // BGR order, normalized to [-1, 1], right side zero-padded.
            input[base + t] = resized[p + 2] / 127.5 - 1;
            input[base + plane + t] = resized[p + 1] / 127.5 - 1;
            input[base + 2 * plane + t] = resized[p] / 127.5 - 1;
          }
        }
      }
      recPreMs += performance.now() - pre0;
      const run0 = performance.now();
      const ort = getOrt();
      const outputs = await this.recSession.run({ [this.recInput]: new ort.Tensor('float32', input, [batchCount, 3, cfg.recHeight, width]) });
      recMs += performance.now() - run0;
      const out = outputs[this.recOutput];
      const [batchOut, timeSteps, classes] = out.dims;
      for (let b = 0; b < batchOut; b++) {
        const decoded = decodeCtc(out.data, b * timeSteps * classes, timeSteps, classes, this.characters);
        results[batch[b].index] = { ...decoded, vertical: batch[b].box.vertical };
      }
    }
    const tEnd = performance.now();
    const lines = [];
    for (let i = 0; i < crops.length; i++) {
      const item = crops[i];
      const r = results[i];
      if (!r || r.confidence < cfg.textScoreThreshold) continue;
      lines.push({
        text: r.text,
        confidence: +r.confidence.toFixed(5),
        box: item.box.box,
        bbox: item.box.bbox,
        vertical: item.box.vertical,
      });
    }
    return {
      lines,
      timings: {
        cropMs: tCrop - t0,
        recPreprocessMs: recPreMs,
        recMs,
        recTotalMs: tEnd - tCrop,
        recognizeTotalMs: tEnd - t0,
      },
    };
  }

  /**
   * Full pipeline. Returns boxes (reading order) and lines, with timings.
   * Reading order heuristic: horizontal lines top->bottom, left->right; when most
   * boxes are vertical, columns right->left.
   */
  async run(rgb, w, h) {
    const t0 = performance.now();
    const det = await this.detect(rgb, w, h);
    const detT = performance.now();
    // Reading order.
    let boxes = [...det.boxes];
    const verticalCount = boxes.filter((b) => b.vertical).length;
    if (boxes.length && verticalCount > boxes.length / 2) {
      boxes.sort((a, b) => b.bbox[2] - a.bbox[2] || a.bbox[1] - b.bbox[1]);
    } else {
      boxes.sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
      // Group near-equal rows to make two-line dialogue deterministic.
      if (boxes.length > 1) {
        const medianH = [...boxes].sort((a, b) => (a.bbox[3] - a.bbox[1]) - (b.bbox[3] - b.bbox[1]))[Math.floor(boxes.length / 2)];
        const rowTol = Math.max(4, (medianH.bbox[3] - medianH.bbox[1]) * 0.5);
        const rows = [];
        for (const b of boxes) {
          const cy = (b.bbox[1] + b.bbox[3]) / 2;
          const row = rows.find((r) => Math.abs(r.cy - cy) <= rowTol);
          if (row) {
            row.items.push(b);
            row.cy = (row.cy * (row.items.length - 1) + cy) / row.items.length;
          } else {
            rows.push({ cy, items: [b] });
          }
        }
        rows.sort((a, b) => a.cy - b.cy);
        boxes = rows.flatMap((r) => r.items.sort((a, b) => a.bbox[0] - b.bbox[0]));
      }
    }
    const rec = await this.recognizeBoxes(rgb, w, h, boxes);
    const t1 = performance.now();
    return {
      boxes,
      lines: rec.lines,
      timings: {
        ...det.timings,
        ...rec.timings,
        pipelineMs: t1 - t0,
        detectWallMs: detT - t0,
        recognizeWallMs: t1 - detT,
      },
    };
  }
}

module.exports = {
  PPOCR,
  PRESETS,
  DEFAULTS,
  readDictionary,
  decodeCtc,
  resizeRgb,
  round32,
};
