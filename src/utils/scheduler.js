import {
  addDays, startOfDay, format, isAfter, isValid,
  startOfWeek, addWeeks, isSameDay, parseISO, isBefore, differenceInDays
} from 'date-fns';
import { fetchPoster } from '../services/tmdb.js';

// ─── Kalıcı Tarih Deposu ────────────────────────────────────────────────────
// Key stratejisi:
//   • IMDb film/dizi (stabil IMDb ID varsa) → imdbId
//   • Bölüm                                → imdbId_S01E01
//   • Kitap / fallback                     → title'dan normalize edilmiş slug
// Bu sayede her sync'te aynı anahtar bulunur; tarih değişmez.

const WATCHED_DATES_KEY = 'media_watched_dates';

const getWatchedDates = () => {
  try {
    const s = localStorage.getItem(WATCHED_DATES_KEY);
    return s ? JSON.parse(s) : {};
  } catch { return {}; }
};

const saveWatchedDate = (key, date) => {
  try {
    const dates = getWatchedDates();
    dates[key] = date;
    localStorage.setItem(WATCHED_DATES_KEY, JSON.stringify(dates));
  } catch (e) {
    console.warn('localStorage yazma hatası:', e);
  }
};

// Stabil arama anahtarı üret
// item.id'nin IMDb formatında (tt...) veya tt..._S01E01 olmasını bekliyoruz.
// Parser bunu sağlayamazsa title slug'ına düşeriz.
const stableKey = (item) => {
  // IMDb ID içeren formatlar: "tt1234567" veya "tt1234567_S01E02"
  if (item.id && /^tt\d+/.test(item.id)) return item.id;
  // Fallback: title slug
  const base = (item.originalTitle || item.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  if (item.season != null && item.episode != null) {
    return `${base}_S${String(item.season).padStart(2,'0')}E${String(item.episode).padStart(2,'0')}`;
  }
  return base;
};

// ─── Yardımcı: Bölümün "gelecek" sayılıp sayılmayacağına karar ver ──────────
// Mantık:
//   1. airDate yok → gelecek değil, kuyruğa al
//   2. airDate > bugün + MAX_FUTURE_DAYS → büyük ihtimalle hatalı TMDB verisi, kuyruğa al
//   3. airDate bugün veya gelecekte (makul aralıkta) → upcomingReleases
const MAX_FUTURE_DAYS = 365; // 1 yıldan uzun ilerideki bölümleri "yakın gelecek" sayma

const isValidUpcoming = (airDateStr, today) => {
  if (!airDateStr || !isValid(parseISO(airDateStr))) return false;
  const airDate = parseISO(airDateStr);
  if (!isAfter(airDate, today) && !isSameDay(airDate, today)) return false;
  return differenceInDays(airDate, today) <= MAX_FUTURE_DAYS;
};

// ─── Ana Fonksiyon ───────────────────────────────────────────────────────────
export const distributeContent = async (rawItems, existingItems = [], now = new Date()) => {
  if (!rawItems || !Array.isArray(rawItems)) return existingItems || [];

  const today = startOfDay(now);
  const existingById = new Map(
    (Array.isArray(existingItems) ? existingItems : [])
      .filter((item) => item?.id)
      .map((item) => [item.id, item])
  );
  console.log(`🔄 Scheduler: ${rawItems.length} öğe işleniyor...`);

  const watchedDates = getWatchedDates();
  const preservedPlanIds = new Set();

  // 1. Zenginleştirme (poster) + tarih doğrulama
  const processedItems = await Promise.all(rawItems.map(async (item) => {
    const previous = existingById.get(item.id);
    let poster = item.poster;
    if (!poster && item.type !== 'book') {
      poster = await fetchPoster(item.title, item.type === 'series' ? 'tv' : 'movie');
    }

    let validDate = null;
    if (item.date && isValid(parseISO(item.date))) validDate = item.date;
    const preservedPlanDate = item.status === 'planned' &&
      previous?.status === 'planned' &&
      previous.isRescheduled &&
      previous.date &&
      isValid(parseISO(previous.date)) &&
      !isBefore(parseISO(previous.date), today)
      ? previous.date
      : null;
    if (preservedPlanDate) preservedPlanIds.add(item.id);

    // İzlenmiş ama tarih yok → localStorage'dan al
    if ((item.status === 'watched' || item.status === 'read') &&
        !validDate && !item.dateUnknown) {
      const key = stableKey(item);
      if (watchedDates[key]) {
        validDate = watchedDates[key];
        console.log(`📌 Kayıtlı tarih kullanıldı: ${item.title} → ${validDate}`);
      }
    }

    return {
      ...item,
      poster,
      date: preservedPlanDate || validDate,
      status: item.status || 'planned'
    };
  }));

  // 2. Gruplama
  const fixedItems       = [];
  const bookQueue        = [];
  const seriesQueue      = {};
  const movieQueue       = [];
  const upcomingReleases = [];

  processedItems.forEach(item => {
    if (preservedPlanIds.has(item.id)) {
      fixedItems.push({ ...item, isRescheduled: true });
      return;
    }

    // A) İzlenmiş / okunmuş → tarihi sabitle
    if (item.status === 'watched' || item.status === 'read') {
      const key = stableKey(item);
      let finalDate = item.date;

      if (!finalDate && !item.dateUnknown) {
        // Daha önce kaydedilmiş mi?
        if (watchedDates[key]) {
          finalDate = watchedDates[key];
        }
      } else if (finalDate) {
        // Tarihi olan öğeleri de kaydet (bir sonraki sync için garanti)
        if (!watchedDates[key]) saveWatchedDate(key, finalDate);
      }

      fixedItems.push({ ...item, date: finalDate });
      return;
    }

    // B) Şu an okunan → bugüne sabitle
    if (item.status === 'reading') {
      fixedItems.push({ ...item, date: format(today, 'yyyy-MM-dd'), isRescheduled: false });
      return;
    }

    // C) Yakın gelecekte çıkacak (makul aralık) → upcomingReleases
    if (isValidUpcoming(item.airDate, today)) {
      upcomingReleases.push({ ...item, date: item.airDate, isRescheduled: false });
      return;
    }

    // D) Planlanacaklar (airDate çok uzak, yanlış veri veya yok)
    if (item.type === 'book') {
      bookQueue.push(item);
    } else if (item.type === 'series') {
      const key = item.originalTitle || item.title;
      if (!seriesQueue[key]) seriesQueue[key] = [];
      seriesQueue[key].push(item);
    } else {
      movieQueue.push(item);
    }
  });

  // Dizileri sezon/bölüm sırasına göre sırala
  Object.keys(seriesQueue).forEach(name => {
    seriesQueue[name].sort((a, b) => {
      if (a.season !== b.season) return a.season - b.season;
      return a.episode - b.episode;
    });
  });

  console.log(
    `📊 Dağılım: ${fixedItems.length} sabit, ${upcomingReleases.length} yakın gelecek, ` +
    `${bookQueue.length} kitap, ${Object.keys(seriesQueue).length} dizi, ${movieQueue.length} film`
  );

  // 3. Dağıtım
  const finalResults = [...fixedItems, ...upcomingReleases];
  const occupiedDates = new Set(
    finalResults.filter(i => i.date).map(i => format(parseISO(i.date), 'yyyy-MM-dd'))
  );

  // ── Kitap Planlaması (Haftalık) ──────────────────────────────────────────
  let bookWeekStart = startOfWeek(addWeeks(today, 1), { weekStartsOn: 1 });
  bookQueue.forEach((book, idx) => {
    const dateStr = format(addWeeks(bookWeekStart, idx), 'yyyy-MM-dd');
    finalResults.push({ ...book, date: dateStr, isRescheduled: true });
  });

  // ── Film & Dizi Planlaması ───────────────────────────────────────────────
  // Strateji: Bir diziyi tamamen bitir, sonra film, sonra diğer dizi.
  // Aynı haftada max 3 içerik, bölümler arası 1 gün, film sonrası 2 gün ara.
  let mediaDate        = addDays(today, 1);
  let weeklyCount      = 0;
  let currentWeekStart = startOfWeek(mediaDate, { weekStartsOn: 1 });

  const seriesNames    = Object.keys(seriesQueue);
  let seriesIdx        = 0;
  let episodeIdx       = 0;
  let consecutiveEps   = 0;
  const MAX_CONSEC_EPS = 3;

  const advanceDay = (n = 1) => {
    mediaDate = addDays(mediaDate, n);
    const ws = startOfWeek(mediaDate, { weekStartsOn: 1 });
    if (ws.getTime() !== currentWeekStart.getTime()) {
      weeklyCount      = 0;
      currentWeekStart = ws;
    }
  };

  const skipOccupied = () => {
    while (occupiedDates.has(format(mediaDate, 'yyyy-MM-dd'))) advanceDay();
  };

  while (seriesIdx < seriesNames.length || movieQueue.length > 0) {
    // Haftalık limit doldu → sonraki haftaya atla
    if (weeklyCount >= 3) {
      mediaDate        = startOfWeek(addWeeks(currentWeekStart, 1), { weekStartsOn: 1 });
      weeklyCount      = 0;
      currentWeekStart = startOfWeek(mediaDate, { weekStartsOn: 1 });
    }

    skipOccupied();

    const dateStr  = format(mediaDate, 'yyyy-MM-dd');
    let itemAdded  = false;

    // Arka arkaya çok bölüm olduysa veya dizi kalmadıysa film ekle
    if (consecutiveEps >= MAX_CONSEC_EPS || seriesIdx >= seriesNames.length) {
      if (movieQueue.length > 0) {
        const movie = movieQueue.shift();
        finalResults.push({ ...movie, date: dateStr, isRescheduled: true });
        occupiedDates.add(dateStr);
        weeklyCount++;
        consecutiveEps = 0;
        itemAdded = true;
        advanceDay(2); // Film sonrası 2 gün boşluk
      } else if (seriesIdx < seriesNames.length) {
        consecutiveEps = 0; // Film yok ama dizi var → sayacı sıfırla devam et
      } else {
        break;
      }
    }

    // Bölüm ekle
    if (!itemAdded && seriesIdx < seriesNames.length) {
      const name     = seriesNames[seriesIdx];
      const episodes = seriesQueue[name];

      if (episodeIdx < episodes.length) {
        finalResults.push({ ...episodes[episodeIdx], date: dateStr, isRescheduled: true });
        occupiedDates.add(dateStr);
        weeklyCount++;
        consecutiveEps++;
        episodeIdx++;
        advanceDay(1);
        itemAdded = true;
      }

      if (episodeIdx >= episodes.length) {
        // Bu diziyi bitirdik → iki gün nefes al, sonraki diziye geç
        seriesIdx++;
        episodeIdx     = 0;
        consecutiveEps = 0;
        if (seriesIdx < seriesNames.length) advanceDay(2);
      }
    }

    // Sonsuz döngü koruması
    if (!itemAdded && seriesIdx >= seriesNames.length && movieQueue.length === 0) break;
  }

  console.log(
    `✅ Takvim hazır: ${finalResults.length} öğe ` +
    `(${fixedItems.length} sabit, ${upcomingReleases.length} yakın gelecek, ` +
    `${finalResults.length - fixedItems.length - upcomingReleases.length} planlanmış)`
  );

  return finalResults.sort((a, b) => {
    const da = a.date ? parseISO(a.date) : new Date(0);
    const db = b.date ? parseISO(b.date) : new Date(0);
    return da - db;
  });
};