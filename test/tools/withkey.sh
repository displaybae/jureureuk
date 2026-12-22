#!/bin/zsh
# 개발용: 이 앱 전용 키 파일을 환경변수로만 읽어 명령을 실행한다. 값은 출력하지 않는다.
KEYFILE="${KEYFILE:-$HOME/.config/photo-tidy/openrouter.key}"
OPENROUTER_API_KEY=$(grep -oE 'sk-or-[A-Za-z0-9_-]+' "$KEYFILE" | head -1)
[[ -n $OPENROUTER_API_KEY ]] || { echo "키 파일을 읽지 못함"; exit 1; }
export OPENROUTER_API_KEY OPENROUTER_API_KEY_PHOTO=$OPENROUTER_API_KEY
exec "$@"
