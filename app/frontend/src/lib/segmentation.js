// MediaPipe Selfie Segmentation wrapper.
// Loads from window.SelfieSegmentation (provided by CDN script in index.html).

export function createSegmenter() {
  if (typeof window === "undefined" || !window.SelfieSegmentation) {
    return null;
  }
  const seg = new window.SelfieSegmentation({
    locateFile: (file) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
  });
  seg.setOptions({ modelSelection: 1, selfieMode: true });
  return seg;
}

/**
 * Run segmentation on a videoEl into a destination canvas.
 * Returns a Promise that resolves when a frame has been processed.
 */
export function processFrame(segmenter, videoEl, onResults) {
  return new Promise(async (resolve) => {
    if (!segmenter || !videoEl || videoEl.readyState < 2) {
      resolve(false);
      return;
    }
    segmenter.onResults((results) => {
      try {
        onResults(results);
      } finally {
        resolve(true);
      }
    });
    try {
      await segmenter.send({ image: videoEl });
    } catch (e) {
      resolve(false);
    }
  });
}
