# Using Claude without a connected tracker

If you run DueDesk as a standalone app (Windows, Android or in a browser), Claude cannot write into it directly. You can still let Claude do the reading:

1. In any Claude chat that can read your mail, ask:
   "Review my mail since yesterday and give me a DueDesk update file. Follow the DueDesk refresh procedure." and attach `2 - Refresh procedure.md`.
2. Claude replies with a file named like `duedesk-update-2027-01-05.json`.
3. In DueDesk, open Settings > Data and backup > Import > Choose a file, pick the update file and choose **Merge**.

Merge adds what is new and updates items that have the same id. It never removes anything and never touches items that are not in the file.

## The file format

An update file is the same as a backup file, with only the documents that changed:

```json
{
  "app": "duedesk",
  "version": 2,
  "exported": "2027-01-05T07:31:00+03:00",
  "data": {
    "tasks":  { "T101": { "title": "Send the signed agreement to Dana", "status": "open", "kind": "action", "area": "Work", "cat": "Admin", "priority": "High", "due": "2027-01-08", "source": "email" } },
    "mail":   { "2027-01-05_work": { "box": "work", "date": "2027-01-05", "rows": [ { "id": "2027-01-05_work#3", "time": "06:52", "from": "Dana Whitlock", "subject": "Agreement for signature", "summary": "Asks for the signed copy by Thursday.", "kind": "people", "dir": "in", "area": "Work", "action": "Sign and return", "task": "T101",
                "att": [ { "name": "Agreement v3.pdf", "type": "pdf", "read": true, "summary": "Page 9 needs a signature.", "tasks": ["T101"], "events": [], "people": [] } ] } ] } },
    "meta":   { "review": { "at": "2027-01-05T07:31:00+03:00", "by": "Claude", "headline": "One agreement needs your signature by Thursday." } }
  }
}
```

`example-update.json` in this folder is a small file you can import to see how it works. Its items all start with `example-`, so they are easy to find and delete afterwards.
