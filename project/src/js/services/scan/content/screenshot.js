import { MESSAGES, UNSUPPORTED_PAGE_ERROR } from "../../../const/const.scan.js";

const MAX_DECODE_DIMENSION = 1024;

/** Loads a screenshot data URL into an Image element. */
function contentScreenshotLoad(dataUrl) {
  const img = new Image();

  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load screenshot"));
    img.src = dataUrl;
  });
}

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

/** Captures the visible tab and crops it to the given selection. */
async function contentScreenshotCapture(selection) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: MESSAGES.CAPTURE_TAB,
    });

    if (!response?.success || !response?.imageData) {
      throw new Error(response?.error || UNSUPPORTED_PAGE_ERROR);
    }

    const img = await contentScreenshotLoad(response.imageData);

    return contentScreenshotCrop(img, selection);
  } catch (error) {
    console.warn("[scan-content] contentScreenshotCapture failed", error);
    throw error;
  }
}

export { contentScreenshotCapture, contentScreenshotCrop, contentScreenshotLoad };
