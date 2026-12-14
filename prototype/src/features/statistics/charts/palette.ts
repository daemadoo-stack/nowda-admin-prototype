import type {
  StatGender,
  StatOwnerFilterValue,
} from '../../../data/queries/statistics/types';

/**
 * STA-01 통계 차트 공용 색상 팔레트 (기획서 6.22.2절, T44·T45)
 * - 모든 차트 색상은 이 파일 한 곳에서 관리한다.
 */

/** 기본 파란색 (현행 CMS 파란색) */
export const STAT_PRIMARY = '#2d8fd5';

/** 가입 섹션용 초록 계열 (사용 섹션 파란색과 구분) */
export const STAT_JOIN_PRIMARY = '#1f9d6a';
export const STAT_JOIN_SECONDARY = '#52c494';

/** 내국인 · 외국인 구분 색 (RatioBars · C22 등 공용) */
export const STAT_DOMESTIC_COLOR = '#2d8fd5';
export const STAT_FOREIGN_COLOR = '#f59e0b';

/** 회색 계열 (탈퇴회원 · 미상 · 미지정 · 해외 등) */
export const STAT_MUTED = '#9ca3af';
export const STAT_MUTED_LIGHT = '#e5e7eb';

/** 축 · 격자선 · 트랙 색 */
export const STAT_GRID_COLOR = '#e5e7eb';
export const STAT_AXIS_COLOR = '#6b7280';
export const STAT_BAR_TRACK = '#eef2f6';

/** 다항목 시리즈 색 (기본 #2d8fd5 포함 8색) */
export const STAT_SERIES = [
  '#2d8fd5', // 기본 파랑
  '#10b981', // 에메랄드
  '#f59e0b', // 앰버
  '#8b5cf6', // 바이올렛
  '#ef4444', // 코랄
  '#06b6d4', // 시안
  '#ec4899', // 핑크
  '#6366f1', // 인디고
] as const;

/** 공영/민영 운영 구분 고정 색 (S-14: 미지정은 회색) */
export const OWNER_TYPE_COLORS: Record<StatOwnerFilterValue, string> = {
  public: STAT_SERIES[0],
  private: STAT_SERIES[1],
  event: STAT_SERIES[2],
  none: STAT_MUTED,
};

/** 성별 고정 색 (S-09: 탈퇴회원·미상은 회색) */
export const GENDER_COLORS: Record<StatGender, string> = {
  여성: STAT_SERIES[6],
  남성: STAT_SERIES[0],
  탈퇴회원: STAT_MUTED,
  미상: STAT_MUTED,
};

/** 인덱스 기반 시리즈 색 선택 (muted이면 회색 반환) */
export function getSeriesColor(index: number, muted?: boolean): string {
  if (muted) return STAT_MUTED;
  return STAT_SERIES[((index % STAT_SERIES.length) + STAT_SERIES.length) % STAT_SERIES.length];
}
