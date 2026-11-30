import { CloseOutlined } from '@ant-design/icons';
import { Button, Modal, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDb } from '../data/db';
import type { MockVjContent } from '../data/types';
import { equalsId, includesText } from '../lib/filters';
import { DataTable } from './DataTable';
import { KeywordSearch } from './KeywordSearch';
import { SearchBar, SearchItem } from './SearchBar';
import { StoredImage } from './StoredImage';

export type ContentSearchModalProps = {
  open: boolean;
  onClose: () => void;
  onSelect: (content: MockVjContent) => void;
};

type ContentCategoryFilter = '전체' | MockVjContent['CONTENTS_TYPE'];

const CATEGORY_OPTIONS: Array<{ value: ContentCategoryFilter; label: string }> = [
  { value: '전체', label: '전체' },
  { value: '관광지', label: '관광지' },
  { value: '음식점', label: '음식점' },
  { value: '카페', label: '카페' },
  { value: '쇼핑', label: '쇼핑' },
  { value: '숙박', label: '숙박' },
  { value: '테마여행', label: '테마여행' },
];

const KEYWORD_FIELDS = [
  { value: 'title', label: '콘텐츠명' },
  { value: 'id', label: '콘텐츠ID' },
];

type ContentSearchBodyProps = {
  onClose: () => void;
  onSelect: (content: MockVjContent) => void;
};

function ContentSearchBody({ onClose, onSelect }: ContentSearchBodyProps) {
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const [category, setCategory] = useState<ContentCategoryFilter>('전체');
  const [keywordField, setKeywordField] = useState<string>('title');
  const [keywordText, setKeywordText] = useState<string>('');

  const filteredRows = useMemo(() => {
    const filtered = contents.filter((c) => {
      if (category !== '전체' && c.CONTENTS_TYPE !== category) {
        return false;
      }
      if (keywordText.trim()) {
        if (keywordField === 'id') {
          return equalsId(c.CONTENTSID, keywordText);
        }
        return includesText(c.TITLE_KR, keywordText);
      }
      return true;
    });

    // 최신 등록순 (CONTENTSID 내림차순 — Q-CMN-16)
    return [...filtered].sort((a, b) => b.CONTENTSID.localeCompare(a.CONTENTSID));
  }, [contents, category, keywordField, keywordText]);

  const columns: ColumnsType<MockVjContent> = useMemo(
    () => [
      {
        title: '사진',
        dataIndex: 'THUMBNAIL',
        key: 'THUMBNAIL',
        width: 72,
        align: 'center',
        render: (src: string, record) => (
          <StoredImage
            src={src}
            alt={record.TITLE_KR}
            width={48}
            height={36}
            className="search-modal-thumb"
          />
        ),
      },
      {
        title: '콘텐츠ID',
        dataIndex: 'CONTENTSID',
        key: 'CONTENTSID',
        width: 190,
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '콘텐츠명',
        dataIndex: 'TITLE_KR',
        key: 'TITLE_KR',
      },
      {
        title: '분류',
        dataIndex: 'CONTENTS_TYPE',
        key: 'CONTENTS_TYPE',
        width: 90,
        align: 'center',
      },
      {
        title: '주소',
        dataIndex: 'ADDRESS',
        key: 'ADDRESS',
      },
      {
        title: '선택',
        key: 'action',
        width: 76,
        align: 'center',
        render: (_val, record) => (
          <Button
            size="small"
            onClick={() => {
              onSelect(record);
              onClose();
            }}
          >
            선택
          </Button>
        ),
      },
    ],
    [onSelect, onClose]
  );

  return (
    <div>
      <SearchBar>
        <SearchItem label="분류">
          <Select<ContentCategoryFilter>
            aria-label="분류"
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={setCategory}
            style={{ width: 112 }}
          />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(field, text) => {
              setKeywordField(field);
              setKeywordText(text);
            }}
          />
        </SearchItem>
      </SearchBar>

      <DataTable<MockVjContent>
        rowKey="CONTENTSID"
        columns={columns}
        rows={filteredRows}
        showTotal
      />
    </div>
  );
}

/**
 * CMN-P01 비짓제주 콘텐츠 검색 팝업 (기획서 4.6절·4.7절, cmn.html CMN-P01)
 * - 닫았다 다시 열면 검색 조건·페이지가 초기 상태로 복원됨 (Q-CMN-17)
 */
export function ContentSearchModal({
  open,
  onClose,
  onSelect,
}: ContentSearchModalProps) {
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
      title="비짓제주 콘텐츠 검색"
      open={open}
      onCancel={onClose}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      destroyOnHidden
      width={880}
      footer={
        <div className="modal-footer-right">
          <Button onClick={onClose}>닫기</Button>
        </div>
      }
    >
      <ContentSearchBody key={sessionKey} onClose={onClose} onSelect={onSelect} />
    </Modal>
  );
}
