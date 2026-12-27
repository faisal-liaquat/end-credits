# End Credits

A Letterboxd wrapped website. People bring their Letterboxd export and get:

- a full screen story with up to 19 chapters
- a full stats page with every number, chart and film
- a share card they can save or send

It is plain HTML, CSS and JavaScript. There is no build step and nothing to install.

## Put it on Netlify

You need a free TMDB key. It gives the site posters, genres, directors, cast and runtimes.

1. Make an account at https://www.themoviedb.org and get a key at https://www.themoviedb.org/settings/api
2. Put this folder in a GitHub repository.
3. In Netlify, choose **Add new project**, then **Import an existing project**, and pick the repository. Leave the build command empty. `netlify.toml` sets the rest.
4. In the project, open **Environment variables** and add `TMDB_API_KEY` with your key.
5. Deploy again so the key is picked up.

### With the command line instead

Run these from this folder:

```
npx netlify-cli login
npx netlify-cli init
npx netlify-cli env:set TMDB_API_KEY your-key-here
npx netlify-cli deploy --prod
```

### With drag and drop

You can drop the `public` folder on https://app.netlify.com/drop. This puts up the site without the two functions, so there are no posters, genres, directors or runtimes, and the username option does not work. Use GitHub or the command line for the full site.

## Try it on your computer

- Open `public/index.html` in a browser. The sample and your own export both work, without posters.
- For the full site, copy `.env.example` to `.env`, add your key, and run `npx netlify-cli dev`.

## Folders

| Path | What it does |
| --- | --- |
| `public/index.html` | The page |
| `public/css/style.css` | All styles |
| `public/js/zip.js` | Opens the export zip |
| `public/js/data.js` | Reads the CSV files and the public feed |
| `public/js/stats.js` | All the numbers |
| `public/js/films.js` | Asks our function for film details |
| `public/js/ui.js` | Posters, charts and pop ups |
| `public/js/story.js` | The story |
| `public/js/report.js` | The full stats page |
| `public/js/card.js` | The share card |
| `public/js/sample.js` | The sample year |
| `public/js/app.js` | Moves between the pages |
| `public/_headers` | Security headers |
| `netlify/functions/films.mjs` | Looks up films on TMDB and keeps the key private |
| `netlify/functions/feed.mjs` | Reads the public feed for the username option |
| `tests` | Tests. Run them with `npm test` |

## Good to know

- Exports are opened in the browser and never uploaded. Only film titles and years are sent to `/api/films`.
- The username option uses the public Letterboxd feed, which only holds recent entries. The export has everything.
- Letterboxd can block feed requests from servers. When that happens the site asks for the export instead.
- TMDB is free for projects that do not make money. It asks sites to show its notice, which is in the footer, and its logo. Get an approved logo at https://www.themoviedb.org/about/logos-attribution and add it to the footer in `public/index.html`.
- For link previews, change `/og.png` in `public/index.html` to the full address of your site once you know it.
- The fonts are Anton and Fira Sans, under the SIL Open Font License. The licenses are in `public/fonts`.
