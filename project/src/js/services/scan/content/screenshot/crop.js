const MAX_DECODE_DIMENSION = 1024;

/** Crops an image to the selection rectangle using actual bitmap scale and bounded output size. */
function contentScreenshotCrop(img, selection) {
  const scaleX = window.innerWidth > 0 ? img.naturalWidth / window.innerWidth : (window.devicePixelRatio || 1);
  const scaleY = window.innerHeight > 0 ? img.naturalHeight / window.innerHeight : (window.devicePixelRatio || 1);

  const rawSx = Math.round(selection.x * scaleX);
  const rawSy = Math.round(selection.y * scaleY);
  const rawSw = Math.round(selection.width * scaleX);
  const rawSh = Math.round(selection.height * scaleY);

  const sx = Math.max(0, Math.min(rawSx, img.naturalWidth));
  const sy = Math.max(0, Math.min(rawSy, img.naturalHeight));
  const sw = Math.max(0, Math.min(rawSw, img.naturalWidth - sx));
  const sh = Math.max(0, Math.min(rawSh, img.naturalHeight - sy));

  if (sw <= 0 || sh <= 0) {
    throw new Error("Selection area is too small.");
  }

  const downscale = Math.min(1, MAX_DECODE_DIMENSION / Math.max(sw, sh));
  const outWidth = Math.max(1, Math.round(sw * downscale));
  const outHeight = Math.max(1, Math.round(sh * downscale));

  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outWidth, outHeight);

  const imageData = ctx.getImageData(0, 0, outWidth, outHeight);

  return {
    imageData: Array.from(imageData.data),
    width: outWidth,
    height: outHeight,
  };
}

export { contentScreenshotCrop };
