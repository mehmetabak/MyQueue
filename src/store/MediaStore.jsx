/* eslint-disable react-refresh/only-export-components */
// MediaStore.jsx
import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { parseIMDbCsv } from '../services/imdbCsv';
import { parseGoodreadsCsv } from '../services/goodreadsCsv';
import {
  replaceGoodreadsSnapshot,
  replaceIMDbSnapshot
} from '../services/importSnapshots';
import { distributeContent } from '../utils/scheduler';
import {
  createManualEntry,
  mergeManualEntries,
  readManualEntries
} from '../utils/manualEntry';

const IMPORTED_IMDB_KEY  = 'myqueue_imdb_imports';
const IMPORTED_GOODREADS_KEY = 'myqueue_goodreads_imports';
const IMPORT_STATUS_KEY = 'myqueue_import_status';

const readImportStatus = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(IMPORT_STATUS_KEY) || '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
};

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
  const [importStatus, setImportStatus] = useState(readImportStatus);
  const loadingRef              = useRef(false);
  const isInitialized           = useRef(false);

  const syncData = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setSyncMessage('');

    try {
      const importedItems = [...readIMDbImports(), ...readGoodreadsImports()];
      if (importedItems.length === 0 && items.length === 0) {
        setSyncMessage({ key: 'missingSources' });
        return;
      }

      const currentImportStatus = readImportStatus();
      const hasGoodreadsSnapshot = Boolean(currentImportStatus.goodreads);
      const hasIMDbSnapshot = Boolean(
        currentImportStatus.imdb?.watchlist || currentImportStatus.imdb?.ratings
      );
      const savedSyncedItems = items.filter((item) =>
        !item.isManual &&
        !item.isImported &&
        !(hasGoodreadsSnapshot && item.source === 'goodreads') &&
        !(hasIMDbSnapshot && item.source === 'imdb')
      );
      const allItems = mergeById(savedSyncedItems, importedItems);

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
        key: nextItems.length === 0 ? 'syncEmpty' : 'syncComplete',
        count: nextItems.length,
        sourceResults: [],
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
    const nextImports = replaceIMDbSnapshot(readIMDbImports(), imported, mode);
    localStorage.setItem(IMPORTED_IMDB_KEY, JSON.stringify(nextImports));
    const currentStatus = readImportStatus();
    const nextStatus = {
      ...currentStatus,
      imdb: {
        ...currentStatus.imdb,
        [mode]: { importedAt: new Date().toISOString(), count: imported.length }
      }
    };
    localStorage.setItem(IMPORT_STATUS_KEY, JSON.stringify(nextStatus));
    setImportStatus(nextStatus);
    await syncData();
    return { imported: imported.length, skipped };
  }, [syncData]);

  const importGoodreadsCsv = useCallback(async (content) => {
    const { items: imported, skipped } = parseGoodreadsCsv(content);
    const nextImports = replaceGoodreadsSnapshot(readGoodreadsImports(), imported);
    localStorage.setItem(IMPORTED_GOODREADS_KEY, JSON.stringify(nextImports));
    const currentStatus = readImportStatus();
    const nextStatus = {
      ...currentStatus,
      goodreads: { importedAt: new Date().toISOString(), count: imported.length }
    };
    localStorage.setItem(IMPORT_STATUS_KEY, JSON.stringify(nextStatus));
    setImportStatus(nextStatus);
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
    () => ({
      loading,
      syncMessage,
      importStatus,
      syncData,
      importIMDbCsv,
      importGoodreadsCsv,
      addManualItem
    }),
    [loading, syncMessage, importStatus, syncData, importIMDbCsv, importGoodreadsCsv, addManualItem]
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