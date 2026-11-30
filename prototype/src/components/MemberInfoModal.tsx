import { Button, Descriptions, Modal, Tag, type DescriptionsProps } from 'antd';
import { useDb } from '../data/db';
import { memberById } from '../data/selectors';
import { fmtDateTime, fmtNation, fmtNumber } from '../lib/format';
import { maskName, maskPhone } from '../lib/masking';

export type MemberInfoModalProps = {
  memberId: string | null;
  open: boolean;
  onClose: () => void;
};

/**
 * CMN-P03 회원 개인정보 팝업(마스킹) (기획서 4.7절, cmn.html CMN-P03)
 * - 제목 '회원 개인정보' + '내부망 전용 · 개인정보' 태그
 * - 2열 읽기 전용(antd Descriptions), 내국인도 국가 항목을 두고 '-'
 * - 회원이 없으면 "회원 정보를 찾을 수 없습니다."
 */
export function MemberInfoModal({ memberId, open, onClose }: MemberInfoModalProps) {
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const member = open ? memberById({ VJ_DGT_RGD_ID: members }, memberId) : undefined;

  const isForeign = member?.FRGN_YN === 'Y';
  const genderLabel =
    member?.GENDER === 'M' ? '남' : member?.GENDER === 'F' ? '여' : '-';

  const marketingDisplay = (() => {
    if (!member) return '-';
    if (!member.MARKETING_AGREE) return '미응답';
    if (member.MARKETING_AGREED_AT) {
      return `${member.MARKETING_AGREE} (변경일 ${fmtDateTime(member.MARKETING_AGREED_AT)})`;
    }
    return member.MARKETING_AGREE;
  })();

  const items: DescriptionsProps['items'] = member
    ? [
        {
          key: 'id',
          label: '회원키',
          children: <span className="mono-text member-info-id">{member.ID}</span>,
        },
        {
          key: 'name',
          label: '이름',
          children: maskName(member.NAME) || '-',
        },
        {
          key: 'frgn',
          label: '회원 구분',
          children: isForeign ? '외국인' : '내국인',
        },
        {
          key: 'birthyear',
          label: '생년',
          children: member.BIRTHYEAR || '-',
        },
        {
          key: 'gender',
          label: '성별',
          children: genderLabel,
        },
        {
          key: 'mobile',
          label: '연락처',
          children: member.MOBILE ? maskPhone(member.MOBILE) : '-',
        },
        {
          key: 'nation',
          label: '국가',
          children: fmtNation(member.NATION, isForeign),
        },
        {
          key: 'region',
          label: '지역',
          children: member.REGION || '-',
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
          children: fmtNumber(member.JEJULOVEPOINT),
        },
        {
          key: 'marketing',
          label: '마케팅 동의',
          children: marketingDisplay,
        },
        {
          key: 'created',
          label: '등록일자',
          span: 2,
          children: fmtDateTime(member.CREATED),
        },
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
