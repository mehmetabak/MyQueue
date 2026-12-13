import { useState } from 'react';
import { format } from 'date-fns';
import { enUS, tr } from 'date-fns/locale';
import { CirclePlus, RefreshCw, Upload, X } from 'lucide-react';
import { useMedia } from '../../store/MediaStore';
import TranslateTree from '../TranslateTree';

const Header = ({
  currentDate,
  onPrevMonth,
  onNextMonth,
  showCalendarNavigation = true,
  language = 'tr',
  onLanguageChange = () => {}
}) => {
  const {
    loading,
    syncMessage,
    importStatus,
    syncData,
    importIMDbCsv,
    importGoodreadsCsv,
    addManualItem
  } = useMedia();
  const [isAdding, setIsAdding] = useState(false);
  const [isImportingCsv, setIsImportingCsv] = useState(false);
  const [importSource, setImportSource] = useState('imdb');
  const [importMode, setImportMode] = useState('watchlist');
  const [importMessage, setImportMessage] = useState('');
  const [importError, setImportError] = useState('');
  const [formError, setFormError] = useState('');
  const dateLocale = language === 'en' ? enUS : tr;

  const handleCsvUpload = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setImportError('');
    setImportMessage('');
    try {
      const result = importSource === 'goodreads'
        ? await importGoodreadsCsv(await file.text())
        : await importIMDbCsv(await file.text(), importMode);
      const sourceName = importSource === 'goodreads'
        ? (language === 'en' ? 'Goodreads books' : 'Goodreads kitabı')
        : (language === 'en' ? 'IMDb titles' : 'IMDb içeriği');
      setImportMessage(language === 'en'
        ? `Updated snapshot: ${result.imported} ${sourceName}${result.skipped ? `; skipped ${result.skipped} unsupported rows` : ''}.`
        : `Liste güncellendi: ${result.imported} ${sourceName}${result.skipped ? `; ${result.skipped} desteklenmeyen satır atlandı` : ''}.`);
    } catch (error) {
      setImportError(error.message);
    } finally {
      input.value = '';
    }
  };

  const syncMessageText = syncMessage?.key === 'missingSources'
    ? (language === 'en'
      ? 'Import an IMDb or Goodreads CSV to add your source lists.'
      : 'Kaynak listelerinizi eklemek için IMDb veya Goodreads CSV içe aktarın.')
    : syncMessage?.key === 'syncFailed'
      ? (language === 'en'
        ? `Calendar rebuild failed; saved items were kept. ${syncMessage.detail}`
        : `Takvim yenilenemedi; kayıtlar korundu. ${syncMessage.detail}`)
      : syncMessage?.key === 'syncEmpty'
        ? (language === 'en'
          ? 'No saved imports or manual items were found. Import a fresh IMDb or Goodreads CSV.'
          : 'Kayıtlı içe aktarım veya manuel içerik bulunamadı. Güncel IMDb ya da Goodreads CSV dosyası içe aktarın.')
        : syncMessage?.key === 'syncComplete'
          ? (language === 'en'
            ? `Calendar rebuilt from saved imports: ${syncMessage.count} items.`
            : `Takvim kayıtlı içe aktarımlardan yenilendi: ${syncMessage.count} içerik.`)
          : '';
  const syncedTime = syncMessage?.syncedAt
    ? new Date(syncMessage.syncedAt).toLocaleTimeString(language === 'en' ? 'en-US' : 'tr-TR', {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';
  const activeImportStatus = importSource === 'goodreads'
      ? importStatus.goodreads
      : importStatus.imdb?.[importMode];
  const importStatusText = activeImportStatus?.importedAt
      ? (language === 'en'
        ? `Last imported: ${new Date(activeImportStatus.importedAt).toLocaleString('en-US')} (${activeImportStatus.count} items)`
        : `Son içe aktarma: ${new Date(activeImportStatus.importedAt).toLocaleString('tr-TR')} (${activeImportStatus.count} içerik)`)
      : (language === 'en' ? 'No snapshot imported yet.' : 'Henüz dosya içe aktarılmadı.');

  const submitManualItem = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      addManualItem(Object.fromEntries(new FormData(form)));
      form.reset();
      setFormError('');
      setIsAdding(false);
    } catch (error) {
      setFormError(error.message);
    }
  };

  return (
    <TranslateTree language={language}>
    <header className="px-6 py-4 border-b border-border flex justify-between items-center bg-background/90 backdrop-blur-md sticky top-0 z-20">
      <div>
        <h1 className="text-xl font-bold bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
          My Queue
        </h1>
      </div>
      
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => onLanguageChange(language === 'tr' ? 'en' : 'tr')}
          aria-label={language === 'tr' ? 'English' : 'Türkçe'}
          className="rounded-lg border border-border bg-surface px-2.5 py-2 text-xs font-medium text-text-main hover:border-accent"
        >
          {language === 'tr' ? 'English' : 'Türkçe'}
        </button>
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-main hover:border-accent"
        >
          <CirclePlus size={16} />
          <span className="hidden sm:inline">Manuel ekle</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setImportMessage('');
            setImportError('');
            setIsImportingCsv(true);
          }}
          aria-label="CSV içe aktar"
          className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-main hover:border-accent"
        >
          <Upload size={16} />
          <span className="hidden sm:inline">CSV içe aktar</span>
        </button>
        {showCalendarNavigation && (
          <div className="flex items-center bg-surface rounded-lg border border-border p-1">
            <button onClick={onPrevMonth} className="px-3 py-1 hover:text-white text-text-muted text-xs">←</button>
            <span className="text-sm font-medium px-2 min-w-[100px] text-center capitalize">
              {format(currentDate, 'MMMM yyyy', { locale: dateLocale })}
            </span>
            <button onClick={onNextMonth} className="px-3 py-1 hover:text-white text-text-muted text-xs">→</button>
          </div>
        )}

        <button 
          onClick={syncData} 
          disabled={loading}
          className={`p-2 rounded-full hover:bg-surface border border-transparent hover:border-border transition-all ${loading ? 'animate-spin text-accent' : 'text-text-muted'}`}
          title={language === 'en' ? 'Rebuild calendar from saved imports' : 'Takvimi kayıtlı içe aktarımlardan yenile'}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      {syncMessageText && (
        <p role="status" className="absolute right-4 top-full mt-1 max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-muted shadow-lg">
          <span>{syncMessageText}</span>
          {syncedTime && (
            <span className="mt-1 block opacity-70">
              {language === 'en' ? `Calendar update: ${syncedTime}` : `Takvim güncellemesi: ${syncedTime}`}
            </span>
          )}
        </p>
      )}
      {isAdding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-entry-title"
            onSubmit={submitManualItem}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="manual-entry-title" className="font-semibold text-text-main">Manuel içerik ekle</h2>
              <button type="button" onClick={() => setIsAdding(false)} aria-label="Kapat">
                <X size={18} />
              </button>
            </div>
            <label className="block space-y-1 text-xs text-text-muted">
              Başlık
              <input name="title" required maxLength={200} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main" />
            </label>
            <label className="block space-y-1 text-xs text-text-muted">
              Tür
              <select name="type" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main">
                <option value="movie">Film</option>
                <option value="series">Dizi</option>
                <option value="book">Kitap</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs text-text-muted">
              Durum
              <select name="status" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main">
                <option value="planned">Sırada</option>
                <option value="completed">Tamamlandı</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs text-text-muted">
              Tarih (isteğe bağlı)
              <input name="date" type="date" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main" />
            </label>
            <label className="block space-y-1 text-xs text-text-muted">
              Tür (isteğe bağlı)
              <input name="genre" maxLength={80} placeholder="Örn. Bilim kurgu" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main" />
            </label>
            <label className="block space-y-1 text-xs text-text-muted">
              Harcanan süre (tamamlanan içerik, dakika)
              <input name="timeSpentMinutes" type="number" min={1} max={100000} step={1} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main" />
              <span className="block text-[10px]">Yalnızca Durum "Tamamlandı" iken kaydedilir.</span>
            </label>
            {formError && <p role="alert" className="text-xs text-red-400">{formError}</p>}
            <button type="submit" className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-background">
              Kaydet
            </button>
          </form>
        </div>
      )}
      {isImportingCsv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="csv-import-title"
            className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="csv-import-title" className="font-semibold text-text-main">
                CSV içe aktar
              </h2>
              <button type="button" onClick={() => setIsImportingCsv(false)} aria-label="Kapat">
                <X size={18} />
              </button>
            </div>
            <label className="block space-y-1 text-xs text-text-muted">
              Kaynak
              <select
                value={importSource}
                onChange={(event) => {
                  setImportSource(event.target.value);
                  setImportMessage('');
                  setImportError('');
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main"
              >
                <option value="imdb">IMDb</option>
                <option value="goodreads">Goodreads</option>
              </select>
            </label>
            {importSource === 'imdb' ? (
              <>
                <p className="text-xs text-text-muted">
                  IMDb’den indirdiğiniz CSV dosyasını seçin. “Date Rated” izleme tarihi sayılmaz.
                </p>
                <label className="block space-y-1 text-xs text-text-muted">
                  IMDb dışa aktarım türü
                  <select
                    value={importMode}
                    onChange={(event) => setImportMode(event.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-main"
                  >
                    <option value="watchlist">Watchlist (planlanacak)</option>
                    <option value="ratings">Ratings (izlendi; tarih bilinmiyor)</option>
                  </select>
                </label>
              </>
            ) : (
              <p className="text-xs text-text-muted">
                Goodreads’te My Books → Import and Export → Export Library yoluyla indirdiğiniz kitaplık CSV’sini seçin. “read”, “currently-reading” ve “to-read” rafları içe aktarılır.
              </p>
            )}
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="w-full text-xs text-text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-background file:px-3 file:py-2 file:text-text-main"
            />
            <p className="text-xs text-text-muted">
              {language === 'en'
                ? 'Imports are saved in this browser as list snapshots. Export a fresh file from the source and import it again to update; removed titles are removed from that source snapshot.'
                : 'Dosyalar bu tarayıcıya liste görüntüsü olarak kaydedilir. Güncellemek için kaynaktan yeni CSV dışa aktarın ve tekrar yükleyin; listeden kaldırılanlar o kaynağın kayıtlarından silinir.'}
            </p>
            <p className="text-[11px] text-text-muted">{importStatusText}</p>
            {importMessage && <p role="status" className="text-xs text-green-400">{importMessage}</p>}
            {importError && <p role="alert" className="text-xs text-red-400">{importError}</p>}
            <button
              type="button"
              onClick={() => setIsImportingCsv(false)}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm text-text-main"
            >
              Kapat
            </button>
          </div>
        </div>
      )}
    </header>
    </TranslateTree>
  );
};

export default Header;