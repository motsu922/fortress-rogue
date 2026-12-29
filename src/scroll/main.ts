import './meadow.css';
import './storyPortrait.css';
import '@fontsource/mochiy-pop-one/latin-400.css';
import '@fontsource/dotgothic16';
import { MeadowSound } from './assets';
import { mountMeadow } from './runtime';

void mountMeadow({
  root: document,
  valley: !new URLSearchParams(location.search).has('side') && document.body.dataset.view !== 'side',
  sound: new MeadowSound(),
  signal: new AbortController().signal,
}).catch(error => {
  document.getElementById('loading')!.textContent = '素材を読み込めません。ページを開き直してください。';
  console.error(error);
});
