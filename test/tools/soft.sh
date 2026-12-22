#!/bin/zsh
# 이 맥에서 시험은 늘 뒤쪽 우선순위로
export PT_THREADS=${PT_THREADS:-2}
exec nice -n 19 "$@"
