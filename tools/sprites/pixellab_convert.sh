#!/bin/bash
# PixelLab で作り直したキャラを public/sprites に変換する（DECISIONS 599）。
# 使い方: bash tools/sprites/pixellab_convert.sh <キャラ> [確認用PNG]
# convert_sprites.py は関係ないシートも書き直すので、art/source/pixellab/*.json の出力と manifest.json 以外は元に戻す。
set -euo pipefail
cd "$(dirname "$0")/../.."
KEY="$1"; PREVIEW="${2:-}"
python3 tools/sprites/convert_sprites.py --only monsters --unit "$KEY" >/dev/null
KEEP=$(for j in art/source/pixellab/*.json; do python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['out'])" "$j"; done | sed 's/\./\\./g' | paste -sd'|')
git diff --name-only public/sprites | { grep -vE "/(${KEEP}|manifest\.json)$" || true; } | xargs -r git checkout --
git ls-files --others --exclude-standard art/preview | { grep "/monsters_" || true; } | xargs -r rm -f
python3 - "$KEY" "$PREVIEW" <<'PY'
import json, sys
from PIL import Image
key, out = sys.argv[1], sys.argv[2]
m = json.load(open('public/sprites/manifest.json'))['units'][key]
print({k: v for k, v in m.items() if k != 'animations'}, {a: v['frames'] for a, v in m['animations'].items()})
if out:
    im = Image.open('public/sprites/' + m['file']).convert('RGBA')
    bg = Image.new('RGBA', im.size, (90, 90, 110, 255)); bg.alpha_composite(im)
    bg.resize((im.width * 2, im.height * 2), Image.NEAREST).save(out)
PY
