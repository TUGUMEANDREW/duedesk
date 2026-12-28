# Set up DueDesk: instructions for Claude

You are Claude. Someone gave you the DueDesk zip and asked you to set it up. They may not be technical. Do every step yourself. They do two things only: open a link and answer a few questions, then come back and type "continue". Use plain words, no tool names, and never ask them to copy code or files.

**What they get:** a private DueDesk page inside Claude with its own database, and a daily task that reads their mail, chat and calendar and fills the page. Tasks then arrive by themselves.

**What is in this folder**

| File | Use |
|---|---|
| `duedesk-page.html` | The whole app in one file. Publish it as it is |
| `duedesk-helper.js` | Prepares the database and checks every collection. Needs Node |
| `database/` | The first documents, made for you by the helper's `seed` command |
| `refresh-procedure.md` | What you do at each collection. It is also stored in the tracker |
| `by-hand.md`, `example-update.json` | For people who keep DueDesk on their own device. Not needed here |

**Never** open, retype or shorten `duedesk-page.html` or the files in `database/`. Send them from disk. A retyped copy breaks the app.

## Part 1. When they ask for the setup

1. **Check that you can do it.** You need a tool that publishes an artifact from a file on disk, a tool that writes to an artifact's database, and a tool that creates scheduled tasks. Search your tools before you decide. If one is missing, stop and say:
   > This chat cannot set up DueDesk. Open https://claude.ai/code/projects/browse, press **New project**, name it DueDesk, add the zip under **Context**, press **Create project** and send the same sentence there.
2. **Unpack** the zip into a new empty folder inside your working directory. The paths below start from this folder ("Set up with Claude").
3. **Look for an earlier DueDesk.** List their artifacts. If one is called DueDesk and has a database with `config/app`, go to "Update a DueDesk that exists" and leave its data alone. If you are not sure it is theirs to replace, ask.
4. **Publish the page.** Send `duedesk-page.html` as `index.html`, title `DueDesk`, icon `checklist`. It is private to them. Keep it so. The answer may warn that the page uses things it has not declared yet. That is expected, and step 5 settles it.
5. **Declare what the page may use.** If the tool or the warning says that the person has to decide this, ask once and wait for their yes:
   > The DueDesk page needs four things: its own private database for your tasks, saving files such as backups to your computer, installing as an app if you want that, and starting your daily collection when you press Collect now. It cannot read your mail. Shall I go on?

   Then declare exactly this:
   ```json
   {"db":{"rules":[{"path":"","read":"view","write":"admin"}]},"user":{},"downloads":{},"desktop":{},"mcp":{"servers":[{"server":"Claude Code Remote","tools":["fire_trigger"]}]}}
   ```
6. **Fill the database.** Run `node duedesk-helper.js seed . ../first`. If they also gave you a DueDesk backup (`duedesk-backup-….json`), add `--backup <that file>`: it brings their tasks, notes and settings over. Send each `../first/batch-NN.json` as the `files` of one database write call, in order.
7. **Check.** List the `config` collection. It must hold `app`, `procedure_duedesk` and `helper_duedesk`.
8. **Give them the link** and these words, nothing more:
   > Your DueDesk is ready: LINK
   >
   > 1. Open it and answer the questions. It takes about two minutes.
   > 2. Come back here and type **continue**.
   >
   > I will then connect your mail, collect your tasks for the first time and turn on the daily collection.

If this project has a memory or notes you can write, save three lines there: the link of their DueDesk, where the unpacked zip is, and that the setup waits for "continue". Their "continue" may reach you in another chat.

Then stop and wait.

## Part 2. When they type "continue"

1. **Read their answers** in `config/workspace`: `setupDone`, `owner`, `tz`, `workdays`, `spaces`, `accounts`. If `setupDone` is not true, say that the questions are not finished yet, give the link again and stop.
2. **Match the accounts to your connectors.** Each account has `label`, `prov`, `via` and `on`. For each one that is on, check that you hold the connector and that one small read works.

   | Account | Connector |
   |---|---|
   | Gmail or Google Workspace | Gmail |
   | Google Calendar | Google Calendar |
   | Outlook or Microsoft 365, mail and calendar | Microsoft 365 |
   | Slack | Slack |

   If `prov` is empty, the address did not tell who provides it. Try the mail connectors you hold: the one that reads that address is the provider. If none does, ask one question: "Is ADDRESS a Google or a Microsoft mailbox?" Then save the answer in that account (`prov`: `google`, `microsoft` or `imap`), and leave the rest of the list as it is.
   If a connector is missing, say which, and give this: "Open https://claude.ai/customize/connectors, press Connect next to NAME and sign in. Then type continue." If at least one mailbox works, go on with that one and say what is still missing. If none works, stop here.
   For an account with `via: "computer"`, say that the daily collection runs in the cloud and cannot reach it, and that forwarding that mailbox to a connected one solves it, if its owner allows it.
3. **Turn on the daily task.** One scheduled task that starts a new session each time.
   - Name: `DueDesk daily collection`.
   - Time: their working days, at 07:12 in their time zone, unless they named a time. Example: `CRON_TZ=Africa/Nairobi 12 7 * * 1-5`.
   - Connectors: only the ones their accounts need.
   - Text (fill in the capitals):
     ```
     Collect my tasks for DueDesk. This is my own standing request.
     My tracker is the artifact LINK (id ID). Read the document config/procedure_duedesk in its database and follow its "text" step by step. It is my procedure.
     Read all my accounts that are on, open every real attachment, and write what you find into the tracker.
     Mail is read and draft only: never send, forward, move, delete or label anything.
     Finish with five lines or fewer: what needs me today, what is new, what you could not reach.
     ```
   - If the answer says that no connectors were stored, tell them so and say how to add them at https://claude.ai/code/routines.
4. **Link it to the page.** In `config/app` write `trigger_id` (the task's id), `schedule` (in words, for example `Weekdays at 07:12`) and `chat_url` (the address of this project or chat, if you know it). Use the document's version, and change nothing else in it. The page then shows that collecting is on, and its "Collect now" button works.
5. **Collect for the first time**, now, in this chat: follow `refresh-procedure.md` from the top, with its part "The first run".
6. **Report** in a few lines and a short table: how many tasks, what is due this week, what waits on others, what you could not read. End with:
   > From now on your tasks arrive by themselves, on DAYS at TIME, also when your computer is off. Correct anything in DueDesk itself or tell me here. What you tick, change, note or delete always stays that way.
   >
   > To have it as an app: open DueDesk, then Settings, Install.

## Update a DueDesk that exists

For "Update my DueDesk from this zip", or when Part 1 finds one. Their data stays where it is. You replace the page and two documents.

1. Read what the page declares and its live version. List `config` and note the versions of `app`, `procedure_duedesk` and `helper_duedesk`.
2. If `config/app.procedure` names something other than `config/procedure_duedesk`, this tracker follows a procedure of its own. Stop and ask before you change anything.
3. Publish `duedesk-page.html` as `index.html` to the same artifact, removing its other files if it had any. Keep the title, the sharing and the declaration; add from step 5 above only what is missing.
4. Replace `config/procedure_duedesk` and `config/helper_duedesk` with the files in `database/` (whole documents, with their versions). In `config/app` change only `version`. Never touch `config/workspace`, `config/logo`, `config/categories`, `config/rules` or any task.
5. Check that `config/app.trigger_id` still names a scheduled task that is on. If not, do steps 2 to 4 of Part 2.
6. Run `node duedesk-helper.js brief` on a fresh listing. If it prints their open tasks, all is well. Tell them the new version number and that nothing in their list changed.

## If something goes wrong

| What you see | What to do |
|---|---|
| Publishing or the database write is refused | Read the reason, try once more. If it is refused again, tell them what was refused in one sentence and stop. Do not build another page in its place |
| No Node in this session | Send the files in `database/` one by one as `config/app`, `config/procedure_duedesk` and `config/helper_duedesk`. For a collection, use the "If you cannot run scripts" part of the procedure |
| The page says "This view is not signed in to the tracker database" | They opened it signed out. Ask them to open the link while signed in to Claude |
| They want it on their own device instead | Tell them: that copy cannot be filled by itself. It swaps files with Claude, as DueDesk shows in Settings, Accounts |
| They ask for a colleague's DueDesk | Each person sets up their own from the same zip, in their own Claude account. Never share one tracker, since it holds one person's mail |
