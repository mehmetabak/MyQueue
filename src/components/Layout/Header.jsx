import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { RefreshCw } from 'lucide-react';
import { useMedia } from '../../store/MediaStore';

const Header = ({ currentDate, onPrevMonth, onNextMonth }) => {
  const { loading, syncData } = useMedia();

  return (
    <header className="px-6 py-4 border-b border-border flex justify-between items-center bg-background/90 backdrop-blur-md sticky top-0 z-20">
      <div>
        <h1 className="text-xl font-bold bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
          My Queue
        </h1>
      </div>
      
      <div className="flex items-center gap-4">
        <div className="flex items-center bg-surface rounded-lg border border-border p-1">
          <button onClick={onPrevMonth} className="px-3 py-1 hover:text-white text-text-muted text-xs">←</button>
          <span className="text-sm font-medium px-2 min-w-[100px] text-center capitalize">
            {format(currentDate, 'MMMM yyyy', { locale: tr })}
          </span>
          <button onClick={onNextMonth} className="px-3 py-1 hover:text-white text-text-muted text-xs">→</button>
        </div>

        <button 
          onClick={syncData} 
          disabled={loading}
          className={`p-2 rounded-full hover:bg-surface border border-transparent hover:border-border transition-all ${loading ? 'animate-spin text-accent' : 'text-text-muted'}`}
          title="Verileri Şimdi Çek"
        >
          <RefreshCw size={18} />
        </button>
      </div>
    </header>
  );
};

export default Header;