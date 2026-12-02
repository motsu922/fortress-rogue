import json
H={h['id']:h for h in json.load(open('docs/heroes.json'))}
CLS=[('guardian','騎士','a sunlit castle courtyard with banners'),('storm','弓使い','a deep green forest with light shafts'),('vulcan','魔法使い','a starry night sky over ancient ruins'),('vulcan_titan','錬金術師','a cluttered alchemy workshop with glowing flasks'),('phantom_mirage','銃士','a windswept cliff fortress at sunset'),('phantom','盗賊','moonlit rooftops of a medieval town'),('medic','聖職者','a cathedral interior with stained glass light')]
G='男性'; F='女性'
# id: (性別, 外見, ポーズ, 背景の上書き or None)
D={
'guardian':(G,'a young knight with short brown hair, a silver full helmet with the visor raised and a tall red plume, polished silver plate armor, a flowing red cape, a heater shield with a gold cross, a straight longsword','standing firmly with the shield raised in front of an ally, sword ready',None),
'rookie_guard':(G,'a nervous but brave village guard boy with messy brown hair, a dented oversized iron pot helmet, a patched brown tunic, a small round wooden shield, a short rusty sword, a bandage on the cheek','gripping his sword with both hands, knees shaking but eyes determined','a small farming village gate at dusk'),
'crimson_sword':(G,'a hot-blooded young swordsman with spiky crimson hair and a red headband, red and gold light armor, a long red scarf, a broad longsword with a flame-shaped blade','charging forward and swinging the flaming sword, scarf whipping in the wind','a battlefield with embers and burning sky'),
'dragonblood':(G,'a huge silent warrior with a wild mane of long crimson hair, a stern face with small dragon scales on the cheeks, heavy dark red and gold armor with dragon motifs, a tattered dark red cape, a large red dragon-scale shield with a golden dragon crest, a heavy broadsword','landing from a leap and smashing the ground, cracks and rocks flying','a volcanic canyon with dragon bones'),
'shadow_guard':(G,'a quiet knight in dark steel and violet armor, a closed visor helmet with a purple plume, a short purple cape, a tall violet tower shield with a silver fleur-de-lis crest, a short spear','planting the tower shield into the ground like a wall, spear pointed forward','a dark gothic castle gate under a violet sky'),
'abyss_knight':(G,'a fallen black knight in jagged pitch-black full armor with a horned helmet and glowing purple eye slits, a long torn dark purple cape, a cursed demonic greatsword dripping with violet shadow','raising the cursed greatsword, the ground splitting beneath him','a ruined abyss with purple lightning'),
'seraph_knight':(F,'a noble holy knight woman with long golden hair, a small golden tiara, large white feathered wings, white and gold armored dress, a shining longsword and a white kite shield','descending from the sky with wings spread, shielding allies behind her','heavenly clouds and golden light'),
'storm':(G,'a young forest archer with blond hair and green eyes, a green hooded cloak with gold trim, brown leather armor, a quiver of arrows, a wooden longbow','drawing the bow fully and aiming upward at a high arc',None),
'elf_archer':(F,'a laid-back elf girl with long wavy blonde hair and pointed ears, a green leaf and white flower hair ornament, a green short cape over a white and brown hunter outfit, leather boots, a wooden longbow wrapped with vines','relaxed smile while drawing the bow, wind blowing her hair',None),
'shadow_hunter':(G,'a quiet night hunter young man with messy black hair covering his eyes, a dark green hooded cloak with gold trim, dark leather armor, a black recurve bow, a quiver of black arrows on the back','crouching on a branch and aiming silently','a dark forest at night with fireflies'),
'storm_dragoon':(G,'a spirited young dragon knight with silver-white hair, a blue and silver dragoon helmet shaped like dragon horns, blue and silver armor, a long lightning spear crackling with electricity','leaping high and throwing the lightning spear downward, a blue thunder dragon behind him','stormy sky with lightning'),
'moon_huntress':(F,'a proud huntress princess with long silver hair in a high ponytail, a small silver tiara with a crescent moon, a white and silver hunting outfit with a short cape, white gloves, an ornate silver longbow','releasing three arrows at once under the full moon','a moonlit lake and forest'),
'vulcan':(F,'a cheerful witch girl with long purple hair, a big purple witch hat with a golden crescent moon, a purple and gold robe, a glowing purple orb','casting a homing fireball from her hand, a meteor falling in the distance',None),
'apprentice_mage':(F,'a clumsy apprentice mage girl with fluffy light-brown hair, round glasses, an oversized floppy brown witch hat, a plain brown robe that is too long, a short crooked wooden wand','tripping on her robe while an unexpectedly huge spell bursts from her wand','a cozy magic school library'),
'dusk_mage':(G,'a sarcastic young sorcerer with sleek dark purple hair and a smirk, a dark purple pointed hat with gold patterns, a deep purple and black coat with gold trim, a black staff topped with a violet orb','pointing the staff casually while violet homing orbs swirl around him','a twilight sky over a ruined tower'),
'frost_witch':(F,'a shy witch girl with long icy blue hair, a big white and blue witch hat with snowflake ornaments, a pale blue and white fur-trimmed robe, a crystal staff topped with an ice crystal','hiding half her face behind the hat brim as blizzards swirl around her','a snowy mountain peak'),
'moon_witch':(F,'a whimsical witch with long lavender-silver hair, a purple witch hat with a crescent moon and stars, a purple and white dress, a staff topped with a crescent moon','floating in the air with chain lightning spreading from her staff, phases of the moon behind her',None),
'star_princess':(F,'an elegant princess of a fallen kingdom with very long light blue hair, a golden crown with a star, a white blue and gold royal gown, a golden staff topped with a star','calling down a shower of shooting stars with eyes closed in prayer','a vast galaxy and falling stars'),
'abyss_summoner':(F,'an eerie summoner woman with long dark violet hair, small black horns, a dark purple and black robe with skull and dragon motifs, a high-collared cape, a staff topped with a dragon skull','summoning a swarm of dark dragons from a portal behind her','the underworld with purple flames'),
'porter':(G,'a big gentle porter man with a shaved head and a short beard, a kind smile, a sleeveless beige work shirt, thick arms, a huge overloaded backpack piled with bags, pots and a rolled blanket','lifting a small ally onto his shoulder, ready to throw them forward','a mountain road with a caravan'),
'vulcan_titan':(G,'a young alchemist with spiky orange hair and goggles on his head, a brown coat with many potion vials, a belt of flasks, holding a bubbling potion','throwing a potion bottle that bursts into a glowing weak-point mark on an enemy',None),
'powder_alchemist':(G,'a cheerful bomb-maker man with wild spiky orange hair, soot smudges on the cheeks, a big grin, round goggles on the forehead, a sleeveless orange and brown work vest, thick leather gloves, a powder keg','grinning while lighting the fuse of a powder keg, a big explosion behind him','a quarry with smoke and fireworks'),
'smoke_alchemist':(G,'an eccentric alchemist wearing a plague-doctor beak mask with round green lenses, gray hair, a wide-brimmed brown hat, a long brown leather coat with many green vials, a glass flask of bubbling green liquid','holding up the flask as green poison smoke curls around him','a misty swamp laboratory'),
'time_alchemist':(F,'a calm young alchemist girl with short teal hair and a long side braid, a monocle, a teal hat with gold gears, a deep teal coat with gold clockwork patterns, a brass pocket watch, an hourglass','sand of time flowing from the hourglass, giant clock gears floating around her',None),
'gold_alchemist':(F,'an elegant haughty noblewoman alchemist with long wavy golden hair, a small white and gold hat with a feather, a white and gold ruffled dress with a short alchemist coat','laughing confidently while turning an enemy into gold with a flick of her fingers','a golden treasury'),
'phantom_mirage':(G,'a young musketeer with brown hair, a large brown tricorn hat with a white feather, a red scarf, brown and red coat, a long musket','aiming the musket straight ahead from a high vantage point',None),
'gambler':(G,'a cheeky gambler young man with slicked-back dark green hair, a crooked grin, a worn green vest over a white shirt with rolled sleeves, a loose red tie, a small flintlock pistol, two white dice','tossing a die into the air with the pistol in the other hand, cards flying','a smoky tavern with a card table'),
'iron_gunner':(G,'a stoic mercenary with short gray-white hair and a red scar on the face, a wide-brimmed dark hat, black heavy iron armor plates over a dark coat, a long heavy black rifle with iron fittings','firing the heavy rifle, the bullet piercing through a line of enemies','a ruined fortress wall at dusk'),
'quick_gunner':(F,'an energetic gunslinger girl with pink-red hair, a small brown cowboy hat with a feather, a white shirt with a red neckerchief, a brown leather vest and short skirt, boots, flintlock pistols','spinning and firing three rapid shots with a wink','a frontier saloon street'),
'magic_marksman':(G,'a mysterious marksman with long black hair tied back, sharp red eyes, a black tricorn hat with a red feather, a long black coat with dark red lining and silver buttons, a long ornate black musket','firing a magic bullet that ricochets around a wall, trailing red light','a dark misty graveyard'),
'cannon_princess':(F,'a small determined princess with orange hair in two buns, a tiny golden crown, a red and gold military-style dress with epaulettes, sturdy boots, a big brass hand cannon','firing the huge cannon and being blown slightly backward by the recoil','castle walls with smoke and confetti'),
'phantom':(G,'a nimble young thief with spiky black hair, a red scarf, brown leather armor, two short daggers','dashing forward low to the ground and stabbing, shadows trailing behind him',None),
'cat_blades':(F,'a playful cat-eared girl with short white hair, white cat ears and a long white cat tail, golden cat eyes, a short black and red ninja-style outfit with a red scarf, two short curved daggers','pouncing like a cat with both daggers, tail curled','rooftops under a full moon with cherry blossoms'),
'acrobat':(G,'a playful circus acrobat kid with messy light-green hair, a red and yellow diamond-patterned harlequin outfit with a jester hat and bells, light shoes, a grappling hook with a coiled rope','swinging through the air on the grappling rope with a big grin','a circus tent and a town skyline'),
'shadow_assassin':(G,'a mysterious assassin with the lower face covered by a dark scarf, sharp crimson eyes, a dark purple hood with faint gold patterns, a purple-black outfit with a long torn red scarf, a reverse-grip black dagger','appearing behind the enemy from the shadows, a shadow clone fading beside him',None),
'hood_sword':(F,'a girl swordswoman with silver hair and red eyes, a crimson hooded cape, a red and white dress with dark boots, a slim sword','slashing through several enemies in one dash, red cape swirling','a dark fairy-tale forest'),
'medic':(F,'a gentle priestess with long blonde hair, a white hood with a gold cross, a white and gold robe, a golden cross staff','praying as warm holy light heals allies around her',None),
'sakura_miko':(F,'a gentle shrine maiden girl with long pink hair tied with red ribbons, cherry blossom hair ornaments, a white and red miko outfit with pink sakura patterns, a gohei purification wand with white paper streamers','waving the gohei as a storm of cherry blossom petals purifies allies','a shinto shrine with blooming cherry trees'),
'twilight_priest':(G,'a kind old priest with long white hair and a long white beard, gentle eyes, an orange and deep brown twilight-colored robe with gold embroidery, a tall golden staff topped with a ring and a small bell','ringing the bell staff, warm orange light falling on wounded allies','a hillside chapel at sunset'),
'flower_fairy':(F,'a fairy princess with long pink hair and a flower crown, translucent fairy wings, a pink and white petal dress, holding a flower wand','dancing in the air scattering glowing sleepy pollen','a magical flower garden'),
'saint':(F,'a serene saint with very long white hair, gentle eyes, a white veil with a golden circlet, a flowing white and pale gold robe with blue accents, a tall golden staff topped with a ring and a small bell','eyes closed in prayer as a fallen ally rises in a pillar of light',None),
}
order={'R':0,'SR':1,'SSR':2}
out=[]
out.append("""# キャラ一枚絵（立ち絵・キービジュアル）：画像生成プロンプト（そのまま貼り付け用）

全41体の「一枚絵」（ガチャの演出・キャラ詳細・宣伝に使う大きな絵）のプロンプトです。各キャラの枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

- キャラ一覧の画像：`docs/character_gallery.png`（今のゲーム内のドット絵。デザインの元）
- **参照画像（1枚）**：そのキャラのドット絵のシート（`art/source/` の `<ID>_v8.png` や第4〜7版のシート）か、`docs/character_gallery.png` から切り出した1体を添付すると、髪型・服・武器がゲームと一致しやすくなります。
- 縦長（2:3、1024×1536 程度）。背景つき。文字・ロゴは入れない。
- 外見はゲーム内のドット絵に合わせて書いています（古いプロンプトと違う所は今の絵を優先）。

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| ドット絵になってしまう | `Not pixel art. Smooth high-resolution anime illustration.` |
| 服や武器が参照と違う | `Match the outfit, colors and weapon of the attached reference exactly.` |
| 文字が入る | `Absolutely no text, letters, logos or watermarks.` |
| 体が切れる | `Show the full body from head to feet, with space around the character.` |
| 頭身が高すぎる／低すぎる | `About 6 heads tall, youthful anime proportions.` |

## 一覧

| 職業 | キャラ（レア度） |
| --- | --- |
""")
groups=[]
for cid,cn,bg in CLS:
    hs=sorted([h for h in H.values() if h['base']==cid],key=lambda h:(order[h['rarity']],h['id']!=cid))
    groups.append((cid,cn,bg,hs))
    out.append(f"| {cn} | "+'・'.join(f"{(h['epithet']+' ') if h['epithet'] else ''}{h['name']}（{h['rarity']}）" for h in hs)+" |\n")
assert set(D)==set(H), (set(H)-set(D), set(D)-set(H))
RARE={'R':'Simple, clean composition with a soft background.','SR':'Dynamic composition with rich lighting and a detailed background.','SSR':'Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.'}
for cid,cn,bg,hs in groups:
    out.append(f"\n---\n\n# {cn}\n")
    for h in hs:
        g,look,pose,bgo=D[h['id']]
        title=(h['epithet']+' ' if h['epithet'] else '')+h['name']
        out.append(f"\n## {cn} {h['rarity']}　{title}　→ `{h['id']}`（{g}）\n\n{h['desc']}\n\n```\n"
f"High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.\n"
f"Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.\n"
f"Character: {look}.\n"
f"Pose: {pose}.\n"
f"Background: {bgo or bg}.\n"
f"{RARE[h['rarity']]}\n"
f"No text, no logo, no watermark, no frame.\n```\n")
open('docs/ART_PROMPTS_SPLASH.md','w').write(''.join(out))
print(len(D))
