# Checkmate Arcade

Static chess web app with bots, local play, and Google Identity Services sign-in.

## Run locally

Open `index.html` through a local web server:

```powershell
cd "C:\Users\letha\Dropbox\Justin\Games"
python -m http.server 8765
```

Then open `http://localhost:8765`.

## Enable Google sign-in

1. Create an OAuth 2.0 Web application client in Google Cloud Console.
2. Add the app origin (for example `http://localhost:8765`) to Authorized JavaScript origins.
3. Paste the client ID into `google-config.js`.
4. Serve the app over HTTPS or localhost.

Google Identity Services provides sign-in in this mode, but it does not provide a
cross-device accounts database, player lobby, matchmaking, or game server.
