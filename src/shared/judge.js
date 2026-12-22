// 판단 기준: 어떤 목적인지, 지울 후보인지, 무엇이 제일 잘 나왔는지. 애매하면 남긴다.
import { clamp } from './analyze.js';

export const CATS = [
  { id: 'food', name: '음식', p: ['a photo of food', 'a plate of food on a table', 'a drink or coffee', '음식 사진', '케이크와 디저트'] },
  { id: 'people', name: '사람', p: ['a portrait of a person', 'a selfie', 'a group photo of people posing', 'a person working', '사람 얼굴 사진', '친구들과 찍은 사진', '사람들이 있는 사진'] },
  { id: 'pet', name: '반려동물', p: ['a photo of a dog', 'a photo of a cat', 'a pet animal', '강아지 사진', '고양이 사진', '반려동물 사진'] },
  { id: 'travel', name: '여행', p: ['a famous landmark', 'a tourist attraction', 'an old temple or palace', 'a city street in a foreign city', 'a city skyline at night', 'a building', '여행지 건물 사진', '여행 사진'] },
  { id: 'scenery', name: '풍경', p: ['a landscape photo of nature', 'the sea and a beach', 'mountains and a lake', 'a sunset sky', 'a foggy forest', 'a snowy winter landscape', 'a starry night sky', '자연 풍경 사진', '풍경 사진'] },
  { id: 'event', name: '행사', p: ['a wedding ceremony', 'a concert on a stage', 'a graduation ceremony', 'a birthday party with people', 'a crowd at an event', '행사 사진', '공연 사진'] },
  { id: 'doc', name: '문서·영수증', p: ['a scanned document', 'a receipt', 'a page of printed text', 'a handwritten letter', '영수증 사진', '문서 사진', '글자가 적힌 종이'] },
  { id: 'screen', name: '스크린샷', p: ['a screenshot of a computer desktop', 'a screenshot of a mobile app', 'a user interface window of a program', '화면 캡처', '스마트폰 화면 캡처'] },
];
export const OTHER = { id: 'etc', name: '기타' };
export const TEMP = 110;                                     // 닮음 차이를 확률로 바꾸는 세기(모델이 배운 값과 같은 수준)

/** 목적 확률. sims: 목적마다 문장별 닮음 배열 */
export function purpose(rec, sims, cats) {
  const sc = sims.map(a => { const s = a.slice().sort((x, y) => y - x); return s.length > 1 ? s[0] * .7 + s[1] * .3 : s[0]; });
  const big = rec.faces.reduce((a, f) => Math.max(a, f.b[2] * f.b[3]), 0);
  const b = sc.map((s, i) => {
    const id = cats[i].id;
    if (id === 'people') return s + (big > .012 ? .015 : big > .004 ? .0075 : rec.faces.length ? 0 : -.015);
    if (id === 'screen' && rec.screen) return s + .03;
    return s;
  });
  const m = Math.max(...b), e = b.map(s => Math.exp((s - m) * TEMP)), z = e.reduce((a, x) => a + x, 0), p = e.map(x => x / z);
  const i = b.indexOf(m), raw = m;
  return { i: raw < .025 ? -1 : i, p: p[i], all: p, raw };
}

/** 지울 후보 이유. 좋은 사진을 잘못 올리는 쪽이 더 나쁘므로 확실할 때만 올린다. */
export function flaws(r) {
  const out = [], q = r.q, x = r.x; if (r.screen || r.docLike) return out;
  if (x.p95 < 42 && x.p99 < 80) out.push({ t: 'dark', w: 1 }); else if (x.hi > .5 && x.p50 > 246 && x.p5 > 110) out.push({ t: 'bright', w: 1 });
  const jb = r.jev?.blur, sem = r.blurSem || 0, kind = q.hi - q.s > .5 ? 'shake' : 'blur';
  if (jb != null) { if (jb >= .8 || jb >= .6 && q.s > 0 && q.s < 1.7) out.push({ t: kind, w: jb }); }
  else if (q.s > 0 && q.tiles >= .1) {
    // 개발용 사진에서 또렷한 사진의 최저값이 1.73 이었다. 1.45 아래면 재는 값만으로 확실하고, 그 사이는 뜻으로도 흐려 보여야 올린다
    const sure = q.s < 1.45 || q.s < 1.6 && q.med < 1.27, likely = q.s < 1.68 || q.s < 1.8 && q.med < 1.36;
    if (sure || likely && sem > .2) out.push({ t: kind, w: sure ? .9 : .7 });
  }
  return out;
}
/** 눈 감은 얼굴 수. 틀릴 때가 있어 지울 이유로는 쓰지 않고, 비슷한 사진끼리 고를 때만 쓴다. */
export const eyesClosed = r => Math.max(r.faces.filter(f => f.blink && f.b[2] * f.b[3] > .004 && Math.min(...f.blink) > .5).length, r.jev?.eyes > .65 ? 1 : 0);

/** 한 장의 잘 나온 정도(묶음 안에서만 비교) */
export function shotScore(r, sharpMax) {
  const f = r.faces.filter(f => f.b[2] * f.b[3] > .003), x = r.x;
  const nz = v => clamp((v < 0 ? 1.4 : v) - 1, 0, 1.6), fs = f.length ? f.reduce((a, g) => a + nz(g.q), 0) / f.length : 0;
  return nz(r.q.s) * 1.3 + nz(r.q.med) * 1.3 + fs * .8 - eyesClosed(r) * .45 + Math.min(f.length, 6) * .02
    - Math.abs(Math.log2(clamp(x.mean, 4, 250) / 118)) * .35 - x.hi * .25 - x.lo * .15 + Math.log2(Math.max(1, r.w * r.h)) * .01;
}
export const REASON = { shake: '흔들림', blur: '초점 나감', dark: '너무 어두움', bright: '너무 밝음', eyes: '눈 감음', dup: '비슷한 사진' };
/** 흐림을 뜻으로도 한 번 더 본다: [흐린 쪽 문장, 또렷한 쪽 문장] */
export const BLUR_TEXT = [['a blurry out of focus photo', 'a photo ruined by camera shake and motion blur', '흔들려서 흐릿한 사진'], ['a sharp clear photo', 'a crisp detailed photograph', '선명한 사진']];

/** 보통 사진 묶음의 평균 벡터. 문장마다 타고난 쏠림(어떤 사진에도 점수가 높은 말)을 빼는 데 쓴다. */
export const MEAN = 'AP3//wb/AAEAAAAB/gIA/gIAAgAA//8AAAIAAP0AAAIE/wACAAEA/wH7AwAAAwH/+AL/AP/7Av3//wEBBAH9/wD6/wIAAQMEAAAB/wAA/gADAP0CAP39//8A/v7+AgD+/gL+Avn/CwH9/wD+AAEBAAAAAP/+Avz/Af3zAv0AAv//AP/+AgEA/gD//v8MAQH/AgD4AQACAP7+/f8BAP3/AQH+AQAD/gECAAD/AAIBAQL/AP4C//4AAQf//f0BAP///AQAAQAAAP39AQP+/AD/9wABAP7/A/9j/wD//gAB/v//AgEBAfv9AQD/AP8A//8EAwF//v//AP4AAf//AwEC/wH/Av8AAf7//wIBAQT//QIBAwH/AvwC/gQB/v4B/wIC/wT9AQECAQD/AgEBAQEC/gD/AQL5AP8B/QH/AAD/AgMBDwH//wX/AQIAAgAAAgACAAD/AP///wEA+wEA//8AAP8AAP8C/gAAAQDxAAH/AAL//wIABP3//voAAv8DAgEAAQICAQABAQH+B/wCAf8A/v4PAAIAAAEBCf8E//8B/wAAAP3+B/4DAQACAQIBAf/+AwEJAf8AAAD9/wAC/f8C/wEAAgH+/wIA/v4D/v//DQAA/wEBAf4BAQQB//7/AAL+/v8CAPr/AgD/+AAAAgEBAP8EA/0BAAMACv4AAgIDAAH+/v4CAgAB/wH/A/4A/f8AAQADAAUA//4B/wL/AQABAQABAgD/BwAB/AQC/yAC/wAAAAYBAAL+/wABAgH+//z8//0CAv7+/v4AAQICAgD8//8BAQL///////4AAP7/Af4B/wMB+gT9Af4AA/8A+QAAAADy//0DC/0BAAP//v8C/wD+Af4CAgIAAf7+AP31///+AQMAAQH7Af8AAAMG/gL9///+AAIA/f4B/wECAgD/AP4BFP0AAfsDAAABAP/+Av37/v7/AwD/Av/+AAADAQEBAP3//wACAAIAAgMA//4B/wL8AP3+AAD9AQAAAv7+AAH+AwD/AgABAgAAAQAB/gEH';
export const MEAN_SIZE = 0.71205, LEAN = .5;
/** 뜻이 거의 없는 한국어 낱말들. 한국어로 찾을 때 「한국어다움」에 끌려 한국 사진이 먼저 나오는 것을 빼는 데 쓴다. */
export const PLAIN = ['사진', '한국', '것', '오늘', '사람', '물건', '장소', '이름', '생각', '시간', '한국 사진', '어떤 사진', '그 사진'];
