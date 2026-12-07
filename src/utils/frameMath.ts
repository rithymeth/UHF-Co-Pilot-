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

export const MAX_FRAME_WIDTH = 1024;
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

export function computeOutputFrameDimensions(
  naturalWidth: number,
  naturalHeight: number,
  crop: NormalizedCropRect | null,
  maxWidth = MAX_FRAME_WIDTH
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

  if (sourceWidth <= maxWidth) {
    return {
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      outputWidth: sourceWidth,
      outputHeight: sourceHeight,
      isCropped,
    };
  }

  const scale = maxWidth / sourceWidth;
  return {
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    outputWidth: maxWidth,
    outputHeight: Math.max(1, Math.round(sourceHeight * scale)),
    isCropped,
  };
}
