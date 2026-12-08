# 화면설계서 작성 가이드

나우다 관리자 화면설계서(`docs/screens/`)를 이어서 쓰는 사람을 위한 안내입니다. 공통(CMN) 페이지 `cmn.html`이 기준 견본입니다. 다른 그룹 페이지는 이 가이드와 `cmn.html`의 형식을 그대로 따릅니다.

- 기준 문서: `docs/02_기획서.md`(4장 공통 레이아웃, 5장 화면 목록, 6장 화면별 명세, 7장 데이터 구조), `docs/01_현행기능정리.md`, `docs/tasks/T01~T48`(T41~T48은 v1.2 D-44 나우다 통계(확정)의 구현용 초안. T23~T32는 2026-12-02 검증 후속으로 구현·검증을 마쳐 v0.6에 반영. T33은 2026-12-06 작은 수정 묶음. 기획서 1.9절 D-35~D-40은 2026-12-06 추천안대로 확정되어 v0.7에서 해당 화면에 'T34(예정)'·'T35(예정)'·'T36(예정)' 표시와 함께 반영, 1.11절 D-41(저장 버튼 검증 실패 글자 '입력 확인 필요')은 v0.8에서 'T37(예정)'으로 반영, 1.12절 D-42(포인트 부여내역)는 v0.9에서 MEM-04·MEM-04-P01·MEM-04-P02를 추천안으로 그렸고 v1.0에서 사용자 확정안(2026-12-07, Q-PNT-02 다른 안 — MEM-02 등록 구분·상태 포함)으로 고쳐 'T38(예정)'으로 표시, 1.13절 D-43(가입 서약 포인트, 2026-12-07 추천안대로 확정)은 v1.1에 반영해 'T39(예정)'으로 표시 — 그 작업이 통과하기 전까지는 프로토타입과 다를 수 있다), `CLAUDE.md`
- 독자: 2027 고도화 개발사, 구현 담당, 검증 담당
- 이 문서는 공유 링크로도 게시합니다. 아래 '웹 페이지 규칙'을 반드시 지킵니다.

---

## 1. 파일 구조

```
docs/screens/
  index.html          표지·문서 정보·범례·전체 화면 목록·정보구조·화면 흐름·변경 이력
  cmn.html            공통(CMN): CMN-01(+2단계 CMN-01-S2)~03, CMN-P01~P04 + 공통 규칙(CR-01~CR-36) + 공통 부품 표기
  main-evt.html       메인페이지 관리·나우다 이벤트 관리: MAIN-01, MAIN-02, EVT-01, EVT-01-P01, EVT-02
  mem.html            회원 관리: MEM-01, MEM-02, MEM-03, MEM-03-P01, MEM-04, MEM-04-P01, MEM-04-P02 (MEM-04 계열은 v0.9 추가·v1.0 D-42 확정·v1.1 D-43 가입 서약 확정)
  ptn.html            제휴처 관리: PTN-01, PTN-02, PTN-02-P01, PTN-03, PTN-04, PTN-05
  bdg.html            배지 관리: BDG-01, BDG-02, BDG-03
  trm.html            나우다 약관 관리: TRM-01, TRM-01-P01, TRM-02 (v0.4)
  pge.html            페이지 관리: PGE-01, PGE-02, PGE-02-P01~P04 (v0.4)
  sta.html            통계: STA-01, STA-02, STA-02-P01 (v1.2, D-44 확정 — 확정(추천안, 2026-12-08))
  brd.html            게시판: BRD-01, BRD-02(+BRD-02-P01), BRD-03, BRD-04 (v0.4. BRD-01·02는 시스템 관리 소속이지만 여기 둠)
  sys.html            시스템 관리: SYS-01~SYS-09 (SYS-05 안에 SYS-05-P01·P02. SYS-09 개인정보 삭제 내역은 v0.5)
  assets/screens.css  공통 스타일(색 토큰, 문서 틀, 와이어프레임 부품, 번호 주석, 표)
  assets/screens.js   페이지 안 목차의 현재 위치 강조(없어도 문서는 동작)
  README.md           이 가이드
```

| 파일 | 화면 ID(이 순서대로 절을 둔다) | 구현 작업 | 확인 필요 번호 접두사 |
| --- | --- | --- | --- |
| `cmn.html` | CMN-01, CMN-02, CMN-03, CMN-P01, CMN-P02, CMN-P03, CMN-P04 | T01, T03, T04, T23·T26·T37(보완) | `Q-CMN-` |
| `main-evt.html` | MAIN-01, MAIN-02, EVT-01, EVT-01-P01, EVT-02 | T07, T08, T24(보완) | `Q-MAIN-` |
| `mem.html` | MEM-01, MEM-02, MEM-03, MEM-03-P01, MEM-04, MEM-04-P01, MEM-04-P02(v0.9·v1.0·v1.1) | T03, T09, T22, T23·T24(보완), T38·T39(예정) | `Q-MEM-`, `Q-PNT-`(D-42, 2026-12-07 확정, 기획서 1.12절과 같은 번호), `Q-PLG-`(D-43 확정, 기획서 1.13절과 같은 번호) |
| `ptn.html` | PTN-01, PTN-02, PTN-02-P01, PTN-03, PTN-04, PTN-05 | T10~T13, T23~T27(보완) | `Q-PTN-` |
| `bdg.html` | BDG-01, BDG-02, BDG-03 | T14, T15, T24·T26·T28(보완) | `Q-BDG-` |
| `trm.html` | TRM-01, TRM-01-P01, TRM-02 | T16, T23(보완) | `Q-TRM-` |
| `pge.html` | PGE-01, PGE-02, PGE-02-P01, PGE-02-P02, PGE-02-P03, PGE-02-P04 | T18, T20, T29~T32(보완) | `Q-PGE-` |
| `sta.html` | STA-01, STA-02, STA-02-P01 | T41~T48(예정) | `Q-STA-`(D-44 확정, 기획서 1.14절과 같은 번호) |
| `brd.html` | BRD-01, BRD-02(+BRD-02-P01), BRD-03, BRD-04 | T17 | `Q-BRD-` |
| `sys.html` | SYS-01, SYS-02, SYS-03, SYS-04, SYS-05(+SYS-05-P01, SYS-05-P02), SYS-06, SYS-07, SYS-08, SYS-09 | T02, T04~T06, T21 | `Q-SYS-` |

- 파일 이름과 화면 ID는 바꾸지 않습니다. `index.html`이 이미 `{파일}#{화면 ID}`로 링크를 걸어 두었습니다.
- 각 작성자는 **자기 그룹 페이지 하나만** 만듭니다. `index.html`, `cmn.html`, `assets/*`는 고치지 않습니다(아래 10절). 작성 상태 갱신은 조율 담당이 합니다.

---

## 2. 화면 하나를 쓰는 순서

1. **읽기**: 기획서 5.3절에서 그 화면 행(종류·메뉴·개인정보·권한 칸·테이블·명세 절·작업), 6장의 해당 절, 해당 작업 단위(`docs/tasks/Txx_*.md`), `docs/01` 3장의 현행 항목을 읽습니다. 4.4·4.5(권한·공통 규칙)는 `cmn.html`의 CR 표로 확인합니다.
2. **절 골격 복사**: 아래 4절의 마크업을 복사하고 `id`를 화면 ID로 바꿉니다.
3. **화면 정보 표**: 10칸을 기획서 5.3절 값 그대로 채웁니다. 진입 경로는 6장과 `index.html` '메뉴별 화면 전환' 표에서 가져옵니다.
4. **와이어프레임**: 목록·폼 화면은 `cmn.html` CMN-02의 앱 틀을 복사해 본문만 바꿉니다. 팝업은 어두운 바탕(`wf--dim`) 위에 `wf-modal`로 그립니다. 기획서의 항목 순서·버튼 위치를 그대로 옮깁니다.
5. **번호 매기기**: 주요 요소에 번호를 붙입니다(6절 규칙).
6. **번호별 설명 표**: 번호마다 한 행. 5열을 모두 채웁니다(7절).
7. **상태·예외 표**: 빈 목록, 검증 실패, 권한(조회만·다운로드 없음), 마스킹, 확인 창 등 그 화면에 해당하는 것만 씁니다.
8. **확인 필요**: 기획서에 없거나 해석이 갈리는 것은 지어내지 말고 페이지 끝 표에 올리고, 설명 표에서는 `→ Q-xxx-nn`으로 가리킵니다(8절).
9. **목차·그룹 소개 표**: 왼쪽 목차와 페이지 첫머리의 화면 표에 행을 추가합니다.
10. **자기 점검**: 11절 목록을 하나씩 확인합니다.

---

## 3. 페이지 골격

새 그룹 페이지는 아래를 그대로 복사해 시작합니다. `<title>`은 `화면설계서 · {그룹명}` 형식입니다(예: `화면설계서 · 회원 관리`).

```html
<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="claude:viewport-fit-sides" content="cover">
<title>화면설계서 · 회원 관리</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&amp;family=IBM+Plex+Sans+KR:wght@400;500;600;700&amp;display=swap">
<link rel="stylesheet" href="assets/screens.css">
<script src="assets/screens.js" defer></script>
</head>
<body>
<a class="skip" href="#main">본문으로 건너뛰기</a>
<div class="page">

<header class="doc-head">
  <a class="doc-brand" href="index.html">나우다 관리자 화면설계서</a>
  <span class="doc-head-sep">/</span>
  <span class="doc-head-group">회원 관리 (MEM)</span>
  <span class="doc-head-meta">v0.1 · 2026-11-30</span>
</header>

<div class="doc-layout">

<nav class="toc" aria-label="이 페이지 목차" data-toc>
  <p class="toc-title">화면</p>
  <ul>
    <li><a href="#MEM-01"><span class="toc-id">MEM-01</span>발급 회원 관리</a></li>
    <!-- 화면마다 한 줄 -->
  </ul>
  <p class="toc-title">기타</p>
  <ul>
    <li><a href="#questions">확인 필요</a></li>
  </ul>
  <p class="toc-title">문서</p>
  <ul>
    <li><a href="index.html">목차로</a></li>
    <li><a href="cmn.html#rules">공통 규칙</a></li>
    <li><a href="cmn.html#parts">공통 부품 표기</a></li>
  </ul>
</nav>

<main id="main" class="doc-main">

<section class="group-intro" id="top">
  <p class="eyebrow">그룹 페이지 · MEM</p>
  <h1>회원 관리 (MEM)</h1>
  <p class="lead">한두 문장 소개. 공통 규칙은 cmn.html을 참조한다는 점.</p>
  <div class="table-scroll">
  <table class="tbl">
    <thead><tr><th>화면 ID</th><th>화면명</th><th>종류</th><th>개인정보</th><th>구현 작업</th></tr></thead>
    <tbody>
      <tr><td class="mono"><a href="#MEM-01">MEM-01</a></td><td>발급 회원 관리</td><td>화면</td><td>예</td><td>T03</td></tr>
    </tbody>
  </table>
  </div>
</section>

<!-- 화면 절들(4절) -->

<section id="questions" class="sec">
  <h2>확인 필요</h2>
  <!-- 8절 -->
</section>

</main>
</div>

<footer class="doc-foot">
  나우다 관리자 화면설계서 v0.1 · 회원 관리(MEM) · 2026-11-30 · 기준 문서: docs/02_기획서.md, docs/01_현행기능정리.md · 화면의 모든 이름·연락처·ID는 가상의 더미 값입니다.
</footer>

</div>
</body>
</html>
```

- 공통 규칙·공통 부품은 `cmn.html`에만 있습니다. 그룹 페이지에는 다시 쓰지 않고 `cmn.html#CR-08`처럼 링크합니다.

---

## 4. 화면 절 마크업

화면(팝업 포함) 하나 = `<section class="screen" id="{화면 ID}">` 하나. 안의 순서는 **화면 정보 → 와이어프레임 → 번호별 설명 → 상태·예외 → (그 화면의) 확인 필요 링크 줄** 고정입니다.

```html
<section class="screen" id="MEM-01" aria-labelledby="MEM-01-t">
  <header class="screen-head">
    <p class="screen-id">MEM-01</p>
    <h2 id="MEM-01-t">발급 회원 관리</h2>
    <span class="badge badge--kind">화면</span>
    <span class="badge badge--privacy">내부망 전용 · 개인정보</span>   <!-- 개인정보 화면만 -->
  </header>

  <h3>화면 정보</h3>
  <table class="info">
    <tbody>
      <tr><th scope="row">화면 ID</th><td class="mono">MEM-01</td><th scope="row">화면명</th><td>발급 회원 관리</td></tr>
      <tr><th scope="row">종류</th><td>화면</td><th scope="row">메뉴 경로</th><td>나우다 관리 › 회원 관리 › 발급 회원 관리 (member)</td></tr>
      <tr><th scope="row">진입 경로</th><td>좌측 메뉴 '발급 회원 관리' · 주소 <code>#/member</code></td><th scope="row">개인정보</th><td>예</td></tr>
      <tr><th scope="row">권한 칸</th><td><span class="perm"><span>조회 <b class="on">●</b></span><span>수정 <b>–</b></span><span>다운로드 <b class="on">●</b></span></span></td><th scope="row">관련 테이블</th><td><code>VJ_DGT_RGD_ID</code></td></tr>
      <tr><th scope="row">기획서 절</th><td>6.4</td><th scope="row">구현 작업</th><td>T03</td></tr>
    </tbody>
  </table>

  <h3>와이어프레임</h3>
  <figure class="wf-frame">
    <figcaption><b>MEM-01</b> · 어떤 상태를 그렸는지 한 줄</figcaption>
    <div class="wf-scroll" tabindex="0" role="region" aria-label="MEM-01 와이어프레임">
      <div class="wf wf--w1120">
        <!-- 5절 부품으로 그린다 -->
      </div>
    </div>
  </figure>

  <h3>번호별 설명</h3>
  <div class="table-scroll" tabindex="0" role="region" aria-label="MEM-01 번호별 설명">
  <table class="tbl desc">
    <colgroup><col class="c-no"><col class="c-item"><col><col><col class="c-data"></colgroup>
    <thead><tr><th>번호</th><th>영역·항목</th><th>설명</th><th>동작·메시지</th><th>데이터</th></tr></thead>
    <tbody>
      <tr><td><span class="mk">1</span></td><td>등록일</td><td>기간 + 빠른 선택(<a href="cmn.html#CR-07">CR-07</a>). 기본 전체</td><td>바꾸면 바로 반영</td><td><code>VJ_DGT_RGD_ID.CREATED</code></td></tr>
    </tbody>
  </table>
  </div>

  <h3>상태·예외</h3>
  <div class="table-scroll">
  <table class="tbl states">
    <colgroup><col class="c-case"><col></colgroup>
    <thead><tr><th>상태</th><th>화면 동작</th></tr></thead>
    <tbody>
      <tr><td>결과 없음</td><td><span class="msg">표시할 데이터가 없습니다.</span></td></tr>
    </tbody>
  </table>
  </div>
  <p class="screen-q">확인 필요: <a href="#Q-MEM-01">Q-MEM-01</a></p>
</section>
```

### 화면 정보 표 10칸

| 칸 | 쓰는 법 |
| --- | --- |
| 화면 ID / 화면명 | 기획서 5.3절 그대로 |
| 종류 | 화면 / 팝업 / 틀 |
| 메뉴 경로 | `{상단 메뉴} › {그룹} › {메뉴명} ({메뉴 ID})`. 하위 없는 그룹은 그룹 생략. 팝업은 '없음. 띄우는 화면: …' |
| 진입 경로 | 이 화면에 들어오는 모든 길(메뉴, 버튼, 링크, 주소 해시). 다른 페이지 화면은 링크 |
| 개인정보 | 예 / 아니오. '예'면 화면 머리에 `badge--privacy` |
| 권한 칸 | `.perm`으로 조회·수정·다운로드를 `●`(기능 있음) / `–`(없음)로. 공통 팝업은 '띄운 화면을 따름', 한 메뉴 안 하위 화면은 메뉴 권한을 따름 |
| 관련 테이블 | `<code>`로. 화면에서 읽거나 쓰는 테이블 모두 |
| 기획서 절 / 구현 작업 | 6장 절 번호, 관련 1.3 가정·D 결정 / Txx |

### 하위 팝업(5.3 목록에 따로 행이 없는 팝업)

SYS-05-P01·P02처럼 기획서 5.3절에 독립 행이 없는 팝업은 부모 화면 절 안에 `subscreen` 블록으로 씁니다. 블록 안 구성은 화면 절과 같고(정보 표는 생략 가능), 번호는 블록마다 1부터 새로 매깁니다.

```html
  <div class="subscreen" id="SYS-05-P01">
    <div class="subscreen-head">
      <p class="screen-id">SYS-05-P01</p>
      <h3>코드 그룹 입력 팝업</h3>
      <span class="badge badge--kind">팝업</span>
    </div>
    <figure class="wf-frame">…</figure>
    <h4>번호별 설명</h4>
    <div class="table-scroll">…</div>
    <h4>상태·예외</h4>
    <div class="table-scroll">…</div>
  </div>
```

### 그림이 여러 장일 때

같은 화면의 다른 상태(펼친 메뉴, 등록 / 수정, 공통 / 개별 발행, 검증 실패, 읽기 전용 등)가 중요하면 같은 절 안에 `figure.wf-frame`을 더 둡니다. 번호는 첫 그림에 이어서 매기고(예: 21~28), 캡션에 '(번호는 이어짐)'을 적습니다. 작은 상태 여러 개는 `wf-mini-grid` 안에 모읍니다(`cmn.html` CMN-02 두 번째 그림).

---

## 5. 와이어프레임 부품

모든 부품은 `assets/screens.css`에 있습니다. 실제 모양은 `cmn.html`의 CMN-02 그림, '공통 부품 표기' 절, `index.html` '범례'의 표기 견본에서 봅니다.

### 5.1 틀

| 클래스 | 용도 |
| --- | --- |
| `figure.wf-frame` > `figcaption` + `.wf-scroll` > `.wf` | 그림 하나. `.wf-scroll`이 가로 스크롤 상자. `tabindex="0" role="region" aria-label="…"`을 붙인다 |
| `.wf` | 그림 바탕. 최소 폭 960px, 글자 12px |
| `.wf--w1040` / `.wf--w1120` | 넓은 그림(앱 틀 + 열이 많은 표) |
| `.wf--dim` | 팝업용 어두운 바탕. 첫 줄에 `<p class="wf-dim-note">띄운 화면 위에 표시</p>` |
| `.wf--center` + `.wf--h440` | 가운데 정렬(로그인처럼 한 상자) |
| `.wf--free` | 화면이 아닌 견본(최소 폭 없음). 화면 그림에는 쓰지 않는다 |

### 5.2 앱 틀(목록·폼 화면)

`cmn.html` CMN-02 첫 그림의 `<div class="wf-app">…</div>`를 통째로 복사하고 다음만 바꿉니다.

- `.wf-topmenu`의 `is-active`: 그 화면의 상단 메뉴('나우다 관리' / '시스템 관리')
- `.wf-side` 안 `.wf-nav`: 그 상단 메뉴의 그룹. 화면이 속한 그룹은 `wf-nav-group is-open`, 그 화면 메뉴는 `wf-nav-item is-active`. 하위 없는 그룹은 `is-leaf`(활성이면 `is-leaf is-active`). 개인정보 메뉴는 `<span class="wf-lock" role="img" aria-label="자물쇠"></span><span class="wf-tag wf-tag--xs">내부망</span>`
- `.wf-tabs`: '메인' 탭 + 그 화면 탭(`is-active`, 오른쪽에 `<span class="wf-x">×</span>`)
- `.wf-crumb`: `<b>⌂ 홈</b> / {상단 메뉴} / {그룹} / {화면}`
- `.wf-content` 안 본문: `.wf-panel` > `.wf-panel-title`(개인정보면 `<span class="wf-tag wf-tag--on-accent">내부망 전용 · 개인정보</span>`) + `.wf-panel-body`
- 헤더·좌측 메뉴의 번호(①~⑧)는 CMN-02에서 설명했으므로 그룹 페이지에서는 **본문에만** 번호를 붙입니다.
- 화면 하나에 앱 틀 그림은 한 번이면 충분합니다. 같은 화면의 다른 상태는 본문(`.wf-panel`)만 그려도 됩니다.

### 5.3 본문 부품

| 클래스 | 그리는 것 | 대응 컴포넌트(기획서 4.6) |
| --- | --- | --- |
| `.wf-search` > `.wf-search-item` > `.wf-label` + 입력 | 검색 줄(오른쪽 정렬, 세로 구분선) | SearchBar, SearchItem |
| `.wf-input` / `.wf-select` / `.wf-textarea` | 입력·선택·여러 줄. 비어 있음은 빈 상자, 흐린 안내 글자는 `<span class="wf-ph">` | Input, Select |
| 기간 | `<span class="wf-input w-200"><span class="wf-ph">시작일 ~ 종료일</span></span><span class="wf-select w-100">전체</span>` | DateRangeFilter |
| 키워드 | `<span class="wf-select w-100">필드</span><span class="wf-input w-160"></span><span class="wf-btn wf-btn--icon">×</span><span class="wf-btn wf-btn--icon">검색</span>` | KeywordSearch |
| `.wf-btn` (+ `--primary` / `--excel` / `--ok` / `--danger` / `--link` / `--icon` / `--sm` / `--block`) | 버튼. 초록(`--excel`, `--ok`)은 기획서가 초록으로 정한 버튼(엑셀 다운로드, 고향사랑 처리 [확인])에만 | Button, ExcelButton |
| `.wf-total` | 표 위 '총 n건' | DataTable |
| `table.wf-table` (`th`/`td`, `.l` 왼쪽 정렬, `.r` 오른쪽 정렬, `.mono`) | 목록 표. 정렬 열은 머리글에 `▼`/`▲`. 빈 목록은 `<td class="wf-empty">표시할 데이터가 없습니다.</td>` | DataTable |
| `.wf-pager` > (`.wf-label`목록개수 + `.wf-select`) + `.wf-pages`(`is-active`) | 목록개수·페이지 | DataTable |
| `.wf-link` | 파란 링크(마스킹 이름 → CMN-P03 등) | MaskedName |
| `.wf-tag` (+ `--y` / `--n` / `--xs` / `--on-accent`) | 태그. Y는 `--y`(파랑), N은 `--n`(회색) | YnTag |
| `.wf-radio` / `.wf-check` (+ `is-on`, `is-disabled`) | 라디오·체크 상자. 글자를 안에 쓴다: `<span class="wf-radio is-on">Y</span>` | YnRadio |
| `.wf-counter` (+ `is-over`) | 바이트 카운터 `n / 200 byte (한글 66자 / 영문 200자)` | ByteLimitInput |
| `.wf-form` > `.wf-row` > `.wf-th`(+`.wf-req` 필수 *) + `.wf-td` | 등록·수정 폼 행(항목명 왼쪽, 입력 오른쪽) | Form |
| `.wf-field` | 항목명 위·입력 아래 세로 묶음(팝업 안 입력) | Form.Item |
| `.wf-langtabs` > `span`(`is-active`) | 다국어 탭 KO·EN·JP·ZH_CN·ZH_TW | LangTabs |
| `.wf-dragger`, `.wf-img`(`--48` / `--card` / `--wide`) | 이미지 업로드 영역, 이미지 자리 | ImageUpload, StoredImage |
| `.wf-editor` > `.wf-editor-tools` + `.wf-editor-area` + `.wf-editor-foot` | 웹 에디터 | WebEditor |
| `.wf-sortable` > `div`(☰ `.wf-handle` + 내용 + ↑↓ 버튼) | 순서 변경 목록 | SortableList |
| `.wf-desc`(4칸) / `.wf-desc--1`(2칸) — `dl` > `dt` + `dd`, 마지막 칸 채우기 `dd.span3` | 읽기 전용 항목 묶음 | Descriptions |
| `.wf-modal`(+ `--xs` 320 / `--sm` 440 / `--md` 640 / 기본 760) > `.wf-modal-head`(+ `.wf-modal-x`) + `.wf-modal-body` + `.wf-modal-foot` | 팝업·확인 창 | Modal |
| `.wf-menu` > `div`(`.wf-menu-info`, `is-hover`) / `.wf-options` > `div` | 펼침 메뉴 / 펼친 선택지 | Dropdown, Select |
| `.wf-help` / `.wf-error` / `.wf-notice` | 회색 안내 / 빨간 오류 문구 / 노란 안내 | - |
| `.wf-annot` | 그림 설명(실제 화면에 없는 메모, 점선 상자). 예: '10행 중 4행만 그림' | - |
| `.wf-box`, `.wf-title` | 일반 상자, 상자 안 제목 | - |
| `.wf-h`(+ `--nowrap`), `.wf-v`, `.wf-end`, `.wf-between`, `.wf-spacer`, `.wf-grow`, `.w-40`~`.w-320`, `.w-full` | 배치 도우미(가로·세로 묶음, 오른쪽 정렬, 폭) | - |
| `.wf-mini-grid`(3칸) / `.wf-mini-grid--2`(2칸) + `.wf-mini-cap` | 작은 상태 그림 모음과 캡션 | - |

### 5.4 그릴 때 지킬 것

- 실제 관리자 화면처럼 배치합니다: 검색은 오른쪽 정렬, [엑셀 다운로드]는 검색 줄 아래 오른쪽, '총 n건'은 표 위 왼쪽, 목록개수는 표 아래 왼쪽, 페이지 이동은 오른쪽, 등록 버튼 위치는 기획서대로.
- 표는 기획서의 열을 **모두, 같은 순서로** 그립니다. 폭이 모자라면 `wf--w1120`으로 넓히고, 그래도 안 되면 `⋯` 열로 줄이고 `.wf-annot`으로 줄인 열 이름을 적습니다.
- 행은 3~5행이면 충분합니다. 생략은 `.wf-annot`으로 밝힙니다.
- 더미 값은 9절 규칙대로. 진행상태·날짜는 2026-11-30 무렵의 값으로 앞뒤가 맞게 씁니다.
- 와이어프레임 안 `span`에는 `aria-label`을 넣지 않습니다(역할 없는 요소). 그림 전체에 `.wf-scroll`의 `aria-label` 하나면 됩니다. 아이콘 그림은 `role="img" aria-label="…"`.
- 인라인 `style`은 크기·간격(padding, gap, width)만 씁니다. 색은 절대 인라인으로 쓰지 않습니다.

---

## 6. 번호 주석

```html
<span class="mk mk--tl">3</span>   <!-- 요소 왼쪽 위 모서리. 상자·표·버튼·입력·패널·팝업에 -->
<span class="mk mk--in">3</span>   <!-- 칸 안 글자 앞. 글자 줄, 촘촘한 표·항목 묶음(dt, th), '총 n건'에 -->
<span class="mk mk--l">3</span>    <!-- 요소 바로 왼쪽 바깥. 왼쪽에 여백이 있는 줄(로그인 상자 안 등)에 -->
```

- 번호 `span`은 **번호를 붙일 요소의 첫 자식**으로 넣습니다. `.wf` 안의 모든 요소는 위치 기준이 되므로 그 요소에 붙습니다. 단, `ul`·`ol`·`dl`·`table`·`tr` 바로 아래에는 넣을 수 없습니다(HTML 규칙). 이때는 감싸는 `div`를 두거나 `li`·`dt`·`th` 안에 넣습니다.
- 순서: 화면 안에서 위 → 아래, 같은 줄은 왼쪽 → 오른쪽. 따로 그린 그림은 이어지는 번호.
- 그림의 번호와 설명 표의 번호는 1:1입니다. 그림에 있는데 표에 없거나, 표에 있는데 그림에 없으면 안 됩니다.
- 같은 종류가 반복되면(표의 여러 행, 여러 [선택] 버튼) 첫 번째에만 붙입니다.
- 글 안에서 번호를 가리킬 때는 동그라미 숫자(①, ⑮, ㉑)를 씁니다.
- 번호가 글자를 가리면 `mk--in`이나 `mk--l`로 바꿉니다.

---

## 7. 설명 표와 상태 표

### 번호별 설명 5열

| 열 | 쓰는 것 |
| --- | --- |
| 번호 | `<span class="mk">n</span>` |
| 영역·항목 | 화면 글자 그대로(버튼은 `[저장]`). 프로토타입 전용이면 `badge--proto` |
| 설명 | 입력 방식(컴포넌트), **필수**(굵게), 글자 수(`ByteLimitInput 200` = 한글 66자 / 영문 200자), 기본값, 선택지, 표시 형식, 안내문 |
| 동작·메시지 | 누르거나 바꿀 때 결과, 다음 화면, 검증 문구, 확인 창 문구, 권한별 차이(수정 권한이 없으면 숨김 등) |
| 데이터 | `<code>테이블.컬럼</code>`. 같은 테이블이 이어지면 두 번째부터 컬럼만. 화면 전용이면 `-` |

- 화면에 나오는 문구는 기획서 글자 그대로 `<span class="msg">…</span>`에 넣습니다(따옴표는 CSS가 붙임). 문구를 새로 만들지 않습니다.
- 공통 규칙은 반복하지 않고 링크합니다: `(<a href="cmn.html#CR-06">CR-06</a>)`. 공통 팝업은 `<a href="cmn.html#CMN-P02">CMN-P02</a>`.
- 기획서가 확정한 결정에서 온 항목은 표시 없이 쓰고, 출처가 도움이 될 때만 `(D-14②)`처럼 괄호로 적습니다.
- 기획서 1.3의 가정에 기댄 값은 `<span class="badge badge--assume">가정 A-06</span>`을 붙입니다(A-01·A-02는 확인되어 가정 표시를 하지 않음).

### 상태·예외

2열(상태 | 화면 동작). 그 화면에 해당하는 것만 씁니다. 자주 쓰는 행:

- 결과 없음 / 검색 조건이 있을 때만 막히는 동작
- 검증 실패(필수 누락, 글자 수 초과, 형식 오류, 기간 역전) — 문구와 표시 위치
- 조회만 있음(읽기 전용): 숨는 버튼 목록, 읽기 전용 폼. 화면이 크게 달라지면 작은 그림 추가
- 다운로드 권한 없음
- 개인정보 마스킹, 이름 링크 여부
- 확인 창(문구, [확인] 뒤 결과, [취소])
- 저장 뒤 상태(폼에 머묾, 신규 → 수정 모드)
- 프로토타입 전용 동작과 실제 개발(2027)에서 바뀌는 점(기획서 9장)

---

## 8. 확인 필요

페이지 끝 `<section id="questions" class="sec">`에 표로 모읍니다.

```html
<div class="table-scroll" tabindex="0" role="region" aria-label="확인 필요 목록">
<table class="tbl q">
  <colgroup><col class="c-id"><col class="c-screen"><col><col class="c-ref"><col class="c-now"></colgroup>
  <thead><tr><th>번호</th><th>화면</th><th>확인할 내용</th><th>기획서</th><th>현재 그림·임시 처리</th></tr></thead>
  <tbody>
    <tr id="Q-MEM-01"><td class="mono">Q-MEM-01</td><td class="mono">MEM-01</td><td>무엇이 비어 있거나 어떻게 해석이 갈리는지</td><td>6.4</td><td>그림에서 어떻게 그렸는지(또는 '그림 없음')</td></tr>
  </tbody>
</table>
</div>
```

- 번호는 페이지 접두사(1절 표) + 두 자리, 화면 순서대로 매깁니다. 행 `id`를 번호와 같게 둡니다.
- 쓰는 경우: 기획서에 없는 문구·위치·순서·기본값, 두 절이 서로 다른 값, 화면은 있는데 동작이 없는 버튼, 진입 경로가 없는 기능.
- **지어내지 않습니다.** 그림은 가장 보수적인 형태로 그리고, 그렇게 그렸다는 사실을 '현재 그림' 열에 적습니다.
- 공통 결정(R-01~R-11 = `cmn.html` CR-21~CR-31: 필수 누락 문구, 링크 형식, ID 행, 제목·버튼 배치, 검색 방식, 신규 기본값, 다국어 탭 오류, 선택 기간, 빈 목록, 폼 버리기 확인, 순서 변경 막힘)과 겹치는 내용은 확인 필요로 다시 올리지 말고 `cmn.html` 규칙을 링크합니다(예: `<a href="cmn.html#CR-21">CR-21</a>`).
- 여러 그룹에 걸친 공통 질문은 `cmn.html`의 Q-CMN 항목(특히 Q-CMN-14 버튼 글자·순서, Q-CMN-18 폼 안 팝업 버튼 권한, Q-CMN-26 언어 이름·순서)을 링크하고 새로 만들지 않습니다.

---

## 9. 내용 규칙

- **기준**: 기획서가 기준입니다. 이 문서와 기획서가 다르면 기획서를 따르고, 다른 점은 확인 필요에 올립니다. 화면 ID는 기획서 5.2·5.3절 값 그대로.
- **현행 유지**: `docs/01`의 현행 항목·버튼·규칙을 빠짐없이 그립니다.
- **확정 결정**: D-01~D-22는 모두 확정입니다(D-19 약관 관리, D-20 게시판, D-21 페이지 관리, D-22 최고관리자 보호·쿠폰 시드 보완은 v0.4). 그 세부 9건(기획서 1.5절)도 추천안대로 확정되었습니다(2026-12-01). D-07(스팟 분류 필수·목록 열/검색), D-12⑤⑥(본인 계정·마지막 최고관리자 보호), D-14(정합성 보호), D-15(총 n건, ↑↓ 버튼, 쿠폰 제휴처 필터 기본 '전체', 신청 포인트 표시, 쿠폰 위치 안내, 첫 오류 이동)도 **제안 표시 없이** 확정 사양으로 그립니다.
- **v0.5 확정 결정**: D-23 개인정보 삭제 내역(일별 회원 집계, SYS-09)과 세부 6건(기획서 1.6절 = `sys.html` Q-SYS-18~23)도 2026-12-01 사용자가 확정했습니다. Q-SYS-22는 추천안과 다른 안(탈퇴 회원을 MEM-01·MEM-02에 '탈퇴회원'·`*`로 표시)이며, 확인 필요 표에는 '정리됨'으로 적습니다. 탈퇴 회원 표시 화면은 `mem.html` MEM-01 ㉓~㉗.
- **v1.0 확정 결정**: D-42 포인트 부여내역(기획서 1.12절)의 세부 Q-PNT-01~10은 2026-12-07 사용자가 확정했습니다. Q-PNT-02만 다른 안(관리자 방문인증 부여 때 회원 인증 이력 생성 — `mem.html` MEM-02 ⑯~⑳)이고 확인 필요 표에는 '확정: 다른 안'으로 적습니다. MEM-04 계열 화면 머리 배지는 '확정 D-42'(`badge--fixed`)입니다.
- **v1.1 확정**: D-43 가입 서약 포인트(기획서 1.13절, T38 검증 운영 대조)의 세부 Q-PLG-01~04는 2026-12-07 사용자가 모두 추천안대로 확정했습니다. `mem.html` MEM-04 계열과 `sys.html` 공통코드·건수에 반영했고 구현은 T39(예정)입니다. 포인트 유효기간은 사용자 지시(2026-12-07)로 백엔드가 자동 삭제하므로 화면에 그리지 않습니다.
- **언어**: KO·EN·JP·ZH_CN·ZH_TW 5개. 말레이시아어는 어디에도 넣지 않습니다.
- **코드값**: `cmn.html` CR-20 표를 씁니다. 언어 코드명은 운영 확인값(`kr` 한국어, `en` 영어, `jp` 일어, `zh` 중국어_번체, `cn` 중국어_간체), 스팟 분류는 `tour` 관광지, `activity` 체험·레포츠, `food` 식음료, `shopping` 쇼핑·소품샵, `etc` 기타. 언어 선택지의 글자·순서가 기획서 6.1·7.5와 다른 점은 Q-CMN-26으로 가리킵니다.
- **넣지 않는 컬럼·값**: 이벤트 `MAIN_EXPOSEYN`, 이벤트 `DETAIL_TYPE`의 internal, 배너 `LINK_TYPE`, 쿠폰 `LOCATION_CHECKYN`·`LOCATION_RADIUS`·`CONTENTSID`, 제휴처 `TAG`·`QRKEYS`, 고향사랑 `APRV_RJCT_CD`, 테이블 `VJ_DGT_PARTNER_STAT`, 그리고 기획서 7.7절 생략 컬럼. 배지 대상은 `TARGET_PARTNERIDS`(현행 `TARGET_CONTENTSIDS`)로 씁니다. QR 연결은 `VJ_DGT_RGD_ID_STORE.PARTNERID` 기준.
- **삭제**: 실제로 지우는 것은 메인 배너·테마여행의 [삭제]뿐. 나머지 '삭제'는 사용여부 N(CR-12).
- **개인정보 더미 값**
  - 이름은 가상 이름을 마스킹해 씁니다: `홍*동`, `김*`, `E**** C*****`. 마스킹 전 이름은 쓰지 않습니다.
  - 연락처는 `010-****-1234` 형식(뒷자리 가상), 외국인 이메일 회원은 `-`.
  - 회원키·인증 이력 ID는 32자리 가상 16진수(표에서는 `7c2e…b3e6`처럼 줄여도 됨). 그 밖의 ID는 기획서 7.3절 형식(`PTN000012`, `CPN000003`, `APR000000041`, `NWDQR00012`, `CNTS_000000000010231`).
  - 상호는 '지역어 + 업종어' 가상 이름(예: 협재 귤빛카페, 성산 오름체험장), 주소는 '제주시 한림읍 예시로 12'처럼 '예시로'. URL은 `https://example.com/…`만.
  - 관리자는 기획서 3.5절 시험용 계정 이름(시스템관리자, 운영담당자 등)만 씁니다.
  - `참고자료/` 캡처 속 실제 이름·연락처·관리자명은 어디에도 옮기지 않습니다.
- **프로토타입 전용**: 더미 데이터 초기화, 시드, 미구현 자리표시, '내부망 · 프로토타입' 표시 등은 `badge--proto`를 붙입니다.
- **글**: 모두 한국어. 짧고 평이한 문장. 기획서 용어(사용여부, 노출, 표시명, 스팟 분류 등)를 그대로 씁니다.

---

## 10. 웹 페이지 규칙(공유 링크 게시용)

- 각 HTML은 완결된 문서입니다: `<!doctype html>`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, 짧은 `<title>`, `<meta name="claude:viewport-fit-sides" content="cover">`, `assets/screens.css` 링크(3절 골격 그대로).
- 글꼴은 Google Fonts(IBM Plex Sans KR, IBM Plex Mono)만 불러옵니다. 시스템 글꼴 대체 목록은 `screens.css`의 `--font-sans`·`--font-mono`에 있습니다. 그 밖의 외부 스크립트·스타일·이미지는 쓰지 않습니다.
- 색은 `screens.css`의 토큰(`var(--…)`)만 씁니다. 밝은 테마·어두운 테마 두 값이 모두 있어야 하므로 새 색을 페이지에 직접 쓰지 않습니다.
- 휴대폰 폭(약 400px)에서 페이지 전체가 가로로 스크롤되면 안 됩니다. 넓은 것은 반드시 `.wf-scroll`(그림)이나 `.table-scroll`(표) 안에 둡니다. 긴 코드·주소는 줄바꿈되게 둡니다.
- `alert`·`confirm`·`prompt`, 인쇄 버튼, 다운로드 링크(`download` 속성)는 쓰지 않습니다. 스크립트를 따로 넣지 않습니다(필요하면 조율 담당에게 요청). localStorage를 쓰게 되면 try/catch로 감싸고 없어도 동작해야 합니다.
- **공유 파일은 고치지 않습니다**: `index.html`, `cmn.html`, `assets/screens.css`, `assets/screens.js`. 새 부품이 꼭 필요하면 조율 담당에게 요청합니다. 급하면 자기 페이지 `<head>`의 `<style>`에 `.pg-` 접두사 클래스를 토큰만 써서 임시로 만들고, 보고에 적습니다.
- 디자인: 차분한 업무 문서 형태. 강조색은 파란색 하나. 그림자·둥근 상자·그라데이션·이모지 장식을 더하지 않습니다. 번호 표기는 실제 순서가 있는 곳에만.
- 넓은 스크롤 상자(`.wf-scroll`, 긴 `.table-scroll`)에는 `tabindex="0" role="region" aria-label="…"`을 붙여 키보드로도 밀 수 있게 합니다.

---

## 11. 넘기기 전 자기 점검

- [ ] 1절 표의 화면이 모두 있고, 각 `section`의 `id`가 화면 ID와 같다(`index.html` 링크가 그 위치로 간다).
- [ ] 화면마다 화면 정보(10칸) · 와이어프레임 · 번호별 설명 · 상태·예외가 이 순서로 있다.
- [ ] 그림의 번호와 설명 표의 번호가 1:1로 맞는다.
- [ ] 기획서 6장의 검색 조건·목록 열·입력 항목·버튼이 빠짐없이 그림과 표에 있다(열 순서 포함). `docs/01` 현행 항목도 빠지지 않았다.
- [ ] 화면 문구는 기획서 글자와 한 글자도 다르지 않다.
- [ ] 미사용·제거 컬럼과 말레이시아어가 없다. 확정 결정에 '제안' 표시가 없다.
- [ ] 이름·연락처는 가상 값을 마스킹했고, 캡처 속 실제 값이 없다.
- [ ] 애매한 곳은 지어내지 않고 확인 필요에 올렸고, 설명 표에서 그 번호를 가리킨다.
- [ ] 같은 페이지 안 링크(`#…`)가 모두 실제 `id`로 간다. `ul`·`dl`·`table` 바로 아래에 번호 `span`이 없다.
- [ ] 400px 폭에서 페이지 전체 가로 스크롤이 없다(그림·표만 상자 안에서 밀린다).
- [ ] 시스템 설정을 어두운 테마로 바꿔도 글자·그림이 읽힌다.
- [ ] 외부 자원은 Google Fonts뿐이고, 인라인 `style`에 색이 없다.
- [ ] 보고에 쓸 것: 만든 파일, 확인 필요 목록 요약, `index.html`에서 '작성'으로 바꿀 화면 ID, 임시로 만든 `.pg-` 클래스(있다면).
