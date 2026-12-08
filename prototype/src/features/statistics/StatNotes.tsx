import { Collapse } from 'antd';
import type { StatExclusionCounts } from '../../data/queries/statistics/types';
import type { NwdStatSetting } from '../../data/types';
import { fmtStatNumber, formatStep2Summary } from './statFormat';

export type StatNotesProps = {
  setting: NwdStatSetting | null;
  exclusions: StatExclusionCounts;
  categoryNameMap: Map<string, string>;
  categoryOptions: ReadonlyArray<{ code: string; name: string }>;
};

/**
 * STA-01 ⑤ 집계 기준 안내 (기획서 6.22.2절 ⑤ 12개 문장, 기본 접힘)
 * - forceRender + print.css 규칙으로 인쇄(PDF 저장) 때는 항상 펼친 상태로 출력된다.
 */
export function StatNotes({
  setting,
  exclusions,
  categoryNameMap,
  categoryOptions,
}: StatNotesProps) {
  const step2Summary = setting
    ? formatStep2Summary(setting, categoryNameMap, categoryOptions)
    : null;

  const note5 = step2Summary
    ? `2단계 기준(인증 당시 누적 ${step2Summary.minCount}회): 그 인증까지의 누적 인증 횟수(그 인증 포함, 모든 제휴처·전체 기간, 같은 일시 인증끼리는 서로 세지 않음)로 판정합니다. '적용'하면 ${step2Summary.startDate}부터의 ${step2Summary.targetText} 제휴처 인증 중 누적 ${step2Summary.minCount}회 미만인 인증을 모든 사용 집계에서 뺍니다.`
    : "2단계 기준: 통계 기준 설정에서 2단계 기준을 저장하면 적용할 수 있습니다.";

  const note11 = `전체 인증 ${fmtStatNumber(exclusions.totalNormal)}건 중 집계 대상 ${fmtStatNumber(exclusions.included)}건(제휴처 없음 ${fmtStatNumber(exclusions.noPartner)}건, '기타' 제휴처 ${fmtStatNumber(exclusions.etcPartner)}건, 중복 ${fmtStatNumber(exclusions.duplicate)}건 제외).`;

  const items = [
    {
      key: 'notes',
      label: '집계 기준',
      forceRender: true,
      children: (
        <ol className="sta-notes-list">
          <li>
            사용수: 정상 인증 이력의 건수입니다. 스팟 분류가 &apos;기타&apos;뿐인
            제휴처(포인트 지급·홍보 QR)의 인증은 빼고, 같은 회원·제휴처·일시의
            중복은 1건으로 셉니다. 탈퇴 회원의 인증도 셉니다.
          </li>
          <li>
            제휴처: 제휴처 표시명 기준으로 묶습니다. 공영/민영과 금액 단가는
            &apos;통계 기준 설정&apos;의 제휴처 통계 속성 값입니다(없으면
            미지정·0원).
          </li>
          <li>
            이용자수·순사용자: 중복을 뺀 회원 수. 2회 이상 사용자: 같은 날·같은
            제휴처는 1회로 셀 때 기간 안 사용이 2회 이상인 회원. 재사용자: 기간
            안 사용일 중 직전 사용일(기간 이전 기록 포함)과 30일 이상 떨어진 날이
            있는 회원.
          </li>
          <li>
            카테고리: 제휴처의 스팟 분류마다 셉니다. 분류가 2개인 제휴처는 두
            분류에 모두 들어가 합계가 사용수보다 클 수 있습니다.
          </li>
          <li>{note5}</li>
          <li>
            특화프로그램: &apos;통계 기준 설정&apos;의 참여업체 목록 기준입니다.
            참여 시작일이 있는 업체는 그날부터의 인증만 참여업체 실적으로 보고,
            그 전 인증은 &apos;참여업체 제외&apos;에 들어갑니다. 특화프로그램
            섹션은 위 필터 중 특화프로그램 항목만 빼고 모두 따릅니다.
          </li>
          <li>
            제외할 제휴처: 고른 제휴처의 인증을 모든 사용 집계에서 뺍니다.
          </li>
          <li>
            가입자수: 가입일 기준이며 기간·내외국인 조건만 적용합니다. 탈퇴
            회원도 가입한 날에 셉니다.
          </li>
          <li>
            내/외국인: 회원의 내외국인 구분 값입니다. 탈퇴 회원의
            성별·연령·지역·국적은 &apos;탈퇴회원&apos;으로 묶습니다.
          </li>
          <li>
            금액(추정): 제휴처별 단가 × 사용수입니다. 예상추정소비금액은 동행자
            소비를 더한 값입니다.
          </li>
          <li>{note11}</li>
          <li>
            이 화면에는 회원 이름·연락처·회원키가 없고 집계값만 있습니다.
          </li>
        </ol>
      ),
    },
  ];

  return (
    <div className="sta-notes-wrap">
      <Collapse
        size="small"
        className="sta-notes-collapse"
        items={items}
      />
    </div>
  );
}
