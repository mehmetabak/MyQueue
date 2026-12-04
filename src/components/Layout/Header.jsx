import { useState } from 'react';
import { format } from 'date-fns';
import { enUS, tr } from 'date-fns/locale';
import { CirclePlus, RefreshCw, X } from 'lucide-react';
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
  const { loading, syncData, addManualItem } = useMedia();
  const [isAdding, setIsAdding] = useState(false);
  const [formError, setFormError] = useState('');
  const dateLocale = language === 'en' ? enUS : tr;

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
          title="Verileri Şimdi Çek"
        >
          <RefreshCw size={18} />
        </button>
      </div>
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
    </header>
    </TranslateTree>
  );
};

export default Header;