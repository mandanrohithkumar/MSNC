export type SignatureInkColor = "black" | "blue";

export const SIGNATURE_INK_HEX: Record<SignatureInkColor, string> = {
  black: "#111827",
  blue: "#0f3d91",
};

const SIGNATURE_INK_RGB: Record<SignatureInkColor, [number, number, number]> = {
  black: [17, 24, 39],
  blue: [15, 61, 145],
};

/**
 * Tightly cropped ink mask extracted once from an uploaded signature image.
 * Allows instant (<2ms) recoloring between Black Ink and Blue Ink without
 * re-decoding or re-scanning the source photo.
 */
export interface ExtractedSignatureMask {
  width: number;
  height: number;
  /** Per-pixel ink opacity (0..255). */
  alpha: Uint8Array;
  /** Per-pixel relative darkness factor (0..1) to preserve natural pen pressure. */
  pressure: Float32Array;
}

/**
 * Extracts clean ink strokes from a photographed/scanned signature image:
 * 1) Estimates local uneven paper lighting (grid high-percentile surface + outer/top border).
 * 2) Suppresses grey shadow bands, paper grain, and straight rectangular border lines.
 * 3) Runs 8-connected component filtering to drop isolated dust/specks/shadow slivers.
 * 4) Smooths stroke edges gently and auto-crops tightly to the ink bounding box.
 */
export async function extractSignatureMask(
  sourceUrl: string
): Promise<ExtractedSignatureMask | null> {
  if (typeof window === "undefined" || !sourceUrl) return null;

  try {
    const img = await loadImage(sourceUrl);
    const maxDim = 1000;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const total = width * height;

    // Preserve already-transparent clean PNG signatures directly
    let transparentCount = 0;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 20) transparentCount++;
    }
    const alreadyTransparent = transparentCount > (total / 4) * 0.25;

    if (alreadyTransparent) {
      return extractFromTransparentPng(data, width, height);
    }

    // 1) Compute luminance & minimum-channel ink darkness arrays
    const luma = new Float32Array(total);
    const minChan = new Float32Array(total);
    const chroma = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      const mn = Math.min(r, g, b);
      const mx = Math.max(r, g, b);
      minChan[i] = mn;
      chroma[i] = mx - mn;
    }

    // 2) Top-edge & outer-border background luminance estimate
    const borderSamples: number[] = [];
    const topBandH = Math.max(2, Math.min(10, Math.round(height * 0.08)));
    const bStep = Math.max(1, Math.floor(width / 60));
    for (let y = 0; y < topBandH; y++) {
      for (let x = 0; x < width; x += bStep) {
        borderSamples.push(luma[y * width + x]);
      }
    }
    const yStep = Math.max(1, Math.floor(height / 40));
    for (let y = 0; y < height; y += yStep) {
      borderSamples.push(luma[y * width]);
      borderSamples.push(luma[y * width + (width - 1)]);
    }
    borderSamples.sort((a, b) => a - b);
    const globalBorderBg =
      borderSamples.length > 0
        ? borderSamples[Math.floor(borderSamples.length * 0.72)]
        : 242;

    // 3) Build smooth local illumination grid (12×12 tiles, 85th percentile = paper surface)
    const gridCols = Math.min(12, Math.max(4, Math.round(width / 60)));
    const gridRows = Math.min(12, Math.max(4, Math.round(height / 45)));
    const bgGrid = new Float32Array(gridCols * gridRows);

    for (let gy = 0; gy < gridRows; gy++) {
      const y0 = Math.floor((gy * height) / gridRows);
      const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / gridRows));
      for (let gx = 0; gx < gridCols; gx++) {
        const x0 = Math.floor((gx * width) / gridCols);
        const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / gridCols));
        const tileSamples: number[] = [];
        const stepX = Math.max(1, Math.floor((x1 - x0) / 14));
        const stepY = Math.max(1, Math.floor((y1 - y0) / 14));
        for (let y = y0; y < y1; y += stepY) {
          for (let x = x0; x < x1; x += stepX) {
            tileSamples.push(luma[y * width + x]);
          }
        }
        tileSamples.sort((a, b) => a - b);
        const p85 =
          tileSamples.length > 0
            ? tileSamples[Math.floor(tileSamples.length * 0.85)]
            : globalBorderBg;
        // Blend slightly with global border estimate to stay robust over dense ink tiles
        bgGrid[gy * gridCols + gx] = Math.max(p85, globalBorderBg * 0.58);
      }
    }

    // Helper: bilinearly interpolate estimated paper luminance at (x, y)
    const sampleLocalBg = (x: number, y: number): number => {
      const u = ((x + 0.5) / width) * gridCols - 0.5;
      const v = ((y + 0.5) / height) * gridRows - 0.5;
      const x0 = Math.max(0, Math.min(gridCols - 1, Math.floor(u)));
      const y0 = Math.max(0, Math.min(gridRows - 1, Math.floor(v)));
      const x1 = Math.min(gridCols - 1, x0 + 1);
      const y1 = Math.min(gridRows - 1, y0 + 1);
      const tx = Math.max(0, Math.min(1, u - x0));
      const ty = Math.max(0, Math.min(1, v - y0));

      const top =
        bgGrid[y0 * gridCols + x0] * (1 - tx) + bgGrid[y0 * gridCols + x1] * tx;
      const bot =
        bgGrid[y1 * gridCols + x0] * (1 - tx) + bgGrid[y1 * gridCols + x1] * tx;
      return top * (1 - ty) + bot * ty;
    };

    // 4) Estimate paper grain / shadow residual on bright border pixels
    const residuals: number[] = [];
    for (let y = 0; y < topBandH; y++) {
      for (let x = 0; x < width; x += bStep) {
        const i = y * width + x;
        const diff = sampleLocalBg(x, y) - luma[i];
        if (diff > 0 && diff < 55) residuals.push(diff);
      }
    }
    residuals.sort((a, b) => a - b);
    const noiseFloor =
      residuals.length > 5 ? residuals[Math.floor(residuals.length * 0.9)] : 14;

    // Aggressive threshold clears grey smudges, paper grain & uneven shadow bands completely
    const lowCut = Math.max(30, Math.min(72, noiseFloor * 2.15 + 6));
    const highCut = Math.max(lowCut + 28, 92);

    const alpha = new Uint8Array(total);
    const pressure = new Float32Array(total);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const localBg = sampleLocalBg(x, y);
        const lumaDiff = localBg - luma[i];
        // Boost blue/colored ballpoint pen ink slightly even when brighter than black ink
        const colorInkDiff =
          chroma[i] > 26 ? (localBg - minChan[i]) * 0.78 : 0;
        const signal = Math.max(lumaDiff, colorInkDiff);

        // Low-contrast paper grain / shadow => full transparency
        if (signal <= lowCut) {
          alpha[i] = 0;
          continue;
        }

        // Smoothstep ramp for crisp, anti-aliased stroke edges
        const t = Math.max(0, Math.min(1, (signal - lowCut) / (highCut - lowCut)));
        const smooth = t * t * (3 - 2 * t);
        const aVal = Math.round(smooth * 255);
        alpha[i] = aVal >= 22 ? aVal : 0;
        pressure[i] = Math.max(0.2, Math.min(1, signal / Math.max(1, highCut * 1.15)));
      }
    }

    // 5) Strip straight continuous dark box/crop border artifacts along outer edges
    const edgeDepth = Math.min(6, Math.max(2, Math.floor(Math.min(width, height) * 0.025)));
    for (let y = 0; y < edgeDepth; y++) {
      suppressBorderLine(alpha, width, height, y, true);
      suppressBorderLine(alpha, width, height, height - 1 - y, true);
    }
    for (let x = 0; x < edgeDepth; x++) {
      suppressBorderLine(alpha, width, height, x, false);
      suppressBorderLine(alpha, width, height, width - 1 - x, false);
    }

    // 6) 8-connected component despeckling — removes isolated grey noise/shadow slivers
    removeNoiseComponents(alpha, width, height);

    // 7) Gentle edge-only anti-aliasing smoothing
    const smoothed = smoothEdgeAlpha(alpha, width, height);

    // 8) Auto-crop tightly to actual ink bounding box
    return cropMask(smoothed, pressure, width, height);
  } catch {
    return null;
  }
}

/**
 * Recolors a previously extracted signature mask into Classic Black (#111827)
 * or Ballpoint Blue (#0f3d91) ink as a crisp transparent PNG data URL.
 */
export function renderSignatureFromMask(
  mask: ExtractedSignatureMask,
  ink: SignatureInkColor
): string {
  const [tr, tg, tb] = SIGNATURE_INK_RGB[ink];
  const canvas = document.createElement("canvas");
  canvas.width = mask.width;
  canvas.height = mask.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const out = ctx.createImageData(mask.width, mask.height);
  const d = out.data;

  for (let i = 0; i < mask.alpha.length; i++) {
    const a = mask.alpha[i];
    if (a === 0) continue;
    const idx = i * 4;
    // Slight pressure tinting preserves realistic pen stroke character
    const p = mask.pressure[i] || 0.85;
    const tone = 0.78 + 0.34 * (1 - p);
    d[idx] = Math.max(0, Math.min(255, Math.round(tr * tone)));
    d[idx + 1] = Math.max(0, Math.min(255, Math.round(tg * tone)));
    d[idx + 2] = Math.max(0, Math.min(255, Math.round(tb * tone)));
    d[idx + 3] = a;
  }

  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Convenience single-call helper: extracts ink mask and renders in requested ink color.
 */
export async function cleanSignatureImage(
  sourceUrl: string,
  ink: SignatureInkColor = "black"
): Promise<string> {
  const mask = await extractSignatureMask(sourceUrl);
  if (!mask) return sourceUrl;
  return renderSignatureFromMask(mask, ink) || sourceUrl;
}

function extractFromTransparentPng(
  data: Uint8ClampedArray,
  width: number,
  height: number
): ExtractedSignatureMask | null {
  const total = width * height;
  const alpha = new Uint8Array(total);
  const pressure = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const a = data[idx + 3];
    if (a < 32) {
      alpha[i] = 0;
      continue;
    }
    const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    // Strip any faint near-white/grey leftover matte pixels inside transparent PNGs
    if (luma > 228 && a < 180) {
      alpha[i] = 0;
      continue;
    }
    alpha[i] = a;
    pressure[i] = Math.max(0.25, Math.min(1, (255 - luma) / 210));
  }

  removeNoiseComponents(alpha, width, height);
  return cropMask(alpha, pressure, width, height);
}

function suppressBorderLine(
  alpha: Uint8Array,
  width: number,
  height: number,
  pos: number,
  isRow: boolean
) {
  const len = isRow ? width : height;
  let filled = 0;
  for (let k = 0; k < len; k++) {
    const idx = isRow ? pos * width + k : k * width + pos;
    if (alpha[idx] > 32) filled++;
  }
  // If >42% of an outer border row/column is dark, it's a cropped box border / shadow band
  if (filled > len * 0.42) {
    for (let k = 0; k < len; k++) {
      const idx = isRow ? pos * width + k : k * width + pos;
      alpha[idx] = 0;
    }
  }
}

function removeNoiseComponents(alpha: Uint8Array, width: number, height: number) {
  const total = width * height;
  const visited = new Uint8Array(total);
  const comps: Array<{ pixels: number[]; minX: number; minY: number; maxX: number; maxY: number }> =
    [];
  let totalFg = 0;
  const queue = new Int32Array(total);

  for (let i = 0; i < total; i++) {
    if (visited[i] || alpha[i] < 40) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    const pixels: number[] = [];
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    while (head < tail) {
      const cur = queue[head++];
      pixels.push(cur);
      const x = cur % width;
      const y = (cur - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const ni = ny * width + nx;
          if (!visited[ni] && alpha[ni] >= 40) {
            visited[ni] = 1;
            queue[tail++] = ni;
          }
        }
      }
    }

    totalFg += pixels.length;
    comps.push({ pixels, minX, minY, maxX, maxY });
  }

  if (comps.length === 0) return;

  const minKeepArea = Math.max(10, Math.round(totalFg * 0.005));
  let mainMaxX = 0;
  let mainMinX = width;
  let mainMinY = height;
  let mainMaxY = 0;

  // Compute bounding box of major strokes
  for (const c of comps) {
    if (c.pixels.length >= minKeepArea) {
      if (c.minX < mainMinX) mainMinX = c.minX;
      if (c.maxX > mainMaxX) mainMaxX = c.maxX;
      if (c.minY < mainMinY) mainMinY = c.minY;
      if (c.maxY > mainMaxY) mainMaxY = c.maxY;
    }
  }

  const nearMargin = Math.max(16, Math.round(Math.min(width, height) * 0.08));

  for (const c of comps) {
    // Keep major strokes and small punctuation dots close to main handwriting
    const isMajor = c.pixels.length >= minKeepArea;
    const isNearbyDot =
      c.pixels.length >= 4 &&
      c.maxX >= mainMinX - nearMargin &&
      c.minX <= mainMaxX + nearMargin &&
      c.maxY >= mainMinY - nearMargin &&
      c.minY <= mainMaxY + nearMargin;

    // Drop very thin edge shadow bands sitting far along bottom/top edges
    const w = c.maxX - c.minX + 1;
    const h = c.maxY - c.minY + 1;
    const isShadowSliver =
      (c.maxY >= height - 3 || c.minY <= 2) &&
      w > width * 0.45 &&
      h < height * 0.14;

    if ((!isMajor && !isNearbyDot) || isShadowSliver) {
      for (const p of c.pixels) {
        alpha[p] = 0;
      }
    }
  }
}

function smoothEdgeAlpha(alpha: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const a = alpha[i];
      // Leave interior solid ink untouched to keep strokes razor sharp
      if (a >= 235) {
        out[i] = a;
        continue;
      }
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out[i] = a;
        continue;
      }
      const sum =
        a * 4 +
        (alpha[i - 1] + alpha[i + 1] + alpha[i - width] + alpha[i + width]) * 2 +
        alpha[i - width - 1] +
        alpha[i - width + 1] +
        alpha[i + width - 1] +
        alpha[i + width + 1];
      const avg = Math.round(sum / 16);
      out[i] = avg >= 20 ? avg : 0;
    }
  }
  return out;
}

function cropMask(
  alpha: Uint8Array,
  pressure: Float32Array,
  width: number,
  height: number
): ExtractedSignatureMask | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;

  const pad = 1;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(width - cx, maxX - minX + pad * 2 + 1);
  const ch = Math.min(height - cy, maxY - minY + pad * 2 + 1);

  const croppedAlpha = new Uint8Array(cw * ch);
  const croppedPressure = new Float32Array(cw * ch);

  for (let y = 0; y < ch; y++) {
    const srcOff = (cy + y) * width + cx;
    const dstOff = y * cw;
    for (let x = 0; x < cw; x++) {
      croppedAlpha[dstOff + x] = alpha[srcOff + x];
      croppedPressure[dstOff + x] = pressure[srcOff + x];
    }
  }

  return { width: cw, height: ch, alpha: croppedAlpha, pressure: croppedPressure };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}
