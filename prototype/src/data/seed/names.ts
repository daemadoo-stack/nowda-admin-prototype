import { chance, int, pick } from './random';

/** 가상 성씨 20종 */
export const KOREAN_SURNAMES = [
  '김', '이', '박', '최', '정', '강', '조', '윤', '장', '임',
  '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍',
] as const;

/** 가상 이름 첫 음절 */
export const KOREAN_GIVEN_FIRST = [
  '민', '서', '도', '하', '지', '예', '수', '현', '유', '시',
  '준', '은', '채', '태', '소', '재', '윤', '가', '다', '우',
  '성', '정', '승', '보',
] as const;

/** 가상 이름 둘째 음절 */
export const KOREAN_GIVEN_SECOND = [
  '준', '연', '윤', '진', '호', '원', '빈', '현', '아', '우',
  '영', '민', '서', '율', '인', '은', '환', '경', '희', '혁',
  '수', '람', '결', '안',
] as const;

/** 외국인 가상 영문 이름 */
export const FOREIGN_FIRST_NAMES = [
  'Emily', 'Daniel', 'Sophia', 'Liam', 'Olivia',
  'Noah', 'Emma', 'Lucas', 'Chloe', 'Ethan',
  'Hannah', 'Mason', 'Grace', 'Logan', 'Avery',
  'Henry', 'Mia', 'Leo', 'Ella', 'Aria',
] as const;

export const FOREIGN_LAST_NAMES = [
  'Carter', 'Miller', 'Bennett', 'Parker', 'Foster',
  'Cooper', 'Morgan', 'Brooks', 'Hayes', 'Reed',
  'Collins', 'Price', 'Perry', 'Clark', 'Lewis',
  'Walker', 'Young', 'Allen', 'Scott', 'Adams',
] as const;

/** 외국인 국가 코드 (ISO 3166-1 alpha-2, 기획서 7.6절) */
export const FOREIGN_NATIONS = [
  'US', 'JP', 'CN', 'TW', 'HK', 'SG', 'VN', 'TH', 'FR', 'DE',
] as const;

/** 내국인 시·도 목록 (제주 외 70% 분포용) */
export const OTHER_KOREAN_REGIONS = [
  '서울', '경기', '부산', '인천', '대구', '대전', '광주', '울산',
  '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남',
] as const;

/** 유입경로 코드 (기획서 7.5절 hasRouteParam) */
export const ROUTE_PARAMS = [
  'airport_ad', 'booth', 'instagram', 'naver_blog',
] as const;

/** 제주 가상 지역어 (행정시 포함) */
export const JEJU_AREAS = [
  { name: '애월', city: '제주시 애월읍' },
  { name: '협재', city: '제주시 한림읍' },
  { name: '한림', city: '제주시 한림읍' },
  { name: '성산', city: '서귀포시 성산읍' },
  { name: '서귀포', city: '서귀포시 중앙동' },
  { name: '중문', city: '서귀포시 중문동' },
  { name: '함덕', city: '제주시 조천읍' },
  { name: '구좌', city: '제주시 구좌읍' },
  { name: '표선', city: '서귀포시 표선면' },
  { name: '남원', city: '서귀포시 남원읍' },
  { name: '제주시', city: '제주시 이도이동' },
  { name: '대정', city: '서귀포시 대정읍' },
  { name: '조천', city: '제주시 조천읍' },
  { name: '세화', city: '제주시 구좌읍' },
  { name: '안덕', city: '서귀포시 안덕면' },
  { name: '월정', city: '제주시 구좌읍' },
  { name: '김녕', city: '제주시 구좌읍' },
  { name: '한경', city: '제주시 한경면' },
  { name: '우도', city: '제주시 우도면' },
  { name: '송악', city: '서귀포시 대정읍' },
] as const;

/** 가상 수식어 (중복 방지 조합용) */
export const VIRTUAL_MODIFIERS = [
  '푸른', '맑은', '햇살', '바람', '노을', '별빛', '돌담', '솔향', '고운', '초록',
] as const;

/** 업종어 — 스팟 분류별 */
export const SPOT_SUFFIXES = {
  tour: [
    '오름전망대', '바다정원', '현무암공원', '곶자왈산책로', '돌담박물관',
    '해안길전시관', '동백수목원', '별빛천문대', '풍차언덕', '폭포탐방로',
    '민속마당', '등대전망소',
  ],
  activity: [
    '오름체험장', '감귤농장체험', '투명카약센터', '해녀문화체험관', '승마체험목장',
    '도자기공방', '서핑스쿨', '자전거투어', '목공체험실', '천연염색공방',
  ],
  food: [
    '귤빛카페', '흑돼지식당', '바다국수집', '돌하르방베이커리', '해물뚝배기',
    '녹차티하우스', '보말칼국수', '감귤디저트샵', '오션로스터리', '전복죽전문점',
    '한라봉주스바', '갈치조림명가',
  ],
  shopping: [
    '소품작업실', '기념품상점', '향기공방', '바다유리샵', '감귤특산품관',
    '수제비누상점', '제주책방', '공예품마켓', '린넨소품샵', '엽서문구점',
  ],
} as const;

/** 콘텐츠 유형별 업종어 (MOCK_VJ_CONTENTS) */
export const CONTENT_SUFFIXES = {
  관광지: SPOT_SUFFIXES.tour,
  음식점: [
    '흑돼지식당', '바다국수집', '해물뚝배기', '보말칼국수', '전복죽전문점',
    '갈치조림명가', '향토음식점', '고기국수관', '옥돔구이집', '자리물회집',
  ],
  카페: [
    '귤빛카페', '돌하르방베이커리', '녹차티하우스', '감귤디저트샵', '오션로스터리',
    '한라봉주스바', '바다뷰커피', '오름다방', '감귤로스터즈', '돌창고카페',
  ],
  쇼핑: SPOT_SUFFIXES.shopping,
  숙박: ['바다스테이', '돌담게스트하우스', '감귤펜션', '오름리조트', '한옥민박'],
  테마여행: [
    '해안드라이브 코스', '오름힐링 산책길', '동쪽미식 여행', '서쪽노을 투어', '가족체험 하루코스',
  ],
} as const;

/** 가상 도로명 */
export const VIRTUAL_ROADS = [
  '가상해안로', '가상일주로', '가상오름길', '가상돌담로', '가상감귤길', '가상바다로',
] as const;

/** 가상 내국인 이름 생성 (성 20종 × 이름 음절 조합, 대부분 3자 + 일부 2자) */
export function makeKoreanName(rng: () => number): string {
  const surname = pick(rng, KOREAN_SURNAMES);
  const first = pick(rng, KOREAN_GIVEN_FIRST);
  if (chance(rng, 0.06)) {
    return `${surname}${first}`;
  }
  const second = pick(rng, KOREAN_GIVEN_SECOND);
  return `${surname}${first}${second}`;
}

/** 가상 외국인 영문 이름 생성 */
export function makeForeignName(rng: () => number): string {
  return `${pick(rng, FOREIGN_FIRST_NAMES)} ${pick(rng, FOREIGN_LAST_NAMES)}`;
}

/** 가상 전화번호 생성 (가운데 자리 0으로 시작: 010-0###-####) */
export function makeVirtualPhone(rng: () => number): string {
  const mid = `0${String(int(rng, 100, 999))}`;
  const last = String(int(rng, 1000, 9999));
  return `010-${mid}-${last}`;
}

/** 가상 지역+업종 이름 생성 (중복 방지 Set 지원) */
export function makeVirtualSpotName(
  rng: () => number,
  suffixes: readonly string[],
  used: Set<string>,
  areaIndex?: number
): { title: string; city: string } {
  const area = areaIndex != null ? JEJU_AREAS[areaIndex % JEJU_AREAS.length] : pick(rng, JEJU_AREAS);
  for (let attempt = 0; attempt < 40; attempt++) {
    const pickedArea = attempt === 0 ? area : pick(rng, JEJU_AREAS);
    const suffix = pick(rng, suffixes);
    const mod = attempt >= 15 ? `${pick(rng, VIRTUAL_MODIFIERS)} ` : '';
    const candidate = `${pickedArea.name} ${mod}${suffix}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return { title: candidate, city: pickedArea.city };
    }
  }
  const fallbackArea = pick(rng, JEJU_AREAS);
  const fallback = `${fallbackArea.name} ${pick(rng, VIRTUAL_MODIFIERS)} ${pick(rng, suffixes)} ${used.size + 1}`;
  used.add(fallback);
  return { title: fallback, city: fallbackArea.city };
}

/** 가상 제주 도로명 주소 생성 */
export function makeVirtualAddress(rng: () => number, city: string): string {
  return `제주특별자치도 ${city} ${pick(rng, VIRTUAL_ROADS)} ${int(rng, 12, 480)}`;
}
