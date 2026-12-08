import { Button, DatePicker, Input, Table, Tag, type InputRef } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { confirmUnsaved, getMessageApi, getModalApi } from '../../../app/unsaved';
import { FormFooter } from '../../../components/FormFooter';
import { PartnerNameText } from '../../../components/PartnerNameText';
import { PartnerSearchModal } from '../../../components/PartnerSearchModal';
import { RecordIdRow } from '../../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { YnRadio } from '../../../components/YnRadio';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import { buildContentsMap, partnerDisplayName } from '../../../data/selectors';
import {
  deleteStatProgram,
  hasNonEtcCategory,
  PROGRAM_NAME_DUP_MSG,
  PROGRAM_NAME_MAX_LEN,
  saveStatProgram,
  type ProgramParticipantInput,
} from '../../../data/statSetting';
import type {
  NwdStatProgram,
  NwdStatProgramPartner,
  VjDgtPartner,
  YMD,
  YN,
} from '../../../data/types';
import { fmtNumber } from '../../../lib/format';
import { formatMsg, requiredMsg } from '../../../lib/messages';
import { resolveSpotCategories } from '../../partner/partnerRepo';

type ProgramFormSnapshot = {
  programName: string;
  useYn: YN;
  participants: ProgramParticipantInput[];
};

type ProgramListRow = {
  program: NwdStatProgram;
  activeCount: number;
};

type ParticipantTableRow = {
  partnerId: string;
  startDate: YMD | null;
  partner: VjDgtPartner | null;
};

function buildSnapshotForProgram(
  program: NwdStatProgram | null,
  programPartners: readonly NwdStatProgramPartner[]
): ProgramFormSnapshot {
  if (!program) {
    return {
      programName: '',
      useYn: 'y',
      participants: [],
    };
  }
  const activeRows = programPartners
    .filter((r) => r.PROGRAM_ID === program.PROGRAM_ID && r.USEYN === 'y')
    .map((r) => ({
      partnerId: r.PARTNERID,
      startDate: r.START_DATE,
    }));
  return {
    programName: program.PROGRAM_NAME,
    useYn: program.USEYN,
    participants: activeRows,
  };
}

function isSameSnapshot(a: ProgramFormSnapshot, b: ProgramFormSnapshot): boolean {
  if (a.programName !== b.programName || a.useYn !== b.useYn) return false;
  if (a.participants.length !== b.participants.length) return false;
  for (let i = 0; i < a.participants.length; i++) {
    if (
      a.participants[i].partnerId !== b.participants[i].partnerId ||
      a.participants[i].startDate !== b.participants[i].startDate
    ) {
      return false;
    }
  }
  return true;
}

export type ProgramTabProps = {
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * STA-02 탭 2: 특화프로그램 (기획서 6.22.3절, sta.html STA-02)
 */
export function ProgramTab({ onDirtyChange }: ProgramTabProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const programs = useDb((s) => s.tables.NWD_STAT_PROGRAM);
  const programPartners = useDb((s) => s.tables.NWD_STAT_PROGRAM_PARTNER);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);
  const seededAt = useDb((s) => s.meta.SEEDED_AT);

  const sortedPrograms = useMemo(
    () =>
      [...programs].sort((a, b) =>
        a.PROGRAM_ID < b.PROGRAM_ID ? -1 : a.PROGRAM_ID > b.PROGRAM_ID ? 1 : 0
      ),
    [programs]
  );

  const activeCountByProgram = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of programPartners) {
      if (row.USEYN !== 'y') continue;
      map.set(row.PROGRAM_ID, (map.get(row.PROGRAM_ID) ?? 0) + 1);
    }
    return map;
  }, [programPartners]);

  const listRows = useMemo<ProgramListRow[]>(
    () =>
      sortedPrograms.map((program) => ({
        program,
        activeCount: activeCountByProgram.get(program.PROGRAM_ID) ?? 0,
      })),
    [sortedPrograms, activeCountByProgram]
  );

  const partnerMap = useMemo(
    () => new Map<string, VjDgtPartner>(partners.map((p) => [p.PARTNERID, p])),
    [partners]
  );
  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const initialFirstProgram = sortedPrograms[0] ?? null;

  const [mode, setMode] = useState<'edit' | 'create'>(() =>
    initialFirstProgram ? 'edit' : canEdit ? 'create' : 'edit'
  );
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(
    () => initialFirstProgram?.PROGRAM_ID ?? null
  );
  const [programName, setProgramName] = useState<string>(
    () => initialFirstProgram?.PROGRAM_NAME ?? ''
  );
  const [useYn, setUseYn] = useState<YN>(() => initialFirstProgram?.USEYN ?? 'y');
  const [participants, setParticipants] = useState<ProgramParticipantInput[]>(() =>
    buildSnapshotForProgram(initialFirstProgram, programPartners).participants
  );
  const [savedSnapshot, setSavedSnapshot] = useState<ProgramFormSnapshot>(() =>
    buildSnapshotForProgram(initialFirstProgram, programPartners)
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [partnerModalOpen, setPartnerModalOpen] = useState<boolean>(false);

  const {
    state: saveBtnState,
    setInvalid: setSaveInvalid,
    setSaved: setSaveSaved,
    reset: resetSaveState,
  } = useSaveState();
  const nameInputRef = useRef<InputRef>(null);
  const nameInputId = useId();
  const prevSeededAtRef = useRef(seededAt);

  const selectedProgram = useMemo(
    () =>
      mode === 'edit' && selectedProgramId
        ? programs.find((p) => p.PROGRAM_ID === selectedProgramId) ?? null
        : null,
    [mode, selectedProgramId, programs]
  );

  const applyProgramToForm = useCallback(
    (
      nextMode: 'edit' | 'create',
      program: NwdStatProgram | null,
      allProgramPartners: readonly NwdStatProgramPartner[]
    ) => {
      const snap = buildSnapshotForProgram(
        nextMode === 'edit' ? program : null,
        allProgramPartners
      );
      setMode(nextMode);
      setSelectedProgramId(nextMode === 'edit' ? (program?.PROGRAM_ID ?? null) : null);
      setProgramName(snap.programName);
      setUseYn(snap.useYn);
      setParticipants(snap.participants);
      setSavedSnapshot(snap);
      setNameError(null);
      resetSaveState();
    },
    [resetSaveState]
  );

  // 더미 데이터 초기화 시 첫 프로그램으로 동기화
  useEffect(() => {
    if (prevSeededAtRef.current !== seededAt) {
      prevSeededAtRef.current = seededAt;
      const first = sortedPrograms[0] ?? null;
      applyProgramToForm(
        first ? 'edit' : canEdit ? 'create' : 'edit',
        first,
        programPartners
      );
    }
  }, [seededAt, sortedPrograms, programPartners, canEdit, applyProgramToForm]);

  // 선택 중인 프로그램이 사라진 경우 첫 프로그램으로 복귀
  useEffect(() => {
    if (
      mode === 'edit' &&
      selectedProgramId &&
      !programs.some((p) => p.PROGRAM_ID === selectedProgramId)
    ) {
      const first = sortedPrograms[0] ?? null;
      applyProgramToForm(
        first ? 'edit' : canEdit ? 'create' : 'edit',
        first,
        programPartners
      );
    }
  }, [mode, selectedProgramId, programs, sortedPrograms, programPartners, canEdit, applyProgramToForm]);

  // 수정 권한이 사라지면 팝업 닫고 등록 모드에서 첫 프로그램 보기로 복귀
  useEffect(() => {
    if (!canEdit) {
      if (partnerModalOpen) setPartnerModalOpen(false);
      if (mode === 'create' && sortedPrograms.length > 0) {
        applyProgramToForm('edit', sortedPrograms[0], programPartners);
      }
    }
  }, [canEdit, partnerModalOpen, mode, sortedPrograms, programPartners, applyProgramToForm]);

  const currentSnapshot: ProgramFormSnapshot = useMemo(
    () => ({ programName, useYn, participants }),
    [programName, useYn, participants]
  );

  const isDirty = canEdit && !isSameSnapshot(currentSnapshot, savedSnapshot);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange(false);
    };
  }, [onDirtyChange]);

  const handleSelectProgram = async (program: NwdStatProgram) => {
    if (mode === 'edit' && selectedProgramId === program.PROGRAM_ID) return;
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    applyProgramToForm('edit', program, programPartners);
  };

  const handleClickAddProgram = async () => {
    if (!canEdit) return;
    if (mode === 'create' && !isDirty) return;
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    applyProgramToForm('create', null, programPartners);
    window.setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleAddPartners = (picked: VjDgtPartner[]) => {
    if (!canEdit || picked.length === 0) return;
    const existingSet = new Set(participants.map((p) => p.partnerId));
    const added: ProgramParticipantInput[] = [];
    const etcSkippedNames: string[] = [];

    for (const partner of picked) {
      if (!hasNonEtcCategory(partner.CATEGORY)) {
        etcSkippedNames.push(partnerDisplayName(partner, contentsMap));
        continue;
      }
      if (existingSet.has(partner.PARTNERID)) {
        continue;
      }
      existingSet.add(partner.PARTNERID);
      added.push({ partnerId: partner.PARTNERID, startDate: null });
    }

    if (added.length > 0) {
      setParticipants((prev) => [...prev, ...added]);
      resetSaveState();
    }

    if (etcSkippedNames.length > 0) {
      getMessageApi().warning(
        `'기타' 제휴처는 통계에 들어가지 않아 추가할 수 없습니다: ${etcSkippedNames.join(', ')}`
      );
    }
  };

  const handleStartDateChange = (partnerId: string, nextDate: YMD | null) => {
    if (!canEdit) return;
    setParticipants((prev) =>
      prev.map((item) =>
        item.partnerId === partnerId ? { ...item, startDate: nextDate } : item
      )
    );
    resetSaveState();
  };

  const handleRemoveParticipant = (partnerId: string) => {
    if (!canEdit) return;
    setParticipants((prev) => prev.filter((item) => item.partnerId !== partnerId));
    resetSaveState();
  };

  const handleSave = () => {
    if (!canEdit) return;
    const trimmed = programName.trim();

    if (!trimmed) {
      setNameError(requiredMsg('프로그램명', 'input'));
      setSaveInvalid();
      window.setTimeout(() => nameInputRef.current?.focus(), 0);
      return;
    }
    if (trimmed.length > PROGRAM_NAME_MAX_LEN) {
      setNameError(formatMsg('프로그램명', `${PROGRAM_NAME_MAX_LEN}자 이내`));
      setSaveInvalid();
      window.setTimeout(() => nameInputRef.current?.focus(), 0);
      return;
    }

    if (useYn === 'y') {
      const currentId = mode === 'edit' ? selectedProgramId : null;
      const dup = useDb
        .getState()
        .tables.NWD_STAT_PROGRAM.some(
          (p) =>
            p.USEYN === 'y' &&
            p.PROGRAM_ID !== currentId &&
            p.PROGRAM_NAME.trim() === trimmed
        );
      if (dup) {
        setNameError(PROGRAM_NAME_DUP_MSG);
        setSaveInvalid();
        window.setTimeout(() => nameInputRef.current?.focus(), 0);
        return;
      }
    }

    const result = saveStatProgram({
      programId: mode === 'edit' ? selectedProgramId : null,
      programName: trimmed,
      useYn,
      participants,
    });

    if (!result.ok) {
      if (result.reason === 'nameDup') {
        setNameError(PROGRAM_NAME_DUP_MSG);
        setSaveInvalid();
        window.setTimeout(() => nameInputRef.current?.focus(), 0);
      } else if (result.reason === 'nameRequired') {
        setNameError(requiredMsg('프로그램명', 'input'));
        setSaveInvalid();
        window.setTimeout(() => nameInputRef.current?.focus(), 0);
      } else if (result.reason === 'nameTooLong') {
        setNameError(formatMsg('프로그램명', `${PROGRAM_NAME_MAX_LEN}자 이내`));
        setSaveInvalid();
        window.setTimeout(() => nameInputRef.current?.focus(), 0);
      } else if (result.reason === 'permission') {
        getMessageApi().error('이 작업을 할 권한이 없습니다.');
      } else {
        getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
      }
      return;
    }

    const latestProgramPartners = useDb.getState().tables.NWD_STAT_PROGRAM_PARTNER;
    const nextSnap = buildSnapshotForProgram(result.program, latestProgramPartners);
    setMode('edit');
    setSelectedProgramId(result.program.PROGRAM_ID);
    setProgramName(nextSnap.programName);
    setUseYn(nextSnap.useYn);
    setParticipants(nextSnap.participants);
    setSavedSnapshot(nextSnap);
    setNameError(null);
    setSaveSaved();
    getMessageApi().success('저장했습니다.');
  };

  const handleDelete = () => {
    if (!canEdit || mode !== 'edit' || !selectedProgramId) return;

    getModalApi().confirm({
      title: null,
      icon: null,
      content:
        '이 프로그램을 삭제합니다. 통계의 특화프로그램 필터와 섹션에서 빠집니다.',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const result = deleteStatProgram(selectedProgramId);
        if (!result.ok) {
          if (result.reason === 'permission') {
            getMessageApi().error('이 작업을 할 권한이 없습니다.');
          } else {
            getMessageApi().error('삭제할 프로그램을 찾을 수 없습니다.');
          }
          return;
        }
        const latestProgramPartners =
          useDb.getState().tables.NWD_STAT_PROGRAM_PARTNER;
        applyProgramToForm('edit', result.program, latestProgramPartners);
        getMessageApi().success('삭제했습니다.');
      },
    });
  };

  const listColumns: ColumnsType<ProgramListRow> = useMemo(
    () => [
      {
        title: '프로그램명',
        key: 'name',
        align: 'left',
        render: (_val, row) => row.program.PROGRAM_NAME,
      },
      {
        title: '참여업체',
        key: 'count',
        width: 82,
        align: 'right',
        render: (_val, row) => fmtNumber(row.activeCount),
      },
      {
        title: '사용여부',
        key: 'useYn',
        width: 78,
        align: 'center',
        render: (_val, row) => <YnTag value={row.program.USEYN} />,
      },
    ],
    []
  );

  const participantRows = useMemo<ParticipantTableRow[]>(
    () =>
      participants.map((item) => ({
        partnerId: item.partnerId,
        startDate: item.startDate,
        partner: partnerMap.get(item.partnerId) ?? null,
      })),
    [participants, partnerMap]
  );

  const participantColumns: ColumnsType<ParticipantTableRow> = useMemo(() => {
    const cols: ColumnsType<ParticipantTableRow> = [
      {
        title: '제휴처명',
        key: 'displayName',
        align: 'left',
        render: (_val, row) =>
          row.partner ? (
            <PartnerNameText
              partner={row.partner}
              contentsMap={contentsMap}
              inactive={row.partner.USEYN === 'n'}
            />
          ) : (
            row.partnerId
          ),
      },
      {
        title: '스팟 분류',
        key: 'category',
        align: 'left',
        render: (_val, row) => {
          if (!row.partner) return '-';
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
        title: '참여 시작일',
        key: 'startDate',
        width: 164,
        align: 'center',
        render: (_val, row) => {
          const displayName = row.partner
            ? partnerDisplayName(row.partner, contentsMap)
            : row.partnerId;
          return (
            <DatePicker
              aria-label={`${displayName} 참여 시작일`}
              format="YYYY-MM-DD"
              placeholder="처음부터"
              allowClear
              disabled={!canEdit}
              value={row.startDate ? dayjs(row.startDate, 'YYYYMMDD') : null}
              onChange={(d) =>
                handleStartDateChange(
                  row.partnerId,
                  d ? d.format('YYYYMMDD') : null
                )
              }
              style={{ width: 144 }}
            />
          );
        },
      },
    ];

    if (canEdit) {
      cols.push({
        title: '',
        key: 'remove',
        width: 68,
        align: 'center',
        render: (_val, row) => (
          <Button
            size="small"
            onClick={() => handleRemoveParticipant(row.partnerId)}
          >
            빼기
          </Button>
        ),
      });
    }

    return cols;
  }, [contentsMap, codeGroups, codes, canEdit]);

  const excludePartnerIds = useMemo(
    () => participants.map((p) => p.partnerId),
    [participants]
  );

  const formHeading =
    mode === 'create'
      ? '특화프로그램 추가'
      : canEdit
        ? '특화프로그램 수정'
        : '특화프로그램 상세';

  const hasDetail = mode === 'create' || selectedProgram !== null;

  return (
    <div className="sta-set-tab-pane">
      <div className="sta-set-program-split">
        {/* 왼쪽: 프로그램 목록 */}
        <section
          className="sta-set-program-left"
          aria-label="특화프로그램 목록"
        >
          <div className="sta-set-pane-head">
            <div className="sta-set-pane-title">
              프로그램 목록 · 총 <strong>{fmtNumber(listRows.length)}</strong>건
            </div>
            {canEdit && (
              <Button
                type="primary"
                size="small"
                onClick={() => void handleClickAddProgram()}
              >
                프로그램 추가
              </Button>
            )}
          </div>

          <Table<ProgramListRow>
            rowKey={(r) => r.program.PROGRAM_ID}
            size="small"
            bordered
            columns={listColumns}
            dataSource={listRows}
            pagination={false}
            locale={{
              emptyText: (
                <div className="data-table-empty">표시할 데이터가 없습니다.</div>
              ),
            }}
            onRow={(row) => ({
              onClick: () => void handleSelectProgram(row.program),
            })}
            rowClassName={(row) =>
              mode === 'edit' && row.program.PROGRAM_ID === selectedProgramId
                ? 'data-table-row-clickable sta-set-row-selected'
                : 'data-table-row-clickable'
            }
          />
        </section>

        {/* 오른쪽: 프로그램 폼 + 참여업체 */}
        <section
          className="sta-set-program-right"
          aria-label="특화프로그램 상세"
        >
          {hasDetail ? (
            <div className="sta-set-detail-card">
              <div className="sta-set-detail-head">{formHeading}</div>

              <div className="sta-set-detail-body">
                <RecordIdRow
                  label="프로그램 ID"
                  value={mode === 'edit' ? selectedProgramId : null}
                />

                <div className="pg-row">
                  <label
                    className={`pg-label${canEdit ? ' is-required' : ''}`}
                    htmlFor={nameInputId}
                  >
                    프로그램명
                  </label>
                  <div className="pg-control">
                    <Input
                      ref={nameInputRef}
                      id={nameInputId}
                      aria-label="프로그램명"
                      value={programName}
                      maxLength={PROGRAM_NAME_MAX_LEN}
                      disabled={!canEdit}
                      status={nameError ? 'error' : undefined}
                      placeholder="프로그램명 입력 (50자 이내)"
                      onChange={(e) => {
                        setProgramName(e.target.value);
                        if (nameError) setNameError(null);
                        resetSaveState();
                      }}
                      style={{ maxWidth: 420 }}
                    />
                    {nameError && (
                      <div className="pg-error" role="alert">
                        {nameError}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pg-row">
                  <div className="pg-label">사용여부</div>
                  <div className="pg-control">
                    <YnRadio
                      aria-label="사용여부"
                      value={useYn}
                      disabled={!canEdit}
                      onChange={(val) => {
                        setUseYn(val);
                        if (nameError === PROGRAM_NAME_DUP_MSG) {
                          setNameError(null);
                        }
                        resetSaveState();
                      }}
                    />
                  </div>
                </div>

                <div className="sta-set-participant-section">
                  <div className="sta-set-pane-head">
                    <div className="sta-set-pane-title">
                      참여업체 <strong>{fmtNumber(participants.length)}</strong>곳
                    </div>
                    {canEdit && (
                      <Button
                        size="small"
                        onClick={() => setPartnerModalOpen(true)}
                      >
                        제휴처 추가
                      </Button>
                    )}
                  </div>

                  <Table<ParticipantTableRow>
                    rowKey="partnerId"
                    size="small"
                    bordered
                    columns={participantColumns}
                    dataSource={participantRows}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{
                      emptyText: (
                        <div className="data-table-empty">
                          표시할 데이터가 없습니다.
                        </div>
                      ),
                    }}
                  />
                </div>

                {canEdit && (
                  <FormFooter
                    left={
                      mode === 'edit' && selectedProgram ? (
                        <Button
                          danger
                          disabled={selectedProgram.USEYN === 'n'}
                          onClick={handleDelete}
                        >
                          삭제
                        </Button>
                      ) : undefined
                    }
                  >
                    <SaveButton state={saveBtnState} onClick={handleSave} />
                  </FormFooter>
                )}
              </div>
            </div>
          ) : (
            <div className="split-detail-empty">
              왼쪽에서 프로그램을 선택하세요.
            </div>
          )}
        </section>
      </div>

      <PartnerSearchModal
        open={partnerModalOpen}
        multiple
        excludeIds={excludePartnerIds}
        onClose={() => setPartnerModalOpen(false)}
        onSelect={handleAddPartners}
      />
    </div>
  );
}
