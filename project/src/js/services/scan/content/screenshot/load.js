/** Loads a screenshot data URL into an Image element. */
function contentScreenshotLoad(dataUrl) {
  const img = new Image();

  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load screenshot"));
    img.src = dataUrl;
  });
}

export { contentScreenshotLoad };
