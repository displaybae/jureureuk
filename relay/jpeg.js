// JPEG 머리말만 훑어 크기와 EXIF 유무를 본다. 그림을 풀지 않으므로 압축 폭탄에 안전하다.
export function jpegInfo(u) {
  if (u.length < 200 || u[0] !== 0xff || u[1] !== 0xd8 || u[2] !== 0xff) return null;
  let i = 2, r = null, exif = false;
  while (i + 9 < u.length) {
    if (u[i] !== 0xff) return null; const m = u[i + 1]; if (m === 0xff) { i++; continue; }
    if (m === 0xda) return r && { ...r, exif }; if (m === 0xd9 || m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) return null;
    const n = u.readUInt16BE(i + 2); if (n < 2) return null;
    if (m === 0xe1) exif = true;                                                    // EXIF·XMP(위치정보가 들어가는 자리)
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) r = { h: u.readUInt16BE(i + 5), w: u.readUInt16BE(i + 7) };
    i += 2 + n;
  }
  return null;
}
