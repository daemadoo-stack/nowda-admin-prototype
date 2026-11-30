import { nowStr } from '../../lib/format';
import type { DbTables } from '../types';
import { buildSystemSeed } from './system';

export const SEED_VERSION = 1;

export type DbMeta = {
  SEED_VERSION: number;
  SEEDED_AT: string;
  seq: Record<string, number>;
};

export function buildSeed(): { tables: DbTables; meta: DbMeta } {
  const seededAt = nowStr();
  const system = buildSystemSeed(seededAt);

  const tables: DbTables = {
    NWD_ADMIN: system.NWD_ADMIN,
    NWD_ROLE: system.NWD_ROLE,
    NWD_ROLE_MENU: system.NWD_ROLE_MENU,
    NWD_CODE_GROUP: system.NWD_CODE_GROUP,
    NWD_CODE: system.NWD_CODE,
    NWD_FILE: [],
    NWD_PRIVACY_LOG: [],
    NWD_ADMIN_AUTH_CODE: [],
    NWD_LOGIN_LOG: [],
    MOCK_VJ_CONTENTS: [],
    VJ_DGT_RGD_ID: [],
    VJ_DGT_RGD_ID_VERIFICATE: [],
    VJ_DGT_RGD_ID_STORE: [],
    VJ_DGT_RGD_ID_APRV_REQ: [],
    VJ_DGT_PARTNERS: [],
    VJ_DGT_COUPON: [],
    VJ_DGT_COUPON_CODE: [],
    VJ_DGT_BADGE_POLICY: [],
    VJ_DGT_BADGE_ACQUIRE: [],
    VJ_DGT_BANNER: [],
    VJ_DGT_THEME_TRAVEL: [],
    VJ_DGT_EVENT: [],
  };

  const meta: DbMeta = {
    SEED_VERSION,
    SEEDED_AT: seededAt,
    seq: {},
  };

  return { tables, meta };
}
