#!/bin/zsh
# 마지막 확인을 하나씩 순서대로(전부 뒤쪽 우선순위, 스레드 2개). 기록: /tmp/final/*.log
cd "${0:a:h}/../.."
S=test/tools/soft.sh; L=/tmp/final; mkdir -p $L
step() { local n=$1; shift; echo "$(date +%H:%M:%S) 시작 $n" >> $L/steps; "$@" > $L/$n.log 2>&1; echo "$(date +%H:%M:%S) 끝 $n ($?)" >> $L/steps; }
step 1_dir   $S npx electron-builder --win dir --x64
export PT_APP=$PWD/dist/win-unpacked/resources/app.asar PT_MODELS=$PWD/dist/win-unpacked/resources/models
step 2_e2e   $S node test/e2e.mjs /tmp/small2 /tmp/final/e2e
unset PT_APP PT_MODELS
step 4_exe   $S npm run dist:win
step 5_shots $S node test/tools/shots.mjs /tmp/filmset /tmp/pt-j2 /tmp/final/shots
step 6_dark  $S node test/tools/shots.mjs /tmp/filmset /tmp/pt-j2 /tmp/final/dark dark
echo "$(date +%H:%M:%S) 모두 끝" >> $L/steps
