

# My Queue 🍿📚

[![View on Vercel](https://vercel.com/button)](https://tv.mehmetabak.space/)


<p align="center">
  <a href="https://myqueue.app/" target="_blank">
    <img src="./misc/preview.png" alt="My Queue Demo" width="100%" style="border-radius: 12px; border: 1px solid #333;"/>
  </a>
</p>


🎬 **My Queue** is a Progressive Web App (PWA) designed to bring your movies, TV series, and books into one beautifully organized calendar view. By seamlessly integrating with IMDb and Goodreads, it helps you track what you've consumed and effortlessly schedule what you plan to watch or read next. 

## ✨ Features

- **Unified Calendar Dashboard:** Visually track your media consumption. See what you watched or read on specific days, and plan future content on a sleek calendar grid.
- **IMDb & Goodreads Sync:**
  - Imports IMDb Watchlist and Ratings CSV exports as separate, replaceable list snapshots. IMDb server-side page sync is not reliable because IMDb requires JavaScript bot verification.
  - Imports Goodreads library CSV exports and maps the "read", "currently-reading", and "to-read" shelves into the calendar. No Goodreads API key is required.
- **Smart Parsing & Metadata:** Automatically extracts posters, episode numbers, season details, and release dates directly from the sources.
- **Progressive Web App (PWA):** Install My Queue on your mobile device or desktop for a fast, native-like, full-screen experience.
- **Performance Optimized:** Features background syncing, smart local storage caching, and `requestIdleCallback` image preloading for a buttery smooth UI.
- **Dual Views:** Easily switch between the detailed **Calendar** grid and the streamlined **List** view.
- **Manual Entries:** Add custom movies, series, and books to your queue without IMDb or Goodreads.
- **Queue Statistics:** Review totals by completion state and media type, genre counts, and a six-month completion chart; manually record time spent on completed custom entries.
- **Turkish and English Interface:** Switch the interface language from the header; calendar and statistics month names follow the selected language.

## 🛠️ Usage & Setup

### For Users
Using the app is incredibly simple:
1. **Go to the App:** Visit [My Queue](https://tv.mehmetabak.space/).
2. **Install PWA:** Click the "Install App" prompt on your browser for the best experience.
3. **Import IMDb:** Export your Watchlist or Ratings list from IMDb, then use **Import CSV → IMDb**. Choose the matching export type. Watchlist titles are planned; Ratings titles are marked watched, but “Date Rated” is not treated as a viewing date.
4. **Import Goodreads:** Export your library from Goodreads (My Books → Import and Export → Export Library), then use **Import CSV → Goodreads**. The read, currently-reading, and to-read shelves are imported.
5. **Keep lists current:** Re-export and re-import a CSV after changing a source list. Each import replaces that source snapshot (IMDb Watchlist and Ratings are kept separately); titles removed from that source are removed from its imported snapshot. A malformed file does not replace existing data.
6. **Browse & Plan:** Click on any day on the calendar to see the details of what you've completed or scheduled.
7. **Choose a language:** Use the **English / Turkish** button in the header to change the interface language.

### For Developers (Local Setup)
If you want to run this project locally:
1. Clone the repository.
2. To enable optional movie and series poster enrichment, create a `.env` file in the root directory and add:
   ```env
   VITE_TMDB_API_KEY=***_your_key
   ```
   Goodreads and IMDb CSV imports work without source API credentials.
3. Run `npm install` and `npm run dev` to start the Vite server.

### Source sync diagnostics
The refresh button rebuilds the calendar from locally saved imports and manual items; it does not fetch Goodreads or IMDb. The import dialog shows the last import time and item count. Re-import fresh source exports to update snapshots. Invalid or malformed files leave the previous snapshot untouched; a valid empty export clears that source snapshot.

## 💡 Upcoming Features & Enhancements

This project is under continuous development. The next major update will revolutionize how you plan your media:

- **🤖 Google Gemini AI Integration:** Smart scheduling! Gemini will analyze your watch/read habits and automatically suggest a balanced calendar schedule for your backlogs.
- **🎙️ Conversational Planning:** Use voice commands or natural text (e.g., *"Schedule Lord of the Rings for this weekend"* or *"Plan 2 chapters of Dune for tonight"*) and the AI will update your calendar automatically.
- [x] **Advanced Statistics:** Show genre counts and manually tracked time in the queue summary.
- [x] **More Language Support:** Add English alongside the Turkish interface.

Genre and time-spent statistics are based on optional metadata entered for manual items; IMDb and Goodreads exports do not provide reliable viewing or reading durations.
Gemini and conversational planning remain deferred until a server-side API with abuse protection is configured. Do not place Gemini secrets in `VITE_*` variables, which are exposed to browser code.

## 🤝 Contributing

Contributions to this project are welcome! If you have any suggestions or improvements, please fork the repository and submit a pull request. Your contributions will help make this project even better.

1.  Fork the Project.
2.  Create your Feature Branch (`git checkout -b feature/AmazingFeature`).
3.  Commit your Changes (`git commit -m 'Add some AmazingFeature'`).
4.  Push to the Branch (`git push origin feature/AmazingFeature`).
5.  Open a Pull Request.

## 🔧 Tech Stack

This project was brought to life with these amazing technologies:

- **React:** For building the interactive user interface.
- **Vite:** The lightning-fast frontend build tool.
- **Tailwind CSS:** For the sleek, responsive, and customizable design.
- **Date-fns:** For robust calendar math and date formatting.
- **Lucide React:** For clean and modern iconography.
- **CSV imports:** Parses IMDb and Goodreads exports locally in the browser; does not require an IMDb password or a Goodreads API key.
- **Local-first source snapshots:** No Goodreads API/RSS key or IMDb scraping is required for importing lists.

## Testing

Run the utility tests with `npm test`; run `npm run build` to verify the production app.

IMDb blocks server-side page requests with JavaScript bot verification, and Goodreads API/RSS access is not a dependable integration path. Official CSV export/import is the supported way to keep both source lists current. IMDb ratings do not provide a reliable viewing date; My Queue leaves the completion date blank rather than inventing one. Scheduled dates for planned titles are retained when the same IMDb title is imported again.

## 📄 License

This project is licensed under the MIT License - see the `LICENSE` file for details.