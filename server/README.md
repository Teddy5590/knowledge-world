# The server of the website version

GitHub Pages can only show files. It cannot keep a secret key or save anything, so the website version uses this small server on Supabase (free plan). The game itself stays on GitHub.

| File | What it does |
| --- | --- |
| `index.ts` | The server function, named `game` |
| `gemini.js` | Asks Google Gemini, and goes on to the next model when a free limit is reached |
| `check.js` | Checks everything visitors send |
| `game-in-one-file.ts` | All of the above in one file, ready to paste into Supabase |
| `tables.sql` | The database: shared courses, hints, thanks and request counts |
| `../js/prompts.js` | What the AI is told. The game and the server use the same file |

## The Gemini key

1. Create a free key at https://aistudio.google.com/apikey.
2. In Supabase, open the project, then Edge Functions, then Secrets. Add a secret named `GEMINI_API_KEY` and paste the key as its value.

Never put the key in this repository or in a chat. Anyone who has it can use up your quota. If it leaks, delete it in Google AI Studio and create a new one.

## What is kept where

- **In the student's browser:** uploaded files' text, courses, progress and merit. Another browser or device starts empty.
- **Sent to Google Gemini:** the text of the slides that a lesson needs, and answers written in the student's own words. On the free tier, Google may use this to improve its products, so do not upload anything private.
- **In the database:** only courses that a student chooses to share, with hints, thanks and the name they typed. Everyone who opens the website can see these. There are no accounts. A player is a random number.

## Limits

- One player can make 60 AI requests a day, and everyone together 600. To change this, add the secrets `LIMIT_PLAYER` and `LIMIT_ALL`.
- Google's free limits are separate, can change, and start again at midnight in California (15:00 or 16:00 in Taiwan). A new course needs 1 request, plus 1 for each place the student visits.
- To use other models, add the secret `GEMINI_MODELS`, for example `gemini-3.5-flash-lite,gemini-3.8-flash`. They are asked in this order: the next one joins when the one before it is slow or busy.
- Supabase pauses a free project after about a week without use. Open the project in Supabase and choose "Resume project" a day before you present.

## Remove something that was shared

In Supabase, open SQL Editor. This shows who shared what:

```sql
select owner, body ->> 'name' as name, kind, updated from kw.docs order by updated desc;
```

This hides one player's shared courses. Put in the `owner` from the list:

```sql
update kw.docs set body = null, updated = now() where owner = 'p…' and kind = 'worlds';
```

Use `kind = 'hints'` for their hints.

## Set it up in a Supabase project

1. Open SQL Editor, paste all of `tables.sql` and run it.
2. Open Edge Functions, choose "Deploy a new function", then "Via Editor". Name it `game`, replace the example code with all of `game-in-one-file.ts`, and deploy it.
3. In the function's settings, turn off "Verify JWT". The function does its own checks.
4. Add the Gemini key as above.
5. Put the function's address, `https://YOUR-PROJECT-ID.supabase.co/functions/v1/game`, in `js/config.js`.

`game-in-one-file.ts` holds the same code as `index.ts`, `gemini.js`, `check.js` and `../js/prompts.js` together. After changing one of those, change it there too and deploy again.
