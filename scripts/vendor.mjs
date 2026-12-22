// 앱 안에 넣을 라이브러리를 src/vendor 로 모은다(전부 JS·WASM, 네이티브 바이너리 없음).
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), nm = p => path.join(root, 'node_modules', p), out = path.join(root, 'src/vendor');
const list = {
  'ort/ort.wasm.min.mjs': 'onnxruntime-web/dist/ort.wasm.min.mjs',
  'ort/ort-wasm-simd-threaded.mjs': 'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs',
  'ort/ort-wasm-simd-threaded.wasm': 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
  'tokenizers/tokenizers.min.mjs': '@huggingface/tokenizers/dist/tokenizers.min.mjs',
  'libheif/libheif-bundle.mjs': 'libheif-js/libheif-wasm/libheif-bundle.mjs',
  'libheif/LICENSE': 'libheif-js/libheif-wasm/LICENSE',
  'mediapipe/vision_bundle.mjs': '@mediapipe/tasks-vision/vision_bundle.mjs',
  'mediapipe/vision_wasm_module_internal.js': '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js',
  'mediapipe/vision_wasm_module_internal.wasm': '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm',
  'mediapipe/LICENSE': '@mediapipe/tasks-vision/LICENSE',
  'font/PretendardVariable.woff2': 'pretendard/dist/web/variable/woff2/PretendardVariable.woff2',
  'mediapipe/NOTICE': '@mediapipe/tasks-vision/NOTICE',
};
for (const [to, from] of Object.entries(list)) { const t = path.join(out, to); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(nm(from), t); }
console.log('vendor', Object.keys(list).length);
