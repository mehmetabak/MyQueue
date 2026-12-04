/* eslint-disable no-unused-vars */
import React, { useState, useMemo, useCallback, useEffect, memo } from 'react';
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isToday
} from 'date-fns';
import { enUS, tr } from 'date-fns/locale';
import { X, Film, CheckCircle2 } from 'lucide-react';
import TranslateTree from '../TranslateTree';

const WEEK_DAYS   = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const EMPTY_ITEMS = [];

// Tarayıcı boştayken YALNIZCA GÖRÜNEN posterleri önbelleğe al
const preloadImages = (urls) => {
  for (const url of urls) {
    if (!url) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
};

const Poster = memo(({ src, className, isCompleted }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <div className="relative">
      <img
        src={src}
        alt=""
        decoding="async"
        loading="lazy"
        className={`${className} ${isCompleted ? 'opacity-60' : ''}`}
        onError={() => setFailed(true)}
      />
      {isCompleted && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
          <CheckCircle2 size={8} className="text-green-500" />
        </div>
      )}
    </div>
  );
});

const DayCell = memo(({ day, isCurrentMonth, dayItems, limit, onExpand }) => {
  const visibleItems = dayItems.slice(0, limit);
  const hiddenCount  = dayItems.length - limit;

  return (
    <div
      onClick={() => dayItems.length > 0 && onExpand(day, dayItems)}
      style={{ contain: 'strict', height: '100%' }}
      className={`
        relative flex flex-col p-1 sm:p-1.5 gap-1 cursor-pointer
        ${isCurrentMonth ? 'bg-surface hover:bg-white/5' : 'bg-background/50 opacity-30'}
      `}
    >
      <span className={`
        text-[10px] sm:text-xs font-semibold w-5 h-5 sm:w-6 sm:h-6
        flex items-center justify-center rounded-full ml-auto shrink-0
        ${isToday(day) ? 'bg-accent text-white shadow-lg shadow-accent/40' : 'text-text-muted'}
      `}>
        {format(day, 'd')}
      </span>

      <div className="flex flex-col gap-0.5 sm:gap-1 overflow-hidden">
        {visibleItems.map((item, idx) => {
          const isCompleted = item.status === 'watched' || item.status === 'read';
          return (
            <div
              key={item.id || idx}
              className={`
                flex items-center gap-1 p-0.5 sm:p-1 rounded-[3px]
                text-[8px] sm:text-[10px] font-medium truncate
                ${isCompleted ? 'opacity-60' : ''}
                ${item.type === 'movie'  ? 'bg-emerald-500/10 text-emerald-400' :
                  item.type === 'series' ? 'bg-purple-500/10 text-purple-400'  :
                                           'bg-amber-500/10 text-amber-400'}
              `}
            >
              <Poster 
                src={item.poster} 
                className="w-2.5 h-3.5 sm:w-3 sm:h-4 object-cover rounded-[1px] shrink-0" 
                isCompleted={isCompleted}
              />
              <span className={`truncate leading-none ${isCompleted ? 'line-through decoration-green-500/50' : ''}`}>
                {item.title}
              </span>
            </div>
          );
        })}
        {hiddenCount > 0 && (
          <div className="text-[8px] sm:text-[10px] text-accent font-bold px-1 mt-0.5">
            +{hiddenCount}
          </div>
        )}
      </div>
    </div>
  );
});

const DayPopup = memo(({ expandedDay, onClose, language }) => {
  if (!expandedDay) return null;
  const dateLocale = language === 'en' ? enUS : tr;
  return (
    <TranslateTree language={language}>
    <div
      className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface border-t sm:border border-border rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[75vh] mb-16 sm:mb-0 animate-in slide-in-from-bottom duration-300"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 border-b border-border flex justify-between items-center shrink-0">
          <div>
            <h3 className="font-bold text-base sm:text-lg text-text-main">
              {format(expandedDay.date, 'd MMMM yyyy', { locale: dateLocale })}
            </h3>
            <p className="text-[10px] text-text-muted uppercase tracking-wider">
              {expandedDay.items.length} Öğe
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-3 overflow-y-auto flex flex-col gap-2 custom-scrollbar">
          {expandedDay.items.map((item, idx) => {
            const isCompleted = item.status === 'watched' || item.status === 'read';
            return (
              <div 
                key={item.id || idx} 
                className={`
                  flex items-center gap-3 p-3 rounded-xl border bg-background/40
                  ${isCompleted ? 'border-green-500/30 bg-green-900/5 opacity-75' : 'border-border'}
                `}
              >
                <div className="w-12 h-16 shrink-0 rounded-lg overflow-hidden bg-black/40 flex items-center justify-center relative">
                  {item.poster ? (
                    <>
                      <img 
                        src={item.poster} 
                        alt="" 
                        loading="lazy"
                        className={`w-full h-full object-cover ${isCompleted ? 'opacity-60' : ''}`} 
                      />
                      {isCompleted && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                          <CheckCircle2 size={20} className="text-green-500" />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="opacity-20"><Film /></div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-sm font-bold text-text-main truncate ${isCompleted ? 'line-through decoration-green-500/50' : ''}`}>
                    {item.title}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      item.type === 'movie'  ? 'bg-emerald-500/20 text-emerald-400' :
                      item.type === 'series' ? 'bg-purple-500/20 text-purple-400'  :
                                               'bg-amber-500/20 text-amber-400'
                    }`}>
                      {item.type === 'series' ? 'Dizi' : item.type === 'book' ? 'Kitap' : 'Film'}
                    </span>
                    <span className={`text-[10px] font-semibold uppercase ${
                      isCompleted ? 'text-green-500' : 'text-text-muted'
                    }`}>
                      {isCompleted ? 'TAMAMLANDI' : 'SIRADA'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="h-4 shrink-0 sm:hidden" />
      </div>
    </div>
    </TranslateTree>
  );
});

const CalendarGrid = ({ currentDate, items = [], cellLimit = 3, language = 'tr' }) => {
  const [expandedDay, setExpandedDay] = useState(null);

  const days = useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd   = endOfMonth(monthStart);
    return {
      list: eachDayOfInterval({
        start: startOfWeek(monthStart, { weekStartsOn: 1 }),
        end:   endOfWeek(monthEnd,     { weekStartsOn: 1 }),
      }),
      monthStart,
      rowCount: Math.ceil(
        eachDayOfInterval({
          start: startOfWeek(monthStart, { weekStartsOn: 1 }),
          end:   endOfWeek(monthEnd,     { weekStartsOn: 1 }),
        }).length / 7
      ),
    };
  }, [currentDate]);

  const itemsByDate = useMemo(() => {
    const map = new Map();
    const safeItems = Array.isArray(items) ? items : [];
    for (const item of safeItems) {
      if (!item.date) continue;
      const key = item.date.slice(0, 10); // Hızlı tarih kesme
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return map;
  }, [items]);

  useEffect(() => {
    const prefix = format(days.monthStart, 'yyyy-MM-');
    const urls = [];
    for (const [key, dayItems] of itemsByDate) {
      if (key.startsWith(prefix)) {
        // PERFORMANS: Sadece takvimde GÖRÜNECEK kadarını preload yap
        const visible = dayItems.slice(0, cellLimit);
        for (const item of visible) {
          if (item.poster) urls.push(item.poster);
        }
      }
    }
    if (!urls.length) return;
    
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(() => preloadImages(urls), { timeout: 800 });
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(() => preloadImages(urls), 100);
    return () => clearTimeout(t);
  }, [itemsByDate, days.monthStart, cellLimit]);

  const handleExpand = useCallback((date, dayItems) => setExpandedDay({ date, items: dayItems }), []);
  const handleClose  = useCallback(() => setExpandedDay(null), []);

  const rowH = `${100 / days.rowCount}%`;

  return (
    <TranslateTree language={language}>
    <div className="flex flex-col h-full w-full bg-background select-none">
      <div className="grid grid-cols-7 border-b border-border bg-surface/50 shrink-0">
        {WEEK_DAYS.map(d => (
          <div key={d} className="py-2 sm:py-3 text-center text-[10px] sm:text-[11px] font-bold text-text-muted uppercase tracking-wider">
            {d}
          </div>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        <div
          className="grid grid-cols-7 h-full border-l border-border bg-border gap-[1px]"
          style={{ gridTemplateRows: `repeat(${days.rowCount}, ${rowH})` }}
        >
          {days.list.map(day => {
            const key      = format(day, 'yyyy-MM-dd');
            const dayItems = itemsByDate.get(key) ?? EMPTY_ITEMS;
            return (
              <DayCell
                key={key}
                day={day}
                isCurrentMonth={isSameMonth(day, days.monthStart)}
                dayItems={dayItems}
                limit={cellLimit}
                onExpand={handleExpand}
              />
            );
          })}
        </div>
      </div>

      <DayPopup expandedDay={expandedDay} onClose={handleClose} language={language} />
    </div>
    </TranslateTree>
  );
};

export default memo(CalendarGrid);