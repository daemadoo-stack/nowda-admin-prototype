import dayjs from 'dayjs';
import { useAuthStore } from '../app/authStore';
import { getPerm } from '../app/permission';
import { useDb } from './db';
import { pkOf } from './tableMeta';
import type {
  NwdStatPartner,
  NwdStatProgram,
  NwdStatProgramPartner,
  NwdStatSetting,
  StatOwnerType,
  YMD,
  YN,
} from './types';

/**
 * 통계 기준 설정(STA-02) 저장·검증 함수 (기획서 6.22.3절, 7.2절 F-42~F-44·U-13·IR-20·IR-21, T42)
 * - NWD_STAT_PARTNER·NWD_STAT_PROGRAM·NWD_STAT_PROGRAM_PARTNER 행은 물리 삭제하지 않는다.
 * - 모든 변경은 statSetting 수정 권한을 재확인한 뒤 수행한다.
 */

const MENU_ID = 'statSetting';

export const STAT_OWNER_ORDER: readonly StatOwnerType[] = ['public', 'private', 'event'];

export const STAT_OWNER_LABELS: Record<StatOwnerType, string> = {
  public: '공영',
  private: '민영',
  event: '행사',
};

export const STAT_AMT_MIN = 0;
export const STAT_AMT_MAX = 10_000_000;
export const STEP2_COUNT_MIN = 1;
export const STEP2_COUNT_MAX = 100;
export const PROGRAM_NAME_MAX_LEN = 50;

export const PROGRAM_NAME_DUP_MSG = '같은 이름의 프로그램이 있습니다.';

const VALID_OWNER_SET = new Set<string>(STAT_OWNER_ORDER);

function hasUpdatePerm(): boolean {
  const actorId = useAuthStore.getState().session?.ADMIN_ID ?? null;
  return Boolean(actorId && getPerm(actorId, MENU_ID).update);
}

/** 쉼표 구분 스팟 분류 문자열을 코드 배열로 분해 */
export function parseSpotCategories(category: string | null | undefined): string[] {
  if (!category) return [];
  return category
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

/** 스팟 분류에 'etc'(기타)가 아닌 일반 분류가 하나라도 있는지 판별 */
export function hasNonEtcCategory(category: string | null | undefined): boolean {
  return parseSpotCategories(category).some((c) => c !== 'etc');
}

/** 운영 구분 표시명 (null이면 '미지정') */
export function statOwnerLabel(ownerType: StatOwnerType | null | undefined): string {
  if (!ownerType) return '미지정';
  return STAT_OWNER_LABELS[ownerType] ?? '미지정';
}

/** 단가(0~10,000,000 정수 또는 null) 유효성 확인 (IR-20) */
export function isValidStatAmount(v: number | null): boolean {
  if (v === null) return true;
  return (
    typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= STAT_AMT_MIN &&
    v <= STAT_AMT_MAX
  );
}

/** 2단계 누적 인증 횟수(1~100 정수) 유효성 확인 (IR-21) */
export function isValidStep2MinCount(v: number): boolean {
  return (
    typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= STEP2_COUNT_MIN &&
    v <= STEP2_COUNT_MAX
  );
}

/** YYYYMMDD 실제 달력 날짜 유효성 확인 (IR-20·IR-21) */
export function isValidYmdDate(ymd: string | null | undefined): ymd is YMD {
  if (!ymd || !/^\d{8}$/.test(ymd)) return false;
  const parsed = dayjs(ymd, 'YYYYMMDD');
  return parsed.isValid() && parsed.format('YYYYMMDD') === ymd;
}

export type ParsedIntInput =
  | { kind: 'empty' }
  | { kind: 'valid'; value: number }
  | { kind: 'invalid' };

/**
 * 쉼표를 허용하되 엄격한 정수만 파싱.
 * 소수·문자·불완전 입력은 invalid, 빈 문자열은 empty.
 */
export function parseCommaIntInput(raw: string): ParsedIntInput {
  const trimmed = raw.trim();
  if (trimmed === '') return { kind: 'empty' };
  const noComma = trimmed.replace(/,/g, '');
  if (!/^-?\d+$/.test(noComma)) return { kind: 'invalid' };
  const num = Number(noComma);
  if (!Number.isSafeInteger(num)) return { kind: 'invalid' };
  return { kind: 'valid', value: num };
}

/** '으로'/'로' 조사 결정 (받침 없음·ㄹ 받침은 '로', 그 외는 '으로') */
export function postpositionEuro(word: string): '으로' | '로' {
  const trimmed = word.trim();
  if (!trimmed) return '로';
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return '로';
  const jong = (code - 0xac00) % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}

// ───────── 탭 1: 제휴처 통계 속성 (NWD_STAT_PARTNER) ─────────

export type SaveStatPartnerInput = {
  partnerId: string;
  ownerType: StatOwnerType | null;
  benefitAmt: number | null;
  spendAmt: number | null;
  expectedAmt: number | null;
};

export type SaveStatPartnerResult =
  | { ok: true; row: NwdStatPartner; created: boolean }
  | { ok: false; reason: 'permission' | 'notfound' | 'invalid' };

/**
 * 제휴처 통계 속성 1건 저장 (STA-02-P01).
 * 행이 있으면 갱신, 없으면 새 행 생성(감사 컬럼 자동). 물리 삭제 없음.
 */
export function saveStatPartner(input: SaveStatPartnerInput): SaveStatPartnerResult {
  if (!hasUpdatePerm()) return { ok: false, reason: 'permission' };
  const db = useDb.getState();

  const partnerExists = db.tables.VJ_DGT_PARTNERS.some(
    (p) => p.PARTNERID === input.partnerId
  );
  if (!partnerExists) return { ok: false, reason: 'notfound' };

  if (input.ownerType !== null && !VALID_OWNER_SET.has(input.ownerType)) {
    return { ok: false, reason: 'invalid' };
  }
  if (
    !isValidStatAmount(input.benefitAmt) ||
    !isValidStatAmount(input.spendAmt) ||
    !isValidStatAmount(input.expectedAmt)
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const existing = db.tables.NWD_STAT_PARTNER.find(
    (r) => r.PARTNERID === input.partnerId
  );
  if (existing) {
    const updated = db.update('NWD_STAT_PARTNER', existing.PARTNERID, {
      OWNER_TYPE: input.ownerType,
      BENEFIT_AMT: input.benefitAmt,
      SPEND_AMT: input.spendAmt,
      EXPECTED_AMT: input.expectedAmt,
    });
    if (!updated) return { ok: false, reason: 'notfound' };
    return { ok: true, row: updated, created: false };
  }

  const inserted = db.insert('NWD_STAT_PARTNER', {
    PARTNERID: input.partnerId,
    OWNER_TYPE: input.ownerType,
    BENEFIT_AMT: input.benefitAmt,
    SPEND_AMT: input.spendAmt,
    EXPECTED_AMT: input.expectedAmt,
  });
  return { ok: true, row: inserted, created: true };
}

export type BulkOwnerResult =
  | { ok: true; count: number }
  | { ok: false; reason: 'permission' | 'invalid' | 'empty' };

/**
 * 선택한 제휴처들의 운영 구분 일괄 지정.
 * 행이 있으면 OWNER_TYPE만 갱신(단가 유지), 없으면 새 행 생성(단가 null).
 */
export function bulkUpdatePartnerOwnerType(
  partnerIds: readonly string[],
  ownerType: StatOwnerType | null
): BulkOwnerResult {
  if (!hasUpdatePerm()) return { ok: false, reason: 'permission' };
  if (ownerType !== null && !VALID_OWNER_SET.has(ownerType)) {
    return { ok: false, reason: 'invalid' };
  }

  const uniqueIds = Array.from(new Set(partnerIds));
  if (uniqueIds.length === 0) return { ok: false, reason: 'empty' };

  const db = useDb.getState();
  const validPartnerIds = new Set(db.tables.VJ_DGT_PARTNERS.map((p) => p.PARTNERID));
  const existingIds = new Set(db.tables.NWD_STAT_PARTNER.map((r) => r.PARTNERID));

  let count = 0;
  for (const partnerId of uniqueIds) {
    if (!validPartnerIds.has(partnerId)) continue;
    if (existingIds.has(partnerId)) {
      db.update('NWD_STAT_PARTNER', partnerId, { OWNER_TYPE: ownerType });
    } else {
      db.insert('NWD_STAT_PARTNER', {
        PARTNERID: partnerId,
        OWNER_TYPE: ownerType,
        BENEFIT_AMT: null,
        SPEND_AMT: null,
        EXPECTED_AMT: null,
      });
      existingIds.add(partnerId);
    }
    count += 1;
  }

  return { ok: true, count };
}

// ───────── 탭 2: 특화프로그램 (NWD_STAT_PROGRAM, NWD_STAT_PROGRAM_PARTNER) ─────────

export type ProgramParticipantInput = {
  partnerId: string;
  startDate: YMD | null;
};

export type SaveStatProgramInput = {
  /** null이면 신규 생성(SPG + 6자리), 값이 있으면 수정 */
  programId: string | null;
  programName: string;
  useYn: YN;
  participants: readonly ProgramParticipantInput[];
};

export type SaveStatProgramResult =
  | { ok: true; program: NwdStatProgram; created: boolean }
  | {
      ok: false;
      reason: 'permission' | 'notfound' | 'nameRequired' | 'nameTooLong' | 'nameDup' | 'invalidParticipant';
    };

/**
 * 특화프로그램과 참여업체 저장.
 * - 사용여부 y 프로그램끼리 PROGRAM_NAME 중복 불가(U-13).
 * - 참여업체 동기화:
 *   - 새 제휴처: insert(USEYN 'y')
 *   - 뺀 제휴처: update(USEYN 'n', 소프트 삭제)
 *   - 이전에 뺐던 제휴처를 다시 추가: 기존 행을 USEYN 'y' + 새 START_DATE로 갱신(되살리기)
 */
export function saveStatProgram(input: SaveStatProgramInput): SaveStatProgramResult {
  if (!hasUpdatePerm()) return { ok: false, reason: 'permission' };
  const db = useDb.getState();

  const trimmedName = input.programName.trim();
  if (!trimmedName) return { ok: false, reason: 'nameRequired' };
  if (trimmedName.length > PROGRAM_NAME_MAX_LEN) {
    return { ok: false, reason: 'nameTooLong' };
  }

  const isEdit = input.programId !== null;
  if (isEdit) {
    const exists = db.tables.NWD_STAT_PROGRAM.some(
      (p) => p.PROGRAM_ID === input.programId
    );
    if (!exists) return { ok: false, reason: 'notfound' };
  }

  // U-13: 사용여부 y 프로그램끼리 이름 중복 불가
  if (input.useYn === 'y') {
    const dup = db.tables.NWD_STAT_PROGRAM.some(
      (p) =>
        p.USEYN === 'y' &&
        p.PROGRAM_ID !== input.programId &&
        p.PROGRAM_NAME.trim() === trimmedName
    );
    if (dup) return { ok: false, reason: 'nameDup' };
  }

  // 참여업체 FK(F-44) 및 시작일 형식(IR-20) 검증 + 중복 partnerId 정리
  const partnerById = new Map(
    db.tables.VJ_DGT_PARTNERS.map((p) => [p.PARTNERID, p])
  );
  const dedupedParticipants = new Map<string, YMD | null>();
  for (const item of input.participants) {
    const partner = partnerById.get(item.partnerId);
    if (!partner) return { ok: false, reason: 'invalidParticipant' };
    if (item.startDate !== null && !isValidYmdDate(item.startDate)) {
      return { ok: false, reason: 'invalidParticipant' };
    }
    if (!dedupedParticipants.has(item.partnerId)) {
      dedupedParticipants.set(item.partnerId, item.startDate);
    }
  }

  let savedProgram: NwdStatProgram;
  let created = false;
  if (isEdit && input.programId) {
    const updated = db.update('NWD_STAT_PROGRAM', input.programId, {
      PROGRAM_NAME: trimmedName,
      USEYN: input.useYn,
    });
    if (!updated) return { ok: false, reason: 'notfound' };
    savedProgram = updated;
  } else {
    const newId = db.nextId('SPG', 6);
    savedProgram = db.insert('NWD_STAT_PROGRAM', {
      PROGRAM_ID: newId,
      PROGRAM_NAME: trimmedName,
      USEYN: input.useYn,
    });
    created = true;
  }

  // 참여 행 동기화 (추가 · 소프트 삭제 · 되살리기)
  const existingRows = useDb
    .getState()
    .tables.NWD_STAT_PROGRAM_PARTNER.filter(
      (row) => row.PROGRAM_ID === savedProgram.PROGRAM_ID
    );
  const existingByPartner = new Map<string, NwdStatProgramPartner>(
    existingRows.map((row) => [row.PARTNERID, row])
  );

  // 1) 기존 행 중 유지/되살리기 또는 소프트 삭제
  for (const row of existingRows) {
    if (dedupedParticipants.has(row.PARTNERID)) {
      const nextStartDate = dedupedParticipants.get(row.PARTNERID) ?? null;
      if (row.USEYN !== 'y' || row.START_DATE !== nextStartDate) {
        db.update('NWD_STAT_PROGRAM_PARTNER', pkOf('NWD_STAT_PROGRAM_PARTNER', row), {
          USEYN: 'y',
          START_DATE: nextStartDate,
        });
      }
    } else if (row.USEYN !== 'n') {
      db.update('NWD_STAT_PROGRAM_PARTNER', pkOf('NWD_STAT_PROGRAM_PARTNER', row), {
        USEYN: 'n',
      });
    }
  }

  // 2) 기존에 없던 제휴처는 새 행 추가
  for (const [partnerId, startDate] of dedupedParticipants) {
    if (!existingByPartner.has(partnerId)) {
      db.insert('NWD_STAT_PROGRAM_PARTNER', {
        PROGRAM_ID: savedProgram.PROGRAM_ID,
        PARTNERID: partnerId,
        START_DATE: startDate,
        USEYN: 'y',
      });
    }
  }

  return { ok: true, program: savedProgram, created };
}

export type DeleteStatProgramResult =
  | { ok: true; program: NwdStatProgram }
  | { ok: false; reason: 'permission' | 'notfound' };

/** 특화프로그램 소프트 삭제 (USEYN 'n'). 물리 삭제 없음. */
export function deleteStatProgram(programId: string): DeleteStatProgramResult {
  if (!hasUpdatePerm()) return { ok: false, reason: 'permission' };
  const db = useDb.getState();
  const existing = db.tables.NWD_STAT_PROGRAM.find(
    (p) => p.PROGRAM_ID === programId
  );
  if (!existing) return { ok: false, reason: 'notfound' };

  const updated = db.update('NWD_STAT_PROGRAM', programId, { USEYN: 'n' });
  if (!updated) return { ok: false, reason: 'notfound' };
  return { ok: true, program: updated };
}

// ───────── 탭 3: 2단계 기준 (NWD_STAT_SETTING, SETTING_ID 'STEP2') ─────────

export type SaveStatStep2Input = {
  minCount: number;
  startDate: YMD;
  ownerTypes: readonly StatOwnerType[];
  categories: readonly string[];
};

export type SaveStatStep2Result =
  | { ok: true; row: NwdStatSetting }
  | { ok: false; reason: 'permission' | 'invalid' };

/**
 * 2단계 기준 저장 (NWD_STAT_SETTING 'STEP2' 1행).
 * STEP2_OWNER_TYPES·STEP2_CATEGORIES는 쉼표 구분 문자열로 저장한다.
 */
export function saveStatStep2(input: SaveStatStep2Input): SaveStatStep2Result {
  if (!hasUpdatePerm()) return { ok: false, reason: 'permission' };
  if (!isValidStep2MinCount(input.minCount)) return { ok: false, reason: 'invalid' };
  if (!isValidYmdDate(input.startDate)) return { ok: false, reason: 'invalid' };

  const normalizedOwners = STAT_OWNER_ORDER.filter((o) =>
    input.ownerTypes.includes(o)
  );
  if (normalizedOwners.length === 0) return { ok: false, reason: 'invalid' };

  const db = useDb.getState();
  const validCatCodes = new Set(
    db.tables.NWD_CODE.filter(
      (c) => c.GROUP_ID === 'nowdaSpotCategory' && c.CODE !== 'etc'
    ).map((c) => c.CODE)
  );

  const normalizedCategories: string[] = [];
  for (const cat of input.categories) {
    const trimmed = cat.trim();
    if (!trimmed) continue;
    if (!validCatCodes.has(trimmed)) return { ok: false, reason: 'invalid' };
    if (!normalizedCategories.includes(trimmed)) {
      normalizedCategories.push(trimmed);
    }
  }

  const ownerTypesCsv = normalizedOwners.join(',');
  const categoriesCsv = normalizedCategories.join(',');

  const existing = db.tables.NWD_STAT_SETTING.find((r) => r.SETTING_ID === 'STEP2');
  if (existing) {
    const updated = db.update('NWD_STAT_SETTING', 'STEP2', {
      STEP2_MIN_COUNT: input.minCount,
      STEP2_START: input.startDate,
      STEP2_OWNER_TYPES: ownerTypesCsv,
      STEP2_CATEGORIES: categoriesCsv,
    });
    if (!updated) return { ok: false, reason: 'invalid' };
    return { ok: true, row: updated };
  }

  const inserted = db.insert('NWD_STAT_SETTING', {
    SETTING_ID: 'STEP2',
    STEP2_MIN_COUNT: input.minCount,
    STEP2_START: input.startDate,
    STEP2_OWNER_TYPES: ownerTypesCsv,
    STEP2_CATEGORIES: categoriesCsv,
  });
  return { ok: true, row: inserted };
}
