import { CloseOutlined, DownOutlined } from '@ant-design/icons';
import { Button, Dropdown, Input, InputNumber, Modal, Radio, Select, Tag } from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType, TableProps } from 'antd/es/table';
import type { InputNumberRef } from 'rc-input-number';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { confirmUnsaved, getMessageApi, getModalApi } from '../../../app/unsaved';
import { DataTable } from '../../../components/DataTable';
import { PartnerNameText } from '../../../components/PartnerNameText';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { SearchBar, SearchItem } from '../../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../../components/YnSelect';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import {
  activeCodes,
  buildContentsMap,
  categoryNames,
  partnerDisplayName,
} from '../../../data/selectors';
import {
  bulkUpdatePartnerOwnerType,
  hasNonEtcCategory,
  parseCommaIntInput,
  parseSpotCategories,
  postpositionEuro,
  saveStatPartner,
  STAT_AMT_MAX,
  STAT_AMT_MIN,
  STAT_OWNER_LABELS,
  STAT_OWNER_ORDER,
  statOwnerLabel,
} from '../../../data/statSetting';
import type { NwdStatPartner, StatOwnerType, VjDgtPartner } from '../../../data/types';
import { includesText } from '../../../lib/filters';
import { fmtDate, fmtNumber } from '../../../lib/format';
import { formatMsg } from '../../../lib/messages';
import { resolveSpotCategories, SPOT_CATEGORY_GROUP_ID } from '../../partner/partnerRepo';

type OwnerFilterValue = 'all' | StatOwnerType | 'none';
type PriceFilterValue = 'all' | 'filled' | 'empty';
type OwnerRadioValue = 'none' | StatOwnerType;

type PartnerAttrRow = {
  partner: VjDgtPartner;
  displayName: string;
  stat: NwdStatPartner | null;
  ownerType: StatOwnerType | null;
  benefitAmt: number | null;
  spendAmt: number | null;
  expectedAmt: number | null;
  hasAnyPrice: boolean;
};

const OWNER_FILTER_OPTIONS: Array<{ value: OwnerFilterValue; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'public', label: '공영' },
  { value: 'private', label: '민영' },
  { value: 'event', label: '행사' },
  { value: 'none', label: '미지정' },
];

const PRICE_FILTER_OPTIONS: Array<{ value: PriceFilterValue; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'filled', label: '입력' },
  { value: 'empty', label: '미입력' },
];

const OWNER_RADIO_OPTIONS: Array<{ value: OwnerRadioValue; label: string }> = [
  { value: 'none', label: '미지정' },
  { value: 'public', label: '공영' },
  { value: 'private', label: '민영' },
  { value: 'event', label: '행사' },
];

const BULK_OWNER_ITEMS: MenuProps['items'] = [
  ...STAT_OWNER_ORDER.map((k) => ({ key: k, label: STAT_OWNER_LABELS[k] })),
  { key: 'none', label: '미지정' },
];

function formatCommaDisplay(value: number | string | undefined): string {
  if (value == null || value === '') return '';
  const str = String(value).replace(/,/g, '');
  if (!/^-?\d+$/.test(str)) return String(value);
  const neg = str.startsWith('-');
  const digits = neg ? str.slice(1) : str;
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return neg ? `-${formatted}` : formatted;
}

function strictAmtParser(displayValue: string | undefined): number {
  const trimmed = (displayValue ?? '').trim();
  if (trimmed === '') return '' as unknown as number;
  const noComma = trimmed.replace(/,/g, '');
  if (!/^\d+$/.test(noComma)) return Number.NaN;
  const num = Number(noComma);
  if (!Number.isSafeInteger(num) || num < STAT_AMT_MIN || num > STAT_AMT_MAX) {
    return Number.NaN;
  }
  return noComma as unknown as number;
}

function handleDigitOnlyKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
  if (e.key.length > 1) return;
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

function isAmtDirty(raw: string, initial: number | null): boolean {
  const parsed = parseCommaIntInput(raw);
  if (parsed.kind === 'empty') return initial !== null;
  if (parsed.kind === 'valid') return parsed.value !== initial;
  return true;
}

function focusInputNumber(ref: InputNumberRef | null): void {
  if (!ref) return;
  ref.focus();
  const el = ref.nativeElement ?? (ref as unknown as HTMLElement);
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
}

type ModalErrors = {
  benefit?: string;
  spend?: string;
  expected?: string;
};

type PartnerAttrModalProps = {
  open: boolean;
  partnerId: string | null;
  canEdit: boolean;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * STA-02-P01 제휴처 통계 속성 팝업 (기획서 6.22.3절, sta.html STA-02-P01)
 */
function PartnerAttrModalBody({
  partnerId,
  canEdit,
  onClose,
  onDirtyChange,
}: Omit<PartnerAttrModalProps, 'open'> & { partnerId: string }) {
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const statPartners = useDb((s) => s.tables.NWD_STAT_PARTNER);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const partner = useMemo(
    () => partners.find((p) => p.PARTNERID === partnerId) ?? null,
    [partners, partnerId]
  );
  const statRow = useMemo(
    () => statPartners.find((r) => r.PARTNERID === partnerId) ?? null,
    [statPartners, partnerId]
  );
  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const [initial] = useState(() => ({
    ownerType: (statRow?.OWNER_TYPE ?? 'none') as OwnerRadioValue,
    benefitAmt: statRow?.BENEFIT_AMT ?? null,
    spendAmt: statRow?.SPEND_AMT ?? null,
    expectedAmt: statRow?.EXPECTED_AMT ?? null,
  }));

  const [ownerType, setOwnerType] = useState<OwnerRadioValue>(initial.ownerType);
  const [benefitNum, setBenefitNum] = useState<number | null>(initial.benefitAmt);
  const [benefitRaw, setBenefitRaw] = useState<string>(
    initial.benefitAmt != null ? String(initial.benefitAmt) : ''
  );
  const [spendNum, setSpendNum] = useState<number | null>(initial.spendAmt);
  const [spendRaw, setSpendRaw] = useState<string>(
    initial.spendAmt != null ? String(initial.spendAmt) : ''
  );
  const [expectedNum, setExpectedNum] = useState<number | null>(initial.expectedAmt);
  const [expectedRaw, setExpectedRaw] = useState<string>(
    initial.expectedAmt != null ? String(initial.expectedAmt) : ''
  );
  const [errors, setErrors] = useState<ModalErrors>({});

  const saveState = useSaveState();
  const benefitRef = useRef<InputNumberRef>(null);
  const spendRef = useRef<InputNumberRef>(null);
  const expectedRef = useRef<InputNumberRef>(null);
  const confirmingCloseRef = useRef(false);

  const benefitInputId = useId();
  const spendInputId = useId();
  const expectedInputId = useId();

  const isDirty =
    canEdit &&
    (ownerType !== initial.ownerType ||
      isAmtDirty(benefitRaw, initial.benefitAmt) ||
      isAmtDirty(spendRaw, initial.spendAmt) ||
      isAmtDirty(expectedRaw, initial.expectedAmt));

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange(false);
    };
  }, [onDirtyChange]);

  const clearError = (key: keyof ModalErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    saveState.reset();
  };

  const handleRequestClose = async () => {
    if (confirmingCloseRef.current) return;
    if (isDirty) {
      confirmingCloseRef.current = true;
      try {
        const ok = await confirmUnsaved('close');
        if (!ok) return;
      } finally {
        confirmingCloseRef.current = false;
      }
    }
    onDirtyChange(false);
    onClose();
  };

  const validateAmount = (
    raw: string,
    label: string
  ): { ok: true; value: number | null } | { ok: false; error: string } => {
    const parsed = parseCommaIntInput(raw);
    if (parsed.kind === 'empty') return { ok: true, value: null };
    if (
      parsed.kind === 'invalid' ||
      parsed.value < STAT_AMT_MIN ||
      parsed.value > STAT_AMT_MAX
    ) {
      return { ok: false, error: formatMsg(label, '0~10,000,000 정수') };
    }
    return { ok: true, value: parsed.value };
  };

  const handleSave = () => {
    if (!canEdit || !partner) return;

    const nextErrors: ModalErrors = {};
    const bRes = validateAmount(benefitRaw, '고객혜택 단가');
    if (!bRes.ok) nextErrors.benefit = bRes.error;
    const sRes = validateAmount(spendRaw, '제휴처 소비 단가');
    if (!sRes.ok) nextErrors.spend = sRes.error;
    const eRes = validateAmount(expectedRaw, '예상추정소비 단가');
    if (!eRes.ok) nextErrors.expected = eRes.error;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      saveState.setInvalid();
      window.setTimeout(() => {
        if (nextErrors.benefit) focusInputNumber(benefitRef.current);
        else if (nextErrors.spend) focusInputNumber(spendRef.current);
        else if (nextErrors.expected) focusInputNumber(expectedRef.current);
      }, 0);
      return;
    }

    const result = saveStatPartner({
      partnerId: partner.PARTNERID,
      ownerType: ownerType === 'none' ? null : ownerType,
      benefitAmt: bRes.ok ? bRes.value : null,
      spendAmt: sRes.ok ? sRes.value : null,
      expectedAmt: eRes.ok ? eRes.value : null,
    });

    if (!result.ok) {
      if (result.reason === 'permission') {
        getMessageApi().error('이 작업을 할 권한이 없습니다.');
      } else if (result.reason === 'notfound') {
        getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
      } else {
        saveState.setInvalid();
      }
      return;
    }

    onDirtyChange(false);
    onClose();
    getMessageApi().success('저장했습니다.');
  };

  const spotText = partner
    ? categoryNames({ NWD_CODE: codes }, partner.CATEGORY).join(', ')
    : '';

  return (
    <Modal
      open
      title="제휴처 통계 속성"
      onCancel={() => void handleRequestClose()}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      centered
      width={520}
      footer={
        canEdit ? (
          <div className="modal-footer-right">
            <Button onClick={() => void handleRequestClose()}>취소</Button>
            <SaveButton state={saveState.state} onClick={handleSave} />
          </div>
        ) : (
          <div className="modal-footer-right">
            <Button onClick={() => void handleRequestClose()}>닫기</Button>
          </div>
        )
      }
    >
      <div className="sta-set-modal-form">
        <div className="pg-row">
          <div className="pg-label">제휴처</div>
          <div className="pg-control">
            {partner ? (
              <div className="sta-set-partner-head">
                <PartnerNameText partner={partner} contentsMap={contentsMap} />
                {spotText && <span className="sta-set-muted">{spotText}</span>}
              </div>
            ) : (
              '-'
            )}
          </div>
        </div>

        <div className="pg-row">
          <div className="pg-label">운영 구분</div>
          <div className="pg-control">
            <Radio.Group
              aria-label="운영 구분"
              value={ownerType}
              options={OWNER_RADIO_OPTIONS}
              disabled={!canEdit}
              onChange={(e) => {
                setOwnerType(e.target.value as OwnerRadioValue);
                saveState.reset();
              }}
            />
          </div>
        </div>

        <div className="pg-row">
          <label className="pg-label" htmlFor={benefitInputId}>
            고객혜택 단가
          </label>
          <div className="pg-control">
            <div className="sta-set-amt-row">
              <InputNumber<number>
                ref={benefitRef}
                id={benefitInputId}
                aria-label="고객혜택 단가"
                placeholder="비움"
                min={STAT_AMT_MIN}
                max={STAT_AMT_MAX}
                step={1}
                precision={0}
                controls={false}
                changeOnWheel={false}
                changeOnBlur={false}
                formatter={formatCommaDisplay}
                parser={strictAmtParser}
                value={benefitNum}
                status={errors.benefit ? 'error' : undefined}
                disabled={!canEdit}
                onKeyDown={handleDigitOnlyKeyDown}
                onInput={(raw) => {
                  setBenefitRaw(raw);
                  clearError('benefit');
                }}
                onChange={(val) => {
                  const next = val == null ? null : Number(val);
                  setBenefitNum(next);
                  setBenefitRaw(next == null ? '' : String(next));
                  clearError('benefit');
                }}
                onPressEnter={() => {
                  setBenefitRaw(benefitNum == null ? '' : String(benefitNum));
                }}
                style={{ width: 180 }}
              />
              <span className="sta-set-unit">원</span>
            </div>
            {errors.benefit && (
              <div className="pg-error" role="alert">
                {errors.benefit}
              </div>
            )}
          </div>
        </div>

        <div className="pg-row">
          <label className="pg-label" htmlFor={spendInputId}>
            제휴처 소비 단가
          </label>
          <div className="pg-control">
            <div className="sta-set-amt-row">
              <InputNumber<number>
                ref={spendRef}
                id={spendInputId}
                aria-label="제휴처 소비 단가"
                placeholder="비움"
                min={STAT_AMT_MIN}
                max={STAT_AMT_MAX}
                step={1}
                precision={0}
                controls={false}
                changeOnWheel={false}
                changeOnBlur={false}
                formatter={formatCommaDisplay}
                parser={strictAmtParser}
                value={spendNum}
                status={errors.spend ? 'error' : undefined}
                disabled={!canEdit}
                onKeyDown={handleDigitOnlyKeyDown}
                onInput={(raw) => {
                  setSpendRaw(raw);
                  clearError('spend');
                }}
                onChange={(val) => {
                  const next = val == null ? null : Number(val);
                  setSpendNum(next);
                  setSpendRaw(next == null ? '' : String(next));
                  clearError('spend');
                }}
                onPressEnter={() => {
                  setSpendRaw(spendNum == null ? '' : String(spendNum));
                }}
                style={{ width: 180 }}
              />
              <span className="sta-set-unit">원</span>
            </div>
            {errors.spend && (
              <div className="pg-error" role="alert">
                {errors.spend}
              </div>
            )}
          </div>
        </div>

        <div className="pg-row">
          <label className="pg-label" htmlFor={expectedInputId}>
            예상추정소비 단가
          </label>
          <div className="pg-control">
            <div className="sta-set-amt-row">
              <InputNumber<number>
                ref={expectedRef}
                id={expectedInputId}
                aria-label="예상추정소비 단가"
                placeholder="비움"
                min={STAT_AMT_MIN}
                max={STAT_AMT_MAX}
                step={1}
                precision={0}
                controls={false}
                changeOnWheel={false}
                changeOnBlur={false}
                formatter={formatCommaDisplay}
                parser={strictAmtParser}
                value={expectedNum}
                status={errors.expected ? 'error' : undefined}
                disabled={!canEdit}
                onKeyDown={handleDigitOnlyKeyDown}
                onInput={(raw) => {
                  setExpectedRaw(raw);
                  clearError('expected');
                }}
                onChange={(val) => {
                  const next = val == null ? null : Number(val);
                  setExpectedNum(next);
                  setExpectedRaw(next == null ? '' : String(next));
                  clearError('expected');
                }}
                onPressEnter={() => {
                  setExpectedRaw(expectedNum == null ? '' : String(expectedNum));
                }}
                style={{ width: 180 }}
              />
              <span className="sta-set-unit">원</span>
            </div>
            {errors.expected && (
              <div className="pg-error" role="alert">
                {errors.expected}
              </div>
            )}
          </div>
        </div>

        <p className="sta-set-modal-guide">
          단가 × 사용수로 금액을 추정합니다. 비우면 0원으로 계산합니다.
        </p>
      </div>
    </Modal>
  );
}

export type PartnerAttrTabProps = {
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * STA-02 탭 1: 제휴처 통계 속성 (기획서 6.22.3절, sta.html STA-02)
 */
export function PartnerAttrTab({ onDirtyChange }: PartnerAttrTabProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const statPartners = useDb((s) => s.tables.NWD_STAT_PARTNER);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);
  const seededAt = useDb((s) => s.meta.SEEDED_AT);

  const [nameInput, setNameInput] = useState<string>('');
  const [appliedName, setAppliedName] = useState<string>('');
  const [category, setCategory] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilterValue>('all');
  const [priceFilter, setPriceFilter] = useState<PriceFilterValue>('all');
  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalPartnerId, setModalPartnerId] = useState<string | null>(null);

  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const activeGeneralSpotCodes = useMemo(
    () =>
      activeCodes(
        { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
        SPOT_CATEGORY_GROUP_ID
      ).filter((c) => c.CODE !== 'etc'),
    [codeGroups, codes]
  );

  // 선택 중인 스팟 분류가 비활성화되면 '전체'로 복귀
  useEffect(() => {
    if (
      category !== 'all' &&
      !activeGeneralSpotCodes.some((c) => c.CODE === category)
    ) {
      setCategory('all');
    }
  }, [category, activeGeneralSpotCodes]);

  const spotCategoryOptions = useMemo(
    () => [
      { value: 'all', label: '전체' },
      ...activeGeneralSpotCodes.map((c) => ({ value: c.CODE, label: c.CODE_NAME })),
    ],
    [activeGeneralSpotCodes]
  );

  const statByPartnerId = useMemo(
    () => new Map<string, NwdStatPartner>(statPartners.map((r) => [r.PARTNERID, r])),
    [statPartners]
  );

  // 일반 제휴처('etc'뿐인 곳 제외, 사용여부 N 포함)
  const allGeneralRows = useMemo<PartnerAttrRow[]>(() => {
    return partners
      .filter((p) => hasNonEtcCategory(p.CATEGORY))
      .map((partner) => {
        const stat = statByPartnerId.get(partner.PARTNERID) ?? null;
        const benefitAmt = stat?.BENEFIT_AMT ?? null;
        const spendAmt = stat?.SPEND_AMT ?? null;
        const expectedAmt = stat?.EXPECTED_AMT ?? null;
        return {
          partner,
          displayName: partnerDisplayName(partner, contentsMap),
          stat,
          ownerType: stat?.OWNER_TYPE ?? null,
          benefitAmt,
          spendAmt,
          expectedAmt,
          hasAnyPrice:
            benefitAmt !== null || spendAmt !== null || expectedAmt !== null,
        };
      });
  }, [partners, statByPartnerId, contentsMap]);

  const filteredRows = useMemo(() => {
    const kw = appliedName.trim();
    return allGeneralRows.filter((row) => {
      if (kw && !includesText(row.displayName, kw)) return false;

      if (category !== 'all') {
        const tokens = parseSpotCategories(row.partner.CATEGORY);
        if (!tokens.includes(category)) return false;
      }

      if (ownerFilter !== 'all') {
        if (ownerFilter === 'none') {
          if (row.ownerType !== null) return false;
        } else if (row.ownerType !== ownerFilter) {
          return false;
        }
      }

      if (priceFilter === 'filled' && !row.hasAnyPrice) return false;
      if (priceFilter === 'empty' && row.hasAnyPrice) return false;

      if (useYn !== 'all' && row.partner.USEYN !== useYn) return false;

      return true;
    });
  }, [allGeneralRows, appliedName, category, ownerFilter, priceFilter, useYn]);

  // 검색 결과가 바뀌면 목록에서 빠진 선택 ID 정리
  useEffect(() => {
    const visibleSet = new Set(filteredRows.map((r) => r.partner.PARTNERID));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => visibleSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [filteredRows]);

  // 수정 권한이 사라지면 선택 해제
  useEffect(() => {
    if (!canEdit) {
      setSelectedIds([]);
    }
  }, [canEdit]);

  const handleSearch = () => {
    setAppliedName(nameInput);
  };

  const handleReset = () => {
    setNameInput('');
    setAppliedName('');
    setCategory('all');
    setOwnerFilter('all');
    setPriceFilter('all');
    setUseYn('all');
    setSelectedIds([]);
  };

  const handleBulkOwnerClick = (key: OwnerRadioValue) => {
    if (!canEdit || selectedIds.length === 0) return;
    const nextOwner: StatOwnerType | null = key === 'none' ? null : key;
    const label = statOwnerLabel(nextOwner);
    const count = selectedIds.length;
    const idsSnapshot = [...selectedIds];

    getModalApi().confirm({
      title: null,
      icon: null,
      content: `선택한 ${count}곳의 운영 구분을 '${label}'${postpositionEuro(label)} 바꿉니다.`,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const result = bulkUpdatePartnerOwnerType(idsSnapshot, nextOwner);
        if (!result.ok) {
          if (result.reason === 'permission') {
            getMessageApi().error('이 작업을 할 권한이 없습니다.');
          }
          return;
        }
        setSelectedIds([]);
        getMessageApi().success(`${result.count}곳의 운영 구분을 바꿨습니다.`);
      },
    });
  };

  const rowSelection: TableProps<PartnerAttrRow>['rowSelection'] = useMemo(() => {
    if (!canEdit) return undefined;
    return {
      selectedRowKeys: selectedIds,
      preserveSelectedRowKeys: true,
      onChange: (keys) => {
        setSelectedIds(keys.map(String));
      },
    };
  }, [canEdit, selectedIds]);

  const columns: ColumnsType<PartnerAttrRow> = useMemo(
    () => [
      {
        title: '제휴처명',
        key: 'displayName',
        align: 'left',
        sorter: (a, b) =>
          a.displayName.localeCompare(b.displayName, 'ko') ||
          a.partner.PARTNERID.localeCompare(b.partner.PARTNERID),
        render: (_val, row) => (
          <PartnerNameText partner={row.partner} contentsMap={contentsMap} />
        ),
      },
      {
        title: '스팟 분류',
        key: 'category',
        align: 'left',
        render: (_val, row) => {
          const items = resolveSpotCategories(
            { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
            row.partner.CATEGORY
          );
          if (items.length === 0) return '-';
          return (
            <div className="partner-category-tags">
              {items.map((item) => (
                <Tag
                  key={item.code}
                  style={{ marginInlineEnd: 0 }}
                  className={
                    item.inactive ? 'partner-category-tag-inactive' : undefined
                  }
                >
                  {item.label}
                </Tag>
              ))}
            </div>
          );
        },
      },
      {
        title: '사용여부',
        key: 'useYn',
        width: 84,
        align: 'center',
        render: (_val, row) => <YnTag value={row.partner.USEYN} />,
      },
      {
        title: '운영 구분',
        key: 'ownerType',
        width: 96,
        align: 'center',
        render: (_val, row) =>
          row.ownerType ? (
            STAT_OWNER_LABELS[row.ownerType]
          ) : (
            <span className="sta-set-muted">미지정</span>
          ),
      },
      {
        title: '고객혜택 단가',
        key: 'benefitAmt',
        width: 124,
        align: 'right',
        render: (_val, row) =>
          row.benefitAmt != null ? `${fmtNumber(row.benefitAmt)}원` : '-',
      },
      {
        title: '제휴처 소비 단가',
        key: 'spendAmt',
        width: 132,
        align: 'right',
        render: (_val, row) =>
          row.spendAmt != null ? `${fmtNumber(row.spendAmt)}원` : '-',
      },
      {
        title: '예상추정소비 단가',
        key: 'expectedAmt',
        width: 140,
        align: 'right',
        render: (_val, row) =>
          row.expectedAmt != null ? `${fmtNumber(row.expectedAmt)}원` : '-',
      },
      {
        title: '수정일',
        key: 'changed',
        width: 112,
        align: 'center',
        render: (_val, row) => (row.stat ? fmtDate(row.stat.CHANGED) : '-'),
      },
    ],
    [contentsMap, codeGroups, codes]
  );

  return (
    <div className="sta-set-tab-pane">
      <SearchBar>
        <SearchItem label="제휴처명">
          <Input
            aria-label="제휴처명"
            placeholder="포함 검색"
            allowClear
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onPressEnter={handleSearch}
            onClear={() => {
              setNameInput('');
              setAppliedName('');
            }}
            style={{ width: 180 }}
          />
        </SearchItem>

        <SearchItem label="스팟 분류">
          <Select<string>
            aria-label="스팟 분류"
            value={category}
            options={spotCategoryOptions}
            onChange={setCategory}
            style={{ width: 132 }}
          />
        </SearchItem>

        <SearchItem label="운영 구분">
          <Select<OwnerFilterValue>
            aria-label="운영 구분"
            value={ownerFilter}
            options={OWNER_FILTER_OPTIONS}
            onChange={setOwnerFilter}
            style={{ width: 108 }}
          />
        </SearchItem>

        <SearchItem label="단가 입력">
          <Select<PriceFilterValue>
            aria-label="단가 입력"
            value={priceFilter}
            options={PRICE_FILTER_OPTIONS}
            onChange={setPriceFilter}
            style={{ width: 108 }}
          />
        </SearchItem>

        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} ariaLabel="제휴처 사용여부" />
        </SearchItem>

        <SearchItem>
          <div className="sta-set-search-btns">
            <Button type="primary" onClick={handleSearch}>
              검색
            </Button>
            <Button onClick={handleReset}>초기화</Button>
          </div>
        </SearchItem>
      </SearchBar>

      <div className="sta-set-list-toolbar">
        <div className="data-table-total">
          총 <strong>{fmtNumber(filteredRows.length)}</strong>건
        </div>
        {canEdit && (
          <Dropdown
            menu={{
              items: BULK_OWNER_ITEMS,
              onClick: ({ key }) => handleBulkOwnerClick(key as OwnerRadioValue),
            }}
            trigger={['click']}
            disabled={selectedIds.length === 0}
          >
            <Button disabled={selectedIds.length === 0}>
              운영 구분 일괄 지정 <DownOutlined />
            </Button>
          </Dropdown>
        )}
      </div>

      <DataTable<PartnerAttrRow>
        columns={columns}
        rows={filteredRows}
        rowKey={(row) => row.partner.PARTNERID}
        numbered
        showTotal={false}
        defaultPageSize={20}
        defaultSort={{ columnKey: 'displayName', order: 'ascend' }}
        rowSelection={rowSelection}
        onRowClick={(row) => setModalPartnerId(row.partner.PARTNERID)}
      />

      {modalPartnerId && (
        <PartnerAttrModalBody
          key={`${modalPartnerId}-${seededAt}`}
          partnerId={modalPartnerId}
          canEdit={canEdit}
          onClose={() => {
            setModalPartnerId(null);
            onDirtyChange(false);
          }}
          onDirtyChange={onDirtyChange}
        />
      )}
    </div>
  );
}
