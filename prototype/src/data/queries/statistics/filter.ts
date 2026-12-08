import { ymdToDate } from '../../../lib/format';
import type {
  NwdStatProgram,
  NwdStatProgramPartner,
  NwdStatSetting,
} from '../../types';
import { normalizePartnerQuery } from './prepare';
import type {
  ActiveStatProgram,
  FilteredStatResult,
  StatBase,
  StatFilter,
  UseRow,
} from './types';

function parseCsvSet(csv: string | null | undefined): Set<string> {
  if (!csv) return new Set();
  return new Set(
    csv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

/**
 * 사용여부 'y'인 특화프로그램 목록과 각 프로그램의 사용여부 'y' 참여 제휴처 시작일 맵을 만든다.
 * - PROGRAM_ID 오름차순 (6.22.2 섹션 ⑥ 기본 선택 규칙)
 */
export function buildActivePrograms(
  programs: readonly NwdStatProgram[],
  programPartners: readonly NwdStatProgramPartner[]
): ActiveStatProgram[] {
  const active = programs
    .filter((p) => p.USEYN === 'y')
    .slice()
    .sort((a, b) => a.PROGRAM_ID.localeCompare(b.PROGRAM_ID));

  const partnersByProg = new Map<string, Map<string, string | null>>();
  for (const pp of programPartners) {
    if (pp.USEYN !== 'y') continue;
    let map = partnersByProg.get(pp.PROGRAM_ID);
    if (!map) {
      map = new Map<string, string | null>();
      partnersByProg.set(pp.PROGRAM_ID, map);
    }
    const iso = pp.START_DATE ? ymdToDate(pp.START_DATE) : null;
    map.set(pp.PARTNERID, iso && iso !== '-' ? iso : null);
  }

  return active.map((p) => ({
    programId: p.PROGRAM_ID,
    programName: p.PROGRAM_NAME,
    partnerStartMap: partnersByProg.get(p.PROGRAM_ID) ?? new Map(),
  }));
}

/** S-17 특화프로그램 참여업체 실적 판별 */
export function isProgramUseRow(
  row: Pick<UseRow, 'partnerId' | 'date'>,
  program: ActiveStatProgram
): boolean {
  if (!program.partnerStartMap.has(row.partnerId)) return false;
  const startDate = program.partnerStartMap.get(row.partnerId);
  if (!startDate) return true;
  return row.date >= startDate;
}

type CompiledStep2Rule = {
  minCount: number;
  startDate: string;
  ownerTypes: Set<string>;
  categories: Set<string>;
};

function compileStep2Rule(
  setting: NwdStatSetting | null | undefined
): CompiledStep2Rule | null {
  if (!setting) return null;
  const startDate = ymdToDate(setting.STEP2_START);
  if (!startDate || startDate === '-') return null;
  const ownerTypes = parseCsvSet(setting.STEP2_OWNER_TYPES);
  const categories = parseCsvSet(setting.STEP2_CATEGORIES);
  categories.delete('etc');
  return {
    minCount: setting.STEP2_MIN_COUNT,
    startDate,
    ownerTypes,
    categories,
  };
}

/** S-16 2단계 기준에 의해 제외되는 인증인지 판별 */
function isExcludedByStep2(row: UseRow, rule: CompiledStep2Rule): boolean {
  if (row.date < rule.startDate) return false;
  if (!rule.ownerTypes.has(row.ownerType)) return false;
  if (rule.categories.size > 0) {
    const matchesCategory = row.categories.some((c) => rule.categories.has(c));
    if (!matchesCategory) return false;
  }
  return row.cumCountAtUse < rule.minCount;
}

/** 기간(from/to)·연도·연월 조건 모두 만족 여부 (AND) */
export function matchesDateConditions(
  row: { date: string; year: string; month: string },
  filter: Pick<StatFilter, 'from' | 'to' | 'years' | 'months'>,
  yearSet: Set<string>,
  monthSet: Set<string>
): boolean {
  if (filter.from && row.date < filter.from) return false;
  if (filter.to && row.date > filter.to) return false;
  if (yearSet.size > 0 && !yearSet.has(row.year)) return false;
  if (monthSet.size > 0 && !monthSet.has(row.month)) return false;
  return true;
}

/**
 * StatBase에 필터를 적용해 사용 행 · 직전 사용일용 행(S-06) · 가입 행(S-07)을 계산한다.
 * - 직전 사용일용 행(lookbackRows): 기간·연도·연월 조건만 빼고 나머지 필터는 동일 적용
 * - 가입 행(joinRows): 기간·연도·연월·내/외국인만 적용
 */
export function applyStatFilter(
  base: StatBase,
  filter: StatFilter,
  setting: NwdStatSetting | null | undefined,
  programs: readonly ActiveStatProgram[]
): FilteredStatResult {
  const yearSet = new Set(filter.years);
  const monthSet = new Set(filter.months);
  const ownerSet = new Set(filter.ownerTypes);
  const categorySet = new Set(filter.categories);
  const fgSet = new Set(filter.fgs);
  const excludeSet = new Set(filter.excludes);

  const trimmedQ = filter.q.trim();
  const normQ = trimmedQ ? normalizePartnerQuery(trimmedQ) : '';

  const matchedPartnerCount = normQ
    ? base.partners.filter((p) => p.normalizedName.includes(normQ)).length
    : null;

  const activeProgram = filter.program
    ? programs.find((p) => p.programId === filter.program!.programId) ?? null
    : null;
  const programMode = activeProgram && filter.program ? filter.program.mode : null;

  const step2Rule = filter.step2 ? compileStep2Rule(setting) : null;

  const useRows: UseRow[] = [];
  const lookbackRows: UseRow[] = [];
  let step2ExcludedCount = 0;

  for (const row of base.useRows) {
    if (fgSet.size > 0 && !fgSet.has(row.frgnYn)) continue;
    if (ownerSet.size > 0 && !ownerSet.has(row.ownerType)) continue;
    if (categorySet.size > 0 && !row.categories.some((c) => categorySet.has(c))) {
      continue;
    }
    if (normQ && !row.normalizedPartnerName.includes(normQ)) continue;
    if (excludeSet.size > 0 && excludeSet.has(row.partnerId)) continue;

    if (activeProgram && programMode) {
      const inProg = isProgramUseRow(row, activeProgram);
      if (programMode === 'in' && !inProg) continue;
      if (programMode === 'out' && inProg) continue;
    }

    const inDate = matchesDateConditions(row, filter, yearSet, monthSet);

    if (step2Rule && isExcludedByStep2(row, step2Rule)) {
      if (inDate) step2ExcludedCount += 1;
      continue;
    }

    lookbackRows.push(row);
    if (inDate) {
      useRows.push(row);
    }
  }

  // S-07 가입 집계: 기간·연도·연월·내/외국인만 적용
  const joinRows = base.joinRows.filter((row) => {
    if (fgSet.size > 0 && !fgSet.has(row.frgnYn)) return false;
    return matchesDateConditions(row, filter, yearSet, monthSet);
  });

  return {
    useRows,
    lookbackRows,
    joinRows,
    step2ExcludedCount,
    matchedPartnerCount,
  };
}
