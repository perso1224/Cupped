// Kurulumdan sonra (npm postinstall) bağımlılıklara küçük, davranışı değiştirmeyen düzeltmeler uygular.
// Her yama idempotent: zaten uygulanmışsa ya da kaynak değişmişse dokunmaz, sadece bilgi yazar.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const patches = [
  {
    // Xcode 26.3 (GitHub'ın Intel Mac'leri) Swift derleyicisi `nonisolated(unsafe)` işaretli işaretçiyi
    // @JavaScriptActor kapanışına geçirirken "sending 'slot' risks causing data races" hatası veriyor;
    // yeni Xcode kabul ediyor. İşaretçi, Sendable bir tamsayı olarak taşınıp kapanış içinde geri çevrilir (aynı adres).
    file: 'node_modules/expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift',
    from: `    try runtime._withUnsafeGuaranteedRef { runtime in
      try JavaScriptActor.assumeIsolated {
        try encode(JavaScriptValue.Slot(slot), runtime)
      }
    }`,
    to: `    let slotAddress = UInt(bitPattern: slot)
    try runtime._withUnsafeGuaranteedRef { runtime in
      try JavaScriptActor.assumeIsolated {
        let slot = UnsafeMutablePointer<facebook.jsi.Value>(bitPattern: slotAddress)!
        try encode(JavaScriptValue.Slot(slot), runtime)
      }
    }`,
  },
  {
    // iPad'de iPhone'daki alt menünün aynısı (WhatsApp'taki gibi): Apple'ın sekme çubuğu iPad'de normalde üstte
    // durur. Sekme denetleyicisine "dar ekran" (compact) özelliği verilince iPhone'daki yüzen Liquid Glass alt menüyü
    // çizer. Yalnızca iPad'de ve iOS 17+'da; iPhone'da hiçbir şey değişmez.
    file: 'node_modules/react-native-screens/ios/tabs/host/RNSTabBarController.mm',
    from: `  if (self = [super init]) {
    _tabScreenControllers = nil;`,
    to: `  if (self = [super init]) {
    if (@available(iOS 17.0, *)) {
      if (UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPad) {
        self.traitOverrides.horizontalSizeClass = UIUserInterfaceSizeClassCompact;
      }
    }
    if (UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPad) {
      [self.tabBar.layer addObserver:self forKeyPath:@"position" options:0 context:NULL];
      [self.tabBar.layer addObserver:self forKeyPath:@"bounds" options:0 context:NULL];
    }
    _tabScreenControllers = nil;`,
  },
  {
    // iPad: dar ekran özelliğiyle alt menü tüm genişliğe yayılır (sekmeler solda, "+" en sağda kalır).
    // Çubuğu iPhone genişliğine yakın, ortalanmış bir alana daraltır: menü ve "+" ekranın ortasında yan yana.
    // Yalnızca iPad'de; iPhone'da hiçbir şey değişmez.
    // İlk sekme seçiminde UIKit çubuğu denetleyicinin yerleşiminden sonra yeniden tam genişliğe yayıyordu;
    // bu yüzden seçimden hemen sonra ve geçiş animasyonu bitince de yeniden ortalanır.
    // Sekme geçişinde UIKit çubuğu bir an sola (x=0) taşıyordu (7 Ara iPad videosu): çubuğun katmanı
    // gözlenir, konumu/boyutu her değiştiğinde aynı karede yeniden ortalanır (ekrana sola kaymış hâli çizilmez).
    file: 'node_modules/react-native-screens/ios/tabs/host/RNSTabBarController.mm',
    from: `  return self;
}

#pragma mark - Public API`,
    to: `  return self;
}

- (void)viewDidLayoutSubviews
{
  [super viewDidLayoutSubviews];
  [self cuppedCenterTabBar];
}

- (void)observeValueForKeyPath:(NSString *)keyPath
                      ofObject:(id)object
                        change:(NSDictionary<NSKeyValueChangeKey, id> *)change
                       context:(void *)context
{
  if (object == self.tabBar.layer) {
    [self cuppedCenterTabBar];
    return;
  }
  [super observeValueForKeyPath:keyPath ofObject:object change:change context:context];
}

- (void)dealloc
{
  if (UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPad) {
    [self.tabBar.layer removeObserver:self forKeyPath:@"position"];
    [self.tabBar.layer removeObserver:self forKeyPath:@"bounds"];
  }
}

- (void)cuppedCenterTabBarSoon
{
  if (UIDevice.currentDevice.userInterfaceIdiom != UIUserInterfaceIdiomPad) return;
  [self cuppedCenterTabBar];
  __weak RNSTabBarController *weakSelf = self;
  dispatch_async(dispatch_get_main_queue(), ^{ [weakSelf cuppedCenterTabBar]; });
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.35 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
    [weakSelf cuppedCenterTabBar];
  });
}

- (void)cuppedCenterTabBar
{
  if (UIDevice.currentDevice.userInterfaceIdiom != UIUserInterfaceIdiomPad) return;
  CGFloat full = self.view.bounds.size.width;
  CGFloat w = MIN(full, 500.0);
  CGRect f = self.tabBar.frame;
  if (full < 1.0) return;
  if (fabs(f.size.width - w) < 0.5 && fabs(f.origin.x - (full - w) / 2.0) < 0.5) return;
  f.origin.x = (full - w) / 2.0;
  f.size.width = w;
  self.tabBar.frame = f;
}

#pragma mark - Public API`,
  },
  {
    // iPad: sekme seçilince çubuğu yeniden ortala (yukarıdaki yamanın yardımcısı).
    file: 'node_modules/react-native-screens/ios/tabs/host/RNSTabBarController.mm',
    from: `  [self userDidSelectViewController:viewController];
  _isHandlingExplicitSelectionUpdate = NO;
}`,
    to: `  [self userDidSelectViewController:viewController];
  _isHandlingExplicitSelectionUpdate = NO;
  [self cuppedCenterTabBarSoon];
}`,
  },
];

for (const p of patches) {
  if (!existsSync(p.file)) {
    console.log(`[patchDeps] atlandı (dosya yok): ${p.file}`);
    continue;
  }
  const src = readFileSync(p.file, 'utf8');
  if (src.includes(p.to)) {
    console.log(`[patchDeps] zaten uygulanmış: ${p.file}`);
  } else if (src.includes(p.from)) {
    writeFileSync(p.file, src.replace(p.from, p.to));
    console.log(`[patchDeps] uygulandı: ${p.file}`);
  } else {
    // Kütüphane güncellenince yama sessizce düşmesin: kurulum hata verir, yama yeni sürüme uyarlanmalı
    console.error(`[patchDeps] HATA: kaynak değişmiş, yama uygulanamadı: ${p.file}`);
    process.exitCode = 1;
  }
}
