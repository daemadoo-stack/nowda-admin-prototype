import dayjs from 'dayjs';
import type {
  AprvSts,
  VjDgtPartner,
  VjDgtRgdId,
  VjDgtRgdIdAprvReq,
  VjDgtRgdIdStore,
  VjDgtRgdIdVerificate,
  YNU,
} from '../types';
import {
  FOREIGN_NATIONS,
  makeForeignName,
  makeKoreanName,
  makeVirtualPhone,
  OTHER_KOREAN_REGIONS,
  ROUTE_PARAMS,
} from './names';
import {
  addMinutes,
  chance,
  dayEndOffset,
  dayStartOffset,
  dtAtOffset,
  dtBetween,
  hexStr,
  int,
  pick,
  type SeedSeq,
} from './random';

const APRV_MEMOS = [
  '고향사랑기부제 참여 영수증을 첨부하여 신청합니다.',
  '탐나는 제주패스 발급 후 기부 인증 완료했습니다.',
  '제주 고향사랑 기부 포인트 적립 부탁드립니다.',
  '기부 확인서 사진 첨부드립니다.',
] as const;

const RJCT_REASONS = [
  '첨부된 증빙 서류가 흐려 내용을 확인할 수 없습니다. 선명한 사진으로 다시 신청해 주세요.',
  '신청자 성명과 고향사랑 기부자 정보가 일치하지 않습니다.',
  '이미 동일 기부 건으로 포인트가 적립되어 중복 지급이 불가합니다.',
  '제주특별자치도 고향사랑 기부 내역이 확인되지 않는 서류입니다.',
] as const;

function uniqueHex32(rng: () => number, used: Set<string>): string {
  let id = hexStr(rng, 32, false);
  while (used.has(id)) {
    id = hexStr(rng, 32, false);
  }
  used.add(id);
  return id;
}

/**
 * 300명 회원의 목표 인증 횟수 합계 = 정확히 1,200회.
 * 다양한 배지(1·3·5·10·20·30·50·100회) 획득 후보가 자연스럽게 생기도록 계층적으로 배분한다.
 */
function buildTargetVerifCounts(): number[] {
  const counts: number[] = [];
  // 파워 유저(100·50·30·20·10회 배지 달성 가능)
  counts.push(102); // 1명
  counts.push(54); // 1명
  for (let i = 0; i < 2; i++) counts.push(32); // 2명 (64)
  for (let i = 0; i < 4; i++) counts.push(22); // 4명 (88)
  for (let i = 0; i < 12; i++) counts.push(12); // 12명 (144)
  // 활동 회원
  for (let i = 0; i < 44; i++) counts.push(6); // 44명 (264)
  for (let i = 0; i < 66; i++) counts.push(4); // 66명 (264)
  for (let i = 0; i < 50; i++) counts.push(3); // 50명 (150)
  for (let i = 0; i < 30; i++) counts.push(2); // 30명 (60)
  for (let i = 0; i < 10; i++) counts.push(1); // 10명 (10)
  // 미인증 회원 (나머지 80명 = 0회)
  while (counts.length < 300) counts.push(0);
  // 합계 검증: 102+54+64+88+144+264+264+150+60+10 = 1,200
  return counts;
}

export function buildMembersSeed(
  rng: () => number,
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  partners: VjDgtPartner[],
  stores: VjDgtRgdIdStore[]
): {
  VJ_DGT_RGD_ID: VjDgtRgdId[];
  VJ_DGT_RGD_ID_VERIFICATE: VjDgtRgdIdVerificate[];
  VJ_DGT_RGD_ID_APRV_REQ: VjDgtRgdIdAprvReq[];
} {
  const prevDayEnd = dayEndOffset(d0, -1);
  const usedMemberIds = new Set<string>();
  const usedVerifIds = new Set<string>();

  // 1) 발급 회원 300명 (내국인 270 + 외국인 30)
  // 외국인 30명을 인덱스 2, 12, 22, ..., 292에 배치해 미리보기 앞 20행에서도 외국인 행이 보이도록 함
  const targetCounts = buildTargetVerifCounts();
  const members: VjDgtRgdId[] = [];
  let nationCursor = 0;

  for (let i = 0; i < 300; i++) {
    const isForeign = i % 10 === 2;
    // 인증이 많은 회원은 가입일을 180일 이전으로 두어 최근 180일 인증이 모두 가입일 이후가 되도록 함
    const isHeavy = targetCounts[i] >= 10;
    const created = isHeavy
      ? dtAtOffset(rng, d0, -365, -185)
      : dtAtOffset(rng, d0, -365, -1);

    const mRoll = rng();
    const marketingAgree: YNU | null = mRoll < 0.55 ? 'Y' : mRoll < 0.85 ? 'N' : null;
    const marketingAgreedAt = marketingAgree
      ? dtBetween(rng, created, prevDayEnd)
      : null;

    const changed = marketingAgreedAt && marketingAgreedAt > created ? marketingAgreedAt : created;
    const hasRouteParam = chance(rng, 0.3) ? pick(rng, ROUTE_PARAMS) : null;

    let region: string;
    let nation: string | null;
    let mobile: string;
    let name: string;

    if (isForeign) {
      name = makeForeignName(rng);
      mobile = '-';
      region = '해외';
      nation = FOREIGN_NATIONS[nationCursor % FOREIGN_NATIONS.length];
      nationCursor += 1;
    } else {
      name = makeKoreanName(rng);
      mobile = makeVirtualPhone(rng);
      region = chance(rng, 0.3) ? '제주' : pick(rng, OTHER_KOREAN_REGIONS);
      nation = null;
    }

    members.push({
      ID: uniqueHex32(rng, usedMemberIds),
      NAME: name,
      GENDER: chance(rng, 0.5) ? 'M' : 'F',
      BIRTHYEAR: String(int(rng, 1962, 2005)),
      MOBILE: mobile,
      REGION: region,
      FRGN_YN: isForeign ? 'Y' : 'N',
      NATION: nation,
      LVL: 0,
      VERIFYCNT: 0,
      HAS_ROUTE_PARAM: hasRouteParam,
      JEJULOVEPOINT: 0,
      MARKETING_AGREE: marketingAgree,
      MARKETING_AGREED_AT: marketingAgreedAt,
      CREATED: created,
      CHANGED: changed,
      WITHDRAWN_AT: null,
    });
  }

  // 2) 회원 인증 이력 1,200건 (사용여부 Y 제휴처의 연결 TagID 무작위, D0-180일~D0, 가입 이후)
  const partnerById = new Map<string, VjDgtPartner>(partners.map((p) => [p.PARTNERID, p]));
  const activeStores = stores.filter((s) => {
    if (!s.PARTNERID) return false;
    const p = partnerById.get(s.PARTNERID);
    return p?.USEYN === 'y';
  });

  const windowStart = dayStartOffset(d0, -180);
  const verifications: VjDgtRgdIdVerificate[] = [];

  for (let i = 0; i < members.length; i++) {
    const member = members[i];
    const count = targetCounts[i];
    const minStart = member.CREATED > windowStart ? member.CREATED : windowStart;

    for (let k = 0; k < count; k++) {
      const store = pick(rng, activeStores);
      const partner = partnerById.get(store.PARTNERID!)!;
      const created = dtBetween(rng, minStart, prevDayEnd);
      const changed = chance(rng, 0.9)
        ? created
        : addMinutes(created, int(rng, 1, 15), prevDayEnd);

      verifications.push({
        ID: uniqueHex32(rng, usedVerifIds),
        STORECODE: store.STORECODE,
        VJ_DGT_RGD_ID: member.ID,
        PARTNERID: partner.PARTNERID,
        JEJULOVEPOINT: partner.REWARDPOINT,
        CREATED: created,
        CHANGED: changed,
        REG_TYPE: 'app',
        USEYN: 'Y',
      });
    }
  }

  // 최신순으로 정렬해 미리보기·목록에 자연스럽게 표시
  verifications.sort((a, b) => (a.CREATED < b.CREATED ? 1 : a.CREATED > b.CREATED ? -1 : 0));

  // 3) 고향사랑 기부 포인트 신청 40건 (내국인, SAVE, HOMETOWN, 2000P)
  // 대기 12(D0-7일 00:00 ~ D0-1일 23:59:59, 첨부파일), 승인 20, 거절 6(사유), 취소 2(처리자 없음)
  // MEMO는 40건 중 정확히 12건(30%)을 인덱스로 배정
  const domesticMembers = members.filter((m) => m.FRGN_YN === 'N');
  const statusSpecs: Array<{ status: AprvSts; count: number }> = [
    { status: 'PEND', count: 12 },
    { status: 'APRV', count: 20 },
    { status: 'RJCT', count: 6 },
    { status: 'CNCL', count: 2 },
  ];
  const memoIndices = new Set([0, 3, 6, 9, 13, 16, 19, 23, 26, 29, 33, 37]);

  const aprvReqs: VjDgtRgdIdAprvReq[] = [];
  let reqIdx = 0;
  for (const spec of statusSpecs) {
    for (let i = 0; i < spec.count; i++) {
      const member = pick(rng, domesticMembers);
      const minWindow =
        spec.status === 'PEND'
          ? dayStartOffset(d0, -7)
          : `${d0.startOf('day').subtract(120, 'day').format('YYYY-MM-DD')} 08:00:00`;
      const maxWindow =
        spec.status === 'PEND'
          ? prevDayEnd
          : `${d0.startOf('day').subtract(2, 'day').format('YYYY-MM-DD')} 20:00:00`;
      const effectiveStart = member.CREATED > minWindow ? member.CREATED : minWindow;
      const effectiveEnd = effectiveStart > maxWindow ? prevDayEnd : maxWindow;
      const clampedStart = effectiveStart > effectiveEnd ? effectiveEnd : effectiveStart;
      const created = dtBetween(rng, clampedStart, effectiveEnd);

      const memo = memoIndices.has(reqIdx) ? pick(rng, APRV_MEMOS) : null;
      reqIdx += 1;

      let actorId: string | null = null;
      let actDtm: string | null = null;
      let rjctRsn: string | null = null;
      let filePath: string | null = null;
      let changed = created;

      if (spec.status === 'PEND') {
        filePath = '/dummy/tamna-pass-sample.svg';
      } else if (spec.status === 'APRV') {
        actorId = chance(rng, 0.5) ? 'admin' : 'operator';
        actDtm = addMinutes(created, int(rng, 45, 2400), prevDayEnd);
        changed = actDtm;
      } else if (spec.status === 'RJCT') {
        actorId = chance(rng, 0.5) ? 'admin' : 'operator';
        actDtm = addMinutes(created, int(rng, 45, 2400), prevDayEnd);
        rjctRsn = pick(rng, RJCT_REASONS);
        changed = actDtm;
      } else {
        // CNCL: 처리자 없음, 조치일시 = 취소 시각
        actorId = null;
        actDtm = addMinutes(created, int(rng, 30, 720), prevDayEnd);
        changed = actDtm;
      }

      aprvReqs.push({
        APRV_REQ_ID: seq.next('APR', 9),
        APRV_REQ_TYPE: 'SAVE',
        VJ_DGT_RGD_ID: member.ID,
        APRV_REQ_PNT: 2000,
        APRV_STS: spec.status,
        APRV_ACTOR_ID: actorId,
        APRV_ACT_DTM: actDtm,
        APRV_RJCT_RSN: rjctRsn,
        FILEPATH: filePath,
        APRV_REQ_FROM_TYPE: 'HOMETOWN',
        APRV_REQ_MEMO: memo,
        VERIFICATE_ID: null,
        CREATED: created,
        CHANGED: changed,
      });
    }
  }

  return {
    VJ_DGT_RGD_ID: members,
    VJ_DGT_RGD_ID_VERIFICATE: verifications,
    VJ_DGT_RGD_ID_APRV_REQ: aprvReqs,
  };
}
