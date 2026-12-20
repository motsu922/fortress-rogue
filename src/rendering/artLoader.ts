/** public の画像を読み込んで使い回す（背景・地面の絵。届いていない・読めない時は null） */
const images = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    // 遠景・中景・地面を3組まで。背景キャンバスに転写した元画像を全テーマ分保持しない。
    if (images.size >= 9) images.delete(images.keys().next().value!);
    images.set(url, p);
  }
  return p;
}

/** 画像の画素（地面の模様を1ドットずつ読む） */
export function pixelsOf(img: HTMLImageElement): ImageData {
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const ctx = cv.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height);
}
