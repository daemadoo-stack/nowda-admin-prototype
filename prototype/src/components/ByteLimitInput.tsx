import { Input } from 'antd';
import { forwardRef } from 'react';
import type { InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';

const utf8Encoder = new TextEncoder();

/** UTF-8 바이트 길이 계산 (한글·일문·중문 3바이트, 영문·숫자·기호 1바이트 — CR-02) */
export function byteLength(str: string | null | undefined): number {
  if (!str) return 0;
  return utf8Encoder.encode(str).length;
}

/** 최대 바이트 안내 문구 (예: '한글 66자 / 영문 200자') */
export function bytesHint(maxBytes: number): string {
  const korChars = Math.floor(maxBytes / 3);
  return `한글 ${korChars}자 / 영문 ${maxBytes}자`;
}

export type ByteLimitInputProps = {
  value: string | null | undefined;
  onChange: (value: string) => void;
  maxBytes: number;
  textarea?: boolean;
  placeholder?: string;
  disabled?: boolean;
  status?: 'error' | 'warning';
  id?: string;
  rows?: number;
  'aria-label'?: string;
};

/**
 * UTF-8 바이트 기준 글자 수 제한 입력 (기획서 4.5절 CR-02, 4.6절)
 * - 넘으면 카운터 빨간색 표시, 입력은 막지 않음
 */
export const ByteLimitInput = forwardRef<InputRef | TextAreaRef, ByteLimitInputProps>(
  function ByteLimitInput(
    {
      value,
      onChange,
      maxBytes,
      textarea = false,
      placeholder,
      disabled = false,
      status,
      id,
      rows = 3,
      'aria-label': ariaLabel,
    },
    ref
  ) {
    const str = value ?? '';
    const used = byteLength(str);
    const isOver = used > maxBytes;
    const effectiveStatus = isOver ? 'error' : status;

    return (
      <div className="byte-limit-wrap">
        {textarea ? (
          <Input.TextArea
            ref={ref as React.Ref<TextAreaRef>}
            id={id}
            aria-label={ariaLabel}
            value={str}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            status={effectiveStatus}
            rows={rows}
          />
        ) : (
          <Input
            ref={ref as React.Ref<InputRef>}
            id={id}
            aria-label={ariaLabel}
            value={str}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            status={effectiveStatus}
          />
        )}
        <div className={`byte-limit-counter${isOver ? ' is-over' : ''}`}>
          {used} / {maxBytes} byte ({bytesHint(maxBytes)})
        </div>
      </div>
    );
  }
);
