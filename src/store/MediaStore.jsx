/* eslint-disable react-refresh/only-export-components */
// MediaStore.jsx
import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { fetchHtmlContent } from '../services/proxy';
import { parseManualData } from '../services/parser';
import { syncSources } from '../services/sourceSync';
import { parseIMDbCsv } from '../services/imdbCsv';
import { parseGoodreadsCsv } from '../services/goodreadsCsv';
import { distributeContent } from '../utils/scheduler';
import {
  createManualEntry,
  mergeManualEntries,
  readManualEntries
} from '../utils/manualEntry';

// ── Optional integration settings ────────────────────────────────────────────
const IMDB_WATCHLIST_URL = import.meta.env.VITE_IMDB_WATCHLIST_URL;
const IMDB_WATCHED_URL   = import.meta.env.VITE_IMDB_WATCHED_URL;
const IMPORTED_IMDB_KEY  = 'myqueue_imdb_imports';
const IMPORTED_GOODREADS_KEY = 'myqueue_goodreads_imports';

// ── Kaynaklar ─────────────────────────────────────────────────────────────────
const SOURCES = [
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

const readGoodreadsImports = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(IMPORTED_GOODREADS_KEY) || '[]');
    return Array.isArray(stored)
      ? stored.filter((item) =>
        item?.isImported === true &&
        item.source === 'goodreads' &&
        item.type === 'book' &&
        typeof item.title === 'string' &&
        ['planned', 'reading', 'watched'].includes(item.status)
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
      const importedItems = [...readIMDbImports(), ...readGoodreadsImports()];
      const configuredSources = SOURCES.filter((source) => source.url);
      if (configuredSources.length === 0 && importedItems.length === 0 && items.length === 0) {
        setSyncMessage({ key: 'missingSources' });
        return;
      }

      const sourceResults = await syncSources(
        configuredSources,
        fetchHtmlContent,
        parseManualData
      );
      const failures = sourceResults
        .filter((result) => result.status === 'failed')
        .map((result) => result.type);
      const sourceErrors = sourceResults
        .filter((result) => result.status === 'failed')
        .map(({ type, error }) => ({ type, error }));
      const remoteItems = sourceResults.flatMap((result) =>
        result.items.map((item) => ({
          ...item,
          source: result.type.includes('books') ? 'goodreads' : 'imdb',
          sourceType: result.type
        }))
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
      setSyncMessage({
        key: failures.length > 0
          ? 'sourceFailures'
          : nextItems.length === 0
            ? 'syncEmpty'
            : 'syncComplete',
        count: nextItems.length,
        sources: failures.join(', '),
        sourceErrors,
        sourceResults: sourceResults.map(({ type, status, count }) => ({ type, status, count })),
        syncedAt: new Date().toISOString()
      });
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

  const importGoodreadsCsv = useCallback(async (content) => {
    const { items: imported, skipped } = parseGoodreadsCsv(content);
    const nextImports = mergeById(readGoodreadsImports(), imported);
    localStorage.setItem(IMPORTED_GOODREADS_KEY, JSON.stringify(nextImports));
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
    () => ({ loading, syncMessage, syncData, importIMDbCsv, importGoodreadsCsv, addManualItem }),
    [loading, syncMessage, syncData, importIMDbCsv, importGoodreadsCsv, addManualItem]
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