import { CloseOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Input, Select } from 'antd';
import { useState } from 'react';

export type KeywordFieldOption = {
  value: string;
  label: string;
};

export type KeywordSearchProps = {
  fields: KeywordFieldOption[];
  onSearch: (field: string, text: string) => void;
  placeholder?: string;
  error?: string | null;
  onInputChange?: (field: string, text: string) => void;
};

/**
 * 키워드 검색 부품: 필드 Select + Input + [×] + [검색] (기획서 4.6절, CR-06)
 * - 필드가 1개이면 Select를 숨긴다.
 * - 필드를 바꿔도 입력한 글자는 유지되며 Enter·[검색] 시 반영된다.
 * - [×]는 글자를 지우고 즉시 onSearch(field, '') 호출.
 */
export function KeywordSearch({
  fields,
  onSearch,
  placeholder = '검색어 입력',
  error,
  onInputChange,
}: KeywordSearchProps) {
  const [selectedField, setSelectedField] = useState<string>(fields[0]?.value ?? '');
  const [text, setText] = useState<string>('');

  const activeField =
    fields.some((f) => f.value === selectedField)
      ? selectedField
      : (fields[0]?.value ?? '');

  const showFieldSelect = fields.length > 1;

  const handleFieldChange = (nextField: string) => {
    setSelectedField(nextField);
    onInputChange?.(nextField, text);
  };

  const handleTextChange = (nextText: string) => {
    setText(nextText);
    onInputChange?.(activeField, nextText);
  };

  const handleSubmit = () => {
    onSearch(activeField, text);
  };

  const handleClear = () => {
    setText('');
    onInputChange?.(activeField, '');
    onSearch(activeField, '');
  };

  return (
    <div className="keyword-search-wrap">
      <div className="keyword-search-row">
        {showFieldSelect && (
          <Select
            aria-label="검색 항목"
            value={activeField}
            options={fields}
            onChange={handleFieldChange}
            style={{ width: 112 }}
          />
        )}
        <Input
          aria-label="검색어"
          value={text}
          placeholder={placeholder}
          status={error ? 'error' : undefined}
          onChange={(e) => handleTextChange(e.target.value)}
          onPressEnter={handleSubmit}
          style={{ width: 180 }}
        />
        <Button
          icon={<CloseOutlined />}
          aria-label="검색어 지우기"
          title="검색어 지우기"
          onClick={handleClear}
        />
        <Button
          icon={<SearchOutlined />}
          aria-label="검색"
          onClick={handleSubmit}
        >
          검색
        </Button>
      </div>
      {error && (
        <div className="keyword-search-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
