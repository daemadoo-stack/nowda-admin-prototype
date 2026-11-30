import dayjs from 'dayjs';

/** mulberry32 시드 고정 난수 생성기 (기본 시드: 20261130) */
export function mulberry32(seed = 20261130): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 배열에서 무작위 요소 하나 선택 */
export function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

/** [min, max] 범위의 정수 반환 (양끝 포함) */
export function int(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

/** [min, max] 범위의 실수 반환 (소수점 자릿수 반올림) */
export function float(rng: () => number, min: number, max: number, decimals = 6): number {
  const val = min + rng() * (max - min);
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/** 주어진 확률(0~1)로 true 반환 */
export function chance(rng: () => number, probability: number): boolean {
  return rng() < probability;
}

/** Fisher-Yates 결정적 셔플 (원본 배열을 바꾸지 않음) */
export function shuffle<T>(rng: () => number, list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** 배열에서 중복 없이 count개 선택 */
export function sampleN<T>(rng: () => number, list: readonly T[], count: number): T[] {
  return shuffle(rng, list).slice(0, Math.min(count, list.length));
}

const HEX_LOWER = '0123456789abcdef';
const HEX_UPPER = '0123456789ABCDEF';

/** 지정 길이의 16진수 문자열 생성 */
export function hexStr(rng: () => number, length: number, upper = false): string {
  const alphabet = upper ? HEX_UPPER : HEX_LOWER;
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(rng() * 16)];
  }
  return out;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 기준일(d0)에서 offsetDays만큼 이동한 YYYYMMDD 문자열 */
export function ymdOffset(d0: dayjs.Dayjs, offsetDays: number): string {
  return d0.startOf('day').add(offsetDays, 'day').format('YYYYMMDD');
}

/** 기준일(d0)에서 offsetDays만큼 이동한 날의 시작 시각('YYYY-MM-DD 00:00:00') */
export function dayStartOffset(d0: dayjs.Dayjs, offsetDays: number): string {
  return `${d0.startOf('day').add(offsetDays, 'day').format('YYYY-MM-DD')} 00:00:00`;
}

/** 기준일(d0)에서 offsetDays만큼 이동한 날의 끝 시각('YYYY-MM-DD 23:59:59') */
export function dayEndOffset(d0: dayjs.Dayjs, offsetDays: number): string {
  return `${d0.startOf('day').add(offsetDays, 'day').format('YYYY-MM-DD')} 23:59:59`;
}

/** YYYYMMDD 문자열의 시작 시각('YYYY-MM-DD 00:00:00') */
export function ymdToDtStart(ymd: string): string {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)} 00:00:00`;
}

/** YYYYMMDD 문자열의 끝 시각('YYYY-MM-DD 23:59:59') */
export function ymdToDtEnd(ymd: string): string {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)} 23:59:59`;
}

/**
 * 기준일(d0) 기준 [minOffsetDays, maxOffsetDays] 범위의 결정적 일시('YYYY-MM-DD HH:mm:ss')
 * (초기화 시 같은 날짜 D0이면 시드 결과가 완전히 동일하도록 시·분·초도 rng로 생성)
 */
export function dtAtOffset(
  rng: () => number,
  d0: dayjs.Dayjs,
  minOffsetDays: number,
  maxOffsetDays: number
): string {
  const dayOff = int(rng, minOffsetDays, maxOffsetDays);
  const datePart = d0.startOf('day').add(dayOff, 'day').format('YYYY-MM-DD');
  const hh = pad2(int(rng, 8, 21));
  const mm = pad2(int(rng, 0, 59));
  const ss = pad2(int(rng, 0, 59));
  return `${datePart} ${hh}:${mm}:${ss}`;
}

/** 두 시점 사이의 결정적 일시('YYYY-MM-DD HH:mm:ss') */
export function dtBetween(
  rng: () => number,
  start: string | dayjs.Dayjs,
  end: string | dayjs.Dayjs
): string {
  const sMs = dayjs(start).valueOf();
  const eMs = dayjs(end).valueOf();
  if (eMs <= sMs) {
    return dayjs(sMs).format('YYYY-MM-DD HH:mm:ss');
  }
  const pickedMs = sMs + Math.floor(rng() * (eMs - sMs + 1));
  return dayjs(pickedMs).format('YYYY-MM-DD HH:mm:ss');
}

/** 지정 일시에 분을 더한 일시(maxDt가 있으면 상한 적용) */
export function addMinutes(dt: string, minutes: number, maxDt?: string): string {
  let target = dayjs(dt).add(minutes, 'minute');
  if (maxDt) {
    const cap = dayjs(maxDt);
    if (target.isAfter(cap)) target = cap;
  }
  return target.format('YYYY-MM-DD HH:mm:ss');
}

/** 시드 ID 일련번호 발급기 (발급한 마지막 번호를 meta.seq에 기록) */
export type SeedSeq = {
  next: (prefix: string, width: number) => string;
  snapshot: () => Record<string, number>;
};

export function createSeq(): SeedSeq {
  const map: Record<string, number> = {};
  return {
    next(prefix: string, width: number): string {
      const n = (map[prefix] ?? 0) + 1;
      map[prefix] = n;
      return `${prefix}${String(n).padStart(width, '0')}`;
    },
    snapshot(): Record<string, number> {
      return { ...map };
    },
  };
}
