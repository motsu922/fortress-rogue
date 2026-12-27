# 効果音 生成プロンプト（ウィンクルクロニクル）

今の効果音はすべてプログラムで鳴らしている簡単な電子音（src/audio/audio.ts）。BGM（第2版）の生の楽器の音に合わせて、生成した効果音に差し替えるためのプロンプト。

**ElevenLabs の Sound Effects**（文章から効果音を作る）を想定。他の効果音生成AIでも、英文をそのまま使える。

**組み込み済み（DECISIONS 209）**：44個すべて。ElevenLabs のコネクタから Sound Effects v3 で生成した（1つにつき2回、良い方を自動で選んだ。元の音は art/source/audio/sfx）。作り直したい音は、同じプロンプトで生成して `sfx_{ID}` の名前で渡せば差し替える。

## 作り方

- 下の英文をそのまま貼る。長さ（Duration）は各項目の秒数に合わせる（自動にすると長くなりがち）。
- 「Prompt influence」は高め（0.6〜0.8）。
- 1つにつき2〜4回生成して、合うものを選ぶ。届けるのは WAV（なければ MP3）。ファイル名は **ID**（例：`sfx_bow.wav`）。
- 頭の無音・後ろの余韻はこちらで切って、音量もそろえる。
- 全部そろわなくてよい。届いたものから差し替え、届いていない音は今の電子音のまま。

**共通の言葉**（どの音も末尾に足す）

```
fantasy RPG game sound effect, clean, no music, no voice
```

---

## A. 撃つ・放つ（クラスごと。毎回鳴るので短く軽く）

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_bow` | 0.6秒 | 弓使い・狩人 | `bow string release and arrow whoosh, crisp wooden twang` |
| `sfx_magic_cast` | 0.8秒 | 魔法使い・魔女 | `magic spell cast, sparkling arcane whoosh with soft crystal shimmer` |
| `sfx_gun` | 0.5秒 | 銃士 | `fantasy flintlock musket shot, sharp crack with short smoky tail` |
| `sfx_cannon` | 1.0秒 | 砲手・砲台 | `small fantasy cannon firing, deep boom with wooden carriage thud` |
| `sfx_throw` | 0.6秒 | 錬金術師（瓶・爆弾） | `throwing a glass potion flask, quick whoosh with faint liquid slosh` |
| `sfx_holy_cast` | 0.8秒 | 聖職者・巫女 | `holy light spell cast, warm bell chime and soft angelic shimmer` |
| `sfx_spear_throw` | 0.6秒 | 槍使い | `heavy spear thrown, strong air whoosh, metal tip whistle` |
| `sfx_slash` | 0.5秒 | 剣士の斬りつけ | `quick sword slash, sharp metal swish` |

## B. 当たる・爆ぜる

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_explode_s` | 0.8秒 | 小さな爆発（ふつうの弾） | `small magical explosion, punchy pop with dirt crumble` |
| `sfx_explode_l` | 1.8秒 | 大きな爆発（大技・砲弾） | `big fantasy explosion, deep boom, rocks and dirt raining down` |
| `sfx_hit` | 0.4秒 | キャラに当たった | `cartoon hit impact on armor, short thump with light metal clink` |
| `sfx_slash_hit` | 0.5秒 | 斬りつけが当たった | `sword hit on monster, sharp slice with fleshy thud, not gory` |
| `sfx_bounce` | 0.4秒 | 弾が地面で跳ねる | `small projectile bouncing off rock, light ricochet ping` |
| `sfx_split` | 0.5秒 | 弾が分かれる・連鎖 | `magic projectile splitting into sparks, bright crackle burst` |
| `sfx_thunder` | 1.2秒 | 雷・雷雲 | `magic lightning strike, sharp electric crack and short rumble` |
| `sfx_fire` | 1.0秒 | 炎・火の地帯 | `fire spell burst, whooshing flames igniting` |
| `sfx_ice` | 0.9秒 | 氷・凍結・壁 | `ice spell, crystals forming and cracking, cold glassy chime` |
| `sfx_poison` | 0.8秒 | 毒 | `poison bubble burst, gurgling green ooze splat` |
| `sfx_wall` | 0.8秒 | 盾・岩の壁が立つ | `stone wall rising from the ground, short rumble and rock grind` |

## C. 支援・特別なわざ

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_heal` | 1.0秒 | 回復 | `healing spell, gentle rising harp glissando with soft sparkles` |
| `sfx_buff` | 0.8秒 | 強化 | `power up buff, bright ascending magical chime` |
| `sfx_link` | 1.2秒 | 連鎖の発動（カットイン） | `epic magic combo activation, swelling energy whoosh ending in a bright impact chime` |
| `sfx_ultimate` | 1.5秒 | 固有スキル・大技（時間停止・奇跡など） | `powerful ultimate spell, deep magical swell with choir-like shimmer and bright release` |
| `sfx_airstrike` | 2.0秒 | 空から（竜・グリフィン） | `dragon swooping overhead, large wing flaps and roaring wind passing by` |
| `sfx_revive` | 1.2秒 | 復活 | `resurrection spell, warm holy choir shimmer rising` |
| `sfx_turret` | 0.7秒 | からくり砲台を置く | `clockwork turret deploying, gears clicking and mechanical clunk` |

## D. 動き

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_step` | 0.3秒 | 足音（歩いている間くり返す） | `single footstep on grass and dirt, soft` |
| `sfx_jump` | 0.4秒 | 跳ぶ | `light character jump, quick cloth whoosh` |
| `sfx_land` | 0.4秒 | 着地 | `character landing on dirt, soft thud` |
| `sfx_fall` | 1.2秒 | 穴へ落ちる | `cartoon falling whistle descending pitch` |
| `sfx_defeat` | 1.0秒 | キャラが倒れる | `character knocked out, soft poof with fading magical sparkle` |
| `sfx_charge` | 2.0秒 | 力をためる（ループ） | `magical energy charging up, rising hum, seamless loop` |

## E. 画面・ボタン

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_click` | 0.15秒 | ボタン | `soft UI button click, wooden tap` |
| `sfx_select` | 0.2秒 | 選ぶ・切り替え | `UI select sound, small bright crystal tick` |
| `sfx_cancel` | 0.25秒 | 取り消す・戻る | `UI cancel sound, soft low wooden tock` |
| `sfx_turn_mine` | 0.6秒 | 自分の番 | `your turn notification, two-note bright harp chime` |
| `sfx_turn_enemy` | 0.6秒 | 敵の番 | `enemy turn notification, low ominous single bell` |
| `sfx_reward` | 1.0秒 | 報酬・ミッション達成 | `reward collected, coins jingling with sparkle` |
| `sfx_levelup` | 1.2秒 | レベルアップ・覚醒 | `level up fanfare sound, short bright magical arpeggio` |

## F. 召喚・宝

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_chest` | 1.0秒 | 宝箱が開く | `treasure chest opening, wooden creak and golden sparkle` |
| `sfx_reveal_r` | 0.8秒 | 召喚 R | `item reveal, soft magical chime` |
| `sfx_reveal_sr` | 1.2秒 | 召喚 SR | `rare item reveal, bright shimmering chime with rising sparkle` |
| `sfx_reveal_ssr` | 2.0秒 | 召喚 SSR | `legendary item reveal, powerful golden burst, choir shimmer and bells` |
| `sfx_drop` | 1.0秒 | 敵から装備が落ちる（光の柱） | `loot drop with light beam, magical whoosh and sparkle ding` |

## G. SSR の大技の演出（DECISIONS 578）

Sound Effects v3・prompt_influence 0.7・2本ずつ。採用はどれも1本目。

| ID | 長さ | 場面 | プロンプト |
|---|---|---|---|
| `sfx_ssr_dark` | 1.6秒 | 暗く開く大技（abyss_knight・marionetta・storm_dragoon・zakar・life_mage・star_princess） | `Dark magic power surge, deep reversed whoosh sucking in, then a heavy sub-bass impact boom with a low rumbling tail, fantasy game sound effect, no music, no voice` |
| `sfx_ssr_light` | 1.6秒 | 白く開く大技（harmonia・flag_captain・olga・seraph_knight） | `Radiant holy light burst, bright rising shimmering swell ending in a powerful glowing bell chime impact with sparkling tail, fantasy game sound effect, no music, no voice` |
| `sfx_bloom` | 1.6秒 | フローラの開花 | `Magical flower blooming, soft rising harp glissando with sparkling crystal chimes and gentle petal rustle, fantasy game sound effect, no voice` |
| `sfx_firework_launch` | 1.2秒 | ヒバナの夜空の花火（打ち上げ） | `Firework shell launching upward, rising whistle with fizzing sparks trail` |
| `sfx_firework_burst` | 2.2秒 | ヒバナの夜空の花火（破裂） | `Large firework exploding high in the night sky, deep booming blast followed by crackling glittering sparks fading out` |
| `sfx_shino_flash` | 1.2秒 | シノの紅月一閃（抜刀） | `Katana lightning quick draw, sharp ringing metallic shing, then a deep heavy slicing whoosh impact, close-mic` |

## H. 英雄の投げる物・着弾（DECISIONS 579）

Sound Effects v3・prompt_influence 0.7・2本ずつ。採用した方は `picked_takes.json`。撃つ音は `HERO_LAUNCH_SFX`（src/data/sfx.ts）で英雄ごとに、着弾の音は `heroShots.ts` の演出の種類（fx）ごとに当てる。

| ID | 長さ | 当てる英雄・演出 | プロンプト |
|---|---|---|---|
| `sfx_shot_spear` | 0.8秒 | storm_dragoon・flag_captain・drax_hunter | `Heavy spear hurled hard, deep powerful whoosh cutting through the air` |
| `sfx_shot_fireball` | 1.0秒 | vulcan・life_mage | `Fireball launched, roaring flame whoosh with crackling fire` |
| `sfx_shot_blade` | 0.8秒 | crimson_sword・abyss_knight・guardian・seraph_knight・dragonblood・baldo | `Sword energy wave released, sharp swishing blade swoosh with a metallic ring` |
| `sfx_shot_bottle` | 0.8秒 | powder_alchemist・smoke_alchemist・vulcan_titan | `Glass potion bottle tossed, liquid sloshing inside with a light airy whoosh` |
| `sfx_shot_icicle` | 0.8秒 | frost_witch | `Ice shard launched, crisp crystalline crackle with a cold whoosh` |
| `sfx_shot_card` | 0.6秒 | gambler・sakura_miko | `Playing card flicked hard, quick paper snap and thin whizz` |
| `sfx_shot_shuriken` | 0.8秒 | cat_blades・phantom・clock_tinker | `Metal throwing star spinning through the air, fast whirring whistle` |
| `sfx_shot_star` | 1.0秒 | star_princess・firework_maker・flower_fairy | `Magical star shot, twinkling sparkle chime with a bright whoosh` |
| `sfx_shot_note` | 1.0秒 | harmonia | `Magical musical note fired, bright quick harp pluck phrase with a soft whoosh` |
| `sfx_shot_dark` | 0.9秒 | zakar・shino | `Dark magic orb launched, low ominous pulsing whoosh with a distorted hum` |
| `sfx_shot_thunder` | 0.8秒 | olga | `Electric bolt launched, sharp crackling zap with buzzing electricity` |
| `sfx_shot_gear` | 0.9秒 | anemone・marionetta・magnet_tinker | `Clockwork toy wind-up ratchet clicks followed by a taut string twang` |
| `sfx_shot_rock` | 0.8秒 | porter・石を投げる職業 | `Heavy boulder thrown, deep low air whoosh with a gravel rattle` |
| `sfx_shot_wind` | 0.8秒 | storm・elf_archer | `Arrow released from a bow, string thwack followed by a rushing gust of wind with rustling leaves` |
| `sfx_hit_flame` | 1.0秒 | 炎の尾 | `Fire burst impact, whooshing flame ignition with crackling embers` |
| `sfx_hit_ice` | 1.0秒 | 氷の欠片 | `Ice shattering on impact, crisp breaking crystal with tinkling shards` |
| `sfx_hit_thunder` | 1.0秒 | 雷光 | `Lightning strike impact, sharp electric crack with buzzing discharge` |
| `sfx_hit_petal` | 1.0秒 | 花びら | `Soft magical impact, gentle puff of wind with sparkling chimes and rustling flower petals` |
| `sfx_hit_star` | 1.0秒 | 星くず | `Magical star impact, bright sparkling burst of twinkling chimes` |
| `sfx_hit_shadow` | 1.0秒 | 影の残像 | `Dark magic impact, deep muffled thud with an eerie reversed swell` |
| `sfx_hit_holy` | 1.0秒 | 聖なる光 | `Holy light impact, bright angelic chime burst with a shimmering ring` |
| `sfx_hit_leaf` | 1.0秒 | 木の葉と風 | `Wind gust impact, swirling whoosh with rustling leaves` |
| `sfx_hit_metal` | 0.8秒 | 硝煙と火花 | `Bullet hitting metal, sharp ricochet ping with a spark crackle` |
| `sfx_hit_glass` | 1.0秒 | 毒の泡 | `Glass bottle smashing, shatter with a liquid splash and fizzing bubbles` |
| `sfx_hit_note` | 1.0秒 | 音符 | `Musical magic impact, resonant harp chord strike with a shimmering tail` |
| `sfx_hit_gear` | 1.0秒 | 歯車と糸 | `Clockwork impact, metallic clank with bouncing springs and scattering little gears` |
| `sfx_hit_rock` | 1.0秒 | 岩の破片 | `Heavy rock impact, crunching stone thud with falling gravel` |
