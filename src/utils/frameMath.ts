export type MediaResolutionOption = 'low' | 'medium' | 'high';

export interface NormalizedCropRect {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export interface FrameCropOutput {
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  isCropped: boolean;
}

export const NATIVE_FULL_FRAME_BOUND = 768; // 768x768 optimal Live API native video resolution
export const MAX_CROPPED_FRAME_WIDTH = 1024; // up to 1024px wide when region-cropped
export const MIN_CROP_FRACTION = 0.04;

export function normalizeCropBox(
  startX: number,
  startY: number,
  endX: number,
  endY: number
): NormalizedCropRect | null {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const x1 = clamp(startX);
  const y1 = clamp(startY);
  const x2 = clamp(endX);
  const y2 = clamp(endY);

  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const width = Math.abs(x2 - x1);
  const height = Math.abs(y2 - y1);

  if (width < MIN_CROP_FRACTION || height < MIN_CROP_FRACTION) {
    return null;
  }

  return { x, y, width, height };
}

/**
 * Computes source crop rectangle and target JPEG output dimensions:
 * - Uncropped full frames fit within 768x768 (recommended Gemini Live API native video resolution).
 * - Region-cropped frames allow up to 1024px width for crisp HUD/RWR/radar text legibility.
 */
export function computeOutputFrameDimensions(
  naturalWidth: number,
  naturalHeight: number,
  crop: NormalizedCropRect | null
): FrameCropOutput {
  const safeW = Math.max(1, Math.round(naturalWidth));
  const safeH = Math.max(1, Math.round(naturalHeight));

  const isCropped = Boolean(
    crop &&
      crop.width >= MIN_CROP_FRACTION &&
      crop.height >= MIN_CROP_FRACTION &&
      (crop.x > 0.001 || crop.y > 0.001 || crop.width < 0.999 || crop.height < 0.999)
  );

  const sourceX = isCropped && crop ? Math.max(0, Math.min(safeW - 1, Math.round(crop.x * safeW))) : 0;
  const sourceY = isCropped && crop ? Math.max(0, Math.min(safeH - 1, Math.round(crop.y * safeH))) : 0;
  const sourceWidth =
    isCropped && crop
      ? Math.max(1, Math.min(safeW - sourceX, Math.round(crop.width * safeW)))
      : safeW;
  const sourceHeight =
    isCropped && crop
      ? Math.max(1, Math.min(safeH - sourceY, Math.round(crop.height * safeH)))
      : safeH;

  if (isCropped) {
    if (sourceWidth <= MAX_CROPPED_FRAME_WIDTH) {
      return {
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        outputWidth: sourceWidth,
        outputHeight: sourceHeight,
        isCropped: true,
      };
    }
    const scale = MAX_CROPPED_FRAME_WIDTH / sourceWidth;
    return {
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      outputWidth: MAX_CROPPED_FRAME_WIDTH,
      outputHeight: Math.max(1, Math.round(sourceHeight * scale)),
      isCropped: true,
    };
  }

  // Uncropped full frame: fit cleanly inside 768x768 while preserving aspect ratio
  const maxDim = Math.max(sourceWidth, sourceHeight);
  if (maxDim <= NATIVE_FULL_FRAME_BOUND) {
    return {
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      outputWidth: sourceWidth,
      outputHeight: sourceHeight,
      isCropped: false,
    };
  }

  const scale = NATIVE_FULL_FRAME_BOUND / maxDim;
  return {
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    outputWidth: Math.max(1, Math.round(sourceWidth * scale)),
    outputHeight: Math.max(1, Math.round(sourceHeight * scale)),
    isCropped: false,
  };
}
