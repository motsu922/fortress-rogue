/**
 * 保存の写し先（iPhone アプリでは端末の Preferences にも書く）。
 * 依存の無い小さな仕組みにして、meta / ui のどちらからも呼べるようにする。
 */
type Hook = (key: string, value: string) => void;
let hook: Hook | null = null;

export function setStorageHook(h: Hook | null): void {
  hook = h;
}

export function notifyStored(key: string, value: string): boolean {
  try {
    hook?.(key, value);
    return true;
  } catch {
    return false;
  }
}
