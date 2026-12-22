import jsQR from "jsqr";

/** Decodes QR code pixel data using jsQR and returns the result or null. */
function workerDecodeQr(imageData, width, height) {
  try {
    const pixels = new Uint8ClampedArray(imageData);

    return jsQR(pixels, width, height);
  } catch (error) {
    console.warn("[scan-decode] workerDecodeQr failed", error);
    return null;
  }
}

export { workerDecodeQr };
