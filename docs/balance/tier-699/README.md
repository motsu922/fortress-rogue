# SSR15人とネジの調整後の対戦（DECISIONS 699）

- [ティア表](index.html) は上の3人を押すと技の回数を確認できる。ほかの英雄も名前を押すと開く。
- [全41人の得点](tier.csv) と [全520戦の記録](battles.csv) は UTF-8。左右1〜3の番号は編成の記載順。
- 前回値は [698の試合記録](../tier-698/battles.csv) と [得点](../tier-698/tier.csv) から読み込む。旧ビルドのストーリー混合測定とは条件が違う。

## 測り方

通常は3対3を328戦。各人は48戦に出場。4地形で、左・右の各3枠にそれぞれ2回入る。698と編成・位置・シードを揃えた。強化を試した組み合わせも集計に含む。

得意編成はゲーム内の編成例24組を使い、別のシードで192戦。各組は8組の相手と左右を交代し、同じ地形とシードでもう一度戦う。本人が複数の例に含まれる場合は既存の tierMates で決まる1組の16戦だけを採点する。相手も味方も通常とは異なるので、勝率の差から連携単体の効果は分離できない。

全員★12・Lv41。装備なし、最後の技と所持するパッシブをLv5、その他の技はLv4。実際の対戦用HPと火力の補正を使い、頭への一撃必殺は無効。AIは双方とも「難しい」。全体の試合数と個別の出場回数は別で、同じ試合に出た味方3人は同じ勝敗を記録する。

点数と判定は tests/tierScore.ts の partyTierScore を使用。通常50%、得意30%、個人の貢献20%。各編成の点数は勝率60点、勝ったときのチーム残HP20点、勝ったときの平均手数20点（5手以下で満点、15手以上で0点）。貢献はチームに占める割合を64戦で平均し、100 × (1 − (1 − 平均割合)³) とする。1勝で通常は約2.1ポイント、得意は6.25ポイント動く。近い順位は入れ替わりうる。

総合点は丸める前に判定する。Aは60点以上、Sは64点以上、SSは75点以上。レア度による採点上の加点はない。対戦で実際に使う火力・HPの個別補正は src/data/pvp.ts で設定し、各SSRの詳細にも表示した。

調整途中は、変更した英雄のいずれかが参加した試合を左右とも再計算し、それ以外は同じ編成とステージの結果を再利用した。通常と得意の両方を調整に用いた。別の編成・装備・手動操作でも必ず同じティアになることを保証するものではない。

## 再測定

この版のリポジトリ直下で依存関係をインストール後、新しい作業ディレクトリを指定する。下はPowerShellで並列数を6にした例。中断したときは同じ版で同じディレクトリのまま2つの対戦コマンドを再開できる。ゲームの処理や数値を変えたら、新しい出力先を使う。

```powershell
$env:TIER_DIR = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))).FullName
node --input-type=module -e "import {rolldown} from 'rolldown'; for (const [input,name] of [['tests/rotationTier.ts','run'],['tools/balance/rotationReport.ts','report']]) {const b=await rolldown({input,platform:'node'});await b.write({format:'cjs',file:process.env.TIER_DIR+'/'+name+'.cjs'})}"
node "$env:TIER_DIR/run.cjs" "$env:TIER_DIR/regular.ndjson" 8 6
node "$env:TIER_DIR/run.cjs" "$env:TIER_DIR/pairs.ndjson" 8 6 --pairs
node "$env:TIER_DIR/report.cjs" "$env:TIER_DIR/regular.ndjson" "$env:TIER_DIR/pairs.ndjson" docs/balance/tier-699 docs/balance/tier-698
```

集計時に各人の出場数、地形、配置、シード、左右交代、対戦相手の重複を検査する。698と照合し、調整対象の16人がいずれも出場しなかった試合の勝敗・手数・各人の技の順序が変わっていれば止まる。
