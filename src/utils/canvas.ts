import * as T from 'three';

export function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  srgb = true
): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const texture = new T.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
