#!/usr/bin/env bash
# 검증 보류 중 작업 단위를 차례로 구현만 한다(사용자 요청: 주간 한도 절약, 2026-12-02).
# 각 작업 단위를 앞 브랜치 위에 쌓은 task/ 브랜치에서 구현하고 '[검증 대기]' 커밋·푸시한다.
# 사용법: scripts/implement-stack.sh "T24:task/T24-xxx:docs/tasks/T24_...md" ...
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
NOTE="브라우저·개발 서버를 띄워 동작을 확인하지 마라(10분 실행 제한에 계속 걸린다). 코드 작성 후 npx tsc --noEmit 와 npm run build 만 확인하고 한국어 보고를 남겨라. 화면 동작은 검증 담당이 나중에 확인한다."
while pgrep -f antigravity-companion >/dev/null; do sleep 30; done
for spec in "$@"; do
  IFS=: read -r id br task <<<"$spec"
  git checkout -q -b "$br" || { echo "브랜치 실패 $br"; exit 1; }
  R=""; n=0
  while [ $n -lt 10 ]; do
    n=$((n+1)); L="docs/reviews/${id}_impl_r0_c$n.log"
    NOWDA_IMPL_RESUME=$R NOWDA_IMPL_NOTE="$NOTE" scripts/implement.sh "$task" > "$L" 2>&1
    echo "[$(date +%H:%M)] $id c$n 종료"
    if grep -q "quota reached" "$L"; then echo "[$(date +%H:%M)] $id 안티그래비티 한도, 30분 대기"; sleep 1800; R=1; continue; fi
    grep -q "print timeout\|did not respond" "$L" || break
    R=1
  done
  git add prototype && git commit -q -m "$id 구현 [검증 대기]

검증은 사용자 요청으로 보류(주간 한도 절약). 구현 보고: $L

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git push -q -u origin "$br" 2>&1 | grep -v "^remote:"; echo "[$(date +%H:%M)] $id 커밋"
done
echo "[$(date +%H:%M)] 전체 완료"
