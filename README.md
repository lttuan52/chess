# Checkmate Arcade

Static chess web app with bots, local play, and Supabase-backed online play.

## Run locally

Open `index.html` through a local web server:

```powershell
cd "C:\Users\letha\Dropbox\Justin\Games"
python -m http.server 8765
```

Then open `http://localhost:8765`.

## Enable online accounts and multiplayer

1. Create a Supabase project.
2. In Supabase SQL Editor, run `supabase.sql`.
3. In Authentication settings, enable Email/Password. Disable email confirmation only if desired for quick testing.
4. Copy the project URL and public anon key into `supabase-config.js`.
5. Serve the app over HTTPS or localhost.

Never place the `service_role` key in this frontend.

## Multiplayer

- Sign up or sign in from **Online**.
- Challenge an online player, or use **Find random opponent**.
- The app creates a shared `games` row and synchronizes moves over Supabase Realtime.
