# Duru — Efe

Sade, tek sayfalık bir site. Tek dosya: `index.html`. Başka hiçbir şeye ihtiyacı yok.

## Yayına alma

**Vercel (önerilen):** GitHub deposu Vercel'e bağlanır, her `git push` otomatik yayınlanır.
Framework yok, build komutu yok — statik dosya olarak doğrudan servis edilir.

**GitHub Pages:** Settings → Pages → Branch: `main` / `root` → Save.

## Yerelde açma

`index.html` dosyasını tarayıcıda açmak yeterli.

## Notlar

- Mobil öncelikli: tek elle kullanım, güvenli alan (çentik) desteği.
- Dışarıdan yalnızca Google Fonts yükleniyor; internet yoksa sistem fontuna düşer.
- Hareket azaltma tercihi (`prefers-reduced-motion`) destekleniyor.
