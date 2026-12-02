# New order email (free)

1. Log in as the Firebase project owner, open https://script.google.com and create a project.
2. Project Settings: tick "Show appsscript.json". Paste `Code.gs` and `appsscript.json` from this folder.
3. Choose `setup`, Run, and allow access. New orders are then checked every minute and emailed.

Do not delete the `LAST` and `SEEN` script properties.
`WA_PHONE` and `WA_KEY` (CallMeBot) are optional; leave them empty for email only. CallMeBot's free API is for personal use only.
