import dayjs from 'dayjs';

/** 현재 로컬 시각을 'YYYY-MM-DD HH:mm:ss' 문자열로 반환 */
export function nowStr(date?: Date | dayjs.Dayjs): string {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
}

/** 일시 문자열을 'YYYY-MM-DD HH:mm' 형식으로 표시. 값이 없으면 '-' */
export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm') : '-';
}
