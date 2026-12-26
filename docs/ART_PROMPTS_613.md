# ウィンクルクロニクルの立ち絵と物語の一枚絵（DECISIONS 613）

内蔵画像生成で制作した採用版の注文書。2026年12月21日。シノ③を基準にして、人物55枚、魔物13枚、物語23枚を新しく作った。別の姿も含めて原画は計92種類。レンは初稿に視線の修正を加えた。

## 資料の使い方

- 画風の見本を1枚目に置く。採用したシノ③の原画名は shino-03-landing.png。ゲーム内の縮小版は public/portraits/shino.webp。
- 立ち絵の2枚目は戦闘用のドット絵。見本がない場合はキャラの設定を文にして補う。頭身は下の個別指定を使う。旧立ち絵を渡さない。
- 一枚絵では新しい立ち絵と紋章のかけらを指定順に渡す。場面は src/data/story.ts の台詞で決め、旧一枚絵を渡さない。
- 透過立ち絵は輪郭の外に余白を残し、縦横比を維持して464×616以内に縮小。480×640の中央に置き、WebPの画質91、アルファ95で保存。会話の専用絵に story_ を付ける。物語は16対9の全面を1280×720、画質88にする。
- 視線の基準は src/data/portraitFocus.ts の両目の中央。480×640で測る。頭頂を推測していた旧版の focus.py は使わない。

## シノ③ 着地

ILLUSTRATOR DIRECTION — A striking experimental Japanese graphic action manga illustrator whose signature is expressive variable black brush lines and bold shadow shapes. Capture the exact final frame of a lightning draw slash: a dramatic low, fast sliding landing, seen from ground level in three-quarter perspective. Shino in a VERY LOW crouch, one boot firmly braking beneath a deeply bent knee, far leg extended out sideways in a long line. Her upper body twists, head up and tilted toward us. The right hand finishes an extremely fast outward sword cut with the blade extended clear to one side, her gloved left hand sweeping back, empty scabbard secured at left hip. Ponytail whips in an extravagant crest above and beyond her head, long scarf tails streaming far behind to counterbalance the blade. A few tiny wedge-shaped red and gold flecks trail the movement. The whole pose spans the page in a dramatic wide triangle; clear full body, no standing. Fiercely cute and cheeky face with wide catlike red eyes, impish confident closed-mouth grin, round cheekbones and a lively upward brow. About 6 heads tall. Ultra-distinct award-winning modern Japanese manga cover graphic style: broad chunky black-blue outlines contrasting with angular thin facial pen lines, almost woodblock-like areas of saturated vermilion, intense iris purple, near-black indigo, pops of white and flat yellow gold. Sharply faceted, completely hard-edged two-tone cel shading; sparse offset-printed halftone accents confined to cloth shadow shapes. Bold stylised spiky hair clumps. Stylish irregular Japanese graphic shape design but bright, fun and light. One narrow, sharp crimson comma brush stroke follows the slash arc, clearly separate from the only metallic blade. No typography, no dark grim semi-realism.

Commission a NEW dynamic action illustration for the original Japanese anime RPG heroine Shino. User art direction: 「影がクッキリしたセル画っぽい感じで、もう少しかわいらしく軽い感じにして。もっと躍動感がある絵にして。画家違いで。」This must feel like an entirely different Japanese illustrator interpreted her. The provided standing figure is ONLY a character costume and color reference. Throw away the standing pose and original composition completely. Redesign the face drawing, eyes and proportions in the new illustrator's hand, yet unmistakably Shino.
Identity: the same nimble, cheerful adult female ninja, early twenties, pretty and cute. Vivid ruby red eyes, violet-black high ponytail tied with red braided cords, golden crescent hair clip on viewer's left, fluttering scarlet scarf with plum blossoms, short violet wrap kimono with gold crescent and floral trim over ivory inner collar, small dark Japanese lamellar shoulder guards, black bracers, a red obi with gold crescent buckle, two little round black smoke bombs at the belt, split violet tunic tails, loose black ninja trousers with fitted shin guards and strapped tabi boots. Just one moderately curved silver katana with a round gold guard and black & red wrapped hilt in her right hand, one empty black scabbard at her left hip. No other weapons. Correct hands, plausible blade and foreshortening. Animated, agile and buoyant, believable anatomy and balance. Keep the cute lively face highly legible and unobstructed.
A single, beautifully inked contemporary 2D anime cel, clearly delineated flat light areas and crisp HARD-EDGED cel shadow shapes, bright lightweight graphic colors. No soft realistic rendering. High-end original fantasy game SSR character splash cutout. Absolutely contain her entire action silhouette, both feet, blade, hair, scarf ends with safe transparent breathing space around all edges. Use a roughly square action composition for a dynamic extended pose able to fill the frame. True transparent background, no floor or scenic background. Very few controlled graphic accents. No titles, no text, no kanji, no logo, no UI, no frame, absolutely no second character or inset or montage.

## 共通の画風

Original Arch Chronicle fantasy RPG asset. Image 1 is the approved artwork direction ONLY, Shino's illustration number 3. Copy its animation craft and graphic language precisely: kinetic modern Japanese anime, bold dark indigo ink silhouette with fine tapered expressive interior lines, saturated bright local colors, crisp angular cel shadows with 2 flat steps, razor-edged hair and textile highlights, gold accents where appropriate, sparse printed halftone within a few deep shadows. Light, lively and expressive; dramatic yet charming high-end Japanese action anime key visual. No 3D modeling, painterly rendering, soft blurry shading, Western realism or pixels. DO NOT include the ninja Shino, her signature accessories, or her colors unless explicitly part of the SUBJECT reference. No writing, no text, no logo, no border, no symbols outside the design, no UI.

## 立ち絵の末尾

Make ONE full-body cutout illustration in a vertical 3:4 composition against real transparent alpha, clear margin around head, feet, hair and all props. Prefer a three-quarter stance looking slightly toward screen RIGHT; it will be mirrored for right-side dialogue. A clear readable face in the upper middle third, a kinetic off-balance action pose with a distinct line of movement, strong foreshortening and fluttering attachments, and a bold clean silhouette. Aim for lively personality, not a passive lineup. No scene, floating debris, shadow on floor, glow cloud, backdrop or frame. Clean cutout edges. Exact hands with a convincing grip. Full costume, safe-for-all-ages adventure game.

後から画角を追加指定した組には次の文を加える。

Match the camera framing of the approved illustration as a set: three-quarter front view, eye-level to slightly above, no extreme perspective, full figure filling the frame and 4 percent clear margin. Both feet and weapon tips inside.

## キャラクター

### アルト　guardian

シノに続く資料　art/source/pixellab/guardian_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Alto, brave youthful male knight with tousled brown hair and amber eyes under an open silver helmet with a bold red crest. A fast protective sidestep as he shoulders a round blue shield bearing a gold cross, single silver sword held back in the other hand, scarlet half-cape, polished silver plate with broad warm gold edges, determined smile. Hero of this story.

末尾に画角の追加指定あり。

### トト　rookie_guard

シノに続く資料　art/source/pixellab/rookie_guard_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5 heads tall. Toto, freckled rookie guard, too-big steel bucket helmet slipping over chestnut hair. Leaping forward with a small wooden round shield and short sword, red neckerchief, determined but wide-eyed scared face. Scuffed leather armor.

### カイエン　crimson_sword

シノに続く資料　art/source/pixellab/crimson_sword_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Kaien, youthful dashing male swordsman with flame-red spiky hair and red eyes. Deep spinning draw, red ribbons on one pauldron. Single scarlet longsword trailing a razor arc of orange embers. Brick-red split battle jacket over black quilted layers, segmented crimson shin armor and a headlong grin.

末尾に画角の追加指定あり。

### ガルド　dragonblood

シノに続く資料　art/source/pixellab/dragonblood_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.7 heads tall Gald, broad-shouldered muscular man with a fierce red mane of spikes and amber eyes. Advancing out of a block with a broad cleaver sword and a compact red heater shield. Dragon horn-shaped red and gold pauldrons, slivers of dragon scales on his exposed sword forearm, protective expression.

末尾に画角の追加指定あり。

### 影盾の騎士　shadow_guard

シノに続く資料　art/source/pixellab/shadow_guard_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 7 heads tall imposing silver-black armored sentinel, fully enclosed great helm with a single purple eye slit, violet plume. Driving forward behind an elongated violet shield with a bright silver cross and a slim lance pointing up, crescent layered armor panels.

### ドラクス　drax_hunter

シノに続く資料　art/source/pixellab/drax_hunter_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.8 heads tall Drax, older silver-haired dragon hunter, swept back hair and narrow grey goatee. Ducking into an aggressive first step with a hunter's silver harpoon spear held across his back and red potion phials holstered over a high collar tobacco leather trench coat. Ivory dragon tooth necklace. Chilling confident half smile.

末尾に画角の追加指定あり。

### バルド　baldo

シノに続く資料　art/source/pixellab/baldo_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.8 heads tall Baldo, rugged middle-aged father, messy brown hair, cropped beard, warm but tired kind eyes. Captain in weather-beaten silver armor, ochre cloth and garnet mantle. Lowered broad sword in a knightly salute, round iron shield with indigo face and gold cross partly turned. One knee beginning to bend.

末尾に画角の追加指定あり。

### ヴァルゼス　abyss_knight

シノに続く資料　art/source/pixellab/abyss_knight_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 7 heads tall Valzes, living abyss armor with enormous curled ram horns, a single lilac slash of light for eyes. Twists out of a deep crouch, hauling a giant obsidian executioner sword up from behind with a coiling purple spectral chain. Broad jagged plates, midnight mantle forming sharp raven feathers.

末尾に画角の追加指定あり。

### セラフィナ　seraph_knight

シノに続く資料　art/source/pixellab/seraph_knight_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.3 heads tall. Seraphina, shining blonde angel knight, sky blue eyes, diving obliquely with a slim holy sword in a high guard, wings swept into a white crescent behind. Ivory plate with articulate golden sun motifs, wing-shaped tiara, calm and proud.

### レオナ　flag_captain

シノに続く資料　art/source/pixellab/flag_captain_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Leona, high blond ponytail with navy ribbon, blue-eyed officer wearing a white tabard and cobalt plate. Taking a running leap while driving a blue battle standard with a gold sun into the ground. Banner whips behind the shoulder, energy and leadership.

末尾に画角の追加指定あり。

### セツナ　setsuna

シノに続く資料　art/source/pixellab/setsuna_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Setsuna in HUMAN form. Silvery white hair with ice-blue tips and fluffy white wolf ears, cyan eyes, a single white wolf tail. Crouching in defense with a round shield of blue flaked crystal, ice short sword held low. White fur collar, indigo warrior tunic and silver plate. Strikingly calm intensity.

### ミント　storm

シノに続く資料　art/source/pixellab/storm_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.7 heads tall. Mint, blonde green-eyed young woman archer with a forest green hood and scarf, short tousled bob. Twisting as she springs off one boot to draw a recurved yew bow diagonally upwards. White fletching, leather bracers, flowing leaf shaped green mantle panels, daring open smile. Must have a strong main protagonist presence.

### リーフェ　elf_archer

シノに続く資料　art/source/pixellab/elf_archer_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Liefe, long golden hair flying wildly, pointed ears, forest-green eyes and a single white lily. Mid-leap about to land softly, bow lowered in one hand, another pulling a single arrow from quiver behind her head. Viridian leaf-shaped tunic with cream underlayers, amber buckles. Cautious glance.

末尾に画角の追加指定あり。

### ノクト　shadow_hunter

シノに続く資料　art/source/pixellab/shadow_hunter_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.3 heads tall. Noct, dark-haired, amber eyed adult male ranger under a dark moss green hood, mask over lower face. Kneeling into a sudden turn, nocking a barbed arrow to a compact obsidian bow with one hand. Serrated cloak like overlapping leaves, quiver of silver arrows.

### ジーク　storm_dragoon

シノに続く資料　art/source/pixellab/storm_dragoon_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.4 heads tall. Sieg, athletic silver-haired dragoon in a blue horned dragon visor exposing his face, electric azure and gold plate armor, mid-air javelin throwing stance with an angled gold-tipped thunder spear and jagged flashes of cyan along the shaft. Brash battle grin.

### ルナリア　moon_huntress

Design a striking NEW character illustration from scratch. Give as much love to motion, expression and folds as in image 1. 6.2 heads tall adult silver-haired huntress princess Lunaria with high streaming ponytail and delicate crescent coronet, sapphire eyes, deep indigo and silver hunting tunic over tights, short cape. In a twisting airborne archery draw with an elaborate silver crescent bow aimed diagonally down, three arrows of moonlight at her white-gloved fingertips.

### ルミナ　vulcan

シノに続く資料　art/source/pixellab/vulcan_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall. Lumina, bright young sorceress, waving violet hair, plum eyes, tall bent grape witch hat with a golden crescent and scarlet band. She joyfully whirls a ruby-orbed wooden wand high, puff sleeves and starry purple pleats fanning out, a few tiny bright gold spell flares around the wand. Adventurous leading heroine.

### ポム　apprentice_mage

シノに続く資料　art/source/pixellab/apprentice_mage_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.1 heads tall Pom, shy brown-haired female apprentice with big round glasses behind which her eyes widen. Trips in mid-step as a magic cookbook springs open above her palm, clasping a little wand. A huge tattered cocoa witch hat with a sprout, cozy biscuit sleeves, layers of satchels.

末尾に画角の追加指定あり。

### ヴェスパー　dusk_mage

シノに続く資料　art/source/pixellab/dusk_mage_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Vesper, purple-haired male twilight mage with an eyebrow raised, a tilted dark pointed hat and a broad lilac lining to his robes. Pulls a crescent-shaped brass staff past his face, a tiny purple comet following one flick of his fingers, floating on crossed ankles.

末尾に画角の追加指定あり。

### フリージア　frost_witch

シノに続く資料　art/source/pixellab/frost_witch_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.8 heads tall Freesia, airy sky-blue hair and sapphire eyes. Gliding sideways in a skater pose releasing a brilliant snowflake from her wand, one mitten on a floppy blue snow hat. Angular ice-white fur trim, long lapis sleeves and white boots. Smile tinged with wonder.

末尾に画角の追加指定あり。

### セレネ　moon_witch

シノに続く資料　art/source/pixellab/moon_witch_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Selene, playful violet-eyed moon witch, long wavy lilac hair. She swings a crescent staff with a plum jewel, hanging star charms fly from the brim of her enormous purple and gold pointed hat. Dances afloat with knees tucked, flared violet coat with golden lunar lining.

### アストレア　star_princess

シノに続く資料　art/source/pixellab/star_princess_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Astraea, long flowing periwinkle hair and a gold star diadem. Floating confidently, fingertips spinning a golden armillary around a tiny blue star, opaline high collar, celestial blue and white tiered gown with a tail like a shooting star.

### 冥府の召喚士　abyss_summoner

Design a striking NEW character illustration from scratch. Give as much love to motion, expression and folds as in image 1. 6.6 heads tall mysterious male Underworld Summoner. Dark hair, one amber eye and a shadowed face beneath a massive black cowl embroidered in antique gold thorn motifs. Arms extended, bone crescent on his staff, a smoky spectral violet dragon skull bursting from an angular fold of his robe, a note of sorrow. A masked identity for Zakar.

末尾に画角の追加指定あり。

### ザカール　zakar

シノに続く資料　art/source/pixellab/zakar_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.6 heads tall. Zakar, tragic male summoner with long untamed charcoal hair, single visible amber eye and black coat embroidered with fine antique gold thorns. Summons with one open hand, the other holding a crooked staff topped by a bleached bone crescent. Grief beneath an intimidating glare, coat tails writhe upwards.

### オルガ　olga

シノに続く資料　art/source/pixellab/olga_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.5 heads tall. Olga, mature scholarly woman with long loose silver ash hair, soft wise amber eyes. An architectural bronze hair clasp. Asymmetrical warm ivory and charcoal traveling gown. Hurries forward studying a flying open research journal with an antique bronze key staff in one hand, a thoughtful glance to the viewer.

### イグニス　life_mage

シノに続く資料　art/source/pixellab/life_mage_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.1 heads tall Ignis, young adult man with fiery auburn hair and orange eyes, a daring reckless grin. Dark red mage jacket, a heart-shaped furnace gem over the chest. Balancing in a wild backwards arc as blooming flame rises up his outthrust palm. His fire staff in the other hand.

末尾に画角の追加指定あり。

### ヒバナ　firework_maker

シノに続く資料　art/source/pixellab/firework_maker_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.7 heads tall Hibana, fiery high side ponytail, striped red festival headband, orange and vermilion happi jacket with golden chrysanthemum motifs, navy shorts over fitted leggings. A wild leap and cheerful shout while swinging a massive hardwood fireworks tube with braided red ropes and a gold flash popping from its mouth.

末尾に画角の追加指定あり。

### グレン　glen

シノに続く資料　art/source/pixellab/glen_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.5 heads tall Glen, dark-haired adult fire-dragon martial artist with one fiery orange streak, athletic build, bronzed skin. Rising uppercut, black martial robes split at the sides, lava-orange belt, oversized fists armored with copper-black glowing dragon scales, fierce grin, a bold curl of fire like a dragon's jaw wraps the leading fist.

末尾に画角の追加指定あり。

### ゴンザ　porter

シノに続く資料　art/source/pixellab/porter_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.4 heads tall, robust honest middle-aged bald porter with thick brown eyebrows, mustache and a short beard. Hunched under a gigantic canvas backpack of adventuring supplies with bedroll, hanging pan and kettle. Looks back laughing and giving a thumbs up while taking a huge stride, olive travel trousers.

### テオ　vulcan_titan

シノに続く資料　art/source/pixellab/vulcan_titan_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall. Theo, lively spiky ginger boy inventor with viridian goggles and bright green eyes. Bounding upwards, twisting a wrench on his self-made brass gauntlet bristling with emerald potion tubes, leather apron with folded blueprints, one gear earring, wild grin.

### ミアズマ　smoke_alchemist

シノに続く資料　art/source/pixellab/smoke_alchemist_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Miasma, mysterious masked plague doctor, leather beak with glowing circular green lenses and battered broad hat. Skips back dramatically, tipping an emerald glass flask to release a small curling ribbon of lime colored smoke. Multipocket umber apothecary coat, brass buckles.

### ボルカ　powder_alchemist

シノに続く資料　art/source/pixellab/powder_alchemist_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall. Volca, reckless redheaded male powder maker with orange headband, brass goggles, worn ochre work jacket, flame shaped panels. Joyfully kick-flipping a short sealed barrel with one boot as he twists mid-air. Big grin, charcoal smudge on cheek.

### クロノア　time_alchemist

Design a striking NEW character illustration from scratch. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Chronoa, thoughtful young woman scientist with short dark teal hair and a long side braid, one golden monocle. Caught in a backwards floating step, flipping an oversized glass hourglass with suspended golden sand. White sleeves, long deep turquoise split-tail frock coat with sun-colored pendulum ornaments, pocket watch swinging from a looped chain. Calm knowing smile.

### アウレリア　gold_alchemist

シノに続く資料　art/source/pixellab/gold_alchemist_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.1 heads tall Aurelia, glamorous blonde woman in white broad cavalier hat with feather, all ivory and champagne-gold alchemical riding gown over tailored breeches. Steps through a spiraling transmutation as a small solid gold golem grows on her upturned palm, sly adventurous eyes.

末尾に画角の追加指定あり。

### アネモネ　anemone

シノに続く資料　art/source/pixellab/anemone_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.5 heads tall Anemone, pink hair in big rose-bun pigtails, flower inventor. Bounding lightly with a wind-up toy cannon doll in the crook of one arm and aiming two glowing control strings with the other, rose pink puff sleeves, scalloped crimson dress reinforced with little rose gears, cheerful showmanship.

末尾に画角の追加指定あり。

### ネジ　clock_tinker

シノに続く資料　art/source/pixellab/clock_tinker_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.4 heads tall Neji, bright messy tangerine hair and goggles. A delighted clockwork apprentice hopping backwards, a tiny brass mechanical guard soldier marching over the forearm of his oversized mechanical sleeve, enormous brass winding key in the other hand. Many tool loops, sepia apron.

末尾に画角の追加指定あり。

### マリオネッタ　marionetta

シノに続く資料　art/source/pixellab/marionetta_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.8 heads tall. Marionetta, silver twin tails, ruby eyes, miniature tilted crimson hat. Takes a theatrical curtsey on one toe, winking, her red and cream tiered doll dress flares into a rose. She commands a tiny crowned harlequin puppet from a carved wooden control cross with three thin strings.

### マグナ　magnet_tinker

シノに続く資料　art/source/pixellab/magnet_tinker_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.7 heads tall. Magna, irrepressible young woman magnetic engineer with a teal braid and copper goggles. Leaning backward balanced on one chunky work boot as a bright crimson and cobalt horseshoe magnet draws three big metal bolts into an arc. Orange utility straps on a cropped petrol boiler jacket.

### ラッキ　gambler

シノに続く資料　art/source/pixellab/gambler_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Lucky, gambler with wavy deep-green hair, gold eyes. Leaning into a slide with oversized green waistcoat tails folding back, gleefully flicking a single giant red-pip die off one thumb, holding a little old brass pistol close to his chest. Ivory shirt rolled to elbows and a red cravat.

末尾に画角の追加指定あり。

### ロッテ　phantom_mirage

シノに続く資料　art/source/pixellab/phantom_mirage_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Lotte, auburn bobbed duelist. Sweeping her broad cavalier hat with a huge ivory feather low across her brow as she spins to aim an elegant long matchlock pistol. Red military coat with bright brass frog fastenings, white breeches, caramel thigh boots, cheeky half smile.

### グレイヴ　iron_gunner

シノに続く資料　art/source/pixellab/iron_gunner_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.7 heads tall Grave, grizzled silver-haired veteran ranger. Charcoal cowboy hat, high iron collar, very dark long coat lined in wine red with silver clasps. Vaulting sideways with a long antique rifle tucked into his shoulder, eyes like cold steel fixed down its sights.

末尾に画角の追加指定あり。

### リリィ　quick_gunner

シノに続く資料　art/source/pixellab/quick_gunner_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall. Lily, fast-draw adventurer, hot pink wavy hair, brown tricorn with red-tipped white feather. Springing from one foot, a single little wheellock pistol twirling into position, one hand on second holster, laughing, rich red capelet over cream tunic and brown traveling trousers.

### ザミエル　magic_marksman

シノに続く資料　art/source/pixellab/magic_marksman_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.6 heads tall Zamiel, enigmatic man with windblown black hair and amber eyes. Elegant high-collared black dress uniform with crimson sash, elaborate black tricorn with large red feather. Spins his gold inlaid flintlock musket around, three scarlet magic bullets orbit like a whip. Cool knowing smile.

末尾に画角の追加指定あり。

### カノン　cannon_princess

シノに続く資料　art/source/pixellab/cannon_princess_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.5 heads tall Princess Canon, round orange hair buns, tiny golden crown, crimson royal marching outfit with brass epaulettes, full pleated skirt and white high boots. Wild gleeful laugh, surfing astride her oversized black and brass barrel cannon like a rocket, both hands gripping handles. Clear compact outline.

末尾に画角の追加指定あり。

### レン　phantom

シノに続く資料　art/source/pixellab/phantom_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Ren, tousled raven hair, dark eyed roguish young man with vermilion scarf snapping into an S-curve. A parkour vault, one unarmed black-gloved hand reaching forward, other hand with a small reverse-grip dagger. Sleek charcoal leather brigandine with an asymmetric utility belt.

視線の修正は上の文で作ったレンだけを見本に使った。

Edit this original transparent anime cutout of Ren, a 6 heads tall black-haired young rogue. Preserve the complete character illustration and the transparent alpha channel, the exact pose, expression, proportions, camera distance, clothing, dagger, bright red scarf, hair, colors, crisp hard cel-shaded rendering, margin around all four edges, and full body. The only correction is the direction of his eyes. Have both brown eyes clearly locked together on ONE distant target OFF-CANVAS to the viewer's RIGHT, slightly below his eye level, following the outstretched gloved hand. Both dark pupils and brown irises must shift towards the right side of the picture by the same proportional amount, with the whites visible to their left, consistent facial perspective and matching small catchlights. Natural steady determined sidelong gaze past the fingertips, neither eye looking at the viewer or crossing towards the nose. A minimal turn of the face toward the right only if required. Exactly one Ren, head to boots, no background, no floor shadows, no marks, no new elements, no lettering.

### ミャオ　cat_blades

シノに続く資料　art/source/pixellab/cat_blades_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall Myao, athletic white cat-eared swordswoman with silver bob, scarlet eyes, swishing tail and a single red hair clip. Spinning into a diagonal descending double blade strike. Matched curved short blades, full ivory and crimson combat jacket with lacquered hip plates over black leggings, feline grin.

末尾に画角の追加指定あり。

### ピコ　acrobat

シノに続く資料　art/source/pixellab/acrobat_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.3 heads tall Pico, floppy green hair, scarlet and amber checkered jester breeches and bells. Hangs from a taut rope clutched in one hand, doing a one-knee-back acrobatic swing high in the air with a curved climbing hook in the other hand. Infectious toothy smile.

末尾に画角の追加指定あり。

### シェイド　shadow_assassin

シノに続く資料　art/source/pixellab/shadow_assassin_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall. Shade, hooded adult male assassin glancing over his shoulder with sharp amber eyes above a cloth mask, his slashed deep violet hooded mantle curves into a raven wing shape. Suspended mid-flip with a short silver throwing knife in an outstretched hand. Sleek obsidian gear.

### ルージュ　hood_sword

シノに続く資料　art/source/pixellab/hood_sword_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.8 heads tall Rouge, silver hair and red eyes peeking out of a voluminous pointed crimson hood. A low gliding evasive side-step with cape engulfing part of one shoulder, holding a needle-like sword in a fencer's guard. Chocolate leather riding tunic and tall boots. Quiet and troubled determination.

末尾に画角の追加指定あり。

### ノエル　medic

シノに続く資料　art/source/pixellab/medic_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall. Noel, blonde blue-eyed young cleric in flowing white hood, honey gold trim and buttery yellow lining. Turn mid-run with an encouraging smile and hold a small golden cross-topped wand lovingly to heart, sleeves flutter.

### サクヤ　sakura_miko

シノに続く資料　art/source/pixellab/sakura_miko_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.8 heads tall. Sakuya, dancing shrine maiden, cherry blossom hairstyle pins in wavy pink hair, swinging a gohei with white paper streamers. Sweeping vermilion hakama, white blossom-lined long sleeves, red cord loops trailing. Joyful confident smile.

### エルド　twilight_priest

シノに続く資料　art/source/pixellab/twilight_priest_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.7 heads tall. Elder priest Eld, swept back white hair, bushy brows and full snowy beard. A spry, grand sweeping gesture with a bell crook. Monastic plum and sunset gold vestments flare out from his step. Wise merry eyes.

### フローラ　flower_fairy

シノに続く資料　art/source/pixellab/flower_fairy_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 5.6 heads tall Flora, joyous fairy princess with cascading raspberry waves and rose wreath. Pink translucent butterfly wings. Rises en pointe as if carried by the blossom opening in her palms, robes a flutter of pale coral and magenta petal layers with leafy green details, playful smile. Visible legs in floral tights and pointed shoes.

末尾に画角の追加指定あり。

### エルシア　saint

シノに続く資料　art/source/pixellab/saint_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6.2 heads tall. Elcia, saint in a white and gold wing-shaped nun's veil, silver-white hair and sky-blue eyes, compassionate expression. Tenderly reaching to lift somebody up, hovering in a lily-shaped cascade of ivory embroidered robes. A brass bell hangs from her crozier.

### ハルモニア　harmonia

シノに続く資料　art/source/pixellab/harmonia_base.png

Design a striking NEW character illustration from scratch. Image 2 is only a tiny combat sprite, take its color identity and recognizable traits. Invent a fresh silhouette, beautiful new contemporary adventure couture and bold action choreography. Ignore the sprite's proportions, stance and rendering. Give as much love to motion, expression and folds as in image 1. 6 heads tall Harmonia, lavender-haired star diva, pearl hair ornaments. Caught in a stage turn with one heel lifted, lilac ribbons twist around a pale violet and ivory star-embroidered ball gown, pours her heart into singing while strumming a little gilded star-shaped lyre. Sparkling eyes.

末尾に画角の追加指定あり。

## 会話の魔物

### ゴブリン爆弾兵　story_goblin_bomber

シノに続く資料　art/source/pixellab/goblin_bomber_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Small mischievous olive goblin bomber running with a mischievous grin, big ears, brass goggles over leather cap, shoulder bag, showing off a single round black fantasy bomb with comic sparkle. 4 heads tall.

### ゴブリン呪術師　story_goblin_shaman

シノに続く資料　art/source/pixellab/goblin_shaman_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Green pointed-eared goblin shaman in a bone skull headdress with two red feathers, clutching carved skull staff, crooked sly grin, feathers and rags flying as if chanting. 4 heads tall.

### オーク戦士　story_orc_warrior

シノに続く資料　art/source/pixellab/orc_warrior_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Green orc warrior with little tusks, vivid red mohawk, spiked dark pauldrons and russet armor; stepping toward the viewer with his axe across his chest. 5 heads tall.

### ハーピー　story_harpy

シノに続く資料　art/source/pixellab/harpy_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Adult harpy woman, warm brown bob, expressive face, modest feathered bodice fully covering chest and hips, sweeping tawny wing arms, bird legs and talons. Windblown midair turn. 5.5 heads tall.

### オーク族長　story_orc_chief

シノに続く資料　art/source/pixellab/orc_chief_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Menacing powerful orc chief with grey-green skin, tusks, tied topknot, skull belt and dark metal armor, spiked mace, small tattered red war banner. 5.5 heads tall.

### 闇エルフの狙撃手　story_dark_elf_sniper

シノに続く資料　art/source/pixellab/dark_elf_sniper_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Adult dark elf sniper, lavender skin, silver bob and pointed ears, flowing purple mantle and hood, armed with her ebony crossbow. Narrow eyes, composed, agile twist. 6 heads tall.

### ネクロマンサー　story_necromancer

シノに続く資料　art/source/pixellab/necromancer_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Necromancer in a deep violet ragged gold edged hood and robe, face in black shadow with only glowing amethyst eyes and wicked grin, raising a crooked bone staff to summon a spell. 6 heads tall.

### ヒュドラ　story_hydra

シノに続く資料　art/source/pixellab/hydra_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. One enormous swamp hydra, EXACTLY FOUR clearly separate roaring green reptilian heads on four long serpentine necks coming from a single squat mighty scaly dragon body with four clawed legs and a curling tail. No wings. Yellow horns, small strands of luminous venom. Heads form an asymmetric fan, each head about one fifth of the entire height.

### 紫晶竜　story_dragon

シノに続く資料　art/source/pixellab/dragon_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. One majestic roaring PURPLE CRYSTAL DRAGON, huge violet-black sweeping horns, amethyst crystals on back, lilac segmented belly, raised batlike plum wings, a curling spade tail, four muscular legs, orange eyes. One head, upright half rearing, head about one fifth of its full height.

### 水晶ゴーレム　story_golem

シノに続く資料　art/source/pixellab/golem_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. A massive crystal golem of interlocking charcoal grey boulders, huge fists, luminous cyan crystal spires growing from its shoulders and back, glowing cyan eye slits and cracks. Braced for a punch. 4 heads tall.

### 単眼の巨人　story_cyclops

シノに続く資料　art/source/pixellab/cyclops_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Enormous stocky scarred brick brown cyclops, exactly one glaring central eye, little horns, dark spiked iron pauldrons, ragged armored skirt, iron chained heavy spiked club. Angry charging windup. 4.5 heads tall.

### 竜血の呪術師　story_dragonblood_shaman

シノに続く資料　art/source/pixellab/dragonblood_shaman_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. Dragonblood shaman with fierce crimson scaly reptile face, red glowing eyes in dark red hood, intricate gold edged robes, bright ruby jewel scepter and small curled tail, chanting. 4.5 heads tall.

### 影の紫晶竜　story_shadow_dragon

シノに続く資料　art/source/pixellab/dragon_base.png

Image 2 is the actual monster to depict: use ONLY its design as a reference. Translate the tiny sprite to detailed full-resolution anime character key art. One SHADOW version of the purple crystal dragon: obsidian-indigo plates, saturated magenta-violet crystalline spikes, two burning pink eyes, billowing torn purple-black wings edged with emerald-violet spectral fire, compact curling tail. Nearly black body with clear lavender edge highlights, terrifyingly lunging, one roaring head. Head about one fifth of its height. Distinct darker cursed spectral counterpart, no cast shadow.

## 物語の一枚絵

各場面の前に共通の画風と次の文を入れる。

Paint one completely new, full-bleed landscape 16:9 cinematic anime film frame from the game script. Image 1 is only for linework and shadow treatment. All other references are freshly designed character model references or a prop. Make the cast instantly recognizable, with their correct hairstyles, eye colors, clothes, faces and accessories. Re-stage them acting naturally in the scene, interacting with one another or looking at the same story focus, never lined up for the camera. Use natural 5.8 to 6.5 head anime proportions for humans, correct hands, eye-level 35mm cinema perspective, consistent scale and perspective. Use hand-inked atmospheric environment art, graphic two-tone lighting and large readable foreground shapes, rich parallax, not a collage. Keep the focal event near the center, faces between 22% and 56% from the top of the picture, secondary action around them, simple foreground for the bottom 27% which will sit under dialogue. Leave breathing room at the top. No black bars, no subtitles, no writing, no inset images.

### 1-1　ev_shatter

シノに続く資料　public/sprites/ui/shard.png

No people. Cold open. A deep midnight sky over the silhouetted roofs of a sleeping red-roofed hill village. The celestial Arch seal is an elegant floating amber-gold circular ring with a pointed inner arch, pierced by a luminous four-pointed diamond star. Capture the silent instant the enormous Arch seal breaks apart in a violent jagged violet fault. Thousands of molten golden fragments just like the small embossed amber fragment in image 2 raining diagonally out of the heavens, one shard streaking past in extreme foreground. Indigo cloud banks, reflected light in windows, gold on deep ultramarine, breathtaking scale.

### 1-1　ch1

シノに続く資料　public/portraits/storm.webp、public/portraits/guardian.webp、public/portraits/medic.webp、public/sprites/ui/shard.png

First morning of an adventure. Three rookie friends in wildflower grass on a breezy ridge at dawn. Exactly three people. Mint, the blonde green-hooded archer from image 2 closest, stretches her open palm up in amazement to catch a tiny golden shard like image 5. Alto, brown-haired silver-armored young knight with red plume in image 3, and Noel, blonde cleric in white and gold hood in image 4, look up in wonder behind her. Dazzling strings of amber fragments drifting down from the apricot-and-blue sky, village tucked in rolling hills. Warm rim light, wind in hair.

### 2-1　ch2

シノに続く資料　public/portraits/crimson_sword.webp、public/portraits/elf_archer.webp

Dramatic arrival of two challengers standing above us on an escarpment overlooking a ruined fortress at twilight. Kaien, young crimson-haired swordsman with headband in image 2, leans out at the edge with a drawn blade angled down and a challenging grin, alongside the golden-haired pointed-ear forest archer Liefe from image 3, whose hand reaches out to calm him with a concerned look. The low sun between them silhouettes their outlines, their expressive faces bright in warm reflected light. Amber clouds above an indigo plateau, battlements far below. Only these two.

### 2-5　ev_hydra

シノに続く資料　public/portraits/story_hydra.webp

One four-headed olive-green venom hydra, exactly the design of image 2, erupts vertically from the depths of a turquoise black marsh at dusk. Four distinct long necks form a menacing fan, heads aimed at different depths, one in frontal foreshortening. Orange sunset reflected on the crest of the great wall of white spray. Snapped reeds frame the scene, a mossy broken keep in the distant mist. No people.

### 2-6　ev_skyway

シノに続く資料　public/portraits/crimson_sword.webp、public/portraits/storm.webp、public/sprites/ui/shard.png

An enormous amber fragment, similar to the thumb-sized relic fragment in image 4 but now as large as a person, rises dripping from still jade marsh water at dawn, its golden light unfurling into a radiant stairway across a sky of pink and tangerine. A floating island with a white ruined arch and long ribbons of waterfalls approaches. Behind a few reeds, side profile of delighted red-haired Kaien from image 2 pointing upwards, green-hooded blonde Mint from image 3 looking up with a new resolve. A clear visual bridge from the water through the shard toward the sky.

### 3-1　ch3

シノに続く資料　public/portraits/storm.webp、public/portraits/vulcan.webp、public/portraits/story_harpy.webp

Above a still white cloud ocean at midday on a precarious stone path suspended between immense ruined arches in the sky. The blonde hooded archer Mint of image 2 and purple hatted mage Lumina of image 3 lean into a violent crosswind, viewed from their side. Mint aims up at the incoming winged harpy of image 4 who swoops between pillars. Lumina holds her hat. Flying leaves, cape and white feathers blown in unison, brilliant cerulean sky, exhilarating sunlit heights.

### 3-6　ev_ending

シノに続く資料　public/portraits/medic.webp、public/portraits/storm.webp、public/portraits/guardian.webp

Triumphant sunlit finale. The celestial Arch seal is an elegant floating amber-gold circular ring with a pointed inner arch, pierced by a luminous four-pointed diamond star. Show it whole, gleaming high above an endless sunlit sea of clouds and the fragments of a sky temple, concentric cloud rings opening. In the foreground the blonde cleric from image 2 laughs in relief and the green-hooded archer from image 3 throws one arm up triumphantly. Their friend the silver knight with the red crest from image 4 grins up towards the seal. A sense of release, high-key sky gold and turquoise, breeze lifting capes.

### 4-1　ch4

シノに続く資料　public/portraits/medic.webp、public/portraits/vulcan.webp

A quiet intimate two-shot in profile in a lush dark meadow outside the red roofs of a distant village. Noel the blonde white-hooded cleric from image 2 counts the few eerie lonely remaining stars with her raised finger, her face anxious. Purple-haired young witch Lumina from image 3 stares upwards wide-eyed. Blue will-o-wisps rising from grass like escaping sparks. The dark sky has unnaturally blank gaps. Indigo, teal and glints of gold.

### 4-6　ev_starspring

シノに続く資料　public/portraits/star_princess.webp、public/portraits/vulcan.webp

The spring of the stars, brilliant night. Princess Astraea with periwinkle hair and gold armillary from image 2 kneels over crystalline water, joyous tears, hair floating around her. A tremendous fountain of gold star lights bursts UP around her face past broken cyan crystals, a dark shard left below visible through the water. The purple-hatted mage from image 3 watches in wonder further back. Concentric ripples, vertical pillars reflected in the magical lake, cobalt blue and searing warm gold.

### 5-1　ch5

シノに続く資料　public/portraits/time_alchemist.webp、public/portraits/powder_alchemist.webp、public/portraits/medic.webp

The sand gates of the Alchemists' City. Chronoa the teal-haired woman with golden monocle from image 2 stops newcomers with her hourglass held in the sun, stern but elegant. Behind her, the lively orange-haired powder maker with goggles and tiny barrel from image 3 leans excitedly past her shoulder, recognizing the party's light. The edge of the blonde cleric Noel's white hood from image 4 frames one lower corner in reverse shot. Beyond the sandstone archway, a beautiful sun-bleached city of turquoise roofs, copper astrolabes, soaring aqueducts and whirling gold sand. Bright amber sky.

### 6-1　ch6

シノに続く資料　public/portraits/saint.webp、public/portraits/twilight_priest.webp

Impossible road of white stones and fractured pillars winding through clouds. In the foreground, silver-haired saint Elcia from image 2 kneels in prayer under a trace of sinister shadow, framed by the white-bearded priest Eld of image 3 holding his bell staff out protectively. Both face a sky split into two halves, daylight gold and black amethyst. The celestial Arch seal is an elegant floating amber-gold circular ring with a pointed inner arch, pierced by a luminous four-pointed diamond star. Two matching Arch seals hang above the road facing one another like twin suns, one gold, one a dark violet eclipse. Sunlight and darkness meet on the characters, building suspense.

### 6-5　ev_shadowdragon

シノに続く資料　public/portraits/story_shadow_dragon.webp、public/portraits/medic.webp

The shadow crystal dragon in image 2 rips itself out of a huge pulsing black circular seal in a blood-violet sky high above the clouds. The celestial Arch seal is an elegant floating amber-gold circular ring with a pointed inner arch, pierced by a luminous four-pointed diamond star. Here the seal is eclipsed, almost black with magenta fissures. Great purple wings against a violet halo, long jaws roaring out of the darkness, black crystal shards raining. Blond white-hooded cleric Noel from image 3 seen from behind at lower left shielding her face from the gust at the summit, creature truly immense.

### 6-6　ev_ending2

シノに続く資料　public/portraits/hood_sword.webp、public/portraits/medic.webp、public/portraits/star_princess.webp

A magical starlit finale, human chest-up framing. The shadow clouds unwind into a river of tiny stars above the broken sky-path. The silver-haired red-hooded swordswoman Rouge from image 2 stares up with tears of realization. Blonde cleric Noel from image 3 stands beside her, smiling softly in comfort. Periwinkle-haired Princess Astraea from image 4 looks at them gratefully. The milky way reflected in their eyes, the sapphire velvet of night threaded with rose-gold starlight, warm friendship in a quiet moment.

### 7-1　ch7

シノに続く資料　public/portraits/guardian.webp、public/portraits/medic.webp、public/portraits/storm.webp

Something uncanny approaches the sleeping village. Silver knight Alto from image 2 pushes his round blue gold-cross shield forward to protect his friends, in the near foreground the blond white hooded cleric from image 3 pauses to listen to a ghostly whisper, the archer in green from image 4 keeps watch further back. In the middle between their faces, one intense floating blue spirit flame contains an almost human shadow. A line of ghostly blue flames twists through grass from a dark forest to the sleepy yellow lights of a red-roof village. Spooky calm violet and blue.

### 7-6　ev_gate

シノに続く資料　public/portraits/guardian.webp、public/portraits/storm.webp

At the edge of a windswept precipice, a huge pitch-black portal with basalt jambs opens on absolute darkness, emerald cold fire inside its seams. A terrifying gigantic THREE-HEADED hound, black canine fur, three snarling muzzles, ember eyes and spiked collars, leaps out at the viewer. Facing it, the two small heroes in the foreground, knight Alto in silver with red plume and shield from image 2 and blonde green-hooded archer Mint from image 3, brave silhouettes, weapons ready. Stark stormy sunset under the arch, spectacular windswept capes.

### 8-1　ch8

シノに続く資料　public/portraits/abyss_knight.webp、public/portraits/storm.webp、public/portraits/vulcan.webp

The underworld's desaturated valley with charcoal needle rocks and a ribbon of slate river. A huge single lavender moon hangs low behind the horned armor of Valzes from image 2, who has turned on the winding path to beckon his new allies on, one armored hand raised. Adventurers Mint from image 3 in her green hood and Lumina from image 4 in the purple witch hat are seen from the side, arriving through thick mist, looking at this figure with surprise. A still, otherworldly scene, mostly charcoal and grey with select violet accents.

### 9-1　ch9

シノに続く資料　public/portraits/shadow_guard.webp、public/portraits/guardian.webp

In a deep underworld corridor black silver plate-armored sentinels in closed helmets stand in rigid symmetrical lines, each like image 2. Spear tips and purple plumes repeat into a cold vanishing point. One steps forward, shield raised, challenging the young silver knight Alto with red plume and blue round shield from image 3. Alto is seen from behind in three-quarter view, head held high. The guards are taller. A sliver of warm light from the door between towering pillars, hard angular shadows, tension of a duel that has not begun.

### 9-2　ev_flowers

シノに続く資料　public/portraits/medic.webp

A hushed, deeply emotional moment, chest-height shot. In the monochrome grey underworld under a small pale lilac moon, thousands of pristine white anemone flowers flowering on rolling hills. Noel, the blonde cleric from image 2 kneels alone among the flowers, gently cupping a white blossom, smiling tenderly with wet eyes as she listens to the voice of an unseen child. Small white petal rising from her palms. Keep her the only visible person. White-gold rim light, dreamlike silence, a few near petals in the wind.

### 9-6　ev_ending3

シノに続く資料　public/portraits/baldo.webp、public/portraits/guardian.webp

The emotional homecoming of a father and son, an intimate two-shot outside the village chapel at sunrise, matching blue shields set down. Baldo from image 2, the rugged middle-aged bearded knight, smiling through tears, places his gauntlet tenderly on his son Alto's shoulder. Younger brown-haired knight Alto from image 3 turned toward his father, eyes wet with relief, an open smile. Exactly two faces, strong family resemblance and an obvious age gap. A SINGLE white anemone petal floats between them in the backlight, a brass church bell in soft sunlight beyond. Warm ivories, gold, garnet.

### 10-1　ch10

シノに続く資料　public/portraits/crimson_sword.webp、public/portraits/elf_archer.webp、public/portraits/dragonblood.webp

A second party's adventure on the old stone road. Muscular Gald with heavy red dragon pauldrons and forearm scales from image 4 suddenly steps in front of his two friends, shield sweeping out to stop an attack by a red-eyed, scaled shadow wolf entering from the side. The slimmer red-haired headband swordsman Kaien in image 2 and attentive blonde elf Liefe in image 3 brace behind him. Faces clearly distinct. Fields of wheat and the windmills of a village behind, dust backlit by the harsh yellow afternoon, a danger hidden in ordinary daylight.

### 11-1　ch11

シノに続く資料　public/portraits/storm_dragoon.webp、public/portraits/crimson_sword.webp

A lightning strike splits the Dragon Valley. On a dark wet basalt ridge, stern silver-haired blue-armored dragoon Sieg from image 2 has just landed, barring the path with his golden spear and cascading droplets to warn off red-haired swordsman Kaien from image 3 approaching from the opposite side. Rain on their foreheads, their eyes meet. Enormous basalt spires and distant winged silhouettes picked out by jagged lines of white lightning. Electric cyan against the single red scarf, tension and scale.

### 12-1　ch12

シノに続く資料　public/portraits/frost_witch.webp、public/portraits/elf_archer.webp、public/portraits/crimson_sword.webp

An immense graveyard of ancient dragons. A landscape of enormous ivory ribs standing like cathedral arches half buried in ash and a giant weathered dragon skull, with layers fading into the grey horizon. Blue ghostly flames spiral up through the bones. The blue ice witch Freesia of image 2 clutching her cloak and the blond elf archer Liefe of image 3 walk nervously forward, red swordsman Kaien of image 4 leads, one hand on the hilt. Wind rushes through the curved bones, stirring white dust, the sense of an unseen voice surveying them. Desolate pearl and cold turquoise with a red accent.

### 12-6　ev_ending4

シノに続く資料　public/portraits/dragonblood.webp、public/portraits/elf_archer.webp、public/portraits/frost_witch.webp

An emotional close finale at dawn in the plain of dragon bones. A massive ancient dragon skeleton lies peacefully down in the distance. A stream of violet soul light silently scatters upwards like morning birds into the pink sky. In a tender close-up, Gald the muscular scarlet-haired warrior in image 2 looks at his outstretched forearm: the last little red scales lift away from his skin as motes. Liefe the blonde forest elf from image 3 looks over, relieved. The little blue-haired witch from image 4 smiles knowingly. Light fills their faces, extraordinary peace, their journey home can finally begin.
