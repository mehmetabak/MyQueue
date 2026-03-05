/* eslint-disable no-unused-vars */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// PWA Service Worker'ı içeri aktarıyoruz
import { registerSW } from 'virtual:pwa-register';

// Service Worker'ı başlat (Bu sayede Android yükleme uyarısını çıkarır)
const updateSW = registerSW({
  onNeedRefresh() {
    // Sitenin yeni bir versiyonunu yayınladığında çalışır.
    // İstersen burada "Yeni sürüm var, yenile" diyen bir bildirim çıkarabilirsin.
    console.log("Yeni içerik var, uygulama güncellenmeli.");
  },
  onOfflineReady() {
    // Uygulama başarıyla önbelleğe alındığında çalışır.
    console.log("Uygulama artık internet olmadan da (çevrimdışı) çalışabilir!");
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
