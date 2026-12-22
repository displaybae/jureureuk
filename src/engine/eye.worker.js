// 사진 한 장 읽기: 디코딩 → 작은 그림 → 선명도·노출 → 얼굴 찾기·특징·눈 → 검색 모델에 넣을 256칸 그림.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import { measure, exposure, dhash, exifDate, decodeYuNet, alignMatrix, pack, norm, clamp } from '../shared/analyze.js';

ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
const model = async n => ort.InferenceSession.create(new Uint8Array(await (await fetch('/models/' + n)).arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
let yunet, sface, lids, heif;
const up = (async () => {
  [yunet, sface] = await Promise.all([model('yunet.onnx'), model('sface.onnx')]);
  try {
    const { FilesetResolver, FaceLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
    const fs = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe', import.meta.url).href, true);
    lids = await FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'CPU' }, outputFaceBlendshapes: true, runningMode: 'IMAGE', numFaces: 1 });
  } catch (e) { console.warn('눈 확인 모델을 못 켬', e); }
})();

const cv = (w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };
const fit = (w, h, m) => { const s = Math.min(1, m / Math.max(w, h)); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; };

async function decode(u8, type) {
  const sig = String.fromCharCode(...u8.subarray(4, 12));
  if (/^ftyp(heic|heix|heif|heim|heis|hevc|hevx|mif1|msf1)/.test(sig)) {
    heif ||= (await import('../vendor/libheif/libheif-bundle.mjs')).default();
    const lib = await heif, im = new lib.HeifDecoder().decode(u8)[0]; if (!im) throw new Error('HEIC');
    const w = im.get_width(), h = im.get_height(), d = new ImageData(w, h);
    await new Promise((ok, no) => im.display(d, r => (r ? ok() : no(new Error('HEIC'))))); im.free?.();
    return createImageBitmap(d);
  }
  return createImageBitmap(new Blob([u8], { type }), { imageOrientation: 'from-image' });
}
async function load(id) { const r = await fetch('/photo/' + id); if (!r.ok) throw new Error('READ'); return [new Uint8Array(await r.arrayBuffer()), r.headers.get('content-type')]; }

async function faces(bmp, W, H) {
  const S = 640, k = S / Math.max(W, H), [, g] = cv(S, S); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.drawImage(bmp, 0, 0, W * k, H * k);
  const d = g.getImageData(0, 0, S, S).data, N = S * S, x = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) { x[i] = d[i * 4 + 2]; x[i + N] = d[i * 4 + 1]; x[i + 2 * N] = d[i * 4]; }
  const out = await yunet.run({ [yunet.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, S, S]) });
  const list = decodeYuNet(out, S, .72).filter(f => f.w > 11).slice(0, 24), res = [];
  for (const f of list) {
    const b = [f.x / k, f.y / k, f.w / k, f.h / k], kp = f.k.map(v => v / k);
    const [, a] = cv(112, 112); a.setTransform(...alignMatrix(kp)); a.drawImage(bmp, 0, 0); a.resetTransform();
    const p = a.getImageData(0, 0, 112, 112).data, M = 112 * 112, t = new Float32Array(3 * M), gray = new Uint8ClampedArray(M);
    for (let i = 0; i < M; i++) { t[i] = p[i * 4]; t[i + M] = p[i * 4 + 1]; t[i + 2 * M] = p[i * 4 + 2]; gray[i] = p[i * 4] * .299 + p[i * 4 + 1] * .587 + p[i * 4 + 2] * .114; }
    const e = (await sface.run({ [sface.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, 112, 112]) }))[sface.outputNames[0]].data;
    const o = { b: [b[0] / W, b[1] / H, b[2] / W, b[3] / H].map(v => +v.toFixed(4)), s: +f.s.toFixed(3), px: Math.round(b[2]), q: +measure(gray, 112, 112, 2).s.toFixed(3), e: pack(norm(e)) };
    // 고개를 많이 돌린 얼굴은 눈·코 간격으로 알아본다(묶을 때 덜 믿는다)
    const ex = Math.hypot(kp[2] - kp[0], kp[3] - kp[1]), nx = Math.abs(kp[4] - (kp[0] + kp[2]) / 2); o.yaw = +clamp(nx / (ex || 1), 0, 2).toFixed(2);
    if (lids && res.length < 6 && b[2] >= 44 && o.yaw < .45) {
      const m = Math.max(b[2], b[3]) * 1.9, [c2, g2] = cv(256, 256); g2.drawImage(bmp, b[0] + b[2] / 2 - m / 2, b[1] + b[3] / 2 - m / 2, m, m, 0, 0, 256, 256);
      const s = lids.detect(c2).faceBlendshapes?.[0]?.categories; if (s) { const v = n => +(s.find(q => q.categoryName === n)?.score || 0).toFixed(2); o.blink = [v('eyeBlinkLeft'), v('eyeBlinkRight')]; }
    }
    res.push(o);
  }
  return res;
}

async function look(id, name) {
  const [u8, type] = await load(id), date = exifDate(u8), png = /png/.test(type), bmp = await decode(u8, type), W = bmp.width, H = bmp.height;
  const [w, h] = fit(W, H, 1024), [, g] = cv(w, h); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, gray = new Uint8ClampedArray(w * h); for (let i = 0; i < gray.length; i++) gray[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
  const q = measure(gray, w, h), x = exposure(gray), r3 = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(3)]));
  const f = await faces(bmp, W, H);
  const [tw, th] = fit(W, H, 380), [tc, tg] = cv(tw, th); tg.fillStyle = '#fff'; tg.fillRect(0, 0, tw, th); tg.drawImage(bmp, 0, 0, tw, th);
  const thumb = await (await tc.convertToBlob({ type: 'image/webp', quality: .8 })).arrayBuffer();
  const [, s] = cv(256, 256); s.fillStyle = '#fff'; s.fillRect(0, 0, 256, 256); s.drawImage(bmp, 0, 0, 256, 256); const sd = s.getImageData(0, 0, 256, 256).data, px = new Float32Array(3 * 65536);
  for (let i = 0; i < 65536; i++) { px[i] = sd[i * 4] / 127.5 - 1; px[i + 65536] = sd[i * 4 + 1] / 127.5 - 1; px[i + 131072] = sd[i * 4 + 2] / 127.5 - 1; }
  bmp.close();
  const screen = /screenshot|screen shot|스크린샷|화면 ?캡처|캡처|capture/i.test(name) || undefined;
  return [{ rec: { w: W, h: H, date, png, screen, q: r3(q), x: r3(x), hash: dhash(gray, w, h), faces: f }, thumb, px }, [thumb, px.buffer]];
}
/** 보내거나 보여 주기 위한 축소본. 화소만 새로 그리므로 위치정보 등 사진 정보(EXIF)는 남지 않는다. */
async function small(id, max, min = 0, quality = .86) {
  const [u8, type] = await load(id), bmp = await decode(u8, type); let [w, h] = fit(bmp.width, bmp.height, max);
  const k = min ? Math.max(1, min / Math.min(w, h)) : 1; w = Math.min(1568, Math.round(w * k)); h = Math.min(1568, Math.round(h * k));
  const [c, g] = cv(Math.max(w, min), Math.max(h, min)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, (c.width - w) / 2, (c.height - h) / 2, w, h); bmp.close();
  const b = await (await c.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer(); return [b, [b]];
}
const jobs = { look, small, ready: async () => [!!lids, []] };
onmessage = async ({ data: { n, job, a } }) => { try { await up; const [r, t] = await jobs[job](...a); postMessage({ n, r }, t); } catch (e) { postMessage({ n, e: String(e?.message || e) }); } };
