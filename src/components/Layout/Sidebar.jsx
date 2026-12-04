/* eslint-disable react-hooks/preserve-manual-memoization */
/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable no-unused-vars */
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Film, Tv, BookOpen, CheckCircle2, Clock, ListOrdered, Grid2X2 } from 'lucide-react';
import { format } from 'date-fns';
import { enUS, tr } from 'date-fns/locale';
import { useMedia } from '../../store/MediaStore';
import TranslateTree from '../TranslateTree';

const Sidebar = ({ activeTab, onClose, language = 'tr' }) => {
  const { items } = useMedia();
  const safeItems = Array.isArray(items) ? items : [];
  const dateLocale = language === 'en' ? enUS : tr;

  const [activeList, setActiveList] = useState('upcoming');
  const [activeFilter, setActiveFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(20);
  
  const scrollContainerRef = useRef(null);

  const filterByType = (data) => {
    if (activeFilter === 'all') return data;
    return data.filter(item => item.type === activeFilter);
  };

  const upcoming = useMemo(() => {
    const rawUpcoming = safeItems
      .filter(item => item.status !== 'watched' && item.status !== 'read')
      .sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0);
      });
    return filterByType(rawUpcoming);
  }, [safeItems, activeFilter]);

  const completed = useMemo(() => {
    const rawCompleted = safeItems
      .filter(item => item.status === 'watched' || item.status === 'read')
      .sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return b.date < a.date ? -1 : (b.date > a.date ? 1 : 0);
      });
    return filterByType(rawCompleted);
  }, [safeItems, activeFilter]);

  useEffect(() => {
    setVisibleCount(20);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeTab, activeList, activeFilter, safeItems.length]);

  const currentData = activeList === 'upcoming' ? upcoming : completed;
  const displayedData = currentData.slice(0, visibleCount);

  const handleScroll = (e) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight + 400) {
      setVisibleCount(prev => Math.min(prev + 20, currentData.length));
    }
  };

  const filters = [
    { id: 'all', label: 'Tümü', icon: Grid2X2 },
    { id: 'movie', label: 'Film', icon: Film, color: 'emerald' },
    { id: 'series', label: 'Dizi', icon: Tv, color: 'purple' },
    { id: 'book', label: 'Kitap', icon: BookOpen, color: 'amber' },
  ];

  return (
    <TranslateTree language={language}>
    <aside className={`
      bg-surface border-l border-border flex-col overflow-hidden transition-all
      ${activeTab === 'statistics'
        ? 'hidden'
        : activeTab === 'upcoming'
          ? 'flex flex-1 w-full relative z-0 lg:flex lg:w-80 lg:h-full lg:static lg:z-auto'
          : 'hidden lg:flex lg:w-80 lg:h-full lg:static lg:z-auto'}
    `}>
      
      {/* MODERN STICKY HEADER ALANI */}
      <div className="sticky top-0 z-20 bg-surface/95 backdrop-blur-xl border-b border-border/50 shrink-0">
        
        {/* ÜST: Sekmeler (Sırada / Bitenler) */}
        <div className="p-3 pb-2">
          <div className="flex bg-background/80 p-1 rounded-xl border border-border/50 shadow-inner">
            <button
              onClick={() => setActiveList('upcoming')}
              className={`
                flex-1 flex items-center justify-center gap-1.5 py-2 sm:py-2.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all duration-300
                ${activeList === 'upcoming' 
                  ? 'bg-surface shadow-md text-accent border border-border/50' 
                  : 'text-text-muted hover:text-text-main hover:bg-white/5 border border-transparent'}
              `}
            >
              <Clock size={14} /> 
              <span className="truncate">Sırada</span>
            </button>
            
            <button
              onClick={() => setActiveList('completed')}
              className={`
                flex-1 flex items-center justify-center gap-1.5 py-2 sm:py-2.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all duration-300
                ${activeList === 'completed' 
                  ? 'bg-green-500/10 shadow-md text-green-500 border border-green-500/20' 
                  : 'text-text-muted hover:text-text-main hover:bg-white/5 border border-transparent'}
              `}
            >
              <CheckCircle2 size={14} /> 
              <span className="truncate">Bitenler</span>
            </button>
          </div>
        </div>

        {/* ALT: Filtreler (Tüm alana eşit yayılan tasarım) */}
        <div className="px-3 pb-3 flex items-center justify-between w-full gap-1.5 sm:gap-2">
          {filters.map((filter) => {
            const Icon = filter.icon;
            const isActive = activeFilter === filter.id;
            
            let activeClasses = 'bg-white/10 text-white border-white/20 shadow-sm';
            if (isActive && filter.color === 'emerald') activeClasses = 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 shadow-emerald-500/10';
            if (isActive && filter.color === 'purple') activeClasses = 'bg-purple-500/20 text-purple-400 border-purple-500/30 shadow-purple-500/10';
            if (isActive && filter.color === 'amber') activeClasses = 'bg-amber-500/20 text-amber-400 border-amber-500/30 shadow-amber-500/10';

            return (
              <button
                key={filter.id}
                onClick={() => setActiveFilter(filter.id)}
                className={`
                  flex-1 flex items-center justify-center gap-1 sm:gap-1.5 py-1.5 sm:py-2 rounded-xl text-[10px] sm:text-[11px] font-semibold transition-all duration-200 border
                  ${isActive ? activeClasses : 'bg-background/50 text-text-muted border-transparent hover:bg-white/5 hover:text-text-main'}
                `}
              >
                <Icon size={12} className="shrink-0" />
                <span className="truncate">{filter.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* İÇERİK LİSTESİ */}
      <div 
        ref={scrollContainerRef} 
        className="flex-1 overflow-y-auto custom-scrollbar p-3 pt-2" 
        onScroll={handleScroll}
      >
        
        {currentData.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-text-muted opacity-50 space-y-3">
            <ListOrdered size={32} />
            <span className="text-xs font-medium">Bu kategoride içerik bulunamadı.</span>
          </div>
        ) : (
          <div className="space-y-2 pb-20 lg:pb-4">
            {displayedData.map((item, idx) => {
              const isCompleted = activeList === 'completed';
              
              return (
                <div key={item.id || idx} className={`
                  flex gap-3 p-2 rounded-xl border transition-all duration-200 group cursor-pointer
                  ${isCompleted 
                    ? 'border-green-500/20 bg-green-900/5 hover:bg-green-900/10 opacity-80 hover:opacity-100' 
                    : item.isRescheduled 
                      ? 'border-orange-500/30 bg-orange-900/10 hover:bg-orange-900/20' 
                      : 'border-border bg-background/40 hover:bg-white/5'}
                `}>
                  
                  {/* POSTER ALANI */}
                  <div className={`
                    w-12 h-16 sm:w-10 sm:h-14 rounded-lg flex items-center justify-center shrink-0 overflow-hidden relative shadow-md
                    ${item.type === 'book' ? 'bg-amber-900/20 text-amber-500' : 
                      item.type === 'series' ? 'bg-purple-900/20 text-purple-500' : 
                      'bg-emerald-900/20 text-emerald-500'}
                  `}>
                    {item.poster ? (
                      <img 
                        src={item.poster} 
                        alt="" 
                        loading="lazy" 
                        className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-110 ${isCompleted ? 'opacity-75' : ''}`} 
                      />
                    ) : (
                      item.type === 'series' ? <Tv size={18} /> : item.type === 'book' ? <BookOpen size={18} /> : <Film size={18} />
                    )}
                    {isCompleted && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
                        <CheckCircle2 size={18} className="text-green-500" />
                      </div>
                    )}
                  </div>
                  
                  {/* BİLGİ ALANI */}
                  <div className="flex flex-col justify-center min-w-0 flex-1 py-0.5">
                    <h4 className={`
                      text-xs sm:text-[13px] font-semibold text-text-main truncate transition-colors
                      ${isCompleted ? 'line-through decoration-green-500/50 text-text-muted' : 'group-hover:text-accent'}
                    `}>
                      {item.title}
                    </h4>
                    <div className="flex items-center gap-2 mt-1.5 sm:mt-1">
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-md border font-medium tracking-wide ${
                        item.type === 'series' ? 'border-purple-500/30 text-purple-400 bg-purple-500/10' :
                        item.type === 'book' ? 'border-amber-500/30 text-amber-400 bg-amber-500/10' :
                        'border-emerald-500/30 text-emerald-400 bg-emerald-500/10'
                      }`}>
                        {item.type === 'series' ? 'Dizi' : item.type === 'book' ? 'Kitap' : 'Film'}
                      </span>
                      {item.date && (
                        <span className={`text-[10px] sm:text-[9px] font-medium ${isCompleted ? 'text-green-500/80' : 'text-text-muted'}`}>
                          {format(new Date(item.date), 'd MMM yyyy', { locale: dateLocale })}
                        </span>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
    </TranslateTree>
  );
};

export default Sidebar;