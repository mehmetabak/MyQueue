import { createElement, useMemo } from 'react';
import { BarChart3, BookOpen, CheckCircle2, Film, ListOrdered, Tv } from 'lucide-react';
import { format } from 'date-fns';
import { enUS, tr } from 'date-fns/locale';
import { getMediaStats } from '../utils/mediaStats';
import TranslateTree from './TranslateTree';

const TYPE_LABELS = {
  movie: { label: 'Film', icon: Film, color: 'bg-emerald-400' },
  series: { label: 'Dizi', icon: Tv, color: 'bg-purple-400' },
  book: { label: 'Kitap', icon: BookOpen, color: 'bg-amber-400' }
};

const StatisticsView = ({ items, language = 'tr' }) => {
  const stats = useMemo(() => getMediaStats(items), [items]);
  const maxMonthly = Math.max(1, ...stats.months.map((month) => month.count));
  const dateLocale = language === 'en' ? enUS : tr;

  return (
    <TranslateTree language={language}>
    <section className="flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-text-main">
            <BarChart3 size={20} className="text-accent" />
            İstatistikler
          </h2>
          <p className="mt-1 text-xs text-text-muted">Kuyruğundaki içeriklerin genel görünümü.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            { label: 'Toplam içerik', value: stats.total, icon: ListOrdered },
            { label: 'Tamamlanan', value: stats.completed, icon: CheckCircle2 },
            { label: 'Sırada', value: stats.planned, icon: BarChart3 }
          ].map(({ label, value, icon }) => (
            <div key={label} className="rounded-xl border border-border bg-surface p-4">
              {createElement(icon, { size: 17, className: 'mb-3 text-accent' })}
              <div className="text-2xl font-bold text-text-main">{value}</div>
              <div className="mt-1 text-xs text-text-muted">{label}</div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-4 text-sm font-semibold text-text-main">İçerik türleri</h3>
            <div className="space-y-4">
              {Object.entries(TYPE_LABELS).map(([type, details]) => {
                const count = stats.byType[type];
                const percentage = stats.total ? Math.round((count / stats.total) * 100) : 0;
                return (
                  <div key={type}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-text-muted">
                        {createElement(details.icon, { size: 14 })} {details.label}
                      </span>
                      <span className="text-text-main">{count} ({percentage}%)</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-background">
                      <div className={`h-full rounded-full ${details.color}`} style={{ width: `${percentage}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-4 text-sm font-semibold text-text-main">Son 6 aydaki tamamlamalar</h3>
            <div className="flex h-36 items-end justify-between gap-2">
              {stats.months.map((month) => (
                <div key={month.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-[10px] text-text-muted">{month.count}</span>
                  <div
                    className="w-full max-w-8 rounded-t-md bg-accent/80"
                    style={{ height: `${Math.max(4, (month.count / maxMonthly) * 80)}%` }}
                    title={`${month.count} tamamlanan`}
                  />
                  <span className="text-[10px] capitalize text-text-muted">
                    {format(month.date, 'MMM', { locale: dateLocale })}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-4">
              <h3 className="mb-2 text-sm font-semibold text-text-main">Kaydedilen izleme / okuma süresi</h3>
              <p className="text-2xl font-bold text-text-main">
                {Math.floor(stats.timeSpentMinutes / 60)} sa {stats.timeSpentMinutes % 60} dk
              </p>
              <p className="mt-1 text-xs text-text-muted">Yalnızca manuel girilen tamamlanmış içerikler dahil edilir.</p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <h3 className="mb-3 text-sm font-semibold text-text-main">Kuyruk türleri</h3>
              {stats.byGenre.length ? (
                <ul className="space-y-2">
                  {stats.byGenre.slice(0, 6).map(({ genre, count }) => (
                    <li key={genre} className="flex items-center justify-between text-xs text-text-muted">
                      <span>{genre}</span>
                      <span className="text-text-main">{count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-text-muted">Tür bilgisi eklenen içerik bulunmuyor.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
    </TranslateTree>
  );
};

export default StatisticsView;
