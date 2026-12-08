import type { DbTables, YMD, YN } from '../../types';

/** 공영/민영 필터·집계 구분 값 (S-14: 행이 없거나 null이면 'none' = 미지정) */
export type StatOwnerFilterValue = 'public' | 'private' | 'event' | 'none';

/** 특화프로그램 필터 값 (①-8) */
export type StatProgramFilter = {
  programId: string;
  mode: 'in' | 'out';
};

/** STA-01 필터 상태 타입 (기획서 6.22.1절 정의 그대로) */
export type StatFilter = {
  from: string | null;
  to: string | null;
  years: string[];
  months: string[];
  ownerTypes: StatOwnerFilterValue[];
  categories: string[];
  fgs: ('N' | 'Y')[];
  step2: boolean;
  program: StatProgramFilter | null;
  q: string;
  excludes: string[]; // PARTNERID[]
};

export const DEFAULT_STAT_FILTER: StatFilter = {
  from: null,
  to: null,
  years: [],
  months: [],
  ownerTypes: [],
  categories: [],
  fgs: [],
  step2: false,
  program: null,
  q: '',
  excludes: [],
};

/** S-09 성별 구분 */
export type StatGender = '여성' | '남성' | '탈퇴회원' | '미상';

/** S-10 가입 시 연령대 구분 */
export type StatAgeGroup =
  | '19세 이하'
  | '20대'
  | '30대'
  | '40대'
  | '50대'
  | '60대'
  | '70대 이상'
  | '탈퇴회원'
  | '미상';

/** 자료 범위(가장 이른 날짜 · 가장 늦은 날짜, 'YYYY-MM-DD') */
export type DateSpan = {
  min: string;
  max: string;
};

/** 통계 집계에 필요한 원천 테이블 묶음 */
export type StatSourceTables = Pick<
  DbTables,
  | 'VJ_DGT_RGD_ID'
  | 'VJ_DGT_RGD_ID_VERIFICATE'
  | 'VJ_DGT_PARTNERS'
  | 'VJ_DGT_RGD_ID_STORE'
  | 'MOCK_VJ_CONTENTS'
  | 'NWD_CODE_GROUP'
  | 'NWD_CODE'
  | 'NWD_STAT_PARTNER'
>;

/** 정리된 제휴처 정보 */
export type StatPartnerInfo = {
  partnerId: string;
  name: string;
  /** 대소문자·공백 무시 검색용 정규화 이름 */
  normalizedName: string;
  /** 'etc'를 제외한 스팟 분류 코드 배열 */
  categories: string[];
  /** 'etc'를 제외한 스팟 분류 코드명 배열 */
  categoryNames: string[];
  ownerType: StatOwnerFilterValue;
  ownerLabel: string;
  benefitAmt: number | null;
  spendAmt: number | null;
  expectedAmt: number | null;
  /** 단가 3종 모두 null이면 true */
  priceMissing: boolean;
  useYn: YN;
  useYnKr: YN;
  stday: YMD | null;
  fnsday: YMD | null;
  /** S-18 오늘 기준 사용자 화면 노출 중 제휴처 여부 */
  isExposedToday: boolean;
  /** 전체 집계 대상 인증 기준 마지막 인증 날짜('YYYY-MM-DD'), 없으면 null */
  lastUseDate: string | null;
};

/** S-01을 통과해 회원·제휴처 속성을 붙인 정리된 인증 행 */
export type UseRow = {
  id: string;
  memberId: string;
  partnerId: string;
  partnerName: string;
  normalizedPartnerName: string;
  created: string; // 'YYYY-MM-DD HH:mm:ss'
  date: string; // 'YYYY-MM-DD'
  year: string; // 'YYYY'
  month: string; // 'YYYY-MM'
  /** 요일 인덱스: 0 = 월요일 ~ 6 = 일요일 */
  weekday: number;
  /** 시각: 0 ~ 23 */
  hour: number;
  ownerType: StatOwnerFilterValue;
  ownerLabel: string;
  categories: string[];
  categoryNames: string[];
  /** null은 0으로 환산한 단가(S-15) */
  benefitAmt: number;
  spendAmt: number;
  expectedAmt: number;
  /** 단가 3종 모두 미입력(null)인 제휴처의 사용 여부 */
  priceMissing: boolean;
  frgnYn: 'N' | 'Y';
  gender: StatGender;
  ageGroup: StatAgeGroup;
  region: string;
  nationCode: string;
  nationLabel: string;
  withdrawn: boolean;
  /** S-16 인증 당시 누적 인증 횟수 (전체 정상 인증 기준, 같은 일시끼리는 서로 세지 않음) */
  cumCountAtUse: number;
};

/** S-07~S-12 가입 집계용 정리된 회원 행 */
export type JoinRow = {
  memberId: string;
  created: string; // 'YYYY-MM-DD HH:mm:ss'
  date: string; // 'YYYY-MM-DD'
  year: string; // 'YYYY'
  month: string; // 'YYYY-MM'
  frgnYn: 'N' | 'Y';
  gender: StatGender;
  ageGroup: StatAgeGroup;
  region: string;
  nationCode: string;
  nationLabel: string;
  withdrawn: boolean;
};

/** S-01 제외 건수 집계 (집계 기준 안내 11번 문장) */
export type StatExclusionCounts = {
  /** 정상(USEYN 'Y') 인증 전체 건수 */
  totalNormal: number;
  /** S-01을 통과한 집계 대상 건수 */
  included: number;
  /** 제휴처 없음 제외 건수 */
  noPartner: number;
  /** '기타'뿐인 제휴처 제외 건수 */
  etcPartner: number;
  /** 같은 회원·제휴처·일시(초) 중복 제외 건수 */
  duplicate: number;
};

/** prepareStatBase 결과 */
export type StatBase = {
  useRows: UseRow[];
  joinRows: JoinRow[];
  /** 'etc' 아닌 일반 제휴처 목록(표시명 가나다순) */
  partners: StatPartnerInfo[];
  /** 전체 제휴처 맵(PARTNERID → StatPartnerInfo) */
  partnerMap: Map<string, StatPartnerInfo>;
  /** 활성 스팟 분류 선택지('etc' 제외, SORT_ORDER 순) */
  categoryOptions: Array<{ code: string; name: string }>;
  /** 전체 스팟 분류 코드명 맵(비활성 코드 포함) */
  categoryNameMap: Map<string, string>;
  /** 집계 대상 인증 날짜 범위(S-20) */
  useRange: DateSpan | null;
  /** 회원 가입 날짜 범위(S-20) */
  joinRange: DateSpan | null;
  /** 자료 범위(인증·가입)에 있는 연도(최근 연도 위) */
  availableYears: string[];
  /** 자료 범위(인증·가입)에 있는 연월 'YYYY-MM'(최근 달 위) */
  availableMonths: string[];
  exclusions: StatExclusionCounts;
  /** 기준 오늘 날짜('YYYY-MM-DD') */
  today: string;
};

/** 사용여부 'y'인 특화프로그램과 참여 제휴처 시작일 맵 (S-17) */
export type ActiveStatProgram = {
  programId: string;
  programName: string;
  /** 참여 제휴처(USEYN 'y'): PARTNERID → START_DATE('YYYY-MM-DD' | null) */
  partnerStartMap: Map<string, string | null>;
};

/** applyStatFilter 결과 */
export type FilteredStatResult = {
  useRows: UseRow[];
  /** S-06 직전 사용일 탐색용 행(기간·연도·연월 조건만 빼고 나머지 필터 동일) */
  lookbackRows: UseRow[];
  /** S-07 가입 행(기간·연도·연월·내/외국인만 적용) */
  joinRows: JoinRow[];
  /** 2단계 기준 적용으로 제외된 건수(기간 등 다른 필터를 통과한 사용 중 제외분) */
  step2ExcludedCount: number;
  /** 제휴처명(filter.q) 검색 시 걸린 일반 제휴처 수(검색어 없으면 null) */
  matchedPartnerCount: number | null;
};

/** S-03~S-06 회원 단위 지표 */
export type UserMetrics = {
  uses: number;
  uniqueUsers: number;
  repeatUsers: number;
  reusers: number;
  partnerCount: number;
};

/** S-15 추정 금액 지표 */
export type AmountMetrics = {
  benefit: number;
  spend: number;
  expected: number;
  missingPriceUses: number;
};

/** S-19 월 목록 항목 */
export type MonthItem = {
  ym: string; // 'YYYY-MM'
  label: string; // 'YYYY년 M월'
  /** 이 달 안에서 선택 기간이 시작하는 날('YYYY-MM-DD') */
  start: string;
  /** 이 달 안에서 선택 기간이 끝나는 날('YYYY-MM-DD') */
  end: string;
  /** 달력 말일(진행 중인 달이면 오늘, C02 누적 가입자 기준일) */
  monthEnd: string;
  /** 기간이 이 달의 일부만 덮으면 true → 표에 '(일부)' 표시 */
  partial: boolean;
};
