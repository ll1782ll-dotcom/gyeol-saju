#!/bin/sh
# 결(GYEOL) → GitHub Pages 배포 스크립트
#
# 사용법: sh /workspace/gyeol-deploy/deploy.sh [저장소이름]
#   기본 저장소이름: gyeol-saju
#   전제: 사용자가 github.com/new 에서 같은 이름의 **빈 공개 저장소**를 이미 만들었을 것.
#
# 하는 일
#   1) 원격(origin) 연결 후 main 브랜치 push
#   2) REST API 로 GitHub Pages 활성화 (main / 루트)
#   3) Pages 상태가 built 될 때까지 폴링
#   4) 실제 주소로 HTTP 응답 확인
# 실패하면 어느 단계에서 무엇이 막혔는지 그대로 출력한다.

set -u
REPO="${1:-gyeol-saju}"
OWNER="ll1782ll-dotcom"
DIR="/workspace/gyeol-deploy"
URL="https://${OWNER}.github.io/${REPO}/"

cd "$DIR" || exit 1
git branch -M main 2>/dev/null

echo "=== 1) 원격 연결 + push ==="
git remote remove origin 2>/dev/null
git remote add origin "https://github.com/${OWNER}/${REPO}.git"
if git push -u origin main 2>&1; then
  echo "push OK"
else
  echo "PUSH FAILED — 위 오류를 보고하세요 (Code 권한 문제일 수 있음)"
  exit 1
fi

echo "=== 2) GitHub Pages 활성화 ==="
gh api -X POST "/repos/${OWNER}/${REPO}/pages" \
  -f 'source[branch]=main' -f 'source[path]=/' 2>&1 | head -20
echo "(위 출력이 403/404 면 Pages 권한이 없는 것 → 사용자가 Settings>Pages 에서 직접 켜야 함)"

echo "=== 3) 빌드 상태 폴링 (최대 5분) ==="
i=0
while [ $i -lt 30 ]; do
  st=$(gh api "/repos/${OWNER}/${REPO}/pages" --jq '.status + " " + (.html_url // "")' 2>&1)
  echo "[$i] $st"
  case "$st" in
    built*) break ;;
    403*|404*) echo "PAGES API BLOCKED"; break ;;
  esac
  i=$((i+1)); sleep 10
done

echo "=== 4) 실제 주소 응답 확인 ==="
curl -s -o /dev/null -w "HTTP %{http_code}\n" "$URL"
curl -s "$URL" | head -c 200
echo
echo "LIVE URL: $URL"
