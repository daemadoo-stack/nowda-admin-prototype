import { Alert, Button, Card, Radio, Select, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { useTabsStore } from '../../../app/tabsStore';
import { confirmUnsaved, getMessageApi, getModalApi } from '../../../app/unsaved';
import { useDb } from '../../../data/db';
import { runIntegrityChecks, type IntegrityCheckResult } from '../../../data/integrity';
import { runDailyMemberStat } from '../../../data/queries/memberDailyStat';
import { pkOf, TABLE_META, TABLE_ORDER } from '../../../data/tableMeta';
import { ERASED, WITHDRAWN_NAME, type TableName } from '../../../data/types';
import { fmtDateTime, fmtNumber } from '../../../lib/format';
import { maskName, maskPhone } from '../../../lib/masking';

type CountRow = {
  tableName: TableName;
  label: string;
  count: number;
};

type PreviewRow = Record<string, unknown> & { __key: string };

function formatPreviewCell(tableName: TableName, col: string, raw: unknown): string {
  // Q-SYS-16: NWD_ADMIN의 PASSWORD는 ********로 가린다
  if (tableName === 'NWD_ADMIN' && col === 'PASSWORD') {
    return '********';
  }

  if (raw == null) return '';

  // 개인정보 테이블 3종의 이름·연락처 마스킹 (기획서 6.15절, T02 5항, CR-14)
  // 탈퇴 회원 저장값('탈퇴회원'·'*')은 개인 식별 정보가 아니므로 그대로 표시 (기획서 7.9절, T21)
  if (tableName === 'VJ_DGT_RGD_ID') {
    if (col === 'NAME') {
      const s = String(raw);
      return s === WITHDRAWN_NAME ? WITHDRAWN_NAME : maskName(s);
    }
    if (col === 'MOBILE') {
      const s = String(raw);
      return s === ERASED ? ERASED : maskPhone(s);
    }
  } else if (tableName === 'VJ_DGT_COUPON_CODE') {
    if (col === 'USER_NAME') {
      const s = String(raw);
      return s === WITHDRAWN_NAME ? WITHDRAWN_NAME : maskName(s);
    }
  } else if (tableName === 'VJ_DGT_BADGE_ACQUIRE') {
    if (col === 'USER_NAME') {
      const s = String(raw);
      return s === WITHDRAWN_NAME ? WITHDRAWN_NAME : maskName(s);
    }
    if (col === 'USER_PHONE') {
      const s = String(raw);
      return s === ERASED ? ERASED : maskPhone(s);
    }
  }

  if (Array.isArray(raw) || typeof raw === 'object') {
    return JSON.stringify(raw);
  }
  return String(raw);
}

export function DummyDataPage() {
  const tables = useDb((s) => s.tables);
  const meta = useDb((s) => s.meta);
  const perm = usePerm();

  const [integrityResults, setIntegrityResults] = useState<IntegrityCheckResult[] | null>(null);
  const [selectedTable, setSelectedTable] = useState<TableName | null>(null);
  const [previewSlice, setPreviewSlice] = useState<'head' | 'tail'>('head');

  const countRows: CountRow[] = useMemo(
    () =>
      TABLE_ORDER.map((tableName) => ({
        tableName,
        label: TABLE_META[tableName].label,
        count: tables[tableName].length,
      })),
    [tables]
  );

  const countColumns: ColumnsType<CountRow> = useMemo(
    () => [
      {
        title: '테이블명',
        dataIndex: 'tableName',
        key: 'tableName',
        width: 260,
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '설명',
        dataIndex: 'label',
        key: 'label',
      },
      {
        title: '건수',
        dataIndex: 'count',
        key: 'count',
        align: 'right',
        width: 120,
        render: (val: number) => fmtNumber(val),
      },
    ],
    []
  );

  const integrityColumns: ColumnsType<IntegrityCheckResult> = useMemo(
    () => [
      {
        title: '규칙 번호',
        dataIndex: 'id',
        key: 'id',
        width: 100,
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '내용',
        dataIndex: 'desc',
        key: 'desc',
      },
      {
        title: '위반 건수',
        dataIndex: 'count',
        key: 'count',
        align: 'right',
        width: 110,
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '예시 ID',
        dataIndex: 'samples',
        key: 'samples',
        width: 280,
        render: (samples: string[]) =>
          samples.length > 0 ? (
            <span className="mono-text">{samples.join(', ')}</span>
          ) : (
            '-'
          ),
      },
    ],
    []
  );

  const allPassed = useMemo(
    () => integrityResults !== null && integrityResults.every((r) => r.count === 0),
    [integrityResults]
  );

  const violationRuleCount = useMemo(
    () => (integrityResults ? integrityResults.filter((r) => r.count > 0).length : 0),
    [integrityResults]
  );

  const handleRunIntegrity = () => {
    setIntegrityResults(runIntegrityChecks(tables));
  };

  const handleRunDailyStat = () => {
    const { created, rerun } = runDailyMemberStat({ rerunYesterday: true });
    if (integrityResults !== null) {
      setIntegrityResults(runIntegrityChecks(useDb.getState().tables));
    }
    getMessageApi().success(
      `일별 회원 집계를 실행했습니다(새로 집계 ${created}일, 다시 집계 ${rerun}일).`
    );
  };

  const tableOptions = useMemo(
    () =>
      TABLE_ORDER.map((tableName) => ({
        value: tableName,
        label: `${tableName} — ${TABLE_META[tableName].label} (${fmtNumber(tables[tableName].length)}건)`,
      })),
    [tables]
  );

  const previewData = useMemo(() => {
    if (!selectedTable) return null;
    const allRows = tables[selectedTable];
    const sliced = previewSlice === 'tail' ? allRows.slice(-20) : allRows.slice(0, 20);
    const colKeys =
      sliced.length > 0 ? Object.keys(sliced[0] as Record<string, unknown>) : [];

    const columns: ColumnsType<PreviewRow> = colKeys.map((col) => ({
      title: col,
      dataIndex: col,
      key: col,
      render: (raw: unknown) => {
        const text = formatPreviewCell(selectedTable, col, raw);
        return (
          <span className="dummy-cell-ellipsis" title={text}>
            {text}
          </span>
        );
      },
    }));

    const dataSource: PreviewRow[] = sliced.map((row, idx) => ({
      ...(row as Record<string, unknown>),
      __key: pkOf(selectedTable, row as never) || `${selectedTable}-${idx}`,
    }));

    return {
      totalCount: allRows.length,
      columns,
      dataSource,
    };
  }, [selectedTable, tables, previewSlice]);

  const handleResetDummy = async () => {
    if (useTabsStore.getState().hasAnyDirty()) {
      const proceed = await confirmUnsaved('close');
      if (!proceed) return;
    }

    getModalApi().confirm({
      title: null,
      icon: null,
      content:
        '모든 변경 내용과 업로드 파일이 지워지고 처음 더미 데이터로 돌아갑니다. 초기화할까요?',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: async () => {
        await useDb.getState().resetAll();
        getMessageApi().success('더미 데이터를 초기화했습니다.');
      },
    });
  };

  return (
    <Card title="더미 데이터 관리" className="dummy-panel-card">
      <div className="dummy-sections">
        <Alert
          type="info"
          showIcon
          message="데이터는 이 브라우저의 IndexedDB에 저장됩니다. 다른 브라우저나 PC와 공유되지 않습니다."
        />

        <div className="dummy-meta-bar">
          <span>
            <strong>시드 기준일</strong> {fmtDateTime(meta.SEEDED_AT)}
          </span>
          <span className="dummy-meta-sep">·</span>
          <span>
            <strong>SEED_VERSION</strong> {meta.SEED_VERSION}
          </span>
        </div>

        <Card size="small" title="테이블별 건수" className="dummy-sub-card">
          <Table<CountRow>
            rowKey="tableName"
            size="small"
            bordered
            pagination={false}
            columns={countColumns}
            dataSource={countRows}
          />
        </Card>

        {perm.update && (
          <div className="dummy-stat-action-bar">
            <Button onClick={handleRunDailyStat}>일별 회원 집계 모의 실행</Button>
            <Tag color="orange" className="dummy-proto-tag">
              프로토타입 전용
            </Tag>
          </div>
        )}

        <Card size="small" className="dummy-sub-card">
          <div
            className={`dummy-integrity-bar${integrityResults !== null ? ' has-results' : ''}`}
          >
            <Button onClick={handleRunIntegrity}>정합성 점검</Button>
            {integrityResults !== null && allPassed && (
              <span className="dummy-integrity-ok">모든 규칙을 통과했습니다.</span>
            )}
            {integrityResults !== null && !allPassed && (
              <span className="dummy-integrity-fail">
                위반 규칙이 {fmtNumber(violationRuleCount)}건 있습니다.
              </span>
            )}
          </div>

          {integrityResults !== null && (
            <Table<IntegrityCheckResult>
              rowKey="id"
              size="small"
              bordered
              pagination={false}
              columns={integrityColumns}
              dataSource={integrityResults}
              rowClassName={(record) => (record.count > 0 ? 'dummy-integrity-bad' : '')}
            />
          )}
        </Card>

        <Card size="small" className="dummy-sub-card">
          <div className="dummy-preview-bar">
            <label htmlFor="dummy-preview-select" className="dummy-preview-label">
              테이블 미리보기
            </label>
            <Select<TableName>
              id="dummy-preview-select"
              placeholder="선택"
              allowClear
              showSearch
              optionFilterProp="label"
              style={{ width: 380 }}
              options={tableOptions}
              value={selectedTable ?? undefined}
              onChange={(val) => {
                setSelectedTable(val ?? null);
                setPreviewSlice('head');
              }}
            />
            {previewData && previewData.totalCount > 20 && (
              <Radio.Group
                size="small"
                optionType="button"
                value={previewSlice}
                onChange={(e) => setPreviewSlice(e.target.value)}
                options={[
                  { value: 'head', label: '앞 20행' },
                  { value: 'tail', label: '끝 20행' },
                ]}
              />
            )}
            <span className="dummy-preview-hint">
              {previewData
                ? `${previewSlice === 'tail' ? '끝' : '앞'} 20행 (전체 ${fmtNumber(previewData.totalCount)}건)`
                : '앞 20행'}
            </span>
          </div>

          {!previewData ? (
            <div className="dummy-preview-empty">테이블을 고르세요.</div>
          ) : previewData.dataSource.length === 0 ? (
            <div className="dummy-preview-empty">표시할 데이터가 없습니다.</div>
          ) : (
            <Table<PreviewRow>
              rowKey="__key"
              size="small"
              bordered
              pagination={false}
              columns={previewData.columns}
              dataSource={previewData.dataSource}
              scroll={{ x: 'max-content' }}
              className="dummy-preview-table"
            />
          )}
        </Card>

        {perm.update && (
          <div className="dummy-reset-bar">
            <Button danger onClick={() => void handleResetDummy()}>
              더미 데이터 초기화
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
