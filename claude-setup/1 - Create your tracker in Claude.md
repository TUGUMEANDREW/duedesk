# Step 1. Create your own DueDesk inside Claude

Do this once. It gives you a private DueDesk page inside Claude with its own database, so the same tasks show on your computer and your phone, and Claude can fill it from your mail.

You need a Claude plan that can create artifacts with a database (Claude Code on the web, the desktop app or Cowork).

## What to do

1. Start a new session in Claude and attach the whole `app` folder from this package.
2. Paste the request below and send it.
3. Claude replies with a link. Open it, then use "Install as app" in Settings > Install if you want it in its own window.

## The request to paste

```
Create a new private artifact from the attached "app" folder. Publish every file with the same
relative paths (index.html, css/, js/, fonts/, icons/). Leave out sw.js and manifest.webmanifest,
and remove the two <link> lines for the manifest and the apple-touch-icon from index.html.
Title it "DueDesk".

Then declare these capabilities for the page:
  db        with one rule: path "" , read "view", write "admin"
  user
  downloads
  desktop

Do not change any other file. When it is created, give me the link and tell me it is private to me.
```

## Check that it worked

The bottom-left corner of the page should say "Connected to Claude" (not "On this device").
A brand-new tracker asks five short questions first (name, spaces, categories, look, start). Answer them once; they are saved in the tracker for every device. It then offers a one-minute tour. The Guide button at the bottom left explains every screen at any time.

Your DueDesk starts empty. Nothing from anyone else's tracker is in this package.
