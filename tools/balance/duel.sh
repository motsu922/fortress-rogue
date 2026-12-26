#!/usr/bin/env bash
# 対戦の釣り合いを測る（DECISIONS 751）。bash tools/balance/duel.sh [試合数] [レベル]
set -euo pipefail
cd "$(dirname "$0")/../.."
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
npx esbuild tools/balance/duel.ts --bundle --platform=node --format=esm --outfile="$D/duel.mjs" --log-level=error
for i in 0 1 2 3; do node "$D/duel.mjs" $i 4 "${1:-800}" "${2:-20}" > "$D/out.$i" & done; wait
cat "$D"/out.? | sort -t$'\t' -k2,2n | awk -F'\t' '{n++;w+=$1;t[n]=$2;if($2>=89.9)l++;for(k=3;k<=4;k++){m=split($k,a,",");split($(k+2),d,",");for(j=1;j<=m;j++){g[a[j]]++;dm[a[j]]+=d[j];if((k==3)==($1==1))v[a[j]]++}}}
  END{printf "試合 %d　左の勝率 %.1f%%　中央値 %s秒　1割 %s秒　9割 %s秒　時間切れ %.1f%%\n",n,w*100/n,t[int(n/2)],t[int(n*.1)],t[int(n*.9)],l*100/n;for(h in g)printf "%-14s %5.1f%% (%d) 与ダメ %d\n",h,v[h]*100/g[h],g[h],dm[h]/g[h]|"sort -k2 -nr"}'
