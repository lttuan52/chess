# Checkmate Arcade

Static chess web app with bots, local play, and Google Identity Services sign-in.

## Run locally

Open `index.html` through a local web server:

```powershell
cd "C:\Users\letha\Dropbox\Justin\Games"
python -m http.server 8765
```

Then open `http://localhost:8765`.

## Run the standalone server

```powershell
npm install
npm start
```

Open `http://localhost:8765`. Accounts, search, friend requests, notifications,
challenges, and real-time game rooms are handled by this Chess Arcade server. No
Firebase or Supabase project is required.

The included JSON database is stored in `data/database.json`. For a public deployment,
run this entire Node app on one Node-compatible host and use HTTPS. Before deployment,
replace or back up the JSON database appropriately for the host's persistent storage.
