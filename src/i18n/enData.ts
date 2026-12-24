// İngilizce veri metinleri: rozetler, damak tipleri, seviyeler (scoring.config.ts'teki Türkçe veriyle aynı kimlikler).
// Yalnız İngilizce açıkken (lang.ts) kullanılır.

export const EN_LEVELS: Record<string, string> = {
  Efsane: 'Legend',
  Uzman: 'Expert',
  Seçici: 'Connoisseur',
  Meraklı: 'Curious',
  Çaylak: 'Rookie',
};

export const EN_PALATE_TYPES: Record<string, { name: string; tagline: string }> = {
  floral_explorer: { name: 'Fruit Explorer', tagline: 'You look for an orchard in your cup, and sometimes you actually find one.' },
  aroma_hunter: { name: 'Flower Hunter', tagline: "You never sip before you sniff; you're the one finding jasmine in the cup." },
  classic_master: { name: 'Classic Master', tagline: "Trends come and go; your taste doesn't budge." },
  sweet_balancer: { name: 'Sweet Balancer', tagline: "Life is bitter enough; your cup might as well be sweet." },
  night_shift: { name: 'Night Shift', tagline: 'Your coffee is as dark as the night, and so is your productivity (allegedly).' },
  acid_romantic: { name: 'Acid Romantic', tagline: 'Everyone says "sour", you say "lively acidity".' },
  oat_milk_diplomat: { name: 'Oat Milk Diplomat', tagline: 'You avoid harsh words and harsh coffee alike; you keep the peace at every table.' },
  pure_intensity: { name: 'Pure Intensity', tagline: 'No small talk: one shot, clear decision.' },
  foam_guardian: { name: 'Foam Guardian', tagline: 'Turkish coffee without foam is a small scandal to you.' },
  cool_head: { name: 'Cool Head', tagline: 'Whatever the season, you stay cool.' },
  pourover_philosopher: { name: 'Pour-over Philosopher', tagline: "You know the water temperature to the degree, and people learn it whether they asked or not." },
  third_wave_nomad: { name: 'Third Wave Wanderer', tagline: 'When a menu says "single origin", your steps slow down on their own.' },
  cafe_nomad: { name: 'Cafe Nomad', tagline: 'Going to the same cafe twice is practically a commitment for you.' },
};

export const EN_BADGES: Record<string, { name: string; description: string; howTo: string }> = {
  routine: { name: 'Loyal Cup', description: 'Same brew method 5 days in a row. Surprise yourself tomorrow?', howTo: 'Have at least one cup with the same method every day for 5 days in a row' },
  third_wave_refugee: { name: 'Cafe Explorer', description: 'You visited 5 different independent cafes.', howTo: 'Visit 5 different independent (non-chain) cafes' },
  chain_loyal: { name: 'Regular', description: 'You went to the same chain 3 times in a row. Loyalty is a fine thing.', howTo: 'Visit the same coffee chain (e.g. Starbucks) 3 times in a row' },
  pourover_patience: { name: 'Home Barista', description: 'You brewed 5 filter coffees at home.', howTo: 'Brew 5 filter coffees at home' },
  first_geisha: { name: 'Geisha Moment', description: 'You met the Geisha bean.', howTo: 'Try a Geisha bean (Add detail > Bean origin)' },
  five_new_month: { name: 'City Wanderer', description: 'You discovered 5 new places in one month.', howTo: 'Discover 5 new places within a month' },
  first_turkish: { name: 'Fortune Ready', description: 'You logged your first Turkish coffee. Don’t forget to flip the cup.', howTo: 'Log a Turkish coffee' },
  first_coldbrew: { name: 'Ice Cold', description: 'You had your first cold brew.', howTo: 'Log a cold brew' },
  ten_places: { name: 'Place Hunter', description: 'You had coffee at 10 different places.', howTo: 'Have coffee at 10 different places' },
  streak30: { name: 'Thirty Days', description: 'You added a cup 30 days in a row. That’s a habit now.', howTo: 'Add a cup 30 days in a row' },
  hundred_cups: { name: 'Hundredth Cup', description: 'You’ve passed 100 cups.', howTo: 'Log 100 cups' },
  depth: { name: 'Tasting Notebook', description: 'You logged 5 cups in detail: tasting notes, origin, recipe or a personal note.', howTo: 'Log 5 cups with details' },
};
