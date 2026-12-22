import AppIntents
import ImageIO
import SwiftUI
import WidgetKit

/// Telefon dili Türkçe değilse widget İngilizce (uygulamayla aynı kural).
private let widgetIsTurkish = (Locale.preferredLanguages.first ?? "tr").lowercased().hasPrefix("tr")
private func L(_ tr: String, _ en: String) -> String { widgetIsTurkish ? tr : en }

// Cupped ana ekran, kilit ekranı ve Kontrol Merkezi widget'ları.
// Uygulama özeti (JSON) ortak alana (App Group "group.<uygulama kimliği>") yazar (modules/cupped-widget):
// { "days": { "2026-11-24": [fincan, skorToplamı, enİyi, kafeinMg] }, "streak": 12, "streakDay": "2026-11-24",
//   "wall": "0102…" (son 182 gün, 0–3), "wallEnd": "2026-11-24",
//   "last": { "at": ISO, "score": 72, "method": "Espresso", "rating": 4, "place": "…" }, "caffeineRef": 400 }
// Son fincanın küçük fotoğrafı aynı alanda "widget-last.jpg".
// "Bugün", "bu hafta" ve duvar widget'ın kendi saatine göre hesaplanır; uygulama açılmasa da gün dönünce doğru kalır.

// MARK: - Ortak alan

enum Shared {
  static var groupId: String? {
    guard let id = Bundle.main.bundleIdentifier else { return nil }
    let parent = id.hasSuffix(".widget") ? String(id.dropLast(".widget".count)) : id
    return "group.\(parent)"
  }

  static func json() -> [String: Any] {
    guard let g = groupId,
          let raw = UserDefaults(suiteName: g)?.string(forKey: "widget"),
          let data = raw.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
    return obj
  }

  /// Son fincanın fotoğrafı, widget belleğine sığsın diye küçültülerek okunur.
  static func lastPhoto(maxPixel: Int = 500) -> UIImage? {
    guard let g = groupId,
          let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: g) else { return nil }
    let url = dir.appendingPathComponent("widget-last.jpg")
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    let opts: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixel,
    ]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    return UIImage(cgImage: cg)
  }

  // Her seferinde güncel saat dilimiyle (widget süreci yolculukta saat dilimi değişince de yaşayabilir;
  // sabit değer eski dilimde "bugün" sayardı). İkisi de ucuz.
  static var calendar: Calendar {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = .current
    return c
  }

  static var keyFormatter: DateFormatter {
    let f = DateFormatter()
    f.calendar = calendar
    f.timeZone = .current
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f
  }

  static func key(_ d: Date) -> String { keyFormatter.string(from: d) }
}

// MARK: - Veri

struct LastCup {
  var at: Date
  var score: Int
  var method: String
  var rating: Int?
  var place: String?
}

struct CuppedSummary {
  var streak: Int
  var today: Int
  var week: [Bool]
  var todayIndex: Int
  var weekCups: Int
  var weekAvg: Int?
  var caffeineMg: Int
  var caffeineRef: Int
  /// Fincan Duvarı: en eskiden bugüne, gün başına 0–3. Son eleman bugün.
  var wall: [Int]
  var last: LastCup?

  static let placeholder = CuppedSummary(
    streak: 5, today: 1, week: [true, true, false, true, true, false, false], todayIndex: 4, weekCups: 6, weekAvg: 72,
    caffeineMg: 180, caffeineRef: 400,
    wall: (0..<182).map { i in [0, 1, 1, 2, 0, 1, 3][i % 7] },
    last: LastCup(at: Date().addingTimeInterval(-5400), score: 72, method: "Filtre / V60", rating: 4, place: nil))

  static func load(now: Date = Date()) -> CuppedSummary {
    let obj = Shared.json()
    var days: [String: [Int]] = [:]
    if let d = obj["days"] as? [String: [Any]] {
      for (k, v) in d { days[k] = v.compactMap { ($0 as? NSNumber)?.intValue } }
    }
    let streak = (obj["streak"] as? NSNumber)?.intValue ?? 0
    let streakDay = obj["streakDay"] as? String ?? ""
    let cal = Shared.calendar
    let key = Shared.key

    let todayKey = key(now)
    let yesterdayKey = key(cal.date(byAdding: .day, value: -1, to: now) ?? now)
    let liveStreak = (streakDay == todayKey || streakDay == yesterdayKey) ? streak : 0
    let todayRow = days[todayKey] ?? []
    let today = todayRow.first ?? 0
    let caffeine = todayRow.count > 3 ? todayRow[3] : 0

    // Pazartesi başlayan hafta (weekday: Pazar = 1)
    let todayIndex = (cal.component(.weekday, from: now) + 5) % 7
    let monday = cal.date(byAdding: .day, value: -todayIndex, to: now) ?? now
    var week = [Bool](repeating: false, count: 7)
    var cups = 0
    var sum = 0
    for i in 0..<7 {
      guard let d = cal.date(byAdding: .day, value: i, to: monday), let v = days[key(d)], let n = v.first, n > 0 else { continue }
      week[i] = true
      cups += n
      sum += v.count > 1 ? v[1] : 0
    }
    let avg: Int? = cups > 0 ? Int((Double(sum) / Double(cups)).rounded()) : nil

    // Duvar: kayıt wallEnd gününde biter; o günden bu yana geçen günler boş (uygulama açılmadıysa fincan da yok)
    var wall = [Int](repeating: 0, count: 182)
    if let w = obj["wall"] as? String, let endKey = obj["wallEnd"] as? String, let end = Shared.keyFormatter.date(from: endKey) {
      let gap = max(0, cal.dateComponents([.day], from: cal.startOfDay(for: end), to: cal.startOfDay(for: now)).day ?? 0)
      let digits = w.compactMap { $0.wholeNumberValue }
      for (i, v) in digits.enumerated() {
        let pos = i - gap - (digits.count - wall.count)
        if pos >= 0 && pos < wall.count { wall[pos] = v }
      }
    }

    var last: LastCup?
    if let l = obj["last"] as? [String: Any], let atStr = l["at"] as? String {
      let iso = ISO8601DateFormatter()
      iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
      if let at = iso.date(from: atStr) ?? ISO8601DateFormatter().date(from: atStr) {
        last = LastCup(
          at: at,
          score: (l["score"] as? NSNumber)?.intValue ?? 0,
          method: l["method"] as? String ?? "",
          rating: (l["rating"] as? NSNumber)?.intValue,
          place: l["place"] as? String)
      }
    }

    return CuppedSummary(
      streak: liveStreak, today: today, week: week, todayIndex: todayIndex, weekCups: cups, weekAvg: avg,
      caffeineMg: caffeine, caffeineRef: (obj["caffeineRef"] as? NSNumber)?.intValue ?? 400,
      wall: wall, last: last)
  }
}

struct CuppedEntry: TimelineEntry {
  let date: Date
  let summary: CuppedSummary
  var photo: UIImage? = nil
}

struct CuppedProvider: TimelineProvider {
  var withPhoto = false

  func placeholder(in context: Context) -> CuppedEntry {
    CuppedEntry(date: Date(), summary: .placeholder)
  }

  func getSnapshot(in context: Context, completion: @escaping (CuppedEntry) -> Void) {
    if context.isPreview {
      completion(CuppedEntry(date: Date(), summary: .placeholder))
    } else {
      completion(CuppedEntry(date: Date(), summary: .load(), photo: withPhoto ? Shared.lastPhoto() : nil))
    }
  }

  // Şimdi + gece yarısı (gün dönünce "bugün", seri ve duvar yeniden hesaplanır). Uygulama her kayıtta ayrıca yeniler.
  func getTimeline(in context: Context, completion: @escaping (Timeline<CuppedEntry>) -> Void) {
    let now = Date()
    let cal = Calendar.current
    let midnight = cal.startOfDay(for: cal.date(byAdding: .day, value: 1, to: now) ?? now)
    let photo = withPhoto ? Shared.lastPhoto() : nil
    let entries = [
      CuppedEntry(date: now, summary: .load(now: now), photo: photo),
      CuppedEntry(date: midnight, summary: .load(now: midnight.addingTimeInterval(1)), photo: photo),
    ]
    completion(Timeline(entries: entries, policy: .after(midnight.addingTimeInterval(60))))
  }
}

// MARK: - Renkler

extension Color {
  static let cuppedAccent = Color(red: 0xD9 / 255, green: 0x8B / 255, blue: 0x2B / 255)
  static let cuppedBg = Color(UIColor { $0.userInterfaceStyle == .dark
    ? UIColor(red: 0x24 / 255, green: 0x1C / 255, blue: 0x17 / 255, alpha: 1)
    : UIColor.white })
  static let cuppedText = Color(UIColor { $0.userInterfaceStyle == .dark
    ? UIColor(red: 0xF5 / 255, green: 0xEE / 255, blue: 0xE8 / 255, alpha: 1)
    : UIColor(red: 0x1C / 255, green: 0x16 / 255, blue: 0x13 / 255, alpha: 1) })
  static let cuppedEmpty = Color(UIColor { $0.userInterfaceStyle == .dark
    ? UIColor(red: 0x3A / 255, green: 0x2F / 255, blue: 0x28 / 255, alpha: 1)
    : UIColor(red: 0xEF / 255, green: 0xE8 / 255, blue: 0xE1 / 255, alpha: 1) })
  /// Boş gün/iz rengi: tam renkte kart tonu; renklendirilmiş/şeffaf görünümde sönük (dolu günlerden güçlü görünmesin).
  static func cuppedEmpty(_ mode: WidgetRenderingMode) -> Color {
    mode == .fullColor ? .cuppedEmpty : Color.primary.opacity(0.15)
  }
  static let cuppedWarn = Color(red: 0xC2 / 255, green: 0x4A / 255, blue: 0x2E / 255)
}

private let newCupURL = URL(string: "cupped://new")!
private let homeURL = URL(string: "cupped:///")!
private let wallURL = URL(string: "cupped:///wall")!
private let dayLetters = widgetIsTurkish ? ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"] : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]

extension View {
  /// iOS 17+: sistem arka planı (StandBy, iOS 26 cam/renkli görünümlerde sistem uyarlar). Öncesi: düz kart rengi.
  /// Kilit ekranı (accessory) widget'larında arka plan saydam kalır.
  @ViewBuilder func cuppedBackground(accessory: Bool = false) -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      self.containerBackground(for: .widget) { accessory ? Color.clear : Color.cuppedBg }
    } else if accessory {
      self
    } else {
      self.padding().background(Color.cuppedBg)
    }
  }
}

// MARK: - Ortak parçalar

/// Uygulamadaki seri simgesi: kahve çekirdeği (Assets.xcassets/CuppedBean, şablon; uygulamadaki Bean çiziminin aynısı).
struct BeanIcon: View {
  var size: CGFloat
  var body: some View {
    Image("CuppedBean").resizable().renderingMode(.template).scaledToFit().frame(width: size, height: size)
  }
}

struct StreakBlock: View {
  let s: CuppedSummary

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline, spacing: 3) {
        BeanIcon(size: 20).foregroundColor(.cuppedAccent).widgetAccentable()
        Text("\(s.streak)")
          .font(.system(size: 36, weight: .bold, design: .serif))
          .foregroundColor(.cuppedAccent)
          .widgetAccentable()
          .minimumScaleFactor(0.6)
          .lineLimit(1)
      }
      Text(s.streak > 0 ? L("günlük seri", "day streak") : L("seri başlat", "start a streak"))
        .font(.footnote)
        .foregroundColor(.secondary)
      Spacer(minLength: 4)
      Text(s.today > 0 ? L("Bugün \(s.today) fincan", "\(s.today) \(s.today == 1 ? "cup" : "cups") today") : L("Bugün henüz fincan yok", "No cups today"))
        .font(.footnote.weight(.semibold))
        .foregroundColor(.cuppedText)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
    }
  }
}

struct AddButton: View {
  @Environment(\.widgetRenderingMode) var mode

  var body: some View {
    // Yalnızca daire vurgulu: renklendirilmiş görünümde "+" daireyle aynı renge boyanıp kaybolmasın
    ZStack {
      Circle().fill(Color.cuppedAccent).widgetAccentable()
      Image(systemName: "plus")
        .font(.system(size: 16, weight: .bold))
        .foregroundColor(mode == .fullColor ? Color(red: 0x1C / 255, green: 0x16 / 255, blue: 0x13 / 255) : .primary)
    }
    .frame(width: 32, height: 32)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(L("Yeni fincan ekle", "Add a new cup"))
  }
}

struct WeekStamps: View {
  @Environment(\.widgetRenderingMode) var mode
  let s: CuppedSummary

  var body: some View {
    let days = s.week.filter { $0 }.count
    HStack(spacing: 0) {
      ForEach(0..<7, id: \.self) { i in
        VStack(spacing: 4) {
          Text(dayLetters[i])
            .font(.caption2.weight(i == s.todayIndex ? .bold : .regular))
            .foregroundColor(.secondary)
          ZStack {
            Circle().fill(s.week[i] ? Color.cuppedAccent : Color.cuppedEmpty(mode)).widgetAccentable(s.week[i])
            if i == s.todayIndex && !s.week[i] {
              Circle().strokeBorder(Color.cuppedAccent, lineWidth: 2).widgetAccentable()
            }
            if s.week[i] {
              // Koyu tik: turuncu üzerinde beyazdan daha okunur; renklendirilmiş görünümde vurgu dışında kalır
              Image(systemName: "checkmark")
                .font(.system(size: 10, weight: .heavy))
                .foregroundColor(mode == .fullColor ? Color(red: 0x1C / 255, green: 0x16 / 255, blue: 0x13 / 255) : .primary)
            }
          }
          .frame(width: 22, height: 22)
        }
        .frame(maxWidth: .infinity)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(days > 0 ? L("Bu hafta \(days) gün kahve", "Coffee on \(days) \(days == 1 ? "day" : "days") this week") : L("Bu hafta henüz kahve yok", "No coffee this week"))
  }
}

// MARK: - 1) Seri ve hafta (küçük, orta, kilit ekranı)

struct CuppedWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: CuppedEntry

  var body: some View {
    let s = entry.summary
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          BeanIcon(size: 13)
          Text("\(s.streak)").font(.system(size: 20, weight: .bold, design: .rounded))
        }
      }
      .widgetURL(newCupURL)
      .accessibilityLabel(s.streak > 0 ? L("\(s.streak) günlük seri", "\(s.streak) day streak") : L("Seri yok, bugün başlat", "No streak, start one today"))
      .cuppedBackground(accessory: true)
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        Label { Text(s.streak > 0 ? L("\(s.streak) günlük seri", "\(s.streak) day streak") : L("Seri başlat", "Start a streak")) } icon: { BeanIcon(size: 15) }.font(.headline)
        Text(s.today > 0 ? L("Bugün \(s.today) fincan", "\(s.today) \(s.today == 1 ? "cup" : "cups") today") : L("Bugün henüz fincan yok", "No cups today")).font(.caption)
        Text(s.weekCups > 0 ? L("Bu hafta \(s.weekCups) fincan", "\(s.weekCups) \(s.weekCups == 1 ? "cup" : "cups") this week") : L("Bu hafta henüz yok", "None this week")).font(.caption).foregroundColor(.secondary)
      }
      .widgetURL(newCupURL)
      .cuppedBackground(accessory: true)
    case .accessoryInline:
      Label(s.streak > 0 ? L("\(s.streak) gün seri · bugün \(s.today) fincan", "\(s.streak) day streak · \(s.today) \(s.today == 1 ? "cup" : "cups") today") : L("Bugün \(s.today) fincan", "\(s.today) \(s.today == 1 ? "cup" : "cups") today"), image: "CuppedBean")
        .widgetURL(newCupURL)
        .cuppedBackground(accessory: true)
    case .systemMedium:
      ZStack(alignment: .topTrailing) {
        HStack(alignment: .top, spacing: 16) {
          StreakBlock(s: s)
          VStack(alignment: .trailing, spacing: 0) {
            Spacer(minLength: 40)
            WeekStamps(s: s)
            Spacer(minLength: 6)
            Text(s.weekCups > 0 ? L("Bu hafta \(s.weekCups) fincan · ort. \(s.weekAvg ?? 0)", "\(s.weekCups) \(s.weekCups == 1 ? "cup" : "cups") this week · avg. \(s.weekAvg ?? 0)") : L("Bu hafta henüz fincan yok", "No cups this week"))
              .font(.caption)
              .foregroundColor(.secondary)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
          }
        }
        Link(destination: newCupURL) { AddButton() }
      }
      .widgetURL(homeURL)
      .cuppedBackground()
    default:
      // Küçük: tamamına dokununca yeni fincan
      ZStack(alignment: .topTrailing) {
        StreakBlock(s: s).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        AddButton()
      }
      .widgetURL(newCupURL)
      .cuppedBackground()
    }
  }
}

struct CuppedWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "CuppedWidget", provider: CuppedProvider()) { entry in
      CuppedWidgetView(entry: entry)
    }
    .configurationDisplayName(L("Seri ve hafta", "Streak & week"))
    .description(L("Serin, bugünkü fincanların ve haftan. + ile hızlı ekle.", "Your streak, today's cups and your week. Tap + to add quickly."))
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - 2) Fincan Duvarı (orta, büyük)

struct WallGrid: View {
  @Environment(\.widgetRenderingMode) var mode
  let wall: [Int]
  let now: Date
  /// Alt yazı: (kahve içilen gün, gösterilen hafta) → metin. Izgaranın altında, çizilen haftalara göre.
  var caption: (Int, Int) -> String
  var captionFont: Font = .caption2

  private func color(_ v: Int) -> Color {
    switch v {
    case 0: return .cuppedEmpty(mode)
    case 1: return Color.cuppedAccent.opacity(0.45)
    case 2: return Color.cuppedAccent.opacity(0.72)
    default: return .cuppedAccent
    }
  }

  var body: some View {
    GeometryReader { g in
      let gap: CGFloat = 3
      let captionH: CGFloat = 16
      let maxWeeks = (wall.count + 6) / 7
      let cellH = max(4, (g.size.height - captionH - gap * 6) / 7)
      // Önce yükseklikten hücre boyu, sonra genişliğe sığan hafta sayısı; genişlik hepsine yetmiyorsa hücre küçülür
      let fit = Int((g.size.width + gap) / (cellH + gap))
      let weeks = max(1, min(maxWeeks, fit))
      let cell = min(cellH, (g.size.width - gap * CGFloat(weeks - 1)) / CGFloat(weeks))
      // Son sütun bu hafta (Pazartesi başlar); bugünden sonraki günler boş kalır
      let todayRow = (Shared.calendar.component(.weekday, from: now) + 5) % 7
      let shownDays = (weeks - 1) * 7 + todayRow + 1
      let active = wall.suffix(shownDays).filter { $0 > 0 }.count
      VStack(alignment: .leading, spacing: 4) {
        HStack(alignment: .top, spacing: gap) {
          ForEach(0..<weeks, id: \.self) { col in
            VStack(spacing: gap) {
              ForEach(0..<7, id: \.self) { row in
                // Bugünden kaç gün önce
                let back = (weeks - 1 - col) * 7 + (todayRow - row)
                let idx = wall.count - 1 - back
                RoundedRectangle(cornerRadius: cell * 0.25)
                  .fill(back < 0 || idx < 0 ? Color.clear : color(wall[idx]))
                  .frame(width: cell, height: cell)
                  .widgetAccentable(back >= 0 && idx >= 0 && wall[idx] > 0)
              }
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .trailing)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(L("Son \(weeks) haftada \(active) gün kahve", "Coffee on \(active) \(active == 1 ? "day" : "days") in the last \(weeks) \(weeks == 1 ? "week" : "weeks")"))
        Text(caption(active, weeks))
          .font(captionFont)
          .foregroundColor(.secondary)
          .lineLimit(1)
          .frame(height: captionH - 4)
      }
      .frame(width: g.size.width, height: g.size.height, alignment: .top)
    }
  }
}

struct CuppedWallView: View {
  @Environment(\.widgetFamily) var family
  let entry: CuppedEntry

  var body: some View {
    let s = entry.summary
    VStack(alignment: .leading, spacing: family == .systemLarge ? 10 : 6) {
      HStack(alignment: .firstTextBaseline) {
        Text(L("Fincan Duvarı", "Cup Wall"))
          .font(.system(size: 15, weight: .bold, design: .serif))
          .foregroundColor(.cuppedText)
        Spacer()
        Label { Text("\(s.streak)") } icon: { BeanIcon(size: 14) }
          .font(.footnote.weight(.semibold))
          .foregroundColor(.cuppedAccent)
          .widgetAccentable()
          .accessibilityLabel(L("\(s.streak) günlük seri", "\(s.streak) day streak"))
      }
      if family == .systemLarge {
        WallGrid(wall: s.wall, now: entry.date, caption: { d, w in L("Son \(w) haftada \(d) gün kahve", "Coffee on \(d) \(d == 1 ? "day" : "days") in the last \(w) weeks") }, captionFont: .caption)
          .frame(height: 112)
        Divider()
        HStack(alignment: .top, spacing: 16) {
          StreakBlock(s: s)
          VStack(alignment: .trailing, spacing: 6) {
            WeekStamps(s: s)
            Text(s.weekCups > 0 ? L("Bu hafta \(s.weekCups) fincan · ort. \(s.weekAvg ?? 0)", "\(s.weekCups) \(s.weekCups == 1 ? "cup" : "cups") this week · avg. \(s.weekAvg ?? 0)") : L("Bu hafta henüz fincan yok", "No cups this week"))
              .font(.caption)
              .foregroundColor(.secondary)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
          }
        }
      } else {
        WallGrid(wall: s.wall, now: entry.date, caption: { d, w in L("\(w) haftada \(d) gün kahve", "\(d) \(d == 1 ? "day" : "days") in \(w) weeks") })
      }
    }
    .widgetURL(wallURL)
    .cuppedBackground()
  }
}

struct CuppedWallWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "CuppedWall", provider: CuppedProvider()) { entry in
      CuppedWallView(entry: entry)
    }
    .configurationDisplayName(L("Fincan Duvarı", "Cup Wall"))
    .description(L("Kahve içtiğin günler, kare kare.", "The days you drank coffee, square by square."))
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

// MARK: - 3) Son fincanım (küçük, orta)

struct LastCupView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var mode
  let entry: CuppedEntry

  var body: some View {
    let last = entry.summary.last
    let content = VStack(alignment: .leading, spacing: 2) {
      Spacer(minLength: 0)
      if let l = last {
        Text("\(l.score)")
          .font(.system(size: family == .systemSmall ? 40 : 46, weight: .bold, design: .serif))
          .widgetAccentable()
        Text(l.method).font(.footnote.weight(.semibold)).lineLimit(1)
        HStack(spacing: 4) {
          if let r = l.rating, r > 0 { Text(String(repeating: "★", count: min(5, r))) }
          Text(l.at, style: .relative)
          Text(L("önce", "ago"))
        }
        .font(.caption2)
        .lineLimit(1)
        .opacity(0.85)
        if family == .systemMedium, let p = l.place, !p.isEmpty {
          Text(p).font(.caption2).lineLimit(1).opacity(0.85)
        }
      } else {
        Image(systemName: "cup.and.saucer.fill").font(.title2)
        Text(L("İlk fincanını ekle", "Add your first cup")).font(.footnote.weight(.semibold))
      }
    }
    // Renklendirilmiş/şeffaf görünümde sistem fotoğraflı arka planı kaldırır: yazı beyaz kalırsa kaybolur
    .foregroundColor(entry.photo != nil && mode == .fullColor ? .white : mode == .fullColor ? .cuppedText : .primary)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)

    Group {
      if #available(iOSApplicationExtension 17.0, *) {
        content.containerBackground(for: .widget) { LastCupBackground(photo: entry.photo) }
      } else {
        content.padding().background(LastCupBackground(photo: entry.photo))
      }
    }
    .widgetURL(last == nil ? newCupURL : homeURL)
  }
}

struct LastCupBackground: View {
  let photo: UIImage?

  var body: some View {
    if let p = photo {
      ZStack {
        Image(uiImage: p).resizable().scaledToFill()
        LinearGradient(colors: [.clear, .black.opacity(0.65)], startPoint: .center, endPoint: .bottom)
      }
    } else {
      Color.cuppedBg
    }
  }
}

struct CuppedLastCupWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "CuppedLastCup", provider: CuppedProvider(withPhoto: true)) { entry in
      LastCupView(entry: entry)
    }
    .configurationDisplayName(L("Son fincanım", "My last cup"))
    .description(L("Son fincanının fotoğrafı ve tadım puanı.", "Photo and Tasting Score of your last cup."))
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - 4) Kafein (küçük, kilit ekranı)

struct CaffeineView: View {
  @Environment(\.widgetFamily) var family
  @Environment(\.widgetRenderingMode) var mode
  let entry: CuppedEntry

  var body: some View {
    let s = entry.summary
    let ref = max(1, s.caffeineRef)
    let ratio = min(1.0, Double(s.caffeineMg) / Double(ref))
    let over = s.caffeineMg > ref
    switch family {
    case .accessoryCircular:
      Gauge(value: Double(min(s.caffeineMg, ref)), in: 0...Double(ref)) {
        Image(systemName: "cup.and.saucer.fill")
      } currentValueLabel: {
        Text("\(s.caffeineMg)")
      }
      .gaugeStyle(.accessoryCircular)
      .widgetURL(homeURL)
      .accessibilityLabel(L("Bugün \(s.caffeineMg) miligram kafein", "\(s.caffeineMg) milligrams of caffeine today"))
      .cuppedBackground(accessory: true)
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 2) {
        Label(L("Kafein", "Caffeine"), systemImage: "bolt.fill").font(.headline)
        Text("\(s.caffeineMg) / \(ref) mg").font(.caption)
        Gauge(value: Double(min(s.caffeineMg, ref)), in: 0...Double(ref)) { EmptyView() }
          .gaugeStyle(.accessoryLinearCapacity)
      }
      .widgetURL(homeURL)
      .cuppedBackground(accessory: true)
    default:
      VStack(alignment: .leading, spacing: 6) {
        Text(L("Bugün kafein", "Caffeine today")).font(.footnote.weight(.semibold)).foregroundColor(.secondary)
        ZStack {
          Circle().stroke(Color.cuppedEmpty(mode), lineWidth: 10)
          Circle()
            .trim(from: 0, to: ratio)
            .stroke(over ? Color.cuppedWarn : Color.cuppedAccent, style: StrokeStyle(lineWidth: 10, lineCap: .round))
            .rotationEffect(.degrees(-90))
            .widgetAccentable()
          VStack(spacing: 0) {
            Text("\(s.caffeineMg)").font(.system(size: 24, weight: .bold, design: .serif)).foregroundColor(.cuppedText)
            Text("mg").font(.caption2).foregroundColor(.secondary)
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        Text(L("Günlük referans \(ref) mg", "Daily reference \(ref) mg")).font(.caption2).foregroundColor(over ? .cuppedWarn : .secondary).lineLimit(1)
      }
      .widgetURL(homeURL)
      .cuppedBackground()
    }
  }
}

struct CuppedCaffeineWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "CuppedCaffeine", provider: CuppedProvider()) { entry in
      CaffeineView(entry: entry)
    }
    .configurationDisplayName(L("Kafein", "Caffeine"))
    .description(L("Bugün aldığın kafein ve günlük sınırın.", "Caffeine you had today and your daily limit."))
    .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
  }
}

// MARK: - 5) Logo (kilit ekranı): dokununca uygulamayı açar

struct LogoView: View {
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      // Uygulama simgesindeki logo (Assets.xcassets/CuppedLogo, şablon): kilit ekranında sistem renklendirir
      Image("CuppedLogo")
        .resizable()
        .renderingMode(.template)
        .scaledToFit()
        .padding(8)
        .widgetAccentable()
    }
    .widgetURL(homeURL)
    .accessibilityLabel(L("Cupped'ı aç", "Open Cupped"))
    .cuppedBackground(accessory: true)
  }
}

struct CuppedLogoWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "CuppedLogo", provider: CuppedProvider()) { _ in
      LogoView()
    }
    .configurationDisplayName("Cupped")
    .description(L("Dokununca Cupped açılır.", "Tap to open Cupped."))
    .supportedFamilies([.accessoryCircular])
  }
}

// MARK: - 6) Kontrol Merkezi / kilit ekranı düğmesi (iOS 18+): "Kahve ekle"

@available(iOS 18.0, *)
struct AddCupIntent: AppIntent {
  // AppIntents meta verisi derleme anında okunur: başlık/açıklama sabit yazı olmalı (L(...) derlemeyi durdurur).
  static var title: LocalizedStringResource = "Kahve ekle"
  static var description = IntentDescription("Cupped'da yeni fincan ekranını açar.")

  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(newCupURL))
  }
}

@available(iOS 18.0, *)
struct CuppedAddControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "CuppedAddControl") {
      ControlWidgetButton(action: AddCupIntent()) {
        Label(L("Kahve ekle", "Add coffee"), systemImage: "cup.and.saucer.fill")
      }
    }
    .displayName(LocalizedStringResource(String.LocalizationValue(L("Kahve ekle", "Add coffee"))))
    .description(LocalizedStringResource(String.LocalizationValue(L("Yeni fincan ekranını açar.", "Opens the new cup screen."))))
  }
}

// MARK: - Paket

@main
struct CuppedWidgetBundle: WidgetBundle {
  var body: some Widget {
    CuppedWidget()
    CuppedWallWidget()
    CuppedLastCupWidget()
    CuppedCaffeineWidget()
    CuppedLogoWidget()
    if #available(iOS 18.0, *) {
      CuppedAddControl()
    }
  }
}
