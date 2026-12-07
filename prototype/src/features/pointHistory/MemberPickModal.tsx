import { CloseOutlined } from '@ant-design/icons';
import { Button, Modal, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { useDb } from '../../data/db';
import type { VjDgtRgdId } from '../../data/types';
import { digitsOnly, includesText } from '../../lib/filters';
import { fmtDate, fmtPoint } from '../../lib/format';
import { maskName } from '../../lib/masking';
import { memberCells } from '../../lib/memberDisplay';

export type MemberPickModalProps = {
  open: boolean;
  onClose: () => void;
  onSelect: (member: VjDgtRgdId) => void;
};

type PickKeywordField = 'name' | 'mobile' | 'id';

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'name', label: '이름' },
  { value: 'mobile', label: '연락처' },
  { value: 'id', label: '회원키' },
];

type PickBodyProps = Pick<MemberPickModalProps, 'onClose' | 'onSelect'>;

function MemberPickBody({ onClose, onSelect }: PickBodyProps) {
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const [keyword, setKeyword] = useState<{ field: PickKeywordField; text: string }>({
    field: 'name',
    text: '',
  });
  const [keywordError, setKeywordError] = useState<string | null>(null);

  const handleSearch = (field: string, text: string) => {
    const typed = field as PickKeywordField;
    // MEM-01과 같음: 연락처 검색어에 숫자가 없으면 검색하지 않고 안내 문구 표시
    if (typed === 'mobile' && text.trim() !== '' && digitsOnly(text).length === 0) {
      setKeywordError('연락처는 숫자로 입력하세요.');
      return;
    }
    setKeywordError(null);
    setKeyword({ field: typed, text });
  };

  // 보유 회원(WITHDRAWN_AT null)만, 등록일 최신순
  const rows = useMemo(() => {
    const kwText = keyword.text.trim();
    const kwDigits = keyword.field === 'mobile' ? digitsOnly(kwText) : '';
    const filtered = members.filter((m) => {
      if (m.WITHDRAWN_AT) return false;
      if (kwText) {
        if (keyword.field === 'name') return includesText(m.NAME, kwText);
        if (keyword.field === 'mobile') return digitsOnly(m.MOBILE).includes(kwDigits);
        return includesText(m.ID, kwText);
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (a.CREATED !== b.CREATED) return a.CREATED < b.CREATED ? 1 : -1;
      return b.ID.localeCompare(a.ID);
    });
  }, [members, keyword]);

  const columns: ColumnsType<VjDgtRgdId> = useMemo(
    () => [
      {
        title: '이름',
        key: 'NAME',
        width: 100,
        align: 'center',
        // 링크 없음(마스킹 글자만)
        render: (_v, m) => maskName(m.NAME) || '-',
      },
      {
        title: '회원 구분',
        key: 'FRGN_YN',
        width: 84,
        align: 'center',
        render: (_v, m) => memberCells(m).memberType,
      },
      {
        title: '생년',
        key: 'BIRTHYEAR',
        width: 64,
        align: 'center',
        render: (_v, m) => memberCells(m).birthyear,
      },
      {
        title: '성별',
        key: 'GENDER',
        width: 56,
        align: 'center',
        render: (_v, m) => memberCells(m).gender,
      },
      {
        title: '연락처',
        key: 'MOBILE',
        width: 120,
        align: 'center',
        render: (_v, m) => memberCells(m).mobile,
      },
      {
        title: '등록일자',
        key: 'CREATED',
        width: 100,
        align: 'center',
        render: (_v, m) => fmtDate(m.CREATED),
      },
      {
        title: '제주사랑포인트',
        key: 'JEJULOVEPOINT',
        width: 112,
        align: 'right',
        render: (_v, m) => fmtPoint(m.JEJULOVEPOINT),
      },
      {
        title: '회원키',
        key: 'ID',
        width: 265,
        render: (_v, m) => <span className="mono-text">{m.ID}</span>,
      },
      {
        title: '선택',
        key: 'action',
        width: 72,
        align: 'center',
        render: (_v, m) => (
          <Button
            size="small"
            onClick={() => {
              onSelect(m);
              onClose();
            }}
          >
            선택
          </Button>
        ),
      },
    ],
    [onClose, onSelect]
  );

  return (
    <div>
      <p className="point-modal-note">탈퇴한 회원은 포인트를 받을 수 없어 목록에 나오지 않습니다.</p>
      <SearchBar>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={handleSearch}
            error={keywordError}
            onInputChange={() => {
              if (keywordError) setKeywordError(null);
            }}
          />
        </SearchItem>
      </SearchBar>
      <DataTable<VjDgtRgdId> columns={columns} rows={rows} rowKey="ID" />
    </div>
  );
}

/**
 * MEM-04-P02 회원 선택 팝업 (기획서 6.21절, mem.html MEM-04-P02, T38)
 * - 보유 회원만(탈퇴 회원 제외), 10건씩, 등록일 최신순. 닫았다 다시 열면 검색어·페이지를 처음 값으로 되돌린다.
 */
export function MemberPickModal({ open, onClose, onSelect }: MemberPickModalProps) {
  const [sessionKey, setSessionKey] = useState(0);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setSessionKey((k) => k + 1);
    }
    prevOpenRef.current = open;
  }, [open]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      width={760}
      destroyOnHidden
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      title={
        <span className="modal-title-with-tag">
          <span>회원 선택</span>
          <Tag className="modal-privacy-tag">내부망 전용 · 개인정보</Tag>
        </span>
      }
      footer={
        <div className="modal-footer-right">
          <Button onClick={onClose}>닫기</Button>
        </div>
      }
    >
      <MemberPickBody key={sessionKey} onClose={onClose} onSelect={onSelect} />
    </Modal>
  );
}
