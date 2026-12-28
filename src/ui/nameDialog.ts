import type Phaser from 'phaser';
import { playerName, pvpOf, validName } from '../meta/pvp';
import { persist, save } from '../meta/store';

export function nameDialog(scene: Phaser.Scene, changed?: () => void, required = !changed) {
  if (document.getElementById('player-name')) return;
  const root = document.createElement('div');
  root.id = 'player-name';
  root.innerHTML = `<style>
  #player-name{position:fixed;inset:0;z-index:10000;background:#0c101cce;display:grid;place-items:center;color:#ffedc0;font:16px sans-serif;overflow:auto;touch-action:pan-y}
  #player-name form{box-sizing:border-box;width:min(92vw,470px);text-align:center;padding:16px 20px;border:2px solid #d7aa57;border-radius:18px;background:linear-gradient(#2e273a,#171326);box-shadow:0 12px 40px #0009}
  #player-name label{display:block;font-weight:bold;font-size:21px}
  #player-name p{margin:8px 0;color:#f3dfbd;font-size:14px;line-height:1.55}
  #player-name input{box-sizing:border-box;width:100%;padding:9px;background:#fff6df;color:#2c1c13;font-size:20px;border:2px solid #c39557;border-radius:9px;text-align:center;user-select:text;-webkit-user-select:text}
  #player-name button{font:bold 17px sans-serif;color:#392115;background:#ffd37d;min-width:38%;border:0;border-radius:10px;padding:11px;margin:0 4px}
  #player-name button[type=button]{background:#444259;color:white}
  #player-name small{display:block;color:#ffc8ac;margin:6px 0 12px}
  </style><form role="dialog" aria-modal="true" aria-label="プレイヤー名">
  <label for="nickname">プレイヤー名を決めよう</label>
  <p>闘技場やランキングでほかの人に表示されます。<br>本名などの個人情報は入れないでください。</p>
  <input id="nickname" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
  <small aria-live="polite">日本語・英数字・「ー」「・」「_」で1〜10文字</small>
  <button type="button">キャンセル</button><button type="submit">決定</button></form>`;
  const input = root.querySelector('input')!;
  input.value = playerName(save);
  const previous = scene.input.enabled;
  scene.input.enabled = false;
  const close = () => {
    scene.events.off('shutdown', close);
    scene.input.enabled = previous;
    root.remove();
  };
  scene.events.once('shutdown', close);
  root.addEventListener('keydown', e => e.stopPropagation());
  const cancel = root.querySelector('button')!;
  if (required) cancel.hidden = true;
  cancel.onclick = close;
  root.querySelector('form')!.onsubmit = e => {
    e.preventDefault();
    const value = input.value.trim().normalize('NFC');
    if (!validName(value)) {
      root.querySelector('small')!.textContent = '使えない名前です。日本語か英数字で1〜10文字にしてください。';
      return;
    }
    pvpOf(save).nickname = value;
    persist();
    close();
    changed?.();
  };
  document.body.append(root);
}
