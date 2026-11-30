#!/usr/bin/env bash
# 남은 작업 단위를 검증 없이 차례로 구현만 한다(사용자 요청: 검증 홀드, 2026-12-01).
# - 10분 제한·무응답이면 이어서 다시 실행, 안티그래비티 한도면 30분 기다렸다가 다시 실행
# - 작업 단위마다 '[검증 대기]' 커밋을 남겨 나중에 단위별로 검증할 수 있게 한다
# 사용법: scripts/implement-chain.sh T06 T07 ... (처음 것은 이어서 하기로 시작)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# 이미 돌고 있는 구현이 있으면 끝날 때까지 기다린다
while pgrep -f antigravity-companion >/dev/null; do sleep 30; done

run_task() {
  local id="$1" resume="$2"
  local task; task="$(ls docs/tasks/${id}_*.md | head -1)"
  local n=0 log
  while [ $n -lt 8 ]; do
    n=$((n+1))
    log="docs/reviews/${id}_chain_$n.log"
    NOWDA_IMPL_RESUME="$resume" scripts/implement.sh "$task" > "$log" 2>&1
    echo "[$(date +%H:%M)] $id 실행 $n 종료"
    if grep -q "quota reached" "$log"; then
      echo "[$(date +%H:%M)] $id 안티그래비티 한도, 30분 대기"; sleep 1800; resume=1; continue
    fi
    if grep -q "print timeout\|did not respond" "$log"; then resume=1; continue; fi
    break
  done
  git add prototype
  git commit -q -m "${id} 구현 [검증 대기]

검증은 사용자 요청으로 보류. 구현 담당 보고: ${log}

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && echo "[$(date +%H:%M)] $id 커밋" || echo "[$(date +%H:%M)] $id 커밋할 변경 없음"
}

first=1
for id in "$@"; do
  if [ $first -eq 1 ]; then run_task "$id" 1; first=0; else run_task "$id" ""; fi
done
echo "[$(date +%H:%M)] 전체 완료: $*"
