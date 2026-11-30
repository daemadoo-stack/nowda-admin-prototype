import { Modal, message as staticMessage } from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import type { HookAPI as ModalHookAPI } from 'antd/es/modal/useModal';
import { useContext, useEffect } from 'react';
import { useDb } from '../data/db';
import { useAuthStore } from './authStore';
import { MenuContext } from './permission';
import { useTabsStore } from './tabsStore';

let contextualModal: ModalHookAPI | null = null;
let contextualMessage: MessageInstance | null = null;

/** App 루트에서 AntD App.useApp() 인스턴스를 등록해 컨텍스트 경고 없이 사용 */
export function setFeedbackApi(modal: ModalHookAPI, message: MessageInstance): void {
  contextualModal = modal;
  contextualMessage = message;
}

export function getMessageApi(): MessageInstance {
  return contextualMessage ?? staticMessage;
}

export function getModalApi(): { confirm: typeof Modal.confirm } {
  return contextualModal ?? Modal;
}

/**
 * 화면 이동·탭 전환 시 현재 로그인 계정의 유효성 확인 (Q-SYS-06)
 * - 계정이 없거나 사용여부 N이 되었거나 PASSWORD가 로그인 시점 보관값과 다르면
 *   세션·탭을 지우고 로그인 화면으로 보낸다(별도 안내 문구 없음).
 * - EMAIL 변경은 세션을 유지한다.
 */
export function validateSession(): boolean {
  const session = useAuthStore.getState().session;
  if (!session) return false;

  const admin = useDb.getState().tables.NWD_ADMIN.find((a) => a.ADMIN_ID === session.ADMIN_ID);
  if (!admin || admin.USEYN !== 'y' || admin.PASSWORD !== session.PASSWORD) {
    useAuthStore.getState().clearSession();
    useTabsStore.getState().clearForLogout();
    return false;
  }
  return true;
}

/**
 * 탭 본문의 폼이 '저장하지 않은 입력' 여부를 tabsStore에 알린다 (Q-CMN-10, R-10).
 * 언마운트 시 자동으로 false로 정리한다.
 */
export function useUnsavedGuard(dirty: boolean): void {
  const menuId = useContext(MenuContext);
  const setDirty = useTabsStore((s) => s.setDirty);

  useEffect(() => {
    setDirty(menuId, dirty);
  }, [menuId, dirty, setDirty]);

  useEffect(() => {
    return () => {
      setDirty(menuId, false);
    };
  }, [menuId, setDirty]);
}

/**
 * 저장하지 않은 입력이 있을 때 확인 창 표시 (Q-CMN-10, R-10, CR-11)
 * - kind === 'close': "저장하지 않은 내용이 있습니다. 닫을까요?"
 * - kind === 'move': "저장하지 않은 내용이 있습니다. 이동할까요?"
 * - 버튼 오른쪽 정렬: [취소] [확인]
 */
export function confirmUnsaved(kind: 'close' | 'move'): Promise<boolean> {
  const content =
    kind === 'close'
      ? '저장하지 않은 내용이 있습니다. 닫을까요?'
      : '저장하지 않은 내용이 있습니다. 이동할까요?';

  return new Promise<boolean>((resolve) => {
    getModalApi().confirm({
      title: null,
      icon: null,
      content,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}
