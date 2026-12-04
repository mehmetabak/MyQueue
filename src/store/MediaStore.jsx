/* eslint-disable react-refresh/only-export-components */
// MediaStore.jsx
import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { fetchHtmlContent } from '../services/proxy';
import { parseManualData } from '../services/parser';
import { distributeContent } from '../utils/scheduler';
import {
  createManualEntry,
  mergeManualEntries,
  readManualEntries
} from '../utils/manualEntry';

// ── Ortam değişkenleri ────────────────────────────────────────────────────────
// Eksik değişken varsa geliştirici konsolda açık hata görür.
const GR_KEY             = import.meta.env.VITE_GR_KEY;
const GR_ID              = import.meta.env.VITE_GR_ID;
const IMDB_WATCHLIST_URL = import.meta.env.VITE_IMDB_WATCHLIST_URL;
const IMDB_WATCHED_URL   = import.meta.env.VITE_IMDB_WATCHED_URL;

if (!GR_KEY || !GR_ID) {
  console.error(
    '[MediaStore] VITE_GR_KEY veya VITE_GR_ID eksik.\n' +
    '.env.example dosyasını kopyalayıp .env olarak doldurun.'
  );
}
if (!IMDB_WATCHLIST_URL || !IMDB_WATCHED_URL) {
  console.error(
    '[MediaStore] VITE_IMDB_WATCHLIST_URL veya VITE_IMDB_WATCHED_URL eksik.\n' +
    '.env.example dosyasını kopyalayıp .env olarak doldurun.'
  );
}

// ── Kaynaklar ─────────────────────────────────────────────────────────────────
const SOURCES = [
  {
    url:    `https://www.goodreads.com/review/list_rss/${GR_ID}?key=${GR_KEY}&shelf=read`,
    type:   'watched_books',
    format: 'rss',
  },
  {
    url:    `https://www.goodreads.com/review/list_rss/${GR_ID}?key=${GR_KEY}&shelf=currently-reading`,
    type:   'books_reading',
    format: 'rss',
  },
  {
    url:    `https://www.goodreads.com/review/list_rss/${GR_ID}?key=${GR_KEY}&shelf=to-read`,
    type:   'planned_books',
    format: 'rss',
  },
  {
    url:    IMDB_WATCHLIST_URL,
    type:   'planned_movies',
    format: 'html',
  },
  {
    url:    IMDB_WATCHED_URL,
    type:   'watched_history',
    format: 'html',
  },
];

// ── İki ayrı context: veri ve aksiyonlar ─────────────────────────────────────
const MediaDataContext    = createContext();
const MediaActionsContext = createContext();

export const MediaProvider = ({ children }) => {
  const [items, setItems] = useState(() => {
    try {
      const local = localStorage.getItem('myqueue_data');
      const scheduled = local ? JSON.parse(local) : [];
      return mergeManualEntries(
        Array.isArray(scheduled) ? scheduled : [],
        readManualEntries(localStorage.getItem('myqueue_manual'))
      );
    } catch { return []; }
  });

  const [loading, setLoading]   = useState(false);
  const loadingRef              = useRef(false);
  const isInitialized           = useRef(false);

  const syncData = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);

    try {
      const results = await Promise.allSettled(
        SOURCES.map(async (src) => {
          console.log(`📡 Çekiliyor: ${src.type}`);
          const raw = await fetchHtmlContent(src.url);
          return raw ? parseManualData(raw, src.type, src.format) : [];
        })
      );

      const allItems = results.flatMap(r => r.status === 'fulfilled' ? r.value : []);
      console.log(`🧩 Toplam ${allItems.length} öğe Scheduler'a gidiyor.`);

      const scheduledData = await distributeContent(allItems);
      const nextItems = mergeManualEntries(
        scheduledData,
        readManualEntries(localStorage.getItem('myqueue_manual'))
      );
      console.log('📅 Takvime Giden Final Veri:', nextItems.length);

      setItems(nextItems);

      try {
        localStorage.setItem('myqueue_data', JSON.stringify(nextItems));
      } catch (e) {
        console.warn('localStorage yazma hatası:', e);
      }
    } catch (err) {
      console.error('Sync Hatası:', err);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  const addManualItem = useCallback((details) => {
    const entry = createManualEntry(details);
    const manualItems = readManualEntries(localStorage.getItem('myqueue_manual'));
    localStorage.setItem('myqueue_manual', JSON.stringify([...manualItems, entry]));
    setItems((current) => [...current, entry]);
    return entry;
  }, []);

  React.useEffect(() => {
    if (!isInitialized.current) {
      isInitialized.current = true;
      if (items.length === 0) syncData();
    }
  }, [items.length, syncData]);

  const dataValue    = useMemo(() => ({ items }),           [items]);
  const actionsValue = useMemo(
    () => ({ loading, syncData, addManualItem }),
    [loading, syncData, addManualItem]
  );

  return (
    <MediaDataContext.Provider value={dataValue}>
      <MediaActionsContext.Provider value={actionsValue}>
        {children}
      </MediaActionsContext.Provider>
    </MediaDataContext.Provider>
  );
};

// ── Hook'lar ──────────────────────────────────────────────────────────────────
export const useMediaItems   = () => useContext(MediaDataContext);
export const useMediaActions = () => useContext(MediaActionsContext);
export const useMedia        = () => ({
  ...useContext(MediaDataContext),
  ...useContext(MediaActionsContext),
});