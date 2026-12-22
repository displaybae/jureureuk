// 검색 모델(SigLIP 2). 사진 쪽과 글 쪽을 각각 다른 작업자에서 돌린다.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import { norm, pack } from '../shared/analyze.js';
const role = new URL(self.location).searchParams;
ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href; ort.env.wasm.numThreads = +role.get('t') || 1; ort.env.logLevel = 'error';
const text = role.get('r') === 'text';
let ses, tok;
const up = (async () => {
  const buf = new Uint8Array(await (await fetch(text ? '/models/text.onnx' : '/models/' + (/^[a-z0-9_]+$/.exec(role.get('m') || '')?.[0] || 'vision') + '.onnx')).arrayBuffer());
  ses = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3, enableCpuMemArena: !text });
  if (text) { const { Tokenizer } = await import('../vendor/tokenizers/tokenizers.min.mjs'); tok = new Tokenizer(await (await fetch('/models/tokenizer.json')).json(), {}); }
})();
const pick = o => o.pooler_output || o.image_embeds || o.text_embeds;
onmessage = async ({ data: { n, a } }) => {
  try {
    await up; let r;
    if (text) {                                              // 이 모델은 소문자·64칸 고정으로 배웠다
      let ids = tok.encode(a.normalize('NFC').toLowerCase().trim()).ids.filter(i => i !== 0); if (ids.at(-1) !== 1) ids.push(1); if (ids.length > 64) ids = [...ids.slice(0, 63), 1];
      const x = new BigInt64Array(64); ids.forEach((v, i) => { x[i] = BigInt(v); });
      r = pack(norm(pick(await ses.run({ input_ids: new ort.Tensor('int64', x, [1, 64]) })).data));
    } else r = pack(norm(pick(await ses.run({ pixel_values: new ort.Tensor('float32', a, [1, 3, Math.sqrt(a.length / 3), Math.sqrt(a.length / 3)]) })).data));
    postMessage({ n, r });
  } catch (e) { postMessage({ n, e: String(e?.message || e) }); }
};
