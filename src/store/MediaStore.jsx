/* eslint-disable react-refresh/only-export-components */
// MediaStore.jsx
import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { fetchHtmlContent } from '../services/proxy';
import { parseManualData } from '../services/parser';
import { parseIMDbCsv } from '../services/imdbCsv';
import { distributeContent } from '../utils/scheduler';
import {
  createManualEntry,
  mergeManualEntries,
  readManualEntries
} from '../utils/manualEntry';

// ── Optional integration settings ────────────────────────────────────────────
const GR_KEY             = import.meta.env.VITE_GR_KEY;
const GR_ID              = import.meta.env.VITE_GR_ID;
const IMDB_WATCHLIST_URL = import.meta.env.VITE_IMDB_WATCHLIST_URL;
const IMDB_WATCHED_URL   = import.meta.env.VITE_IMDB_WATCHED_URL;
const IMPORTED_IMDB_KEY  = 'myqueue_imdb_imports';

// ── Kaynaklar ─────────────────────────────────────────────────────────────────
const SOURCES = [
  ...(GR_KEY && GR_ID ? [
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
    }
  ] : []),
  ...(IMDB_WATCHLIST_URL ? [
    {
      url:    IMDB_WATCHLIST_URL,
      type:   'planned_movies',
      format: 'html',
    }
  ] : []),
  ...(IMDB_WATCHED_URL ? [
    {
      url:    IMDB_WATCHED_URL,
      type:   'watched_history',
      format: 'html',
    }
  ] : []),
];

const readIMDbImports = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(IMPORTED_IMDB_KEY) || '[]');
    return Array.isArray(stored)
      ? stored.filter((item) =>
        item?.isImported === true &&
        item.source === 'imdb' &&
        /^tt\d+$/.test(item.id || '') &&
        typeof item.title === 'string' &&
        (item.type === 'movie' || item.type === 'series') &&
        (item.status === 'planned' || item.status === 'watched')
      )
      : [];
  } catch {
    return [];
  }
};

const mergeById = (...groups) => {
  const merged = new Map();
  for (const item of groups.flat()) {
    if (item?.id) merged.set(item.id, item);
  }
  return [...merged.values()];
};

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
  const [syncMessage, setSyncMessage] = useState('');
  const loadingRef              = useRef(false);
  const isInitialized           = useRef(false);

  const syncData = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setSyncMessage('');

    try {
      const importedItems = readIMDbImports();
      const configuredSources = SOURCES.filter((source) => source.url);
      if (configuredSources.length === 0 && importedItems.length === 0 && items.length === 0) {
        setSyncMessage({ key: 'missingSources' });
        return;
      }

      const results = await Promise.allSettled(
        configuredSources.map(async (src) => {
          const raw = await fetchHtmlContent(src.url);
          if (!raw) throw new Error(`${src.type} returned no data.`);
          const parsed = await parseManualData(raw, src.type, src.format);
          return parsed.map((item) => ({
            ...item,
            source: src.type.includes('books') ? 'goodreads' : 'imdb'
          }));
        })
      );

      const failures = results
        .map((result, index) => result.status === 'rejected' ? configuredSources[index].type : null)
        .filter(Boolean);
      const remoteItems = results.flatMap((result) =>
        result.status === 'fulfilled' ? result.value : []
      );
      const savedSyncedItems = items.filter((item) => !item.isManual && !item.isImported);
      const retainPrevious = failures.length > 0 || configuredSources.length === 0;
      const allItems = mergeById(
        retainPrevious ? savedSyncedItems : [],
        remoteItems,
        importedItems
      );

      const scheduledData = await distributeContent(allItems, items);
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
      if (failures.length > 0) {
        setSyncMessage({ key: 'sourceFailures', sources: failures.join(', ') });
      }
    } catch (err) {
      console.error('Sync Hatası:', err);
      setSyncMessage({ key: 'syncFailed', detail: err.message });
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [items]);

  const importIMDbCsv = useCallback(async (content, mode) => {
    const { items: imported, skipped } = parseIMDbCsv(content, mode);
    const nextImports = mergeById(readIMDbImports(), imported);
    localStorage.setItem(IMPORTED_IMDB_KEY, JSON.stringify(nextImports));
    await syncData();
    return { imported: imported.length, skipped };
  }, [syncData]);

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
    () => ({ loading, syncMessage, syncData, importIMDbCsv, addManualItem }),
    [loading, syncMessage, syncData, importIMDbCsv, addManualItem]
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