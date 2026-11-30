# 나우다(디지털 관광증) 전용 관리자 프로토타입

로컬 브라우저에서 백엔드 없이 동작하는 나우다 전용 관리자 프로토타입입니다.
**더미 데이터로 동작하며 실제 개인정보·외부 API를 쓰지 않습니다.**

## 설치 및 실행

```bash
# 의존성 설치 (최초 1회)
cd prototype
npm install

# 개발 서버 실행 (http://localhost:5180)
npm run dev

# 형식 검사 + 프로덕션 빌드
npm run build

# 빌드본 미리보기 (http://localhost:5181)
npm run preview

# 형식 검사만 실행
npm run typecheck
```

- 개발 서버 주소: `http://localhost:5180` (포트 5180 고정, 사용 중이면 오류로 종료)

## 더미 관리자 계정 (프로토타입 전용)

모든 로그인은 이메일 2차 인증을 거칩니다. 프로토타입은 실제 메일을 보내지 않고 로그인 화면 아래의 **모의 발송** 상자에 6자리 인증번호를 표시합니다.

| 아이디 | 비밀번호 | 이름 | 이메일(가상) | 권한(ROLE_ID) | 사용여부 | 확인 용도 |
| --- | --- | --- | --- | --- | --- | --- |
| admin | nowda1234! | 시스템관리자 | admin@example.go.kr | 최고관리자(SUPER) | Y | 모든 화면 |
| operator | nowda1234! | 운영담당자 | operator@example.go.kr | 운영자(OPERATOR) | Y | 나우다 관리 전체, 시스템 관리 없음 |
| content | nowda1234! | 콘텐츠담당자 | content@example.go.kr | 콘텐츠 관리자(CONTENT) | Y | 개인정보 화면이 보이지 않음 |
| viewer | nowda1234! | 조회담당자 | viewer@example.go.kr | 조회 전용(VIEWER) | Y | 저장 버튼이 없는 읽기 전용 화면 |
| retired | nowda1234! | 이전담당자 | retired@example.go.kr | 운영자(OPERATOR) | N | 로그인 불가 |
| noemail | nowda1234! | 메일미등록 | (없음) | 콘텐츠 관리자(CONTENT) | Y | 이메일 없는 계정의 로그인 차단 확인 |

## 더미 데이터 저장과 초기화

모든 변경 사항은 브라우저 IndexedDB(`keyval-store` / 키 `nowda-admin-db`)에 저장되어 새로고침·재실행 후에도 유지됩니다.

초기화 방법 3가지:

1. **시스템 관리 > 프로토타입 전용 > 더미 데이터 관리(SYS-07)** 화면의 **[더미 데이터 초기화]** 버튼
2. 헤더 오른쪽 **관리자 이름(권한명)** 메뉴의 **[더미 데이터 초기화]** (SYS-07 수정 권한이 있는 계정만 표시)
3. 브라우저 주소창에 `http://localhost:5180/?reset=1` 입력 (확인 없이 즉시 초기화하고 로그인 화면으로 이동)
