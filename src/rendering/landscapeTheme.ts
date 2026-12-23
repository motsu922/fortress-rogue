import type { BackgroundThemeId } from '../data/stages';

// 章・遠征で天気や時間帯が変わるときは、その場面専用の背景を優先する。
export function landscapeTheme(theme: BackgroundThemeId) {
  switch (theme) {
    case 'dayMeadow':
    case 'skyRuins':
    case 'sunsetCanyon':
    case 'twilightHighland':
      return theme;
    default:
      return undefined;
  }
}
export type LandscapeTheme = NonNullable<ReturnType<typeof landscapeTheme>>;
