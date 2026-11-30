import { del as idbDel, get as idbGet, keys as idbKeys, set as idbSet } from 'idb-keyval';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { useAuthStore } from '../app/authStore';
import { nowStr } from '../lib/format';
import { buildSeed, SEED_VERSION, type DbMeta } from './seed';
import { pkOf, TABLE_META } from './tableMeta';
import type { DbTables, TableName, TimeAudit } from './types';

export const DB_STORAGE_KEY = 'nowda-admin-db';
const TABS_STORAGE_KEY = 'nowda-admin-tabs';

type AuditKeys = 'OWNER' | 'CREATED' | 'MODIFIER' | 'CHANGED';

export type InsertRow<T extends TableName> = DbTables[T][number] extends TimeAudit
  ? Omit<DbTables[T][number], AuditKeys> &
      Partial<Pick<DbTables[T][number], Extract<AuditKeys, keyof DbTables[T][number]>>>
  : DbTables[T][number];

const resetListeners = new Set<() => void>();

/** resetAll 시 탭 등 외부 상태를 초기화하기 위한 리스너 등록 (순환 참조 방지) */
export function registerOnDbReset(listener: () => void): () => void {
  resetListeners.add(listener);
  return () => {
    resetListeners.delete(listener);
  };
}

function notifyDbReset(): void {
  try {
    window.sessionStorage.removeItem(TABS_STORAGE_KEY);
  } catch {
    // ignore
  }
  resetListeners.forEach((fn) => fn());
}

async function clearUploadedFiles(): Promise<void> {
  const allKeys = await idbKeys();
  const fileKeys = allKeys.filter((k): k is string => typeof k === 'string' && k.startsWith('file:'));
  await Promise.all(fileKeys.map((k) => idbDel(k)));
}

const idbStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const val = await idbGet<string>(name);
    return val ?? null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await idbSet(name, value);
  },
  removeItem: async (name: string): Promise<void> => {
    await idbDel(name);
  },
};

type DbState = {
  tables: DbTables;
  meta: DbMeta;
  hydrated: boolean;
  versionResetNotice: boolean;
  insert: <T extends TableName>(table: T, row: InsertRow<T>) => DbTables[T][number];
  update: <T extends TableName>(
    table: T,
    key: string,
    patch: Partial<DbTables[T][number]>
  ) => DbTables[T][number] | null;
  replaceRows: <T extends TableName>(table: T, rows: DbTables[T]) => void;
  hardDelete: <T extends TableName>(table: T, key: string) => void;
  nextId: (prefix: string, width: number) => string;
  resetAll: () => Promise<void>;
  consumeVersionResetNotice: () => void;
};

const initialSeed = buildSeed();

export const useDb = create<DbState>()(
  persist(
    (set, get) => ({
      tables: initialSeed.tables,
      meta: initialSeed.meta,
      hydrated: false,
      versionResetNotice: false,

      insert: <T extends TableName>(table: T, row: InsertRow<T>): DbTables[T][number] => {
        const tableMeta = TABLE_META[table];
        const now = nowStr();
        const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'system';

        let finalRow: Record<string, unknown> = { ...(row as Record<string, unknown>) };
        if (tableMeta.audit === 'full') {
          finalRow = {
            ...finalRow,
            OWNER: actor,
            MODIFIER: actor,
            CREATED: now,
            CHANGED: now,
          };
        } else if (tableMeta.audit === 'time') {
          finalRow = {
            ...finalRow,
            CREATED: now,
            CHANGED: now,
          };
        }

        const typedRow = finalRow as DbTables[T][number];
        set((state) => ({
          tables: {
            ...state.tables,
            [table]: [...state.tables[table], typedRow],
          },
        }));
        return typedRow;
      },

      update: <T extends TableName>(
        table: T,
        key: string,
        patch: Partial<DbTables[T][number]>
      ): DbTables[T][number] | null => {
        const tableMeta = TABLE_META[table];
        const now = nowStr();
        const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'system';

        let updatedRow: DbTables[T][number] | null = null;
        set((state) => {
          const rows = state.tables[table];
          const nextRows = rows.map((row) => {
            if (pkOf(table, row) !== key) return row;
            let next: Record<string, unknown> = {
              ...(row as Record<string, unknown>),
              ...(patch as Record<string, unknown>),
            };
            if (tableMeta.audit === 'full') {
              next = { ...next, MODIFIER: actor, CHANGED: now };
            } else if (tableMeta.audit === 'time') {
              next = { ...next, CHANGED: now };
            }
            updatedRow = next as DbTables[T][number];
            return updatedRow;
          });
          return {
            tables: {
              ...state.tables,
              [table]: nextRows,
            },
          };
        });
        return updatedRow;
      },

      replaceRows: <T extends TableName>(table: T, rows: DbTables[T]): void => {
        set((state) => ({
          tables: {
            ...state.tables,
            [table]: rows,
          },
        }));
      },

      hardDelete: <T extends TableName>(table: T, key: string): void => {
        if (!TABLE_META[table].hardDelete) {
          throw new Error(`${table} 테이블은 물리 삭제할 수 없습니다.`);
        }
        set((state) => ({
          tables: {
            ...state.tables,
            [table]: state.tables[table].filter((row) => pkOf(table, row) !== key),
          },
        }));
      },

      nextId: (prefix: string, width: number): string => {
        const current = get().meta.seq[prefix] ?? 0;
        const next = current + 1;
        set((state) => ({
          meta: {
            ...state.meta,
            seq: {
              ...state.meta.seq,
              [prefix]: next,
            },
          },
        }));
        return `${prefix}${String(next).padStart(width, '0')}`;
      },

      resetAll: async (): Promise<void> => {
        await clearUploadedFiles();
        const fresh = buildSeed();
        set({
          tables: fresh.tables,
          meta: fresh.meta,
          versionResetNotice: false,
        });
        notifyDbReset();
        await idbSet(
          DB_STORAGE_KEY,
          JSON.stringify({
            state: { tables: fresh.tables, meta: fresh.meta },
            version: 0,
          })
        );
      },

      consumeVersionResetNotice: (): void => {
        set({ versionResetNotice: false });
      },
    }),
    {
      name: DB_STORAGE_KEY,
      storage: createJSONStorage(() => idbStateStorage),
      partialize: (state) => ({
        tables: state.tables,
        meta: state.meta,
      }),
      skipHydration: true,
    }
  )
);

/**
 * 앱 시작 시 1회 실행:
 * 1) ?reset=1 처리 (확인 없이 초기화 + 세션·탭 삭제 + URL에서 ?reset=1 제거)
 * 2) IndexedDB 복원 또는 최초 시드 생성 및 즉시 저장
 * 3) SEED_VERSION 불일치 시 자동 초기화 + 안내 플래그 설정
 */
export async function initDb(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const shouldReset = params.get('reset') === '1';

  if (shouldReset) {
    useAuthStore.getState().clearSession();
    await clearUploadedFiles();
    const fresh = buildSeed();
    useDb.setState({
      tables: fresh.tables,
      meta: fresh.meta,
      hydrated: true,
      versionResetNotice: false,
    });
    notifyDbReset();
    await idbSet(
      DB_STORAGE_KEY,
      JSON.stringify({
        state: { tables: fresh.tables, meta: fresh.meta },
        version: 0,
      })
    );

    params.delete('reset');
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    window.history.replaceState(null, '', cleanUrl);
    return;
  }

  const existingRaw = await idbGet<string>(DB_STORAGE_KEY);
  if (!existingRaw) {
    const fresh = buildSeed();
    useDb.setState({
      tables: fresh.tables,
      meta: fresh.meta,
      hydrated: true,
      versionResetNotice: false,
    });
    await idbSet(
      DB_STORAGE_KEY,
      JSON.stringify({
        state: { tables: fresh.tables, meta: fresh.meta },
        version: 0,
      })
    );
    return;
  }

  await useDb.persist.rehydrate();
  const currentMeta = useDb.getState().meta;
  if (!currentMeta || currentMeta.SEED_VERSION !== SEED_VERSION) {
    await clearUploadedFiles();
    const fresh = buildSeed();
    useDb.setState({
      tables: fresh.tables,
      meta: fresh.meta,
      hydrated: true,
      versionResetNotice: true,
    });
    notifyDbReset();
    await idbSet(
      DB_STORAGE_KEY,
      JSON.stringify({
        state: { tables: fresh.tables, meta: fresh.meta },
        version: 0,
      })
    );
    return;
  }

  useDb.setState({ hydrated: true });
}
