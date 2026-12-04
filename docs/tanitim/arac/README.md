# Tanıtım videoları nasıl yeniden üretilir

1. `npx expo export --platform web --output-dir $S/web` (S = çalışma klasörü)
2. Örnek veri: `$S/seed/{full,evolve,rescue}.json` (geçici vitest dosyasıyla scoreCup + rescoreAfter ile üretildi).
3. `$S/stage/` içine stage.html, Fraunces 700/800 ttf, assets/icon.png kopyala; `ln -s $S/rec $S/stage/rec`.
4. `node serve.js 8081 $S/web $S/stage &`
5. `S=$S node record.js fast|palate|rescue` (sahte saatle kare kare 2x kayıt)
6. `S=$S node render.js fast|palate|rescue` → `$S/videos/<ad>.mp4` (1080x1920, 30 fps, sessiz ses izi)
