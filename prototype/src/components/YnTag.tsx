import { Tag } from 'antd';

export type YnTagProps = {
  value: string | null | undefined;
};

/**
 * Y/N 상태 태그 (기획서 4.5절 CR-05, 4.6절)
 * - y/Y: 파란 태그 'Y'
 * - n/N: 회색 태그 'N'
 * - 값 없음: '-'
 */
export function YnTag({ value }: YnTagProps) {
  if (!value) {
    return <span>-</span>;
  }
  const upper = value.toUpperCase();
  if (upper === 'Y') {
    return (
      <Tag color="blue" style={{ marginInlineEnd: 0 }}>
        Y
      </Tag>
    );
  }
  if (upper === 'N') {
    return (
      <Tag color="default" style={{ marginInlineEnd: 0 }}>
        N
      </Tag>
    );
  }
  return <span>-</span>;
}
