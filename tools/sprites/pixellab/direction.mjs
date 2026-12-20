// 初期画像の特徴 / 狙い / 攻撃 / 技の予備動作。弾、地形、移動、画面全体の演出はゲームが描く。
const heroes = {
  shino: ['kunoichi, high black ponytail tied in red, long crimson scarf, dark shinobi armor, sheathed katana',
    'Sink into a low iaido stance, left hand on the scabbard, right hand on the hilt',
    'Draw one katana in a single lightning-fast horizontal cut to the right, scarf trailing left, then resheathe',
    'Flick a smoke pellet forward, drop low and settle with the sword ready'],
  storm: ['forest archer, blond fringe, moss green hood and cloak, leather quiver and wooden recurve bow',
    'Nock a single arrow and draw the string to the cheek, bow upright and steady',
    'Draw and release the bowstring, fingers snapping back past the cheek, relax the bow',
    'Prepare a spread of arrows, raise the bow and make one crisp release'],
  dragonblood: ['stocky dragonblood warrior, swept red hair, scaled crimson armor, gold-edged red shield, broad sword',
    'Brace behind the shield, weight on the rear leg, sword drawn up for a heavy blow',
    'Push off in place, shield first, slash down with the broad sword and absorb the landing',
    'Clench behind the shield, stamp down and forcefully extend both arms'],
  guardian: ['silver-armored knight with a red plume, sword and shield', 'Crouch with the shield raised', 'Drive the shield forward and recover', 'Plant the sword and raise the shield in a vow'],
  glen: ['fire dragon martial artist, flame gauntlets', 'Coil the upper body and cock the rear fist', 'Punch forward, pivot at the hips and recoil', 'Spread both gauntlets and exhale a powerful roar'],
  setsuna: ['white wolf guardian in frost colors', 'Lower into a ready guard', 'Snap the leading arm forward in an ice fang strike', 'Raise both hands overhead and call down hail around the caster'],
  cat_blades: ['cat-eared fencer with paired blades', 'Curl down with both blades swept back', 'Spring up in place, cross-cut with twin blades and land', 'Twist and draw both blades across the chest'],
  phantom: ['thief with red scarf and dagger', 'Lean low with dagger reversed', 'Thrust the dagger, then pull it back to guard', 'Flick out a concealed snare and crouch'],
  storm_dragoon: ['azure thunder dragoon', 'Set the rear foot and sight along the weapon', 'Throw sharply from the shoulder', 'Wind up and hurl a thunder spear'],
  life_mage: ['fire mage in phoenix colors', 'Cup a flame between the hands', 'Thrust one palm forward to cast', 'Spread the arms like rising phoenix wings'],
  flag_captain: ['standard bearer gripping a sun banner', 'Tilt the flagpole forward', 'Launch the standard like a javelin', 'Lift and plant the banner, cloth billowing'],
  firework_maker: ['festival pyrotechnician carrying a firework tube', 'Set the tube at an upward angle', 'Light the fuse and react to the launch', 'Lift the tube skyward and signal the finale'],
  flower_fairy: ['flower fairy princess with petal wings', 'Draw hands together into a closed bud', 'Blow pollen from cupped palms', 'Unfurl both hands like a flower opening, wings spread'],
  harmonia: ['star singer', 'Raise a hand to the heart and inhale', 'Sing a short clear note and extend an arm', 'Sustain a powerful note, then sweep one arm outward'],
  magnet_tinker: ['magnetic engineer with a large red and blue horseshoe magnet, keep the face and working clothes of the reference, replace the clock motif', 'Brace the magnet with both hands', 'Snap the magnet back as if pulling heavy metal', 'Bring the two poles together in a crushing motion'],
  marionetta: ['puppet queen with a marionette control bar', 'Raise the wooden crossbar', 'Tug the control strings in succession', 'Lift the control bar and bow as at a curtain call'],
  anemone: ['clockwork puppeteer', 'Wind the mechanism', 'Set a small mechanical turret down', 'Pull puppet strings up into a blocking stance'],
  clock_tinker: ['apprentice clockwork mechanic', 'Kneel and wind a key', 'Deploy a tin soldier with a push', 'Turn a wrench twice and stand up'],
  gambler: ['dice gambler', 'Shake dice in cupped hands', 'Roll dice underhand to the right', 'Toss the dice and snap the wrist forward'],
  porter: ['porter carrying a heavy backpack', 'Reach into the pack', 'Heave a parcel forward with both hands', 'Brace, lift and throw overhead'],
  zakar: ['underworld summoner, skull ornament and ceremonial robe', 'Bend one wrist over the focus', 'Release a dark spell from the leading hand', 'Raise both hands to summon a legion'],
  seraph_knight: ['winged seraph paladin', 'Fold wings tight and lower the sword', 'Flare wings and dive forward in place with the sword', 'Open both wings in a protective arch'],
  abyss_knight: ['black horned abyss knight', 'Lower the blade, feet braced', 'Deliver a heavy rising slash', 'Lift the blade to command a shadow army'],
};

const styles = {
  sword: ['swordsman', 'Raise the sword over the shoulder', 'Swing the blade down in a powerful arc', 'Plant the sword and gather strength'],
  bow: ['archer', 'Draw a single arrow to the cheek', 'Release the string and follow through', 'Angle the bow skyward for a special shot'],
  dagger: ['agile blade fighter', 'Lower into a poised crouch', 'Slash forward once then retract', 'Pivot and sweep the blade outward'],
  musket: ['marksman', 'Level the firearm and sight down the barrel', 'Fire with a short controlled recoil and reset', 'Cock the firearm and deliver a heavy shot'],
  lance: ['lancer', 'Point the spear forward', 'Lunge in place with a two-handed thrust', 'Spin the spear once, then brace'],
  flask: ['alchemist', 'Select a flask and draw the arm back', 'Throw a flask overhand', 'Shake the flask twice, then toss it'],
  bomb: ['bomb thrower', 'Prepare a round bomb', 'Throw the bomb overhead', 'Light a fuse and cast the bomb forward'],
  axe: ['axe warrior', 'Wind up with the axe', 'Deliver a broad axe swing', 'Slam the axe down'],
  club: ['heavy brute', 'Raise a heavy fist', 'Swing the heavy arm down', 'Stamp both feet and bellow'],
  holy: ['priest', 'Bring the hands to prayer', 'Extend one hand with an open palm', 'Raise the arms in a blessing'],
  mage: ['spellcaster', 'Draw back the casting hand', 'Cast forward with a short sharp gesture', 'Channel overhead and release the spell'],
  beast: ['creature', 'Lower the head and tense the body', 'Snap the jaws and rake forward', 'Raise the head in a fierce roar'],
  dragon: ['dragon', 'Draw the neck back and inhale', 'Exhale a forceful breath to the right', 'Stretch the neck and roar'],
  wisp: ['floating spirit flame', 'Compress into a bright core', 'Stretch forward in a short pulse', 'Curl the wisps into a luminous spiral'],
  slime: ['slime', 'Compress the body', 'Squash and spring forward in place', 'Inflate and release a ripple'],
  cannon: ['clockwork cannon', 'Tilt the barrel up', 'Fire once with barrel recoil', 'Wind the mechanism'],
};
const overrides = {
  wolf: 'beast', 'form:setsuna_wolf': 'beast', 'form:glen_drake': 'dragon', 'raid:abyss_wyvern': 'dragon',
  hydra: 'dragon', dragonblood_hydra: 'dragon', dragon: 'dragon', earth_drake: 'dragon', thunder_wyvern: 'dragon',
  crystal_king: 'dragon', gem_lizard: 'beast', azure_lizard: 'beast', wisp: 'wisp', dragon_soulfire: 'wisp',
  slime: 'slime', king_slime: 'slime', dark_elf_sniper: 'musket', dragon_hunter_archer: 'musket',
  'fam:cannon': 'cannon', 'fam:knight': 'sword', 'fam:soldier': 'musket', 'fam:shadow': 'mage',
};
const specials = {
  star_princess: ['star-reading princess', 'Sight over a small star between the hands', 'Send the star forward with an open palm', 'Trace a star gate in the air and point skyward'],
  olga: ['scholar of magical gates', 'Raise the grimoire to reading height', 'Turn a page and cast forward', 'Open the grimoire wide, then direct the spell upward'],
  vulcan: ['violet-robed wizard', 'Lift the staff to shoulder height', 'Extend the staff forward with a quick snap', 'Call down a meteor with an overhead sweep'],
  frost_witch: ['frost witch', 'Cradle a crystal near the chest', 'Send the ice bolt straight ahead', 'Touch the ground to spread frost'],
  medic: ['white-robed healer', 'Hold a prayer pose', 'Project a bolt of light with one hand', 'Lift both hands in a restorative blessing'],
  sakura_miko: ['cherry blossom shrine maiden', 'Hold a prayer charm level', 'Sweep the charm forward', 'Make a cleansing sweep with both sleeves'],
  twilight_priest: ['twilight priest', 'Raise one hand in concentration', 'Draw a hand back as if absorbing energy', 'Make a broad rallying gesture'],
  crimson_sword: ['crimson sword fighter', 'Cock the blade at the hip', 'Whip the blade up and forward', 'Bring the blade down to unleash a flame wave'],
  elf_archer: ['forest elf with a bow', 'Draw the bowstring to the cheek', 'Shoot a single arrow', 'Gesture toward the ground to grow a vine wall'],
  shadow_hunter: ['shadow hunter with a dark bow', 'Draw from a stealthy stance', 'Loosen one arrow from cover', 'Pin the target with a low shot'],
  baldo: ['armored gatekeeper', 'Brace the guard', 'Deliver a forceful shove', 'Anchor the feet and defend behind the shield'],
  vulcan_titan: ['inventor and alchemist', 'Prepare a glass flask', 'Lob the flask in a high arc', 'Twist the cap and send a homing flask upward'],
  smoke_alchemist: ['masked poison alchemist', 'Ready the vial near the mask', 'Throw a vial from the hip', 'Tip the vial forward to release miasma'],
  powder_alchemist: ['gunpowder alchemist', 'Hold the powder charge low', 'Toss the charge upward', 'Set down a powder keg with both hands'],
  phantom_mirage: ['feather-hatted musketeer', 'Set the stock against the shoulder', 'Fire and re-level the barrel', 'Lean into one powerful precision shot'],
  iron_gunner: ['heavy iron gunner', 'Brace the gun against the hip', 'Fire one piercing shot with heavy recoil', 'Lock the barrel and discharge a rail shot'],
  quick_gunner: ['quick-draw gunslinger', 'Hold a hand just above the holster', 'Draw and shoot in one quick movement', 'Fire a rapid three-shot burst in place'],
  'fam:shadow': ['summoned shadow soldier', 'Crouch in a guarded stance', 'Project a dark shot', 'Gather shadow energy'],
  'fam:knight': ['mechanical marionette knight', 'Raise the weapon', 'Swing the weapon and shoot forward', 'Return to guard'],
  'fam:soldier': ['wind-up tin soldier', 'Point the weapon at the target', 'Fire with a mechanical kick', 'Wind the key'],
  'fam:cannon': ['wooden clockwork turret', 'Angle the barrel upward', 'Fire once with visible barrel recoil', 'Reset the barrel'],
  mimic: ['mimic treasure chest', 'Crack the lid open', 'Snap the jaws of the lid shut', 'Rattle and expose the fangs'],
  harpy: ['harpy with feathered wings', 'Fold one wing in', 'Fling feathers with one wingbeat', 'Spread both wings wide'],
  goblin_shield: ['goblin shieldbearer', 'Brace the shield', 'Jab the shield forward', 'Lock the shield into position'],
  skeleton_warrior: ['skeleton warrior', 'Draw back the weapon', 'Slash across in a quick arc', 'Raise the weapon overhead'],
  'form:glen_drake': ['Glen in his flame dragon form', 'Spread claws and crouch', 'Spring forward in place, sweep a flaming claw and land', 'Open jaws wide and roar forward in a narrow cone'],
  'form:setsuna_wolf': ['Setsuna in her white ice wolf form', 'Flatten the ears and lower the body', 'Spring into a swift pass-through claw slash in place', 'Lift the muzzle skyward in a long howl'],
};

export function direction(id, t) {
  const key = overrides[id] ?? t?.barrelStyle;
  const [look, aim, attack, cast] = heroes[id] ?? specials[id] ?? styles[key] ?? styles.mage;
  const beast = ['beast', 'dragon', 'slime', 'wisp'].includes(key) || ['mimic', 'fam:cannon'].includes(id);
  const proportions = beast ? 'Retain the original anatomy, silhouette, limb and head count.' :
    'Chibi proportions, exactly 2.5 heads tall, compact body and expressive face.';
  const name = t?.nameEn ?? id.split(':').pop().replaceAll('_', ' ');
  const shape = id === 'king_slime' ? 'Distinct royal crest, larger silhouette.' : '';
  const base = [name + ', ' + look + '.', shape, proportions, 'Single full-body fantasy RPG pixel sprite, side view facing right, stable neutral stance. Match the reference palette, costume and equipment. Crisp pixel clusters, dark outline, clear eye highlights, transparent background.'].filter(Boolean).join(' ');
  const flying = t?.flying || ['harpy','thunder_wyvern','raid:abyss_wyvern'].includes(id);
  const loop = flying ? 'Hover in place in a smooth repeating cycle' :
    key === 'slime' || id === 'mimic' ? 'Squash and stretch in a repeating small hop' :
    'Move through a full repeating gait cycle in place with clear alternating contact poses';
  const motions = {
    idle: id === 'fam:cannon' ? 'Small rhythmic mechanical rocking, keep the base still' :
      'A quiet seamless idle loop, gentle breathing, restrained secondary movement and return to rest',
    walk: loop, aim: aim + ', settle into a steady held pose on the last frame',
    attack, shoot: attack, cast, hit: 'Flinch sharply backward from one hit, then recover balance',
    death: flying ? 'Lose lift, descend and settle completely still' : 'Stagger and collapse, stay down on the last frame',
    appear: 'Unfold into the ready position and settle',
    break: id === 'fam:shadow' ? 'Shrink into a curl of shadow' : 'Shudder and fold into a broken heap',
  };
  return { base, motions };
}
