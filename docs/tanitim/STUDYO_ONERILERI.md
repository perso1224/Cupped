# Grafik stüdyosu önerileri (2 Ara) — KAHRAMAN_VIDEO_PLANI.md üzerine

## Sanat yönetmeni: "Fincan Sicili"
- Konsept: dedektif dosyası. Krema grenli kâğıt (#FAF8F5, %6 gren, köşelerde %8 kahve halkası lekeleri). Her tip bir belge gibi damgalanır. Logodaki halkalar = parmak izi = "kahven seni ele veriyor".
- 0-1: üstten çizgi Türk kahvesi fincanı, köpüğü logo halkalarına dönüşür; cümle üstte.
- 1-3,3: kayıt "masaya bırakılmış delil polaroidi" (860x1180, krema kenar, -2°, alt menü maskeyle kesilir), sol üstte etiket "DELİL 01 · fincanını kaydet". Dokunuşlar elle çizilmiş kehribar daire (stroke animasyonu).
- 3,3-4: skor Fraunces 800 320px; konfeti yerine kahve çekirdeği + krema kâğıt kırpıntısı (10 kare).
- 4-6,5 Köpük Muhafızı: zemin #15110E, kart kimlik kartı (840x530, -3°), "ONAYLANDI" damgası tek karede, altta köpüklü fincan + cezve, buhar çizgisi metnin altını çizer.
- 6,5-9 Tatlı Dengeci: krema zemin, pasaport sayfası + vize damgası (şeker küpü/lokum), terazi gibi 3 şeker küpü.
- 9-11,5 Kafe Göçebesi: 6 sadakat kartı yelpaze, her birinde tek zımba deliği (uydurma adlar: Köşe, Rıhtım, No:7); "etiketle" cümlesi iple bağlı kâğıt etikette.
- 11,5-13: üç kart masaya üst üste atılır. 13-15: evrim kartı yarım girer, ok noktasında kesilir, son kare = ilk kare halkası.
- Tipografi: açılış Fraunces 800 128px sola hizalı; tip cümleleri 700 78px kelime kelime; vurgu 800 italik #E9A75A (koyu) / #9E3B2C (krema): skandal, tatlı, taahhüt, hangisisin. Etiketler Inter 600 30px, toLocaleUpperCase('tr-TR'). Bölünmez boşluk, İ/Ş/Ç için line-height ≥1,12.
- Kapak sistemi: krema zemin, 760px kahve halkası, cümle halkanın içinde italik 112px, "DOSYA 01/02/03" etiketi. A yarım halka; B ters halka + telve silüeti; C koyu zemin beyaz köpük.
- Cesur fikirler: leke → parmak izi → karta basılır; "ters fal" (fincan ters, telve silüeti tipin objesini çizer: "Fala değil, damağa bak."); zımba delikleri harflerin iç boşluğunu tamamlar.

## Hareket tasarımcısı: "Damla → halka → damga"
- Kurallar: spring damping 20 / stiffness 170 (damgada 400/30, 4 kare). Her kesme vuruşta (104 BPM ≈ 17 kare). Çapraz soldurma yok; eşleşen halka kesmesi / halka maskesi. Metin kelime kelime (8px aşağıdan, 1.12→1, 5 kare); çıkış aşağıdan yukarı maskeyle "süzülür". Her hareket bir kez.
- 0-1: ilk kare okunur; kare 17'de fincanın iç halkası büyüyüp iris geçişiyle kaydı açar.
- 1-3,3: kayıt ~0,95, alt menü kırpık; "+"da halka dalgası; "kaydet" damga gibi basılır; sayaç 2,3'te 4 kare oturur.
- 3,3-4: skor CupGauge fincanına taşınır, fincan dolar, buhar bir kez; rakam kilometre sayacı gibi; konfeti 12 kare tek patlama; "…" noktaları tek tek düşer.
- 4-6,5 desen kırma "fincan kapatma": müzik keser, fincan ters döner tabağa kapanır (10 kare), 6 kare sessizlik koyu zemin, kaldırılınca Köpük Muhafızı kartı; köpük katmanı kartın üstünden çekilir; "skandal." 140px kehribar italik, 2px sarsıntı.
- 6,5-9: parmak izi merkezine zoom, halkalar Tatlı Dengeci'nin halkası olarak açılır; "acı," #9E3B2C, "tatlı" kehribar.
- 9-11,5: Kafe Göçebesi soldan; vuruşlarda 3 vize damgası (±8°); metin 3 parça; "Böyle bir arkadaşını etiketle." + "@" damgası.
- 11,5-13: kartlar iskambil gibi (-12/0/12°) açılır; "Sen hangisisin?" 120px.
- 13-15: evrim kartı üst yarısı iner, ok çizilir ve kesilir; "Tipin değişebilir de…"; son 10 karede yarım ok daireye kapanır = ilk karedeki fincan ağzı, aynı zemin → kesintisiz döngü.
- Açılışlar: A fincan üst yarıda "senin" kehribar; B "dibine" üstü çizili, "damağına" kehribar; C köpüksüz çıplak fincan + "GÜVENME" vize damgası (en durdurucu).
- Cesur fikirler: kayıt fincan ağzı maskesinin içinde başlar, kaydette ekranı kaplar; "durdurana ödül" 2 karelik boş Damak Kimliği kartı "SEN?"; ritmi kahve sesleri tutar (kaşık, cezve, damga "tak").
- Riskler: metin x 60-940, y 230-1530; ekranda ≤6 kelime; gövde ≥56px; halka çizgisi ≥4px (moire); kayıt ölçeği ≤1; sessizlik ≤6 kare; döngü dikişi piksel testi.
