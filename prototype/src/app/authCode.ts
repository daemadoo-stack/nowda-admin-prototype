import dayjs from 'dayjs';
import { useDb } from '../data/db';
import type { LoginResult, NwdAdminAuthCode } from '../data/types';
import { nowStr } from '../lib/format';

// 0·o·1·l 제외 (기획서 4.1절 D-16)
const DIGITS = '23456789';
const LETTERS = 'abcdefghijkmnpqrstuvwxyz';
const ALPHABET = DIGITS + LETTERS;

export const AUTH_CODE_TTL_SECONDS = 5 * 60; // 5분
export const RESEND_COOLDOWN_SECONDS = 60; // 60초
export const MAX_AUTH_FAILURES = 5;
export const MAX_RESEND_COUNT = 5;

function randomIndex(max: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/** 숫자·영문 소문자가 섞인 6자리 인증번호 생성 (0·o·1·l 제외) */
export function generateAuthCode(excludeCode?: string): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const chars: string[] = [
      DIGITS[randomIndex(DIGITS.length)],
      LETTERS[randomIndex(LETTERS.length)],
    ];
    for (let i = 2; i < 6; i++) {
      chars.push(ALPHABET[randomIndex(ALPHABET.length)]);
    }
    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const candidate = chars.join('');
    if (!excludeCode || candidate !== excludeCode) {
      return candidate;
    }
  }
  return 'a7k3m9';
}

/** 로그인·2차 인증 이력 기록 (NWD_LOGIN_LOG) */
export function recordLoginLog(adminId: string, result: LoginResult): void {
  const db = useDb.getState();
  const LOG_ID = db.nextId('LGN', 8);
  db.insert('NWD_LOGIN_LOG', {
    LOG_ID,
    ADMIN_ID: adminId,
    LOGIN_AT: nowStr(),
    RESULT: result,
    IP: null,
  });
}

/** 새 2차 인증번호 발급 (이전 미사용 번호 무효화 + NWD_ADMIN_AUTH_CODE 추가) */
export function issueAuthCode(adminId: string, prevCode?: string): NwdAdminAuthCode {
  const db = useDb.getState();
  const prevRows = db.tables.NWD_ADMIN_AUTH_CODE.filter(
    (row) => row.ADMIN_ID === adminId && row.USED_YN === 'n'
  );
  for (const row of prevRows) {
    db.update('NWD_ADMIN_AUTH_CODE', row.AUTH_ID, { USED_YN: 'y' });
  }

  const code = generateAuthCode(prevCode);
  const sent = dayjs();
  const expire = sent.add(AUTH_CODE_TTL_SECONDS, 'second');
  const AUTH_ID = db.nextId('AUT', 8);

  return db.insert('NWD_ADMIN_AUTH_CODE', {
    AUTH_ID,
    ADMIN_ID: adminId,
    CODE_HASH: code,
    SENT_AT: sent.format('YYYY-MM-DD HH:mm:ss'),
    EXPIRE_AT: expire.format('YYYY-MM-DD HH:mm:ss'),
    FAIL_CNT: 0,
    USED_YN: 'n',
    CHANNEL: 'email',
  });
}

/** 현재 인증번호 무효화 ([처음으로] 등) */
export function invalidateAuthCode(authId: string): void {
  useDb.getState().update('NWD_ADMIN_AUTH_CODE', authId, { USED_YN: 'y' });
}

export type VerifyAuthCodeResult =
  | { ok: true }
  | { ok: false; reason: 'expired' }
  | { ok: false; reason: 'mismatch'; failCnt: number }
  | { ok: false; reason: 'max_fail'; failCnt: number };

/**
 * 입력한 인증번호 검증 (해당 관리자의 가장 최근 행만 대상)
 * - 앞뒤 공백 제거 + 소문자 변환 후 비교
 * - USED_YN 'n' · 지금 <= EXPIRE_AT · FAIL_CNT < 5일 때만 유효
 */
export function verifyAuthCode(adminId: string, rawInput: string): VerifyAuthCodeResult {
  const db = useDb.getState();
  const rows = db.tables.NWD_ADMIN_AUTH_CODE.filter((row) => row.ADMIN_ID === adminId);
  const latest = rows[rows.length - 1];

  if (!latest || latest.USED_YN !== 'n' || latest.FAIL_CNT >= MAX_AUTH_FAILURES) {
    return { ok: false, reason: 'expired' };
  }

  if (nowStr() > latest.EXPIRE_AT) {
    return { ok: false, reason: 'expired' };
  }

  const normalized = rawInput.trim().toLowerCase();
  if (normalized === latest.CODE_HASH.toLowerCase()) {
    db.update('NWD_ADMIN_AUTH_CODE', latest.AUTH_ID, { USED_YN: 'y' });
    recordLoginLog(adminId, 'success');
    return { ok: true };
  }

  const nextFail = latest.FAIL_CNT + 1;
  if (nextFail >= MAX_AUTH_FAILURES) {
    db.update('NWD_ADMIN_AUTH_CODE', latest.AUTH_ID, {
      FAIL_CNT: nextFail,
      USED_YN: 'y',
    });
    recordLoginLog(adminId, 'mfa_fail');
    return { ok: false, reason: 'max_fail', failCnt: nextFail };
  }

  db.update('NWD_ADMIN_AUTH_CODE', latest.AUTH_ID, { FAIL_CNT: nextFail });
  return { ok: false, reason: 'mismatch', failCnt: nextFail };
}
