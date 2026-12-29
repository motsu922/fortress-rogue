import { HERO_TYPES, type HeroType } from '../data/heroTypes';

const size = 96;
let sheet:HTMLCanvasElement|undefined;

/** 編成と戦闘中の控えで同じ紋章を使う。初回に4種だけ描く。 */
export function roleSheet() {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas');
  canvas.width = size * HERO_TYPES.length;
  canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.lineJoin = 'round';
  const ink = '#180e28';
  const gradient = (...colors: string[]) => {
    const g = c.createLinearGradient(0, 6, 0, 90);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  };
  const gold = gradient('#fffde0', '#ffdc6e', '#df8628', '#fff2a2');
  const paint = (path: string, fill: string | CanvasGradient, edge = 0, stroke: string | CanvasGradient = ink) => {
    const p = new Path2D(path);
    if (edge) {
      c.strokeStyle = stroke;
      c.lineWidth = edge;
      c.stroke(p);
    }
    c.fillStyle = fill;
    c.fill(p);
  };
  const mirror = (draw: () => void) => {
    draw();
    c.save();
    c.translate(size, 0);
    c.scale(-1, 1);
    draw();
    c.restore();
  };
  const draw: Record<HeroType, () => void> = {
    attack: () => mirror(() => {
      // 両刃の赤い剣。剣先と柄を離し、縮小しても交差が読めるようにする。
      c.save();
      c.translate(48, 48);
      c.rotate(-Math.PI / 4);
      c.translate(-48, -48);
      paint('M42 72H54V96H42Z', '#942846', 7);
      paint('M48 89L57 97L48 105L39 97Z', gold, 6);
      paint('M48 -8L59 11V73H37V11Z', gold, 7);
      paint('M48 -4L56 13V70H40V13Z', gradient('#ffb26b', '#ff503f', '#cc1134'));
      paint('M48 1L48 71H56V13Z', '#bd1538');
      paint('M48 -3L40 13V58L45 14Z', '#fff7c7');
      paint('M26 66L48 71L70 66V77L48 83L26 77Z', gold, 6);
      paint('M48 65L57 75L48 84L39 75Z', '#ff4027', 4);
      c.restore();
    }),
    guard: () => {
      paint('M48 5Q65 15 87 18C87 54 80 73 48 91C16 73 9 54 9 18Q31 15 48 5Z', gold, 7);
      paint('M48 15Q63 23 78 25Q78 63 48 81Q18 63 18 25Q33 23 48 15Z', gradient('#9af6ff', '#188eff', '#1731a9'), 4, '#74392d');
      paint('M48 16Q62 23 77 26Q77 63 48 80Z', gradient('#448aff', '#1934b9', '#141859'));
      paint('M48 22L55 39L69 45L55 51L48 70L41 51L27 45L41 39Z', gold, 5, '#142b77');
      paint('M48 23L48 46L28 45L41 39Z', '#fffde9');
    },
    support: () => {
      mirror(() => {
        paint('M38 37Q17 32 4 16Q4 41 15 45L9 44Q10 56 21 60L15 60Q19 72 36 73Z', gold, 6);
        paint('M9 29Q20 37 32 40L28 49Q13 42 9 29ZM15 50L29 55V62Q19 58 15 50Z', '#fffdef');
      });
      c.save();
      c.translate(48, 48);
      c.scale(0.84, 1);
      c.translate(-48, -48);
      const cross = 'M38 11H58V34H79V56H58V81H38V56H17V34H38Z';
      paint(cross, gold, 16);
      paint(cross, gradient('#c7ffab', '#32f396', '#009a77'), 9, gold);
      paint('M58 34H79L72 41H51V19L58 11ZM17 56L24 49H51V75L58 81H38V56Z', '#078861');
      paint('M38 11H58L51 18H45V41H24L17 34H38Z', '#f2ffce');
      c.restore();
    },
    special: () => {
      paint('M48 12A36 36 0 1 1 47.99 12Z', gold, 7);
      paint('M48 18A30 30 0 1 1 47.99 18Z', '#351058');
      mirror(() => paint('M14 14L49 31V65L14 82L30 48Z', '#b267ff', 5));
      const star = 'M48 6L60 36L90 48L60 60L48 90L36 60L6 48L36 36Z';
      paint(star, gold, 9);
      paint(star, gradient('#fff6ff', '#f498ff', '#863aff'), 5, gold);
      paint('M48 7V48H7L36 36Z', '#fff1ff');
      paint('M48 89V48H89L60 60Z', '#8c33f1');
      paint('M48 29L62 48L48 67L34 48Z', '#7221be');
      paint('M48 36L56 48L48 60L40 48Z', '#fff6d5');
    },
  };
  HERO_TYPES.forEach((type, i) => {
    c.save();
    c.translate(i * size, 0);
    draw[type]();
    c.restore();
  });
  sheet=canvas;
  return canvas;
}

export function roleIcon(type: HeroType) {
  const icon=document.createElement('canvas');
  icon.width=icon.height=size;
  icon.getContext('2d')!.drawImage(roleSheet(),size*HERO_TYPES.indexOf(type),0,size,size,0,0,size,size);
  icon.setAttribute('aria-hidden','true');
  return icon;
}
