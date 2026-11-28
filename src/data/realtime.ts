/**
 * リアルタイム戦闘の調整値。
 * わざのクールタイムは「待ち時間」の値（delays.json）を秒に直して使う：待ち時間 ÷ COOLDOWN_DIVISOR 秒
 * （例：通常攻撃 200 → 2.0秒、大爆薬 350 → 3.5秒）。職業の待ち時間倍率もそのまま掛かる。
 */
export const REALTIME = {
  COOLDOWN_DIVISOR: 100,
  /** 状態異常・特性が働く間隔（秒）：毒・祈り（回復）・号令 */
  PULSE_SECONDS: 3,
  /** 風が変わる間隔（秒） */
  WIND_SECONDS: 8,
  /** 足止め：待ち時間の値 ÷ これ 秒だけ動けず、わざのクールタイムも同じだけ延びる */
  SNARE_DIVISOR: 100,
  /** 歩兵の攻撃間隔（秒） */
  INFANTRY_ATTACK_SECONDS: 1.5,
};

/** フック付きロープ（全員が使える）。地形に刺さると引き寄せられ、着いたら縁へよじ登る */
export const HOOK = {
  RANGE: 170,
  SPEED: 260,
  /** リアルタイムでのクールタイム（秒） */
  COOLDOWN: 2.5,
  /** ターン制で使う移動力 */
  TURN_COST: 40,
  /** 着いたときによじ登る勢い */
  MANTLE_VY: 150,
  MANTLE_VX: 55,
};
