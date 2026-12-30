// Runs MediaPipe hand tracking off the page's main thread, so drawing and sound never wait for it.
let marker;
self.exports = {};
importScripts('vision_bundle.js');
const { HandLandmarker } = self.exports;

async function start({ model, wasm }) {
  const at = name => new URL(name, self.location.href).href;
  const blob = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  let why;
  for (const [delegate, wasmBinaryPath] of [['GPU', blob], ['GPU', at('vision_wasm_internal.wasm')], ['CPU', at('vision_wasm_internal.wasm')]]) {
    try {
      marker = await HandLandmarker.createFromOptions(
        { wasmLoaderPath: at('vision_wasm_internal.js'), wasmBinaryPath },
        {
          baseOptions: { modelAssetBuffer: model.slice(), delegate },
          canvas: new OffscreenCanvas(1, 1),   // passed in, because the library only makes its own when it recognises Safari by name
          runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .5
        });
      URL.revokeObjectURL(blob);
      return delegate;
    } catch (e) { why = e; }
  }
  throw why;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.model) return postMessage({ ready: await start(data) });
    const hands = marker.detectForVideo(data.frame, data.t).landmarks;
    postMessage({ hands, t: data.t });
  } catch (e) {
    postMessage({ error: String(e?.message || e) });
  } finally {
    data.frame?.close();
  }
};
