import { useEffect, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { useDb } from '../../data/db';
import { CouponCodeLog } from './CouponCodeLog';
import { CouponForm } from './CouponForm';
import { CouponList } from './CouponList';

type LogReturnTarget =
  | { mode: 'list' }
  | { mode: 'edit'; couponId: string };

type CouponView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; couponId: string }
  | { mode: 'log'; couponId: string; returnTo: LogReturnTarget };

/**
 * PTN-03·PTN-04·PTN-05 제휴처 쿠폰 관리 (목록 ↔ 등록·수정 폼 ↔ 업체 제공 코드 관리 [로그] 전환)
 * - [확정 D-18 Q-PTN-09] PTN-04의 [로그]로 들어가면 [닫기]가 그 쿠폰 수정 화면으로, 목록에서 들어가면 목록(검색 조건·페이지 유지)으로 돌아온다.
 */
export function CouponPage() {
  const perm = usePerm();
  const coupons = useDb((s) => s.tables.VJ_DGT_COUPON);
  const [view, setView] = useState<CouponView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create'
      ? '등록'
      : view.mode === 'edit'
        ? '수정'
        : view.mode === 'log'
          ? '로그'
          : null
  );

  // 수정 권한이 사라지면 등록 화면에서 목록으로 복귀
  useEffect(() => {
    if (!perm.update && view.mode === 'create') {
      setView({ mode: 'list' });
    }
  }, [perm.update, view.mode]);

  // 대상 쿠폰이 사라지면(초기화 등) 목록으로 복귀
  useEffect(() => {
    if (
      (view.mode === 'edit' || view.mode === 'log') &&
      !coupons.some((c) => c.COUPONID === view.couponId)
    ) {
      setView({ mode: 'list' });
    }
  }, [coupons, view]);

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <CouponList
          onCreate={() => setView({ mode: 'create' })}
          onEdit={(couponId) => setView({ mode: 'edit', couponId })}
          onOpenLog={(couponId) =>
            setView({
              mode: 'log',
              couponId,
              returnTo: { mode: 'list' },
            })
          }
        />
      </div>

      {(view.mode === 'create' || view.mode === 'edit') && (
        <CouponForm
          mode={view.mode}
          couponId={view.mode === 'edit' ? view.couponId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newCouponId) =>
            setView({ mode: 'edit', couponId: newCouponId })
          }
          onOpenLog={(couponId) =>
            setView({
              mode: 'log',
              couponId,
              returnTo: { mode: 'edit', couponId },
            })
          }
        />
      )}

      {view.mode === 'log' && (
        <CouponCodeLog
          key={view.couponId}
          couponId={view.couponId}
          onClose={() => setView(view.returnTo)}
        />
      )}
    </>
  );
}
