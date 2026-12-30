<img src="public/icon.svg" width="72" alt="JobMatch logo">

# JobMatch

Upload a résumé, search many job sites at once, and see how well each job fits and what is missing.

## How it works

| Step | Where | What is sent |
|---|---|---|
| Read the PDF or Word file | Browser | Nothing |
| Suggest job titles | Claude (Sonnet) | Résumé text |
| Find jobs | JSearch, which reads Google for Jobs | Job titles and places only |
| Skim all new jobs | Claude (Haiku) | Résumé text and job ads |
| Score the best ones in full | Claude (Sonnet) | Résumé text and job ads |

The server stores nothing. The résumé and results stay in the browser (IndexedDB), so another browser or phone starts empty.

Match %: must-haves count three times as much as nice-to-haves, partly met counts half, and a missing deal-breaker caps the match at 50%.

## Settings in Render (Environment)

| Name | What it is |
|---|---|
| `APP_PASSWORD` | Password for the page, at least 10 characters. Changing it signs everyone out |
| `JSEARCH_API_KEY` | From openwebninja.com or RapidAPI, after subscribing to JSearch's free plan there. The app recognises either kind |
| `ANTHROPIC_API_KEY` | From the Claude Console. Set a monthly spend limit there too |
| `DAILY_CALLS` | Optional. Claude calls allowed per day, 300 if not set |
| `SCORE_MODEL`, `FILTER_MODEL` | Optional. Other Claude models |

Never put these values in the code.

## Limits

- One JSearch request returns up to 10 jobs. The page shows the number before each search and stops at 60.
- Coverage depends on what Google for Jobs lists in each country.
- The daily limit is kept in memory, so it resets when the free server sleeps.

## Run it

```
npm install
APP_PASSWORD=... JSEARCH_API_KEY=... ANTHROPIC_API_KEY=... npm start    # http://localhost:3000
npm test
```

Render builds with `npm ci --omit=dev --omit=optional`, starts with `npm start` and checks `/healthz`. Each push to `main` deploys.
