import { DatePicker, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import type { DateRange } from '../lib/filters';

export type DateRangeFilterProps = {
  value: DateRange;
  onChange: (value: DateRange) => void;
  quick?: boolean;
};

type QuickPreset = 'all' | 'today' | 'yesterday' | '7d' | '15d' | '30d' | 'custom';

const QUICK_OPTIONS: Array<{ value: QuickPreset; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'today', label: '오늘' },
  { value: 'yesterday', label: '어제' },
  { value: '7d', label: '최근 7일' },
  { value: '15d', label: '최근 15일' },
  { value: '30d', label: '최근 30일' },
  { value: 'custom', label: '직접 선택' },
];

function computePresetRange(preset: Exclude<QuickPreset, 'custom'>): DateRange {
  const today = dayjs().startOf('day');
  switch (preset) {
    case 'all':
      return [null, null];
    case 'today': {
      const s = today.format('YYYY-MM-DD');
      return [s, s];
    }
    case 'yesterday': {
      const y = today.subtract(1, 'day').format('YYYY-MM-DD');
      return [y, y];
    }
    case '7d':
      return [today.subtract(6, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')];
    case '15d':
      return [today.subtract(14, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')];
    case '30d':
      return [today.subtract(29, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')];
  }
}

/**
 * 기간 검색 부품: RangePicker(YYYY-MM-DD) + 빠른 선택 Select (기획서 4.5절 CR-07, 4.6절)
 */
export function DateRangeFilter({
  value,
  onChange,
  quick = true,
}: DateRangeFilterProps) {
  const [preset, setPreset] = useState<QuickPreset>(
    value[0] || value[1] ? 'custom' : 'all'
  );

  // 외부에서 기간이 [null, null]로 초기화되면 빠른 선택도 '전체'로 동기화
  const prevHasValueRef = useRef<boolean>(Boolean(value[0] || value[1]));
  useEffect(() => {
    const hasValue = Boolean(value[0] || value[1]);
    if (prevHasValueRef.current && !hasValue) {
      setPreset('all');
    }
    prevHasValueRef.current = hasValue;
  }, [value]);

  const pickerValue: [Dayjs | null, Dayjs | null] = [
    value[0] ? dayjs(value[0], 'YYYY-MM-DD') : null,
    value[1] ? dayjs(value[1], 'YYYY-MM-DD') : null,
  ];

  const handlePickerChange = (
    dates: [Dayjs | null, Dayjs | null] | null
  ) => {
    if (!dates || (!dates[0] && !dates[1])) {
      setPreset('all');
      onChange([null, null]);
      return;
    }
    setPreset('custom');
    onChange([
      dates[0] ? dates[0].format('YYYY-MM-DD') : null,
      dates[1] ? dates[1].format('YYYY-MM-DD') : null,
    ]);
  };

  const handlePresetChange = (next: QuickPreset) => {
    setPreset(next);
    if (next === 'custom') {
      return;
    }
    onChange(computePresetRange(next));
  };

  return (
    <span className="date-range-filter">
      <DatePicker.RangePicker
        format="YYYY-MM-DD"
        placeholder={['시작일', '종료일']}
        value={pickerValue}
        onChange={handlePickerChange}
        allowEmpty={[true, true]}
        style={{ width: 224 }}
      />
      {quick && (
        <Select<QuickPreset>
          aria-label="기간 빠른 선택"
          value={preset}
          options={QUICK_OPTIONS}
          onChange={handlePresetChange}
          style={{ width: 104 }}
        />
      )}
    </span>
  );
}
