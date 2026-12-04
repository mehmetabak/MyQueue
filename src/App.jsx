import React, { useState, useTransition } from 'react';
import { BarChart3, Calendar, List } from 'lucide-react';
import { addMonths, subMonths } from 'date-fns';

import Header from './components/Layout/Header';
import Sidebar from './components/Layout/Sidebar';
import CalendarGrid from './components/Calendar/CalendarGrid';
import StatisticsView from './components/StatisticsView';
import { MediaProvider, useMediaItems } from './store/MediaStore'; // ← useMedia yerine useMediaItems

const Dashboard = () => {
  const [activeTab, setActiveTab]     = useState('calendar');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isPending, startTransition]  = useTransition();

  const { items } = useMediaItems();

  const goToPrev = () => startTransition(() => setCurrentDate(d => subMonths(d, 1)));
  const goToNext = () => startTransition(() => setCurrentDate(d => addMonths(d, 1)));

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-background text-text-main overflow-hidden lg:flex-row">

      <main className={`
        flex-col h-full relative min-w-0 transition-all
        ${activeTab === 'upcoming' ? 'hidden lg:flex lg:flex-1' : 'flex flex-1'}
      `}>
        <Header
          currentDate={currentDate}
          isPending={isPending}
          showCalendarNavigation={activeTab === 'calendar'}
          onPrevMonth={goToPrev}
          onNextMonth={goToNext}
        />

        {activeTab === 'statistics' ? (
          <StatisticsView items={items} />
        ) : (
          <div className={`flex-1 p-1 lg:p-4 min-h-0 relative transition-opacity duration-150 ${isPending ? 'opacity-60' : 'opacity-100'}`}>
            <div className="h-full w-full rounded-xl overflow-hidden border border-border shadow-2xl bg-surface/30">
              <CalendarGrid currentDate={currentDate} items={items} />
            </div>
          </div>
        )}
      </main>

      <Sidebar activeTab={activeTab} onClose={() => setActiveTab('calendar')} />

      <nav className="lg:hidden shrink-0 bg-surface/90 backdrop-blur-xl border-t border-border pb-safe z-50 flex justify-around items-center h-16">
        <button
          onClick={() => setActiveTab('calendar')}
          className={`flex flex-col items-center gap-1 w-full h-full justify-center ${activeTab === 'calendar' ? 'text-accent' : 'text-text-muted'}`}
        >
          <Calendar size={20} />
          <span className="text-[10px] font-medium">Takvim</span>
        </button>
        <button
          onClick={() => setActiveTab('upcoming')}
          className={`flex flex-col items-center gap-1 w-full h-full justify-center ${activeTab === 'upcoming' ? 'text-accent' : 'text-text-muted'}`}
        >
          <List size={20} />
          <span className="text-[10px] font-medium">Liste</span>
        </button>
        <button
          onClick={() => setActiveTab('statistics')}
          className={`flex flex-col items-center gap-1 w-full h-full justify-center ${activeTab === 'statistics' ? 'text-accent' : 'text-text-muted'}`}
        >
          <BarChart3 size={20} />
          <span className="text-[10px] font-medium">İstatistik</span>
        </button>
      </nav>

    </div>
  );
};

function App() {
  return (
    <MediaProvider>
      <Dashboard />
    </MediaProvider>
  );
}

export default App;