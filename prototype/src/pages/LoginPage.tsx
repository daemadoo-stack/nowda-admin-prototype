import { Button, Input, Tag } from 'antd';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AUTH_CODE_TTL_SECONDS,
  invalidateAuthCode,
  issueAuthCode,
  MAX_RESEND_COUNT,
  recordLoginLog,
  RESEND_COOLDOWN_SECONDS,
  verifyAuthCode,
} from '../app/authCode';
import { useAuthStore } from '../app/authStore';
import { findMenuIn, getMenuTree, type TopMenuId } from '../app/menu';
import { getPerm, hasTopMenuAccess } from '../app/permission';
import { parseHashMenuId, useTabsStore } from '../app/tabsStore';
import { getMessageApi } from '../app/unsaved';
import { useDb } from '../data/db';
import type { NwdAdminAuthCode } from '../data/types';
import { nowStr } from '../lib/format';
import { maskEmail } from '../lib/masking';

function formatMmSs(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function LoginPage() {
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');

  // Step 1 state
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [idError, setIdError] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Step 2 (CMN-01-S2) state
  const [mfaAdminId, setMfaAdminId] = useState('');
  const [mfaEmail, setMfaEmail] = useState('');
  const [currentAuth, setCurrentAuth] = useState<NwdAdminAuthCode | null>(null);
  const [expireAtMs, setExpireAtMs] = useState(0);
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState(AUTH_CODE_TTL_SECONDS);
  const [cooldownSec, setCooldownSec] = useState(RESEND_COOLDOWN_SECONDS);
  const [resendCount, setResendCount] = useState(0);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const timeoutLoggedRef = useRef(false);

  const isExpired = step === 'mfa' && remainingSec <= 0;
  const resendExhausted = resendCount >= MAX_RESEND_COUNT;

  useEffect(() => {
    if (step !== 'mfa') return;

    const tick = () => {
      const now = Date.now();
      const nextRemaining = Math.max(0, Math.ceil((expireAtMs - now) / 1000));
      const nextCooldown = Math.max(0, Math.ceil((cooldownUntilMs - now) / 1000));
      setRemainingSec(nextRemaining);
      setCooldownSec(nextCooldown);

      if (nextRemaining <= 0 && !timeoutLoggedRef.current) {
        timeoutLoggedRef.current = true;
        recordLoginLog(mfaAdminId, 'timeout');
        setCodeError(null);
      }
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [step, expireAtMs, cooldownUntilMs, mfaAdminId]);

  const handleCredentialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedId = adminId.trim();
    const nextIdErr = trimmedId ? null : '아이디를 입력하세요.';
    const nextPwErr = password ? null : '비밀번호를 입력하세요.';

    setIdError(nextIdErr);
    setPwError(nextPwErr);

    if (nextIdErr || nextPwErr) {
      setFormError(null);
      return;
    }

    const admin = useDb.getState().tables.NWD_ADMIN.find((a) => a.ADMIN_ID === trimmedId);
    if (!admin || admin.PASSWORD !== password) {
      recordLoginLog(trimmedId, 'password_fail');
      setFormError('아이디 또는 비밀번호가 맞지 않습니다.');
      return;
    }

    if (admin.USEYN !== 'y') {
      setFormError('사용이 중지된 계정입니다.');
      return;
    }

    if (!admin.EMAIL || !admin.EMAIL.trim()) {
      setFormError('등록된 이메일이 없습니다. 관리자에게 문의하세요.');
      return;
    }

    // 1단계 통과 → 2단계 '이메일 인증'
    const issued = issueAuthCode(admin.ADMIN_ID);
    const now = Date.now();
    timeoutLoggedRef.current = false;

    setFormError(null);
    setMfaAdminId(admin.ADMIN_ID);
    setMfaEmail(admin.EMAIL);
    setCurrentAuth(issued);
    setExpireAtMs(now + AUTH_CODE_TTL_SECONDS * 1000);
    setCooldownUntilMs(now + RESEND_COOLDOWN_SECONDS * 1000);
    setRemainingSec(AUTH_CODE_TTL_SECONDS);
    setCooldownSec(RESEND_COOLDOWN_SECONDS);
    setResendCount(0);
    setCodeInput('');
    setCodeError(null);
    setStep('mfa');
  };

  const handleCodeChange = (raw: string) => {
    // 앞뒤 공백은 허용하되 실제 입력 문자는 최대 6자까지 유지
    const leadingSpaces = raw.match(/^\s*/)?.[0] ?? '';
    const rest = raw.slice(leadingSpaces.length);
    const trimmed = rest.trimEnd();
    const trailingSpaces = rest.slice(trimmed.length);
    const limited =
      trimmed.length > 6 ? leadingSpaces + trimmed.slice(0, 6) + trailingSpaces : raw;
    setCodeInput(limited);
    if (codeError) setCodeError(null);
  };

  const completeLogin = (loggedInAdminId: string) => {
    const db = useDb.getState();
    const admin = db.tables.NWD_ADMIN.find((a) => a.ADMIN_ID === loggedInAdminId);
    if (!admin) return;

    const targetHashId = parseHashMenuId(window.location.hash);
    const prevLoginAt = admin.LAST_LOGIN_AT;
    const loginAt = nowStr();

    useAuthStore.getState().setSession({
      ADMIN_ID: admin.ADMIN_ID,
      LOGIN_AT: loginAt,
      PREV_LOGIN_AT: prevLoginAt,
      PASSWORD: admin.PASSWORD,
    });

    db.update('NWD_ADMIN', admin.ADMIN_ID, {
      LAST_LOGIN_AT: loginAt,
    });

    const defaultTop: TopMenuId = hasTopMenuAccess(admin.ADMIN_ID, 'nowda')
      ? 'nowda'
      : hasTopMenuAccess(admin.ADMIN_ID, 'system')
        ? 'system'
        : 'nowda';

    const tabs = useTabsStore.getState();
    tabs.resetTabs({ syncHash: false, topMenu: defaultTop });

    if (targetHashId && targetHashId !== 'home') {
      const entry = findMenuIn(getMenuTree(), targetHashId);
      if (!entry) {
        tabs.openTab('home');
        getMessageApi().warning('없는 화면입니다.');
      } else if (!getPerm(admin.ADMIN_ID, targetHashId).read) {
        tabs.openTab('home');
        getMessageApi().warning('이 화면에 접근할 권한이 없습니다.');
      } else {
        tabs.openTab(targetHashId);
      }
    } else {
      tabs.openTab('home');
    }
  };

  const handleMfaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isExpired) return;

    if (!codeInput.trim()) {
      setCodeError('인증번호를 입력하세요.');
      return;
    }

    const result = verifyAuthCode(mfaAdminId, codeInput);
    if (result.ok) {
      completeLogin(mfaAdminId);
      return;
    }

    if (result.reason === 'expired') {
      setRemainingSec(0);
      if (!timeoutLoggedRef.current) {
        timeoutLoggedRef.current = true;
        recordLoginLog(mfaAdminId, 'timeout');
      }
      setCodeError(null);
      return;
    }

    if (result.reason === 'max_fail') {
      setStep('credentials');
      setAdminId(mfaAdminId);
      setPassword('');
      setIdError(null);
      setPwError(null);
      setCodeInput('');
      setCodeError(null);
      setCurrentAuth(null);
      setFormError('인증에 5회 실패했습니다. 다시 로그인하세요.');
      return;
    }

    setCodeError(`인증번호가 맞지 않습니다. (${result.failCnt}/5)`);
  };

  const handleResend = () => {
    if (cooldownSec > 0 || resendExhausted) return;
    const issued = issueAuthCode(mfaAdminId, currentAuth?.CODE_HASH);
    const now = Date.now();
    timeoutLoggedRef.current = false;

    setCurrentAuth(issued);
    setResendCount((prev) => prev + 1);
    setExpireAtMs(now + AUTH_CODE_TTL_SECONDS * 1000);
    setCooldownUntilMs(now + RESEND_COOLDOWN_SECONDS * 1000);
    setRemainingSec(AUTH_CODE_TTL_SECONDS);
    setCooldownSec(RESEND_COOLDOWN_SECONDS);
    setCodeInput('');
    setCodeError(null);
  };

  const handleBackToStart = () => {
    if (currentAuth) {
      invalidateAuthCode(currentAuth.AUTH_ID);
    }
    setStep('credentials');
    setAdminId(mfaAdminId);
    setPassword('');
    setIdError(null);
    setPwError(null);
    setFormError(null);
    setCodeInput('');
    setCodeError(null);
    setCurrentAuth(null);
  };

  const resendButtonLabel =
    !resendExhausted && cooldownSec > 0 ? `재발송 (${cooldownSec}초)` : '재발송';

  return (
    <div className="login-page">
      <div className="login-wrap">
        <div className="login-card">
          <h1 className="login-logo">
            <span className="login-logo-brand">NOWDA</span>{' '}
            <span className="login-logo-sub">나우다 관리자</span>
          </h1>

          {step === 'credentials' ? (
            <form onSubmit={handleCredentialsSubmit} noValidate>
              <div className="login-field">
                <label className="login-label" htmlFor="login-admin-id">
                  아이디
                </label>
                <Input
                  id="login-admin-id"
                  value={adminId}
                  onChange={(e) => {
                    setAdminId(e.target.value);
                    if (idError) setIdError(null);
                    if (formError) setFormError(null);
                  }}
                  status={idError ? 'error' : undefined}
                  placeholder="아이디"
                  autoComplete="username"
                  autoFocus
                />
                {idError && <div className="login-field-error">{idError}</div>}
              </div>

              <div className="login-field">
                <label className="login-label" htmlFor="login-password">
                  비밀번호
                </label>
                <Input.Password
                  id="login-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (pwError) setPwError(null);
                    if (formError) setFormError(null);
                  }}
                  status={pwError ? 'error' : undefined}
                  placeholder="비밀번호"
                  autoComplete="current-password"
                />
                {pwError && <div className="login-field-error">{pwError}</div>}
              </div>

              {formError && (
                <div className="login-form-error" role="alert">
                  {formError}
                </div>
              )}

              <Button type="primary" htmlType="submit" block size="large" className="login-submit">
                로그인
              </Button>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} noValidate>
              <h2 className="mfa-subtitle">이메일 인증</h2>
              <p className="mfa-guide">
                등록된 이메일 {maskEmail(mfaEmail)}로 인증번호를 보냈습니다.
              </p>
              <p className="mfa-timer">
                남은 시간 <strong className={isExpired ? 'is-expired' : ''}>{formatMmSs(remainingSec)}</strong>
              </p>

              <div className="login-field">
                <label className="sr-only" htmlFor="mfa-code">
                  인증번호
                </label>
                <Input
                  id="mfa-code"
                  value={codeInput}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  status={codeError || isExpired ? 'error' : undefined}
                  placeholder="인증번호 6자리(숫자·영문 소문자)"
                  autoComplete="one-time-code"
                  autoFocus
                />
                {isExpired ? (
                  <div className="login-field-error" role="alert">
                    인증 시간이 지났습니다. 인증번호를 다시 받으세요.
                  </div>
                ) : (
                  codeError && (
                    <div className="login-field-error" role="alert">
                      {codeError}
                    </div>
                  )
                )}
              </div>

              <Button
                type="primary"
                htmlType="submit"
                block
                size="large"
                disabled={isExpired}
                className="login-submit"
              >
                인증
              </Button>

              <div className="mfa-actions">
                <Button
                  type="default"
                  onClick={handleResend}
                  disabled={cooldownSec > 0 || resendExhausted}
                >
                  {resendButtonLabel}
                </Button>
                <Button type="default" onClick={handleBackToStart}>
                  처음으로
                </Button>
              </div>
            </form>
          )}
        </div>

        {step === 'mfa' && currentAuth && (
          <div className="mfa-mock-box" data-testid="mock-auth-code-box">
            <Tag color="orange" className="mfa-mock-tag">
              프로토타입 전용
            </Tag>
            <span className="mfa-mock-text">
              모의 발송: 인증번호 <strong>{currentAuth.CODE_HASH}</strong>
            </span>
          </div>
        )}

        <p className="login-footer-note">
          나우다 관리자 프로토타입 · 더미 데이터로 동작합니다(실제 개인정보 없음).
        </p>
      </div>
    </div>
  );
}
