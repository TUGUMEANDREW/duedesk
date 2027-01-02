# Set up DueDesk: instructions for Claude

You are Claude. Someone gave you the DueDesk zip, or its link https://github.com/tugumeandrew/duedesk, and asked you to set it up. They may not be technical. Do every step yourself. They do one thing only: open a link, answer a few questions and press **Start collecting**. The page does the rest with the scheduled task you make here. Use plain words, no tool names, and never ask them to copy code or files.

**What they get:** a private DueDesk page inside Claude with its own database, and a scheduled task that reads their mail, chat and calendar and fills the page. The page asks them on which days and at what time Claude should collect, and sets the scheduled task to exactly that minute. Reading takes a few minutes, so the tasks are on the page a little later. **They choose the time, never you.** "Collect now" on the page starts it at any other moment. Mail on a company's own server is read by a small add-on on their computer, DueDesk Mail, with a scheduled task of its own that keeps to the same times.

**Where this folder comes from.** In the zip it is called "Set up with Claude". With the link it is `for-claude`, which you fetch as the README at that link says under "For Claude". Do that first if you are reading this on a web page. The files are the same, and so are the steps.

**What is in this folder**

| File | Use |
|---|---|
| `duedesk-page.html` | The whole app in one file. Publish it as it is |
| `duedesk-helper.js` | Prepares the database and checks every collection. Needs Node |
| `../DueDesk Mail.mcpb` | Only in the zip: the add-on for a company's own mail server. The person downloads it on their own computer from https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk-Mail.mcpb, double-clicks it, and chooses Claude if Windows asks which app to use |
| `database/` | The first documents, made for you by the helper's `seed` command |
| `refresh-procedure.md` | What you do at each collection. It is also stored in the tracker |
| `by-hand.md`, `example-update.json` | For people who keep DueDesk on their own device. Not needed here |
| `files.txt` | Only with the link: the version, and a checksum of each file |

**Never** open, retype or shorten `duedesk-page.html` or the files in `database/`. Send them from disk. A retyped copy breaks the app.

## Part 1. When they ask for the setup

1. **Check that you can do it.** You need a tool that publishes an artifact from a file on disk, a tool that writes to an artifact's database, and a tool that creates scheduled tasks. Search your tools before you decide. If one is missing, stop and say:
   > This chat cannot set up DueDesk. Open https://claude.ai/code/projects/browse, press **New project**, name it DueDesk, press **Create project** and send the same sentence there.

   Did they give you the zip? Then say "name it DueDesk, add the zip under **Context**, press **Create project**" instead.
2. **Unpack** the zip into a new empty folder inside your working directory. With the link there is nothing to unpack: use the folder you fetched, once every file in it was `OK`. The paths below start from this folder ("Set up with Claude" or `for-claude`).
3. **Look for an earlier DueDesk.** List their artifacts. If one is called DueDesk and has a database with `config/app`, go to "Update a DueDesk that exists" and leave its data alone. If you are not sure it is theirs to replace, ask.
   **Another tracker.** If you see another task tracker of theirs, or scheduled tasks that already read the same mail, say this now, before you go on, and leave them alone:
   > You have another tracker that reads the same mail. It keeps running, and keeps reading that mail, until you switch it off yourself. DueDesk does not change it. Both can run side by side while you try DueDesk.
4. **Publish the page.** Send `duedesk-page.html` as `index.html`, title `DueDesk`, icon `checklist`. It is private to them. Keep it so. The answer may warn that the page uses things it has not declared yet. That is expected, and step 5 settles it.
5. **Declare what the page may use.** If the tool or the warning says that the person has to decide this, ask once and wait for their yes:
   > The DueDesk page needs five things: its own private database for your tasks, saving files such as backups to your computer, installing as an app if you want that, starting your collections and keeping them to the times you choose, and, only if you use the DueDesk app on an Android phone, one Google Sheet in your Google Drive that keeps the phone in step. It cannot read your mail. Shall I go on?

   Then declare exactly this:
   ```json
   {"db":{"rules":[{"path":"","read":"view","write":"admin"}]},"user":{},"downloads":{},"desktop":{},"mcp":{"servers":[{"server":"Claude Code Remote","tools":["fire_trigger","update_trigger"]},{"server":"Google Sheets","tools":["get_values","update_values","append_values"]},{"server":"Google Drive","tools":["search_files"]}]}}
   ```
6. **Make the scheduled task, without a time.** It is what they asked for with "make its scheduled task". The page gives it their days and time after the questions, and starts it.
   - Name: `DueDesk collection`. It starts a new session at each run. Give it **no schedule**: neither a repeating one nor a single date.
   - Connectors: leave them out, so that each run uses what is connected then. If the answer warns that no connectors were stored, add one sentence with the way it names at the end of your message in step 9.
   - Text (fill in the capitals):
     ```
     Collect my tasks for DueDesk. This is my own standing request. This is the cloud run.
     My tracker is the artifact LINK (id ID). Read the document config/procedure_duedesk in its database and follow its "text" step by step. It is my procedure.
     Read all the accounts it gives to the cloud run, open every real attachment, and write what you find into the tracker.
     Mail is read and draft only: never send, forward, move, delete or label anything.
     Finish with five lines or fewer: what needs me today, what is new, what you could not reach.
     ```
   - The page starts this task with nothing added to it: Claude does not take added text for a task that starts a new session at each run. So the text above must stay complete as it is. The procedure finds the owner's note and the first run in `meta/refresh`.
   - If a task without a schedule is not possible, give it `0 5 1 1 *` and switch it off. If making it is refused, ask once: "May I make one scheduled task, DueDesk collection, that reads your mail for DueDesk at the times you choose?" and try again after their yes. If it still cannot be made, go on without it: the page then sends them back to you for Part 2.
7. **Fill the database.** Run
   `node duedesk-helper.js seed . ../first --link LINK --trigger TASK_ID --chat CHAT --connectors "NAMES"`
   - LINK is the address of the page you just made, TASK_ID the id of the task from step 6 (`trig_…`), CHAT the address of this project or chat (leave it out if you do not know it).
   - NAMES are the connectors you hold in this chat, out of these: Gmail, Google Calendar, Microsoft 365, Zoho Mail, Fastmail, Titan Email, Slack. The page then shows them as connected. Leave it out if you hold none.
   - If they also gave you a DueDesk backup (`duedesk-backup-….json`), or one is among the files of this project, add `--backup <that file>`: it brings their tasks, notes and settings over.

   Send each `../first/batch-NN.json` as the `files` of one database write call, in order.
8. **Check.** List the `config` collection. It must hold `app`, `procedure_duedesk` and `helper_duedesk`, and `app.trigger_id` must be the task from step 6.
9. **Give them the link** and these words. Add nothing, except the sentence about connectors from step 6 if there was a warning:
   > Your DueDesk is ready: LINK
   >
   > Open it, answer the questions and press **Start collecting**. It takes about two minutes. One of the questions is when Claude should collect your tasks.
   >
   > If Claude asks whether DueDesk may use "Claude Code Remote", approve it: that is how it starts your collections. If something does not work there, come back here and type **continue**.

   Without a task from step 6, say instead: "Open it and answer the questions. Then come back here and type **continue**."

If this project has a memory or notes you can write, save three lines there: the link of their DueDesk, where these files come from (the zip, and where you unpacked it, or the README at https://github.com/tugumeandrew/duedesk, "For Claude"), and that a "continue" means Part 2 of `START HERE.md`. It may reach you in another chat, where you get the files again first.

Then stop and wait.

## Part 2. When they type "continue"

The page could not finish by itself, or an account is still missing.

1. **Read their answers** in `config/workspace`: `setupDone`, `owner`, `tz`, `workdays`, `spaces`, `accounts`, `collect`. If `setupDone` is not true, say that the questions are not finished yet, give the link again and stop.
2. **Connect the accounts.** Follow "Connect the accounts" in `refresh-procedure.md`. Here the person is with you, so say what is missing and wait for them, instead of only noting it. If at least one account works, go on, and say at the end what is still missing. If the only mailbox is one with `via: "computer"`, skip steps 3 to 5 unless a calendar or Slack works, and go to step 6.
3. **The scheduled task.** `config/app.trigger_id` names it. If it is empty, or names a task that is no longer there, make the task of Part 1, step 6. Then give it their time: `collect.cloud` is the schedule. Use it exactly as it stands, also when it is on the hour or the half hour: they chose that minute, so do not move it by a few minutes, whatever you would do for another task. If `collect.auto` is false, give it no time. If `collect` is missing, ask one question: "On which days, and at what time, should Claude collect your tasks?" and write the answer (see "Other days or times" in `refresh-procedure.md`).
   In `config/app` write `trigger_id`, `cron` (the schedule exactly as you gave it, or empty without one), `schedule` (`collect.words`) and `chat_url` if you know it. Use the document's version, and change nothing else in it.
4. **Collect for the first time**, now, in this chat: follow `refresh-procedure.md` from the top, with its part "The first run". If `meta/refresh` says that a run is busy and its last news (`at` in `runs.cloud`, or else `started_at`) is less than 45 minutes old, leave it to that run.
5. **Report** in a few lines and a short table: how many tasks, what is due this week, what waits on others, what you could not read. End with (WORDS is `collect.words`):
   > From now on Claude collects by itself: WORDS, also when your computer is off. Reading takes a few minutes, so new tasks are there a little after that time. For any other moment, press **Collect now** in DueDesk, under Settings, Accounts. You change the days and the time there too. What you tick, change, note or delete always stays that way.
   >
   > To have it as an app: open DueDesk, then Settings, Install.

6. **A mailbox on a company's own server** (`via: "computer"`). Say this for each such address, and fill in the capitals:
   > One mailbox is left: ADDRESS. It is on your company's own mail server, which only your computer can reach. It takes three minutes, on the computer where you use the Claude app (https://claude.ai/download if you do not have it):
   >
   > 1. Open https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk-Mail.mcpb in your browser. It downloads one small file, DueDesk-Mail. Double-click that file. If Windows asks which app to use, choose **Claude**. Then press **Install**.
   > 2. Type ADDRESS and its **normal password**, the one you type when you open that mailbox, and press **Save**. The password stays on your computer. Leave the other boxes empty.
   > 3. Switch it on: on that same screen, the switch must say **Enabled**. It is off after the install.
   > 4. In DueDesk, open **Settings**, **Accounts**, press **How to connect** next to this mailbox, then **Open it in the Claude app**, and send the sentence that is there. Claude makes a scheduled task for that computer. Allow it when Claude asks. Do not make one yourself: one made by hand cannot be started from DueDesk.

   For a Yahoo, iCloud or Google address, line 2 is different: they first make an app password (see "Which password?" in `refresh-procedure.md`) and type that one.

   If the link gives them no file: it is also in the zip (https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk.zip). They right-click the zip, choose **Extract All**, and double-click **DueDesk Mail** in the folder that opens.

   If nothing opens when they double-click: in the Claude app, **Settings**, **Desktop app**, **Manage** next to Extensions, **Advanced settings**, **Install Extension…**, and pick the file. In an older Claude app it is **Settings**, **Extensions**.

   The rest happens in that chat ("Connect a mailbox on this computer" in `refresh-procedure.md`). It ends with the task's id in `config/app.work_trigger_id`. To check it from here later, read that task by its id: it must name their computer.

   **A second address with the same provider** (a school Google address beside a personal Gmail, say): check it with one small read from that address. If Claude's connection reaches only one, the other is read on the computer as above, with an app password for a Google address. See "Two addresses with one provider" in `refresh-procedure.md`.

## Update a DueDesk that exists

For "Update my DueDesk from this zip", "Update my DueDesk from https://github.com/tugumeandrew/duedesk" and the like, or when Part 1 finds one. Their data stays where it is. You replace the page and two documents.

**Which version is in this folder:** run `node duedesk-helper.js version`. With the link it is the newest one, whatever zip the project holds. If the project holds more than one DueDesk zip, use the one with the highest version. Compare it with `version` in their `config/procedure_duedesk`. Theirs is newer: stop and say so, never go back to an older one. Both are the same: leave out steps 3 and 4, do the others, and say at the end that they already had the newest version.

1. Read what the page declares and its live version. List `config` and note the versions of `app`, `procedure_duedesk` and `helper_duedesk`.
2. If `config/app.procedure` names something other than `config/procedure_duedesk`, this tracker follows a procedure of its own. Stop and ask before you change anything.
3. Publish `duedesk-page.html` as `index.html` to the same artifact, removing its other files if it had any. Keep the title and the sharing. Compare the declaration with step 5 of Part 1 and add only what is missing: since 3.3 the page also needs `update_trigger`, with which it sets the times, and since 3.8 Google Sheets and Google Drive, with which it keeps the Android app in step. They need not be connected for that: Claude asks the owner before the page uses them the first time, and only somebody who presses "Connect my phone" gets there. If `update_trigger` was missing, tell them that Claude may ask once more to approve "Claude Code Remote". Declare first, then publish.
4. Replace `config/procedure_duedesk` and `config/helper_duedesk` with the files in `database/` (whole documents, with their versions). In `config/app` change only `version` (never `sync`: it holds the connection to their phone), and write `link` (the page's address) if it is not there. Never touch `config/workspace`, `config/logo`, `config/categories`, `config/rules` or any task.
5. Check that `config/app.trigger_id` still names a scheduled task. If not, do step 3 of Part 2. If `work_trigger_id` is `by hand`, look for a task `DueDesk work mail` or `DueDesk work mail (linked)` in the scheduled tasks of the whole account (`list_triggers` with `all_in_account: true`: without it a project sees only its own) and write its id instead. If neither is there, it was made by hand and is saved only on their computer: Collect now cannot start it. Say: "Your work mail task was made by hand, so DueDesk cannot start it. In DueDesk, open Settings, Accounts, press Link it, and send the sentence there in the Claude app on your computer. Claude makes a task that DueDesk can start."
   **Leave the times as they are**, also when a task starts some minutes before `collect.at`. Before 3.9 that was the time when the tasks should be ready. Since 3.9 it is the minute at which Claude starts, and the page offers the owner one button that moves both tasks to it: Settings, Accounts, under "When Claude collects". Only that button, Save in that window, or their own words to you move a time.
   If `config/workspace` has no `collect`, their tasks still run at the times an earlier version chose. Say: "You can now choose the days and the time yourself: Settings, Accounts, When Claude collects, Change."
   If an account has `via: "computer"` and `work_trigger_id` is empty, do step 6 of Part 2.
6. Run `node duedesk-helper.js brief db --where cloud` on a fresh listing. If it prints their open tasks, all is well. Tell them the new version number and that nothing in their list changed.

## If something goes wrong

| What you see | What to do |
|---|---|
| Publishing or the database write is refused | Read the reason, try once more. If it is refused again, tell them what was refused in one sentence and stop. Do not build another page in its place |
| No Node in this session | **A new DueDesk:** send the files in `database/` one by one as `config/app`, `config/procedure_duedesk` and `config/helper_duedesk`. **An update:** send only `config/procedure_duedesk` and `config/helper_duedesk`, and in `config/app` change only `version`, as step 4 of the update says. Never write `database/app.json` over a `config/app` that exists: it is an empty start, and would take away their scheduled tasks, their times and the connection to their phone. For a collection, use the "If you cannot run scripts" part of the procedure |
| The page says "This view is not signed in to the tracker database" | They opened it signed out. Ask them to open the link while signed in to Claude |
| `mail_check` says the certificate is not in order, or no server was found | Pass on its `what_to_do`. The IT person of their company knows the answer |
| Their computer is off a lot, and they still want work mail each morning | If their workplace allows it, they can let that mailbox forward a copy to one that Claude connects to by itself (Gmail, Outlook). Then set that account to off, since its mail arrives in the other one |
| The page says "(Reason: …)" after Collect now or a new time | It names the real answer from Claude. `needs_reauth`, `server_not_connected`: Claude Code Remote must be connected at claude.ai/customize/connectors, then the page reloaded. `selection_required`: they have two connections with that name, and choose one when Claude asks. `approval_required`: they try again and approve it. `not_in_manifest`: they refused it or switched it off for this page, or the page does not declare the tool: compare with step 5 of Part 1. `blocked_by_policy`: the tool is switched off in their connector settings or by their organisation. `not_granted`: they opened the page signed out or in a view that has no connections. `server_unavailable`, `upstream_error`: it may have started all the same, so look at the page again after a few minutes. Any other words are Claude's own answer about the task: read the task by its id and put right what it says. If the words are about added text, and the tracker follows `config/procedure_duedesk`, its page is older than 3.4: update it |
| A mailbox on the computer says "Collect now cannot start it" or "not collected by itself yet" | No scheduled task that the page can reach is linked. Do step 6 of Part 2. Their old task made by hand can stay until the new one has run |
| The first collection has not started, and they come back here | The page gave them the reason: ask for it, and see the row above. Then do Part 2 here, which does not need the page |
| They ask which way suits them, or want to see the steps in pictures | Give them the guide: https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk-guide.pdf. Its page 3 puts every way side by side, with what each needs, can do and cannot do, and whether it was tried on a real device |
| They want it on their own device instead | Tell them: that copy cannot be filled by itself. It swaps files with Claude, as DueDesk shows in Settings, Accounts. The same guide shows how to install it: Windows page 10, Android page 11, other browsers page 13 |
| They ask for a colleague's DueDesk | Each person sets up their own, from the same link or zip, in their own Claude account. Never share one tracker, since it holds one person's mail |
