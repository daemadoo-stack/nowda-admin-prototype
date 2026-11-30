import { Button } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveState = 'idle' | 'invalid' | 'saved';

export type UseSaveStateReturn = {
  state: SaveState;
  setInvalid: () => void;
  setSaved: () => void;
  reset: () => void;
};

/**
 * 저장 버튼 상태 훅 (기획서 4.5절 CR-10, 4.6절)
 * - idle: '저장'
 * - invalid: 'Validation..' (빨간 테두리)
 * - saved: '설정 저장 완료' (2초 뒤 자동 'idle')
 */
export function useSaveState(): UseSaveStateReturn {
  const [state, setState] = useState<SaveState>('idle');
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimer();
    setState('idle');
  }, [clearTimer]);

  const setInvalid = useCallback(() => {
    clearTimer();
    setState('invalid');
  }, [clearTimer]);

  const setSaved = useCallback(() => {
    clearTimer();
    setState('saved');
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setState('idle');
    }, 2000);
  }, [clearTimer]);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  return { state, setInvalid, setSaved, reset };
}

export type SaveButtonProps = {
  state: SaveState;
  onClick?: () => void;
  disabled?: boolean;
  htmlType?: 'button' | 'submit';
  loading?: boolean;
};

export function SaveButton({
  state,
  onClick,
  disabled = false,
  htmlType = 'button',
  loading = false,
}: SaveButtonProps) {
  if (state === 'invalid') {
    return (
      <Button
        danger
        type="default"
        htmlType={htmlType}
        onClick={onClick}
        disabled={disabled}
        loading={loading}
      >
        Validation..
      </Button>
    );
  }

  return (
    <Button
      type="primary"
      htmlType={htmlType}
      onClick={onClick}
      disabled={disabled}
      loading={loading}
    >
      {state === 'saved' ? '설정 저장 완료' : '저장'}
    </Button>
  );
}
