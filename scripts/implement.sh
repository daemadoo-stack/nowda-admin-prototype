#!/usr/bin/env bash
# 나우다 관리자 프로토타입 구현 담당 호출 스크립트
# 안티그래비티(Gemini 4 Neon XHigh)에 작업 단위를 넘겨 prototype/ 폴더에 코드를 쓰게 한다.
#
# 사용법:
#   scripts/implement.sh docs/tasks/T01_xxx.md                      # 작업 단위 구현
#   scripts/implement.sh docs/tasks/T01_xxx.md docs/reviews/T01_xxx_r1.md   # 검증 보고서 반영 수정
#
# 모델을 바꾸려면 NOWDA_IMPL_MODEL 환경변수에 `agy models`의 표시명을 넣는다.
# 한 번 실행은 플러그인 제한(10분)까지다. 앞선 실행이 중간에 멈췄으면 NOWDA_IMPL_RESUME=1로 이어서 하게 한다.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TASK="${1:-}"
REVIEW="${2:-}"
MODEL="${NOWDA_IMPL_MODEL:-Gemini 4 Neon (XHigh)}"
RESUME="${NOWDA_IMPL_RESUME:-}"

if [ -z "$TASK" ] || [ ! -f "$ROOT/$TASK" ]; then
  echo "작업 파일을 찾을 수 없습니다: ${TASK:-(없음)}" >&2
  exit 2
fi
if [ -n "$REVIEW" ] && [ ! -f "$ROOT/$REVIEW" ]; then
  echo "검증 보고서를 찾을 수 없습니다: $REVIEW" >&2
  exit 2
fi

COMPANION="$(ls -d "$HOME"/.claude/plugins/cache/contrapuntal/ask-antigravity/*/scripts/antigravity-companion.mjs 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$COMPANION" ]; then
  echo "ask-antigravity 플러그인의 companion 스크립트를 찾을 수 없습니다." >&2
  exit 2
fi

PROMPT="$(mktemp "${TMPDIR:-/tmp}/nowda-impl-XXXXXX")"
{
  echo "너는 나우다(디지털 관광증) 전용 관리자 프로토타입의 구현 담당이다."
  echo ""
  echo "작업 폴더: $ROOT"
  echo ""
  echo "먼저 아래 파일을 읽어라."
  echo "- CLAUDE.md (팀 규칙 중 '구현 규칙')"
  echo "- docs/02_기획서.md (전체 기획서)"
  echo "- $TASK (이번 작업 단위)"
  echo "- docs/screens/ 화면설계서 중 이번 작업 화면이 있는 그룹 html과 cmn.html(공통 규칙 CR-xx) — 화면 배치·문구·동작은 화면설계서를 따른다"
  if [ -n "$REVIEW" ]; then
    echo "- $REVIEW (검증 보고서: 이번에는 여기의 '수정 지시'를 모두 반영하는 것이 목표다)"
  fi
  if [ -n "$RESUME" ]; then
    echo ""
    echo "앞선 실행이 시간 제한으로 중간에 멈췄다. prototype/의 현재 상태를 먼저 확인하고, 이미 된 부분은 다시 만들지 말고 남은 부분을 마저 완성해라. 한 번에 10분 안에 끝나지 않을 수 있으니 파일을 하나씩 완성하며 저장해라."
  fi
  if [ -n "${NOWDA_IMPL_NOTE:-}" ]; then
    echo ""
    echo "$NOWDA_IMPL_NOTE"
  fi
  echo ""
  echo "규칙"
  echo "- 코드는 prototype/ 폴더 안에만 쓴다. docs/, 참고자료/, .claude/, scripts/, CLAUDE.md는 고치지 않는다."
  echo "- 기획서와 작업 단위의 요구사항과 완료 기준을 모두 지킨다. 애매하면 기획서를 따르고, 그래도 애매하면 가정을 적어 둔다."
  echo "- 개인정보는 가상의 더미 데이터만 쓴다."
  echo "- 실제 운영 서버나 외부 API를 호출하지 않는다."
  echo "- 끝나면 한국어로 보고한다: 바꾼 파일 목록, 실행 방법, 완료 기준별 구현 여부, 남은 문제나 가정."
} > "$PROMPT"

cd "$ROOT"
echo "[implement] 작업: $TASK ${REVIEW:+/ 검증 반영: $REVIEW} ${RESUME:+/ 이어서} / 모델: $MODEL"
node "$COMPANION" task --prompt-file "$PROMPT" --write --model "$MODEL"
