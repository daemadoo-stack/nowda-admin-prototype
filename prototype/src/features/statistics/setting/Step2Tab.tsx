import { Checkbox, DatePicker, InputNumber } from 'antd';
import dayjs from 'dayjs';
import type { InputNumberRef } from 'rc-input-number';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { getMessageApi } from '../../../app/unsaved';
import { FormFooter } from '../../../components/FormFooter';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { useDb } from '../../../data/db';
import { activeCodes, codeName } from '../../../data/selectors';
import {
  isValidStep2MinCount,
  isValidYmdDate,
  parseCommaIntInput,
  saveStatStep2,
  STAT_OWNER_LABELS,
  STAT_OWNER_ORDER,
  STEP2_COUNT_MAX,
  STEP2_COUNT_MIN,
} from '../../../data/statSetting';
import type { NwdStatSetting, StatOwnerType, YMD } from '../../../data/types';
import { fmtDate } from '../../../lib/format';
import { formatMsg, requiredMsg } from '../../../lib/messages';
import { SPOT_CATEGORY_GROUP_ID } from '../../partner/partnerRepo';

type Step2Snapshot = {
  minCount: number | null;
  startDate: YMD | null;
  ownerTypes: StatOwnerType[];
  categories: string[];
};

type Step2Errors = {
  minCount?: string;
  startDate?: string;
  ownerTypes?: string;
};

const OWNER_OPTIONS = STAT_OWNER_ORDER.map((k) => ({
  value: k,
  label: STAT_OWNER_LABELS[k],
}));

function parseCsvTokens(csv: string | null | undefined): string[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildStep2Snapshot(row: NwdStatSetting | undefined): Step2Snapshot {
  if (!row) {
    return {
      minCount: null,
      startDate: null,
      ownerTypes: [],
      categories: [],
    };
  }
  const ownerSet = new Set(parseCsvTokens(row.STEP2_OWNER_TYPES));
  const ownerTypes = STAT_OWNER_ORDER.filter((o) => ownerSet.has(o));
  const categories = Array.from(
    new Set(parseCsvTokens(row.STEP2_CATEGORIES).filter((c) => c !== 'etc'))
  );
  return {
    minCount: row.STEP2_MIN_COUNT,
    startDate: row.STEP2_START,
    ownerTypes,
    categories,
  };
}

function sameStringSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((x) => setA.has(x));
}

function handleDigitOnlyKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
  if (e.key.length > 1) return;
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

function strictStep2CountParser(displayValue: string | undefined): number {
  const trimmed = (displayValue ?? '').trim();
  if (trimmed === '') return '' as unknown as number;
  const noComma = trimmed.replace(/,/g, '');
  if (!/^\d+$/.test(noComma)) return Number.NaN;
  const num = Number(noComma);
  if (
    !Number.isSafeInteger(num) ||
    num < STEP2_COUNT_MIN ||
    num > STEP2_COUNT_MAX
  ) {
    return Number.NaN;
  }
  return noComma as unknown as number;
}

export type Step2TabProps = {
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * STA-02 탭 3: 2단계 기준 (기획서 6.22.3절, sta.html STA-02)
 */
export function Step2Tab({ onDirtyChange }: Step2TabProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const statSettings = useDb((s) => s.tables.NWD_STAT_SETTING);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);
  const seededAt = useDb((s) => s.meta.SEEDED_AT);

  const step2Row = useMemo(
    () => statSettings.find((r) => r.SETTING_ID === 'STEP2'),
    [statSettings]
  );

  const initialSnap = useMemo(() => buildStep2Snapshot(step2Row), [step2Row]);

  const [savedSnapshot, setSavedSnapshot] = useState<Step2Snapshot>(() => initialSnap);
  const [minCountNum, setMinCountNum] = useState<number | null>(() => initialSnap.minCount);
  const [minCountRaw, setMinCountRaw] = useState<string>(() =>
    initialSnap.minCount != null ? String(initialSnap.minCount) : ''
  );
  const [startDate, setStartDate] = useState<YMD | null>(() => initialSnap.startDate);
  const [ownerTypes, setOwnerTypes] = useState<StatOwnerType[]>(
    () => initialSnap.ownerTypes
  );
  const [categories, setCategories] = useState<string[]>(() => initialSnap.categories);
  const [errors, setErrors] = useState<Step2Errors>({});

  const {
    state: saveBtnState,
    setInvalid: setSaveInvalid,
    setSaved: setSaveSaved,
    reset: resetSaveState,
  } = useSaveState();

  const minCountRef = useRef<InputNumberRef>(null);
  const startDateRowRef = useRef<HTMLDivElement>(null);
  const ownerRowRef = useRef<HTMLDivElement>(null);
  const prevSeededAtRef = useRef(seededAt);

  const minCountInputId = useId();
  const startDateInputId = useId();

  // 더미 데이터 초기화 시 DB 값으로 재동기화
  useEffect(() => {
    if (prevSeededAtRef.current !== seededAt) {
      prevSeededAtRef.current = seededAt;
      const fresh = buildStep2Snapshot(step2Row);
      setSavedSnapshot(fresh);
      setMinCountNum(fresh.minCount);
      setMinCountRaw(fresh.minCount != null ? String(fresh.minCount) : '');
      setStartDate(fresh.startDate);
      setOwnerTypes(fresh.ownerTypes);
      setCategories(fresh.categories);
      setErrors({});
      resetSaveState();
    }
  }, [seededAt, step2Row, resetSaveState]);

  const spotCategoryOptions = useMemo(() => {
    const active = activeCodes(
      { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
      SPOT_CATEGORY_GROUP_ID
    ).filter((c) => c.CODE !== 'etc');

    const options = active.map((c) => ({ value: c.CODE, label: c.CODE_NAME }));
    const seen = new Set(options.map((o) => o.value));

    // 기존에 저장돼 있었으나 비활성화된 스팟 분류 코드도 표시 유지
    for (const savedCode of categories) {
      if (savedCode !== 'etc' && !seen.has(savedCode)) {
        seen.add(savedCode);
        options.push({
          value: savedCode,
          label: codeName({ NWD_CODE: codes }, SPOT_CATEGORY_GROUP_ID, savedCode),
        });
      }
    }
    return options;
  }, [codeGroups, codes, categories]);

  const isMinCountDirty = useMemo(() => {
    const parsed = parseCommaIntInput(minCountRaw);
    if (parsed.kind === 'empty') return savedSnapshot.minCount !== null;
    if (parsed.kind === 'valid') return parsed.value !== savedSnapshot.minCount;
    return true;
  }, [minCountRaw, savedSnapshot.minCount]);

  const isDirty =
    canEdit &&
    (isMinCountDirty ||
      startDate !== savedSnapshot.startDate ||
      !sameStringSet(ownerTypes, savedSnapshot.ownerTypes) ||
      !sameStringSet(categories, savedSnapshot.categories));

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange(false);
    };
  }, [onDirtyChange]);

  const clearError = (key: keyof Step2Errors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    resetSaveState();
  };

  // 미리 보기 줄 (기획서 6.22.3절: 입력에 따라 바로 바뀜)
  const previewText = useMemo(() => {
    const startText = startDate ? fmtDate(startDate) : '(적용 시작일 미입력)';
    const orderedOwners = STAT_OWNER_ORDER.filter((o) => ownerTypes.includes(o)).map(
      (o) => STAT_OWNER_LABELS[o]
    );
    const ownerText =
      orderedOwners.length > 0 ? orderedOwners.join(', ') : '(운영 구분 미선택)';

    const selectedCatSet = new Set(categories);
    const orderedCatLabels = spotCategoryOptions
      .filter((opt) => selectedCatSet.has(opt.value))
      .map((opt) => opt.label);
    const catText =
      orderedCatLabels.length > 0 ? orderedCatLabels.join(', ') : '모든 분류';

    const parsedCount = parseCommaIntInput(minCountRaw);
    const countText =
      parsedCount.kind === 'valid' ? String(parsedCount.value) : '-';

    return `통계에서 '적용'을 고르면 ${startText}부터 ${ownerText}·${catText} 제휴처 인증 중 그 인증까지 누적 ${countText}회 미만인 인증을 집계에서 뺍니다.`;
  }, [startDate, ownerTypes, categories, spotCategoryOptions, minCountRaw]);

  const handleSave = () => {
    if (!canEdit) return;
    const nextErrors: Step2Errors = {};

    const parsedCount = parseCommaIntInput(minCountRaw);
    let validCount: number | null = null;
    if (parsedCount.kind === 'empty') {
      nextErrors.minCount = requiredMsg('누적 인증 횟수 기준', 'input');
    } else if (
      parsedCount.kind === 'invalid' ||
      !isValidStep2MinCount(parsedCount.value)
    ) {
      nextErrors.minCount = formatMsg('누적 인증 횟수 기준', '1~100 정수');
    } else {
      validCount = parsedCount.value;
    }

    if (!startDate || !isValidYmdDate(startDate)) {
      nextErrors.startDate = requiredMsg('적용 시작일', 'input');
    }

    const orderedOwners = STAT_OWNER_ORDER.filter((o) => ownerTypes.includes(o));
    if (orderedOwners.length === 0) {
      nextErrors.ownerTypes = requiredMsg('대상 운영 구분', 'select');
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSaveInvalid();
      window.setTimeout(() => {
        if (nextErrors.minCount && minCountRef.current) {
          minCountRef.current.focus();
          const el =
            minCountRef.current.nativeElement ??
            (minCountRef.current as unknown as HTMLElement);
          el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        } else if (nextErrors.startDate && startDateRowRef.current) {
          startDateRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
          startDateRowRef.current.querySelector<HTMLElement>('input')?.focus();
        } else if (nextErrors.ownerTypes && ownerRowRef.current) {
          ownerRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
          ownerRowRef.current.querySelector<HTMLElement>('input')?.focus();
        }
      }, 0);
      return;
    }

    const orderedCategories = spotCategoryOptions
      .map((o) => o.value)
      .filter((code) => categories.includes(code));

    const result = saveStatStep2({
      minCount: validCount as number,
      startDate: startDate as YMD,
      ownerTypes: orderedOwners,
      categories: orderedCategories,
    });

    if (!result.ok) {
      if (result.reason === 'permission') {
        getMessageApi().error('이 작업을 할 권한이 없습니다.');
      } else {
        setSaveInvalid();
      }
      return;
    }

    const nextSnap = buildStep2Snapshot(result.row);
    setSavedSnapshot(nextSnap);
    setMinCountNum(nextSnap.minCount);
    setMinCountRaw(nextSnap.minCount != null ? String(nextSnap.minCount) : '');
    setStartDate(nextSnap.startDate);
    setOwnerTypes(nextSnap.ownerTypes);
    setCategories(nextSnap.categories);
    setErrors({});
    setSaveSaved();
    getMessageApi().success('저장했습니다.');
  };

  return (
    <div className="sta-set-tab-pane">
      <div className="sta-set-step2-card">
        <div className="pg-row">
          <label
            className={`pg-label${canEdit ? ' is-required' : ''}`}
            htmlFor={minCountInputId}
          >
            누적 인증 횟수 기준
          </label>
          <div className="pg-control">
            <div className="sta-set-amt-row">
              <InputNumber<number>
                ref={minCountRef}
                id={minCountInputId}
                aria-label="누적 인증 횟수 기준"
                min={STEP2_COUNT_MIN}
                max={STEP2_COUNT_MAX}
                step={1}
                precision={0}
                controls={false}
                changeOnWheel={false}
                changeOnBlur={false}
                parser={strictStep2CountParser}
                value={minCountNum}
                status={errors.minCount ? 'error' : undefined}
                disabled={!canEdit}
                onKeyDown={handleDigitOnlyKeyDown}
                onInput={(raw) => {
                  setMinCountRaw(raw);
                  clearError('minCount');
                }}
                onChange={(val) => {
                  const next = val == null ? null : Number(val);
                  setMinCountNum(next);
                  setMinCountRaw(next == null ? '' : String(next));
                  clearError('minCount');
                }}
                onPressEnter={() => {
                  setMinCountRaw(minCountNum == null ? '' : String(minCountNum));
                }}
                style={{ width: 110 }}
              />
              <span className="sta-set-unit">회 이상</span>
            </div>
            <div className="pg-hint">
              인증하던 순간까지의 누적 인증 횟수(그 인증 포함)가 이 값 이상이면
              2단계로 봅니다.
            </div>
            {errors.minCount && (
              <div className="pg-error" role="alert">
                {errors.minCount}
              </div>
            )}
          </div>
        </div>

        <div className="pg-row" ref={startDateRowRef}>
          <label
            className={`pg-label${canEdit ? ' is-required' : ''}`}
            htmlFor={startDateInputId}
          >
            적용 시작일
          </label>
          <div className="pg-control">
            <DatePicker
              id={startDateInputId}
              aria-label="적용 시작일"
              format="YYYY-MM-DD"
              disabled={!canEdit}
              value={startDate ? dayjs(startDate, 'YYYYMMDD') : null}
              status={errors.startDate ? 'error' : undefined}
              onChange={(d) => {
                setStartDate(d ? d.format('YYYYMMDD') : null);
                clearError('startDate');
              }}
              style={{ width: 160 }}
            />
            <div className="pg-hint">이 날 이후 인증에만 기준을 적용합니다.</div>
            {errors.startDate && (
              <div className="pg-error" role="alert">
                {errors.startDate}
              </div>
            )}
          </div>
        </div>

        <div className="pg-row" ref={ownerRowRef}>
          <div className={`pg-label${canEdit ? ' is-required' : ''}`}>
            대상 운영 구분
          </div>
          <div className="pg-control">
            <Checkbox.Group
              aria-label="대상 운영 구분"
              disabled={!canEdit}
              value={ownerTypes}
              options={OWNER_OPTIONS}
              onChange={(vals) => {
                setOwnerTypes(vals as StatOwnerType[]);
                clearError('ownerTypes');
              }}
            />
            {errors.ownerTypes && (
              <div className="pg-error" role="alert">
                {errors.ownerTypes}
              </div>
            )}
          </div>
        </div>

        <div className="pg-row">
          <div className="pg-label">대상 스팟 분류</div>
          <div className="pg-control">
            <Checkbox.Group
              aria-label="대상 스팟 분류"
              disabled={!canEdit}
              value={categories}
              options={spotCategoryOptions}
              onChange={(vals) => {
                setCategories(vals.map(String));
                resetSaveState();
              }}
            />
            <div className="pg-hint">비우면 모든 분류를 대상으로 합니다.</div>
          </div>
        </div>

        <div className="sta-set-preview-box" aria-live="polite">
          {previewText}
        </div>

        {canEdit && (
          <FormFooter>
            <SaveButton state={saveBtnState} onClick={handleSave} />
          </FormFooter>
        )}
      </div>
    </div>
  );
}
