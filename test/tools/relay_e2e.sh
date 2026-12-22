#!/bin/zsh
# 앱 → 내 컴퓨터의 중계 → 진짜 Jev 까지. withkey.sh 로 감싸 실행한다. 인자: 사진폴더 데이터폴더 출력.json
cd "${0:a:h}/../.."
export TOKEN_SECRET=$(openssl rand -hex 24) ADMIN_SECRET=$(openssl rand -hex 16) DATA_DIR=$(mktemp -d) PORT=8799
node relay/server.js & R=$!
sleep 1
env -u OPENROUTER_API_KEY -u OPENROUTER_API_KEY_PHOTO PT_RELAY=http://127.0.0.1:8799 node test/tools/relay_app.mjs "$@"
curl -s http://127.0.0.1:8799/admin/status -H "Authorization: Bearer $ADMIN_SECRET"; echo
echo "저장된 파일:"; ls $DATA_DIR; head -c 600 $DATA_DIR/usage.json; echo
kill $R
