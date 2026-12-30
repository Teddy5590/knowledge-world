# Knowledge World 知識世界

Upload course slides, notes or a past test, and it becomes a campus to explore. Each topic is a place on the three Tzu Chi University campuses. A guide teaches it, and a monster made of a common misunderstanding tests it. English and Traditional Chinese.

Building a course can take up to two minutes. A progress bar shows the percentage: it follows the usual time of each step and reaches 100% only when the course is ready. Meanwhile, students can warm up with their own slides and mark what is new to them, play another course, or add more files (up to three at a time).

The menu on the left opens the pages, and the button with three lines hides or shows it:

- **Home**: upload files, see how the game works, continue a course.
- **Dashboard**: merit, ideas learned, the week in a chart, places to review, badges.
- **Campus map**: the three campuses of the current course.
- **Notebook**: every idea met so far, with the slide it came from.
- **About**: how a place teaches, the guides, and how merit is earned.

**中文簡介：**上傳投影片、筆記或考古題，課程就會變成慈濟大學三個校區的地圖。每個主題是一個地點，嚮導先教三個小觀念，再由一隻「常見誤解」怪物來考驗你。用自己的話說明清楚，霧就會散開。左側選單有首頁、學習總覽、校園地圖、筆記本與關於，按左上角的三條線可以收起或打開。遊戲支援中文與英文。

## How it works

1. `js/files.js` reads PowerPoint, PDF, Word or text on the student's device and splits it into numbered slides, pages or parts.
2. `js/ai.js` asks the AI to choose 3 to 6 topics and the misunderstanding behind each one, then writes three lessons and six battle questions for a place when the student arrives. Every lesson names the slide it came from. Everything is written in English and Traditional Chinese.
3. `js/rules.js` decides what counts as learned. The monster stays locked until all three ideas are answered without a hint. Losing sends the student back to the ideas they missed. To win, they explain in their own words why the monster is wrong.
4. Places fade after 1, 3, 7, 14 and 30 days until they are reviewed.
5. Merit comes from learning, and from hints that a classmate marks as helpful.

## Where to change things

| To change | File |
| --- | --- |
| Place names, guides, name tags on the map | `js/places.js`, or "Campus names" in the menu |
| The map pictures | `img/`, made by the scripts in `map-source/` |
| How the map lights up | `js/map.js` |
| How the AI teaches and asks questions | `js/prompts.js` (after a change, update the server too) |
| The website's server | `server/`, and its address in `js/config.js` |
| Merit, number of hits, review days | `js/rules.js` |
| The sample course | `js/sample.js` |
| Guides and monsters | `js/art.js` |
| Icons | `js/icons.js` |
| Pages and the menu (Home, Dashboard, About) | `js/main.js` |
| Colours and type | `style.css` |

## Put it online with GitHub Pages

1. Upload everything in this folder to the repository, with `index.html` at the top level. On GitHub: Add file, Upload files, then drag all files and folders in.
2. Open Settings, then Pages. Under "Build and deployment" choose "Deploy from a branch", branch `main`, folder `/ (root)`, and save. On a free GitHub account the repository must be public.
3. After a minute or two, the same page shows the link to the game.

To try it on your own computer, run `python -m http.server` in this folder and open http://localhost:8000. Opening `index.html` by double-click does not work, because browsers block modules from files.

## Good to know

- The game runs in two places from the same files. On GitHub Pages, Google Gemini writes the lessons through a small server (`server/README.md`). On claude.ai, Claude writes them.
- The website version uses Gemini's free tier. It has daily limits, and Google may use uploaded text to improve its products, so do not upload anything private. When the limit is reached, courses that are already made and the sample course still work.
- On the website, courses and progress are kept in the student's own browser. Shared courses and hints can be seen by everyone who opens the website.
- Scanned PDFs (pictures of pages) cannot be read. Old `.ppt` files must first be saved as `.pptx`.
- The map pictures are our own 3D models of the three campuses, built from real outlines. `map-source/README.md` says what is real and what is estimated. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- Place names follow the university's site plans: [Jianguo](https://www.tcu.edu.tw/var/file/33/1033/img/1953/826463228.html), [Jieren](https://www.tcu.edu.tw/var/file/33/1033/img/1953/187715524.html), [Main](https://www.tcu.edu.tw/var/file/33/1033/img/1953/571027993.html). Guides are invented.
- `vendor/cmaps.json` holds Adobe character tables for older Chinese PDFs (licence in `vendor/cmaps-LICENSE.txt`). JSZip and PDF.js load from cdnjs.
