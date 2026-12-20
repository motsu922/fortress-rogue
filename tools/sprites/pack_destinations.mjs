// ホーム用の小窓5枚を、ゲーム内と同じCanvasの切り出しとフェードで1枚のシートに。
// 背景の更新時に node tools/sprites/pack_destinations.mjs（Playwright の Chromium を使用）
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const sources = ['menu_bg_day', 'menu_bg_camp', 'arena/arena_bg', 'menu_bg_dusk', 'menu_bg_guild'];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
try {
  const page = await browser.newPage();
  const sheet = await page.evaluate(async urls => {
    const cv = document.createElement('canvas');
    cv.width = 204;
    cv.height = 82 * urls.length;
    const ctx = cv.getContext('2d');
    for (const [i, url] of urls.entries()) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = i ? 166 : 204, h = i ? 56 : 82;
      ctx.save();
      ctx.translate(204 - w, 82 * i + (82 - h) / 2);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      const scale = Math.max(w / img.width, h / img.height);
      ctx.drawImage(img, (w - img.width * scale) / 2, (h - img.height * scale) * 0.45, img.width * scale, img.height * scale);
      const fade = ctx.createLinearGradient(0, 0, w, 0);
      fade.addColorStop(0, 'transparent');
      fade.addColorStop(0.68, 'white');
      fade.addColorStop(1, 'white');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    return cv.toDataURL('image/webp', 0.94).split(',')[1];
  }, sources.map(id => 'data:image/webp;base64,' + readFileSync(`public/ui/${id}.webp`).toString('base64')));
  writeFileSync('public/ui/destinations.webp', Buffer.from(sheet, 'base64'));
} finally {
  await browser.close();
}
