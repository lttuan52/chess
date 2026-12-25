# Checkmate Arcade

Static chess web app with bots, local play, and Google Identity Services sign-in.

## Run locally

Open `index.html` through a local web server:

```powershell
cd "C:\Users\letha\Dropbox\Justin\Games"
python -m http.server 8765
```

Then open `http://localhost:8765`.

## Accounts and social features

Accounts, friends, and challenge records use browser local storage. They are available
in the same browser/profile and do not synchronize across devices. Cross-device accounts,
player presence, matchmaking, and challenges require a server/database.
