import { LockOutlined } from '@ant-design/icons';
import { Checkbox, Tag } from 'antd';
import { Fragment, useMemo } from 'react';
import { getAllMenus, useMenuTree } from '../../../app/menu';
import {
  getColumnCheckState,
  getTopMenuCheckState,
  toggleCellPerm,
  toggleColumnPerm,
  toggleTopMenuPerm,
  type RolePermMap,
} from '../../../app/permission';

export type PermissionMatrixProps = {
  value: RolePermMap;
  onChange: (next: RolePermMap) => void;
  disabled?: boolean;
};

/**
 * SYS-04 화면별 권한 표 (기획서 6.12절, sys.html SYS-04 #6~#11, Q-SYS-07, D-20)
 * - 동적 메뉴 트리(useMenuTree)에서 행 생성(게시판 메뉴 포함)
 * - 상단 메뉴(굵은 구분 행 + 전체) > 그룹(들여쓴 구분 행, leaf는 생략) > 화면 행
 * - 열: 화면 ID, 화면명(개인정보 자물쇠 + '개인정보' 태그), 조회, 수정, 다운로드
 */
export function PermissionMatrix({
  value,
  onChange,
  disabled = false,
}: PermissionMatrixProps) {
  const menuTree = useMenuTree();
  const allMenus = useMemo(() => getAllMenus(menuTree), [menuTree]);

  const readCol = getColumnCheckState(value, 'read', allMenus);
  const updateCol = getColumnCheckState(value, 'update', allMenus);
  const downloadCol = getColumnCheckState(value, 'download', allMenus);

  return (
    <div className="perm-matrix-wrap">
      <table className="perm-matrix-table">
        <colgroup>
          <col style={{ width: 112 }} />
          <col />
          <col style={{ width: 110 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 110 }} />
        </colgroup>
        <thead>
          <tr>
            <th>화면 ID</th>
            <th className="perm-th-name">화면명</th>
            <th className="perm-th-check">
              <div className="perm-head-cell">
                <span>조회</span>
                <Checkbox
                  checked={readCol.checked}
                  indeterminate={readCol.indeterminate}
                  disabled={disabled}
                  aria-label="조회 전체"
                  onChange={(e) =>
                    onChange(toggleColumnPerm(value, 'read', e.target.checked, allMenus))
                  }
                >
                  전체
                </Checkbox>
              </div>
            </th>
            <th className="perm-th-check">
              <div className="perm-head-cell">
                <span>수정</span>
                <Checkbox
                  checked={updateCol.checked}
                  indeterminate={updateCol.indeterminate}
                  disabled={disabled}
                  aria-label="수정 전체"
                  onChange={(e) =>
                    onChange(toggleColumnPerm(value, 'update', e.target.checked, allMenus))
                  }
                >
                  전체
                </Checkbox>
              </div>
            </th>
            <th className="perm-th-check">
              <div className="perm-head-cell">
                <span>다운로드</span>
                <Checkbox
                  checked={downloadCol.checked}
                  indeterminate={downloadCol.indeterminate}
                  disabled={disabled}
                  aria-label="다운로드 전체"
                  onChange={(e) =>
                    onChange(toggleColumnPerm(value, 'download', e.target.checked, allMenus))
                  }
                >
                  전체
                </Checkbox>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          {menuTree.map((top) => {
            const topState = getTopMenuCheckState(value, top.id, menuTree);
            return (
              <Fragment key={top.id}>
                <tr className="perm-row-top" data-top-menu={top.id}>
                  <td colSpan={5}>
                    <div className="perm-top-cell">
                      <span>{top.label}</span>
                      <Checkbox
                        checked={topState.checked}
                        indeterminate={topState.indeterminate}
                        disabled={disabled}
                        aria-label={`${top.label} 전체`}
                        onChange={(e) =>
                          onChange(toggleTopMenuPerm(value, top.id, e.target.checked, menuTree))
                        }
                      >
                        전체
                      </Checkbox>
                    </div>
                  </td>
                </tr>

                {top.groups.map((group) => (
                  <Fragment key={group.id}>
                    {!group.leaf && (
                      <tr className="perm-row-group">
                        <td colSpan={5}>{group.label}</td>
                      </tr>
                    )}

                    {group.items.map((item) => {
                      const cell = value[item.id] ?? {
                        read: false,
                        update: false,
                        download: false,
                      };
                      return (
                        <tr
                          key={item.id}
                          className="perm-row-screen"
                          data-menu-id={item.id}
                        >
                          <td className="mono-text perm-cell-id">{item.screenId}</td>
                          <td
                            className={
                              group.leaf
                                ? 'perm-cell-name is-leaf'
                                : 'perm-cell-name is-child'
                            }
                          >
                            <span className="perm-name-wrap">
                              <span>{item.label}</span>
                              {item.privacy && (
                                <span className="perm-privacy-badges">
                                  <LockOutlined
                                    className="perm-lock-icon"
                                    aria-label="자물쇠"
                                  />
                                  <Tag className="perm-privacy-tag">개인정보</Tag>
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="perm-cell-check">
                            <Checkbox
                              checked={cell.read}
                              disabled={disabled}
                              aria-label={`${item.label} 조회`}
                              onChange={(e) =>
                                onChange(
                                  toggleCellPerm(value, item, 'read', e.target.checked)
                                )
                              }
                            />
                          </td>
                          <td className="perm-cell-check">
                            {item.caps.update ? (
                              <Checkbox
                                checked={cell.update}
                                disabled={disabled}
                                aria-label={`${item.label} 수정`}
                                onChange={(e) =>
                                  onChange(
                                    toggleCellPerm(value, item, 'update', e.target.checked)
                                  )
                                }
                              />
                            ) : (
                              <span className="perm-dash">-</span>
                            )}
                          </td>
                          <td className="perm-cell-check">
                            {item.caps.download ? (
                              <Checkbox
                                checked={cell.download}
                                disabled={disabled}
                                aria-label={`${item.label} 다운로드`}
                                onChange={(e) =>
                                  onChange(
                                    toggleCellPerm(
                                      value,
                                      item,
                                      'download',
                                      e.target.checked
                                    )
                                  )
                                }
                              />
                            ) : (
                              <span className="perm-dash">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
