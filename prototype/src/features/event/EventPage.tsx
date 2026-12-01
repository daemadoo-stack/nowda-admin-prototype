import { useEffect, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { useDb } from '../../data/db';
import { EventForm } from './EventForm';
import { EventList } from './EventList';

type EventView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; eventId: string };

/**
 * EVT-01·EVT-02 나우다 이벤트 관리 (목록 ↔ 등록·수정 폼 전환)
 */
export function EventPage() {
  const perm = usePerm();
  const events = useDb((s) => s.tables.VJ_DGT_EVENT);
  const [view, setView] = useState<EventView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create' ? '등록' : view.mode === 'edit' ? '수정' : null
  );

  // 수정 권한이 사라지면 등록 화면에서 목록으로 복귀
  useEffect(() => {
    if (!perm.update && view.mode === 'create') {
      setView({ mode: 'list' });
    }
  }, [perm.update, view.mode]);

  // 수정 중인 이벤트가 사라지면 목록으로 복귀
  useEffect(() => {
    if (
      view.mode === 'edit' &&
      !events.some((e) => e.EVENTID === view.eventId)
    ) {
      setView({ mode: 'list' });
    }
  }, [events, view]);

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <EventList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(eventId) => setView({ mode: 'edit', eventId })}
        />
      </div>

      {view.mode !== 'list' && (
        <EventForm
          mode={view.mode}
          eventId={view.mode === 'edit' ? view.eventId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newEventId) => setView({ mode: 'edit', eventId: newEventId })}
        />
      )}
    </>
  );
}
