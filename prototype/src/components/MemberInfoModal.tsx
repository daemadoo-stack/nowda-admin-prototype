import { Button, Descriptions, Modal, Tag, type DescriptionsProps } from 'antd';
import { useDb } from '../data/db';
import { memberById } from '../data/selectors';
import { fmtNumber, fmtPoint } from '../lib/format';
import { memberCells } from '../lib/memberDisplay';

export type MemberInfoModalProps = {
  memberId: string | null;
  open: boolean;
  onClose: () => void;
};

/**
 * CMN-P03 회원 개인정보 팝업(마스킹) (기획서 4.7절, cmn.html CMN-P03, T22)
 * - 제목 '회원 개인정보' + '내부망 전용 · 개인정보' 태그
 * - 2열 읽기 전용(antd Descriptions), 내국인도 국가 항목을 두고 '-'
 * - 탈퇴 회원은 이름 '탈퇴회원', 개인 식별 항목 '*', 마케팅 동의 '-', 맨 아래 '탈퇴일시' 행 추가
 * - 회원이 없으면 "회원 정보를 찾을 수 없습니다."
 */
export function MemberInfoModal({ memberId, open, onClose }: MemberInfoModalProps) {
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const member = open ? memberById({ VJ_DGT_RGD_ID: members }, memberId) : undefined;
  const cells = member ? memberCells(member) : null;

  const items: DescriptionsProps['items'] =
    member && cells
      ? [
          {
            key: 'id',
            label: '회원키',
            children: <span className="mono-text member-info-id">{member.ID}</span>,
          },
          {
            key: 'name',
            label: '이름',
            children: cells.name,
          },
          {
            key: 'frgn',
            label: '회원 구분',
            children: cells.memberType,
          },
          {
            key: 'birthyear',
            label: '생년',
            children: cells.birthyear,
          },
          {
            key: 'gender',
            label: '성별',
            children: cells.gender,
          },
          {
            key: 'mobile',
            label: '연락처',
            children: cells.mobile,
          },
          {
            key: 'nation',
            label: '국가',
            children: cells.nation,
          },
          {
            key: 'region',
            label: '지역',
            children: cells.region,
          },
          {
            key: 'lvl',
            label: '레벨',
            children: member.LVL,
          },
          {
            key: 'verifycnt',
            label: '인증회차',
            children: fmtNumber(member.VERIFYCNT),
          },
          {
            key: 'point',
            label: '제주사랑포인트',
            children: fmtPoint(member.JEJULOVEPOINT),
          },
          {
            key: 'marketing',
            label: '마케팅 동의',
            children: cells.marketingPopup,
          },
          {
            key: 'created',
            label: '등록일자',
            span: 2,
            children: cells.createdAt,
          },
          ...(cells.withdrawn
            ? [
                {
                  key: 'withdrawnAt',
                  label: '탈퇴일시',
                  span: 2,
                  children: cells.withdrawnAt,
                },
              ]
            : []),
        ]
      : [];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      width={740}
      destroyOnHidden
      title={
        <span className="modal-title-with-tag">
          <span>회원 개인정보</span>
          <Tag className="modal-privacy-tag">내부망 전용 · 개인정보</Tag>
        </span>
      }
      footer={[
        <Button key="close" onClick={onClose}>
          닫기
        </Button>,
      ]}
    >
      {!member ? (
        <p className="member-info-not-found">회원 정보를 찾을 수 없습니다.</p>
      ) : (
        <Descriptions
          bordered
          size="small"
          column={2}
          items={items}
          styles={{
            label: { width: 128, fontWeight: 600, backgroundColor: '#f8fafc' },
          }}
        />
      )}
    </Modal>
  );
}
