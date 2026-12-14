import { PrinterOutlined, ReloadOutlined } from '@ant-design/icons';
import { AutoComplete, Button, Card, DatePicker, Select } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatYearMonthLabel,
  OWNER_TYPE_LABELS,
  OWNER_TYPE_ORDER,
} from '../../data/queries/statistics/metrics';
import { normalizePartnerQuery } from '../../data/queries/statistics/prepare';
import type {
  ActiveStatProgram,
  StatBase,
  StatFilter,
  StatOwnerFilterValue,
} from '../../data/queries/statistics/types';
import type { NwdStatSetting } from '../../data/types';
import { formatStep2Summary } from './statFormat';

const { RangePicker } = DatePicker;

const DEBOUNCE_MS = 150;

const OWNER_OPTIONS = OWNER_TYPE_ORDER.map((v) => ({
  value: v,
  label: OWNER_TYPE_LABELS[v],
}));

const FG_OPTIONS: Array<{ value: 'N' | 'Y'; label: string }> = [
  { value: 'N', label: '내국인' },
  { value: 'Y', label: '외국인' },
];

export type FilterBarProps = {
  base: StatBase;
  filter: StatFilter;
  setting: NwdStatSetting | null;
  activePrograms: readonly ActiveStatProgram[];
  matchedPartnerCount: number | null;
  onChange: (next: StatFilter) => void;
  onReset: () => void;
  onPrint: () => void;
};

/**
 * STA-01 ① 필터 막대 + ①-13 적용 조건 줄 (기획서 6.22.2절 ①-1~①-13, T43)
 * - 선택/날짜 변경은 즉시 반영, 제휴처명(①-9) 타이핑은 약 150ms 디바운스 후 반영
 * - 인쇄(PDF 저장) 시 입력/버튼 영역(.sta-no-print)은 숨기고 ①-13 적용 조건 줄만 남긴다
 */
export function FilterBar({
  base,
  filter,
  setting,
  activePrograms,
  matchedPartnerCount,
  onChange,
  onReset,
  onPrint,
}: FilterBarProps) {
  const periodId = useId();
  const yearId = useId();
  const monthId = useId();
  const ownerId = useId();
  const categoryId = useId();
  const fgId = useId();
  const step2Id = useId();
  const programId = useId();
  const queryId = useId();
  const excludeId = useId();

  const [qInput, setQInput] = useState<string>(filter.q);
  const debounceRef = useRef<number | null>(null);
  const latestFilterRef = useRef<StatFilter>(filter);
  latestFilterRef.current = filter;

  // 외부에서 filter.q가 바뀌면(초기화·제휴처명 링크 클릭) 입력칸 동기화
  useEffect(() => {
    setQInput(filter.q);
  }, [filter.q]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const clearPendingDebounce = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  };

  // ①-2 연도 선택지 (최근 연도 위)
  const yearOptions = useMemo(
    () => base.availableYears.map((y) => ({ value: y, label: `${y}년` })),
    [base.availableYears]
  );

  // ①-3 연월 선택지 (고른 연도의 달, 최근 달 위, 'YYYY년 M월')
  const monthOptions = useMemo(() => {
    const months =
      filter.years.length > 0
        ? base.availableMonths.filter((m) => filter.years.includes(m.slice(0, 4)))
        : base.availableMonths;
    return months.map((ym) => ({ value: ym, label: formatYearMonthLabel(ym) }));
  }, [base.availableMonths, filter.years]);

  // ①-5 카테고리 선택지 (nowdaSpotCategory 활성, etc 제외, SORT_ORDER 순)
  const categoryOptions = useMemo(
    () => base.categoryOptions.map((c) => ({ value: c.code, label: c.name })),
    [base.categoryOptions]
  );

  // ①-7 2단계 기준 글자
  const step2Summary = useMemo(
    () =>
      setting
        ? formatStep2Summary(setting, base.categoryNameMap, base.categoryOptions)
        : null,
    [setting, base.categoryNameMap, base.categoryOptions]
  );

  const step2Options = useMemo(() => {
    if (!step2Summary) {
      return [{ value: 'off', label: '미적용' }];
    }
    return [
      { value: 'off', label: '미적용' },
      {
        value: 'on',
        label: `적용 (${step2Summary.startDate}~ ${step2Summary.targetText})`,
      },
    ];
  }, [step2Summary]);

  // ①-8 특화프로그램 선택지
  const programOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [
      { value: 'all', label: '전체' },
    ];
    for (const prog of activePrograms) {
      opts.push({
        value: `in:${prog.programId}`,
        label: `${prog.programName} 참여업체만`,
      });
      opts.push({
        value: `out:${prog.programId}`,
        label: `${prog.programName} 참여업체 제외`,
      });
    }
    return opts;
  }, [activePrograms]);

  const programSelectValue = useMemo(() => {
    if (!filter.program) return 'all';
    const exists = activePrograms.some(
      (p) => p.programId === filter.program!.programId
    );
    if (!exists) return 'all';
    return `${filter.program.mode}:${filter.program.programId}`;
  }, [filter.program, activePrograms]);

  // ①-9 제휴처명 AutoComplete 선택지 (중복 제거된 제휴처 표시명)
  const partnerAutoOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ value: string; label: string; norm: string }> = [];
    for (const p of base.partners) {
      if (seen.has(p.name)) continue;
      seen.add(p.name);
      list.push({ value: p.name, label: p.name, norm: p.normalizedName });
    }
    return list;
  }, [base.partners]);

  // ①-10 제외할 제휴처 다중 선택지
  const excludeOptions = useMemo(
    () =>
      base.partners.map((p) => ({
        value: p.partnerId,
        label: p.name,
        norm: p.normalizedName,
      })),
    [base.partners]
  );

  // ①-13 자료 범위 및 적용 조건 줄
  const { rangeLine, appliedLine } = useMemo(() => {
    const useRangeStr = base.useRange
      ? `${base.useRange.min} ~ ${base.useRange.max}`
      : '자료 없음';
    const joinRangeStr = base.joinRange
      ? `${base.joinRange.min} ~ ${base.joinRange.max}`
      : '자료 없음';
    const rangeText = `자료 범위: 인증 ${useRangeStr} · 가입 ${joinRangeStr}`;

    const parts: string[] = [];

    if (filter.from && filter.to) {
      parts.push(`${filter.from} ~ ${filter.to}`);
    } else if (filter.from) {
      parts.push(`${filter.from} ~`);
    } else if (filter.to) {
      parts.push(`~ ${filter.to}`);
    }

    if (filter.years.length > 0) {
      const sortedYears = base.availableYears.filter((y) =>
        filter.years.includes(y)
      );
      const list = sortedYears.length > 0 ? sortedYears : filter.years;
      parts.push(list.map((y) => `${y}년`).join(', '));
    }

    if (filter.months.length > 0) {
      const sortedMonths = base.availableMonths.filter((m) =>
        filter.months.includes(m)
      );
      const list = sortedMonths.length > 0 ? sortedMonths : filter.months;
      parts.push(list.map(formatYearMonthLabel).join(', '));
    }

    if (filter.ownerTypes.length > 0) {
      const labels = OWNER_TYPE_ORDER.filter((o) =>
        filter.ownerTypes.includes(o)
      ).map((o) => OWNER_TYPE_LABELS[o]);
      if (labels.length > 0) parts.push(labels.join(', '));
    }

    if (filter.categories.length > 0) {
      const catSet = new Set(filter.categories);
      const orderedNames: string[] = [];
      for (const opt of base.categoryOptions) {
        if (catSet.has(opt.code)) {
          orderedNames.push(opt.name);
          catSet.delete(opt.code);
        }
      }
      for (const rest of catSet) {
        orderedNames.push(base.categoryNameMap.get(rest) ?? rest);
      }
      if (orderedNames.length > 0) parts.push(orderedNames.join(', '));
    }

    if (filter.fgs.length > 0) {
      const labels = (['N', 'Y'] as const)
        .filter((fg) => filter.fgs.includes(fg))
        .map((fg) => (fg === 'N' ? '내국인' : '외국인'));
      if (labels.length > 0) parts.push(labels.join(', '));
    }

    if (filter.step2 && setting) {
      parts.push('2단계 기준 적용');
    }

    if (filter.program) {
      const prog = activePrograms.find(
        (p) => p.programId === filter.program!.programId
      );
      if (prog) {
        parts.push(
          filter.program.mode === 'in'
            ? `${prog.programName} 참여업체만`
            : `${prog.programName} 참여업체 제외`
        );
      }
    }

    const trimmedQ = filter.q.trim();
    if (trimmedQ) {
      parts.push(`"${trimmedQ}" (${matchedPartnerCount ?? 0}곳)`);
    }

    if (filter.excludes.length > 0) {
      const names = filter.excludes.map(
        (id) => base.partnerMap.get(id)?.name ?? id
      );
      parts.push(`${names.join(', ')} 제외`);
    }

    const appliedText =
      parts.length > 0 ? `적용: ${parts.join(' · ')}` : '적용: 전체 기간';

    return { rangeLine: rangeText, appliedLine: appliedText };
  }, [
    base.useRange,
    base.joinRange,
    base.availableYears,
    base.availableMonths,
    base.categoryOptions,
    base.categoryNameMap,
    base.partnerMap,
    filter,
    setting,
    activePrograms,
    matchedPartnerCount,
  ]);

  const handleYearsChange = (nextYears: string[]) => {
    const nextMonths =
      nextYears.length > 0
        ? filter.months.filter((m) => nextYears.includes(m.slice(0, 4)))
        : filter.months;
    onChange({ ...filter, years: nextYears, months: nextMonths });
  };

  const handleProgramChange = (val: string) => {
    if (val === 'all') {
      onChange({ ...filter, program: null });
      return;
    }
    const colonIdx = val.indexOf(':');
    if (colonIdx <= 0) {
      onChange({ ...filter, program: null });
      return;
    }
    const mode = val.slice(0, colonIdx) as 'in' | 'out';
    const pid = val.slice(colonIdx + 1);
    onChange({ ...filter, program: { programId: pid, mode } });
  };

  const handleQChange = (val: string) => {
    const nextVal = val ?? '';
    setQInput(nextVal);
    clearPendingDebounce();
    if (nextVal === '') {
      onChange({ ...latestFilterRef.current, q: '' });
      return;
    }
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      onChange({ ...latestFilterRef.current, q: nextVal });
    }, DEBOUNCE_MS);
  };

  const handleQSelect = (val: string) => {
    clearPendingDebounce();
    setQInput(val);
    onChange({ ...latestFilterRef.current, q: val });
  };

  const handleResetClick = () => {
    clearPendingDebounce();
    setQInput('');
    onReset();
  };

  const step2Active = Boolean(filter.step2 && setting);

  return (
    <div className="sta-filter-section">
      <Card
        size="small"
        className="sta-filter-card sta-no-print"
        styles={{ body: { padding: '12px 14px' } }}
      >
        <div className="sta-filter-grid">
          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={periodId}>
              기간 선택
            </label>
            <RangePicker
              id={periodId}
              size="small"
              allowEmpty={[true, true]}
              format="YYYY-MM-DD"
              placeholder={['시작일', '종료일']}
              value={[
                filter.from ? dayjs(filter.from, 'YYYY-MM-DD') : null,
                filter.to ? dayjs(filter.to, 'YYYY-MM-DD') : null,
              ]}
              onChange={(dates) => {
                onChange({
                  ...filter,
                  from: dates?.[0] ? dates[0].format('YYYY-MM-DD') : null,
                  to: dates?.[1] ? dates[1].format('YYYY-MM-DD') : null,
                });
              }}
              style={{ width: 230 }}
            />
          </div>

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={yearId}>
              연도
            </label>
            <Select<string[]>
              id={yearId}
              aria-label="연도"
              size="small"
              mode="multiple"
              optionFilterProp="label"
              allowClear
              maxTagCount="responsive"
              placeholder="전체"
              options={yearOptions}
              value={filter.years}
              onChange={handleYearsChange}
              style={{ minWidth: 110, maxWidth: 180 }}
            />
          </div>

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={monthId}>
              연월
            </label>
            <Select<string[]>
              id={monthId}
              aria-label="연월"
              size="small"
              mode="multiple"
              optionFilterProp="label"
              allowClear
              maxTagCount="responsive"
              placeholder="전체"
              options={monthOptions}
              value={filter.months}
              onChange={(nextMonths) => onChange({ ...filter, months: nextMonths })}
              style={{ minWidth: 140, maxWidth: 220 }}
            />
          </div>

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={ownerId}>
              공영/민영
            </label>
            <Select<StatOwnerFilterValue[]>
              id={ownerId}
              aria-label="공영/민영"
              size="small"
              mode="multiple"
              optionFilterProp="label"
              allowClear
              maxTagCount="responsive"
              placeholder="전체"
              options={OWNER_OPTIONS}
              value={filter.ownerTypes}
              onChange={(nextOwners) =>
                onChange({ ...filter, ownerTypes: nextOwners })
              }
              style={{ minWidth: 120, maxWidth: 200 }}
            />
          </div>

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={categoryId}>
              카테고리
            </label>
            <Select<string[]>
              id={categoryId}
              aria-label="카테고리"
              size="small"
              mode="multiple"
              optionFilterProp="label"
              allowClear
              maxTagCount="responsive"
              placeholder="전체"
              options={categoryOptions}
              value={filter.categories}
              onChange={(nextCats) => onChange({ ...filter, categories: nextCats })}
              style={{ minWidth: 130, maxWidth: 220 }}
            />
          </div>

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={fgId}>
              내/외국인
            </label>
            <Select<('N' | 'Y')[]>
              id={fgId}
              aria-label="내/외국인"
              size="small"
              mode="multiple"
              optionFilterProp="label"
              allowClear
              maxTagCount="responsive"
              placeholder="전체"
              options={FG_OPTIONS}
              value={filter.fgs}
              onChange={(nextFgs) => onChange({ ...filter, fgs: nextFgs })}
              style={{ minWidth: 110, maxWidth: 170 }}
            />
          </div>

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={step2Id}>
              {step2Summary
                ? `2단계 기준(인증 당시 누적 ${step2Summary.minCount}회)`
                : '2단계 기준'}
            </label>
            <div className="sta-filter-step2-wrap">
              <Select<'off' | 'on'>
                id={step2Id}
                aria-label={
                  step2Summary
                    ? `2단계 기준(인증 당시 누적 ${step2Summary.minCount}회)`
                    : '2단계 기준'
                }
                size="small"
                disabled={!setting}
                status={step2Active ? 'warning' : undefined}
                className={step2Active ? 'sta-step2-active' : undefined}
                options={step2Options}
                value={step2Active ? 'on' : 'off'}
                onChange={(val) => onChange({ ...filter, step2: val === 'on' })}
                popupMatchSelectWidth={false}
                style={{ minWidth: 160 }}
              />
              {!setting && (
                <span className="sta-filter-step2-hint">
                  통계 기준 설정에서 2단계 기준을 저장하면 쓸 수 있습니다.
                </span>
              )}
            </div>
          </div>

          {activePrograms.length > 0 && (
            <div className="sta-filter-item">
              <label className="sta-filter-label" htmlFor={programId}>
                특화프로그램
              </label>
              <Select<string>
                id={programId}
                aria-label="특화프로그램"
                size="small"
                options={programOptions}
                value={programSelectValue}
                onChange={handleProgramChange}
                popupMatchSelectWidth={false}
                style={{ minWidth: 190 }}
              />
            </div>
          )}

          <div className="sta-filter-item">
            <label className="sta-filter-label" htmlFor={queryId}>
              제휴처명
            </label>
            <AutoComplete
              id={queryId}
              aria-label="제휴처명"
              size="small"
              allowClear
              placeholder="이름 일부 입력"
              options={partnerAutoOptions}
              value={qInput}
              filterOption={(input, option) => {
                const normInput = normalizePartnerQuery(input);
                if (!normInput) return true;
                return Boolean(option?.norm?.includes(normInput));
              }}
              onChange={handleQChange}
              onSelect={handleQSelect}
              style={{ width: 200 }}
            />
          </div>

          <div className="sta-filter-item sta-filter-item--exclude">
            <label className="sta-filter-label" htmlFor={excludeId}>
              제외할 제휴처
            </label>
            <Select<string[]>
              id={excludeId}
              aria-label="제외할 제휴처"
              size="small"
              mode="multiple"
              showSearch
              allowClear
              placeholder="이름 입력 후 선택"
              options={excludeOptions}
              value={filter.excludes}
              filterOption={(input, option) => {
                const normInput = normalizePartnerQuery(input);
                if (!normInput) return true;
                return Boolean(option?.norm?.includes(normInput));
              }}
              onChange={(nextExcludes) =>
                onChange({ ...filter, excludes: nextExcludes })
              }
              style={{ minWidth: 210, maxWidth: 360 }}
            />
          </div>

          <div className="sta-filter-actions">
            <Button size="small" icon={<ReloadOutlined />} onClick={handleResetClick}>
              초기화
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<PrinterOutlined />}
              onClick={onPrint}
            >
              PDF 저장
            </Button>
          </div>
        </div>
      </Card>

      <div className="sta-condition-bar">
        <div className="sta-condition-line">{rangeLine}</div>
        <div className="sta-condition-line">{appliedLine}</div>
      </div>
    </div>
  );
}
