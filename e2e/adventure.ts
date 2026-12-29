import { expect, type Page } from '@playwright/test';

/** 冒険の戦場を離れる操作は、実際の入口と同じ手順を通す。 */
export async function destinations(page: Page) {
  const panel=page.locator('#adventure-drawer');
  if(!await panel.isVisible()) {
    if(await page.locator('#world.started').isVisible()) {
      await page.locator('#pause').click();
      await page.getByRole('button',{name:'冒険を開く'}).click();
    } else await page.locator('#journey-toggle').click();
  }
  if(!await panel.locator('.journey-grid').isVisible()) await panel.locator('[data-tab=journey]').click();
  return panel;
}
export async function visit(page:Page,scene:string) {
  const panel=await destinations(page);
  await panel.locator('[data-scene='+scene+']').click();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  await page.waitForFunction(key=>(window as unknown as {__game:import('phaser').Game}).__game.scene.isActive(key),scene);
  await page.waitForTimeout(400);
}
