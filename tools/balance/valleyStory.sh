#!/usr/bin/env bash
# 物語の難しさを章ごとに集計する（DECISIONS 745）。同じ乱数の種を使うので、同じコードなら誰が測っても同じ結果になる。
#   bash tools/balance/valleyStory.sh storm,guardian,medic storm,guardian,vulcan
set -euo pipefail
cd "$(dirname "$0")/../.."
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
npx esbuild tools/balance/valleyStory.ts --bundle --platform=node --format=esm --outfile="$D/vs.mjs" --log-level=error
[ $# -gt 0 ] || set -- storm,guardian,medic
for p in "$@"; do for w in auto call; do for i in 0 1 2 3 4 5 6 7; do echo "$p $w $i"; done; done; done |
  D=$D xargs -P 4 -L1 sh -c 'node "$D/vs.mjs" "$0" "$2" 8 real "$1" > "$D/$0.$1.$2"'
for p in "$@"; do for w in auto call; do
  cat "$D/$p.$w".? | awk -F'\t' -v n="$p $w" '{split($1,s,"-");c=s[1];split($5,v,"/");w[c]+=v[1];k[c]+=v[2]+0;sub(/^[^0-9]*/,"",$6);l[c]+=$6}
    END{printf "%-46s 勝率%%",n;for(c=1;c<=12;c++)printf " %3d",w[c]*100/k[c];printf "\n%-46s 全滅%%","";for(c=1;c<=12;c++)printf " %3d",l[c]*100/k[c];print ""}'
done; done
