import dayjs from 'dayjs';
import { OWNER_TYPE_LABELS } from '../../data/queries/statistics/metrics';
import type { NwdStatSetting, StatOwnerType } from '../../data/types';
import { exportXlsx } from '../../lib/excel';
import { ymdToDate } from '../../lib/format';

const STEP2_OWNER_ORDER: readonly StatOwnerType[] = ['public', 'private', 'event'];

/** 카드별 엑셀 내려받기 설정 */
export type StatCardExcel = {
  sheet: string;
  header: string[];
  rows: Array<Array<string | number | null>>;
};

/** 천 단위 쉼표 숫자 표시 */
export function fmtStatNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('ko-KR');
}

/** 금액 전체 숫자 표시 ('15,120,000원') */
export function fmtWon(value: number | null | undefined): string {
  return `${fmtStatNumber(value)}원`;
}

/**
 * 금액 짧은 표시 (기획서 6.22.2절):
 * - 1억 이상: '1.2억' (소수 1자리)
 * - 1만 이상: '3,450만' (만 단위 반올림, 천 단위 쉼표)
 * - 그 아래: 그대로 + '원' (예: '8,000원', '0원')
 */
export function fmtShortMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '0원';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs >= 100_000_000) {
    const eok = abs / 100_000_000;
    return `${sign}${eok.toLocaleString('ko-KR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}억`;
  }

  if (abs >= 10_000) {
    const man = Math.round(abs / 10_000);
    if (man >= 10_000) {
      return `${sign}1.0억`;
    }
    return `${sign}${man.toLocaleString('ko-KR')}만`;
  }

  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}원`;
}

/**
 * 비율 표시 (기획서 6.22.2절):
 * - 소수 1자리(또는 지정 자리) + '%'
 * - 분모가 0이면 '—'
 */
export function fmtRate(
  numerator: number,
  denominator: number,
  digits: number = 1
): string {
  if (
    denominator <= 0 ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator)
  ) {
    return '—';
  }
  return `${((numerator / denominator) * 100).toFixed(digits)}%`;
}

/**
 * 엑셀용 비율 숫자 (% 기호 없이 소수 digits자리 숫자, 분모 0이면 null)
 */
export function rateNumber(
  numerator: number,
  denominator: number,
  digits: number = 1
): number | null {
  if (
    denominator <= 0 ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator)
  ) {
    return null;
  }
  return Number(((numerator / denominator) * 100).toFixed(digits));
}

/**
 * 파일명용 카드 제목 정리: 공백·특수문자 제거 (기획서 6.22.2 '엑셀(카드마다)')
 */
export function sanitizeStatFileTitle(title: string): string {
  const cleaned = title.replace(/[^0-9a-zA-Z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  return cleaned || '통계';
}

/**
 * 카드별 엑셀 내려받기 (기획서 6.22.2 '엑셀(카드마다)', Q-STA-08):
 * - 시트 1개 (시트명 = 카드 제목, 31자에서 자름)
 * - 파일명: 나우다통계_{카드 제목 공백·특수문자 제거}_{YYYYMMDD_HHmmss}.xlsx
 * - 사유 입력 팝업 · 다운로드 이력 없음
 */
export async function downloadStatExcel(
  cardTitle: string,
  excel: StatCardExcel
): Promise<void> {
  const rawTitle = (excel.sheet || cardTitle).trim();
  const safeFilePart = sanitizeStatFileTitle(rawTitle);
  const timestamp = dayjs().format('YYYYMMDD_HHmmss');
  const fileName = `나우다통계_${safeFilePart}_${timestamp}.xlsx`;
  const sheetName = rawTitle.slice(0, 31) || '통계';

  await exportXlsx(fileName, sheetName, excel.header, excel.rows);
}

/** 2단계 기준 설정의 표시용 요약 문자열 생성 (①-7 · ⑤-5 공용) */
export type Step2DisplaySummary = {
  minCount: number;
  startDate: string;
  ownerText: string;
  catText: string;
  targetText: string;
};

export function formatStep2Summary(
  setting: NwdStatSetting,
  categoryNameMap: Map<string, string>,
  categoryOptions: ReadonlyArray<{ code: string; name: string }>
): Step2DisplaySummary {
  const startDate = ymdToDate(setting.STEP2_START);

  const ownerSet = new Set(
    setting.STEP2_OWNER_TYPES.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const ownerLabels = STEP2_OWNER_ORDER.filter((o) => ownerSet.has(o)).map(
    (o) => OWNER_TYPE_LABELS[o]
  );
  const ownerText = ownerLabels.length > 0 ? ownerLabels.join(', ') : '-';

  const rawCats = setting.STEP2_CATEGORIES.split(',')
    .map((s) => s.trim())
    .filter((c) => c && c !== 'etc');

  let catText = '모든 분류';
  if (rawCats.length > 0) {
    const remaining = new Set(rawCats);
    const ordered: string[] = [];
    for (const opt of categoryOptions) {
      if (remaining.has(opt.code)) {
        ordered.push(opt.name);
        remaining.delete(opt.code);
      }
    }
    for (const rest of remaining) {
      ordered.push(categoryNameMap.get(rest) ?? rest);
    }
    if (ordered.length > 0) {
      catText = ordered.join(', ');
    }
  }

  return {
    minCount: setting.STEP2_MIN_COUNT,
    startDate,
    ownerText,
    catText,
    targetText: `${ownerText}·${catText}`,
  };
}
