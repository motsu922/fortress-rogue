// 見下ろし戦闘の敵だけに使う。コマの外へも余白を取り、シートの隣の絵を拾わない。
const PAD = 3;
const RED = '#ff343b';
const EDGE = '#801327';
const MAX_PIXELS = 2 * 1024 * 1024; // RGBA 約8MiB。登場中のコマだけを使い回す。
const outer = [[3,0],[2,2],[0,3],[-2,2],[-3,0],[-2,-2],[0,-3],[2,-2]];
const inner = [[2,0],[2,1],[1,2],[0,2],[-1,2],[-2,1],[-2,0],[-2,-1],[-1,-2],[0,-2],[1,-2],[2,-1]];

export class EnemyOutline {
  private readonly frames = new Map<string, HTMLCanvasElement>();
  private pixels = 0;
  private readonly mask = document.createElement('canvas');

  /** 元の絵と輪郭を1枚にし、同じ敵の同じコマは1回の転送で描く。 */
  draw(c: CanvasRenderingContext2D, id: string, frame: number, image: HTMLImageElement,
    sx: number, sy: number, w: number, h: number, x: number, y: number) {
    const key = id + '/' + frame;
    let tile = this.frames.get(key);
    if (tile) this.frames.delete(key);
    else {
      const size = (w + 2 * PAD) * (h + 2 * PAD);
      while (this.pixels + size > MAX_PIXELS && this.frames.size) {
        const oldest = this.frames.keys().next().value!;
        const old = this.frames.get(oldest)!;
        this.frames.delete(oldest);
        this.pixels -= old.width * old.height;
        old.width = 0;
      }
      tile = document.createElement('canvas');
      tile.width = w + 2 * PAD; tile.height = h + 2 * PAD;
      const ctx = tile.getContext('2d')!;
      const mask = this.mask;
      if (mask.width < w) mask.width = w;
      if (mask.height < h) mask.height = h;
      const m = mask.getContext('2d')!;
      m.clearRect(0, 0, w, h);
      m.drawImage(image, sx, sy, w, h, 0, 0, w, h);
      m.globalCompositeOperation = 'source-in';
      m.fillStyle = RED; m.fillRect(0, 0, w, h);
      m.globalCompositeOperation = 'source-over';
      for (const [dx, dy] of outer) ctx.drawImage(mask, 0, 0, w, h, PAD + dx, PAD + dy, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = EDGE; ctx.fillRect(0, 0, tile.width, tile.height);
      ctx.globalCompositeOperation = 'source-over';
      for (const [dx, dy] of inner) ctx.drawImage(mask, 0, 0, w, h, PAD + dx, PAD + dy, w, h);
      ctx.drawImage(image, sx, sy, w, h, PAD, PAD, w, h);
      this.pixels += size;
    }
    this.frames.set(key, tile);
    c.drawImage(tile, x - PAD, y - PAD);
  }

  dispose() {
    for (const tile of this.frames.values()) tile.width = 0;
    this.frames.clear();
    this.mask.width = 0;
    this.pixels = 0;
  }
}
