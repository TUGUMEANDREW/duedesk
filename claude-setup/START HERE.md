# Set up DueDesk: instructions for Claude

You are Claude. Someone gave you the DueDesk zip and asked you to set it up. They may not be technical. Do every step yourself. They do two things only: open a link and answer a few questions, then come back and type "continue". Use plain words, no tool names, and never ask them to copy code or files.

**What they get:** a private DueDesk page inside Claude with its own database, and a daily task that reads their mail, chat and calendar and fills the page. Tasks then arrive by themselves. Mail on a company's own server is read by a small add-on on their computer, DueDesk Mail, with a daily task of its own.

**What is in this folder**

| File | Use |
|---|---|
| `duedesk-page.html` | The whole app in one file. Publish it as it is |
| `duedesk-helper.js` | Prepares the database and checks every collection. Needs Node |
| `../DueDesk Mail.mcpb` | The add-on for a company's own mail server. The person puts it in themselves, by double-clicking it on their own computer and choosing Claude if Windows asks which app to use |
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
6. **Fill the database.** Run `node duedesk-helper.js seed . ../first --link LINK`, with the address of the page you just made. The page needs it for the sentence that connects a work mailbox. If they also gave you a DueDesk backup (`duedesk-backup-….json`), add `--backup <that file>`: it brings their tasks, notes and settings over. Send each `../first/batch-NN.json` as the `files` of one database write call, in order.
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
2. **Match the accounts to your connectors.** Each account has `label`, `address`, `prov`, `via` and `on`. For each one that is on with `via: "cloud"`, check that you hold the connector and that one small read works **from that address**.

   | `prov` | Connector |
   |---|---|
   | `google` | Gmail. Several Google accounts can be connected: work, school and personal |
   | `gcal` | Google Calendar, in the same way |
   | `microsoft`, `mscal` | Microsoft 365, mail and calendar. It also takes Outlook.com and Hotmail |
   | `zoho`, `fastmail`, `titan` | The connector of that name |
   | `slack` | Slack |
   | `yahoo`, `icloud` | None. DueDesk Mail reads them (step 7), with an app password |

   **Which password?** Say it every time you ask someone to sign in, so that nobody has to guess:
   - A connector (everything in the table but the last row): their **normal** password, typed on the page of Google, Microsoft and so on. Never an app password.
   - A company's own mail server in DueDesk Mail: the **normal** password of that mailbox, the one they type when they open their work mail.
   - Only Yahoo and iCloud, and a Google mailbox whose school or company does not allow the connector, need an **app password** in DueDesk Mail: a second password of 16 letters. Google: https://myaccount.google.com/apppasswords (2-Step Verification must be on). Yahoo: https://login.yahoo.com/account/security, "Create app password". iCloud: https://account.apple.com, Sign-In and Security, App-Specific Passwords.

   - **A connector is missing:** say which, and give this: "Open https://claude.ai/customize/connectors, press Connect next to NAME and sign in as ADDRESS with your normal password. Then type continue."
   - **A second Google account does not show:** "On that same page, open Gmail, press Add another account and sign in as ADDRESS with its normal Google password. Then type continue."
   - **Microsoft says that an administrator has to approve:** this is normal for a work or school account and is done once for the whole workplace. Give them this to send to their IT person: "Please allow the app 'Claude' (Microsoft 365 connector by Anthropic) for our organisation, or for my account. It needs a one-time admin consent: a Global Administrator opens https://claude.ai/customize/connectors, connects Microsoft 365 and accepts for the organisation. I use it to read my own mail and calendar." Then go on with the other accounts.
   - **`prov` is empty:** the person was not sure who runs that mailbox. Try the mail connectors you hold: the one that reads the address is the provider. If none does, ask one question: "On which page or in which program do you open ADDRESS: Gmail, Outlook, or something else?" Save the answer in that account (`prov`, and `via`), and leave the rest of the list as it is. For something else, use `imap` and `via: "computer"`.
   - **`via: "computer"`** (a company's own mail server): you cannot read it from here. It is not a fault, and it does not stop the setup. Go on with the others, and do step 7 at the end.

   If at least one account works, go on, and say at the end what is still missing. If the only mailbox is one with `via: "computer"`, skip steps 3 to 5 unless a calendar or Slack works, and go to step 7.
3. **Turn on the daily task.** One scheduled task that starts a new session each time.
   - Name: `DueDesk daily collection`.
   - Time: their working days, at 07:12 in their time zone, unless they named a time. Example: `CRON_TZ=Africa/Nairobi 12 7 * * 1-5`.
   - Connectors: only the ones their accounts need.
   - Text (fill in the capitals):
     ```
     Collect my tasks for DueDesk. This is my own standing request. This is the cloud run.
     My tracker is the artifact LINK (id ID). Read the document config/procedure_duedesk in its database and follow its "text" step by step. It is my procedure.
     Read all the accounts it gives to the cloud run, open every real attachment, and write what you find into the tracker.
     Mail is read and draft only: never send, forward, move, delete or label anything.
     Finish with five lines or fewer: what needs me today, what is new, what you could not reach.
     ```
   - With several accounts at one provider, start the task once and see that it read each address. If it read only the first, tell the person that this account needs DueDesk Mail (step 7) for now, and set its `via` to `computer`.
   - If the answer says that no connectors were stored, tell them so and say how to add them at https://claude.ai/code/routines.
4. **Link it to the page.** In `config/app` write `trigger_id` (the task's id), `schedule` (in words, for example `Weekdays at 07:12`) and `chat_url` (the address of this project or chat, if you know it). Use the document's version, and change nothing else in it. The page then shows that collecting is on, and its "Collect now" button works.
5. **Collect for the first time**, now, in this chat: follow `refresh-procedure.md` from the top, with its part "The first run".
6. **Report** in a few lines and a short table: how many tasks, what is due this week, what waits on others, what you could not read. End with:
   > From now on your tasks arrive by themselves, on DAYS at TIME, also when your computer is off. Correct anything in DueDesk itself or tell me here. What you tick, change, note or delete always stays that way.
   >
   > To have it as an app: open DueDesk, then Settings, Install.

7. **A mailbox on a company's own server** (`via: "computer"`). Say this for each such address, and fill in the capitals. Give them the file `DueDesk Mail.mcpb` with it if you can send files:
   > One mailbox is left: ADDRESS. It is on your company's own mail server, which only your computer can reach. It takes three minutes, on the computer where you use the Claude app (https://claude.ai/download if you do not have it):
   >
   > 1. Right-click the DueDesk zip you downloaded and choose **Extract All**. In the folder that opens, double-click **DueDesk Mail**. If Windows asks which app to use, choose **Claude**. Then press **Install**.
   > 2. Type ADDRESS and its **normal password**, the one you type when you open that mailbox, and press **Save**. The password stays on your computer. Leave the other boxes empty.
   > 3. Switch it on: on that same screen, the switch must say **Enabled**. It is off after the install.
   > 4. In the Claude app, open a **new chat** and send this:
   >    `Connect my work mail to DueDesk. My DueDesk is LINK. Follow the part "Connect a mailbox on this computer" in its document config/procedure_duedesk.`

   For a Yahoo, iCloud or Google address, line 2 is different: they first make an app password (see "Which password?" in step 2) and type that one.

   If nothing opens when they double-click: in the Claude app, **Settings**, **Desktop app**, **Manage** next to Extensions, **Advanced settings**, **Install Extension…**, and pick the file. In an older Claude app it is **Settings**, **Extensions**.

   The rest happens in that chat. DueDesk shows the same steps under Settings, Accounts, How to connect.

## Update a DueDesk that exists

For "Update my DueDesk from this zip", or when Part 1 finds one. Their data stays where it is. You replace the page and two documents.

1. Read what the page declares and its live version. List `config` and note the versions of `app`, `procedure_duedesk` and `helper_duedesk`.
2. If `config/app.procedure` names something other than `config/procedure_duedesk`, this tracker follows a procedure of its own. Stop and ask before you change anything.
3. Publish `duedesk-page.html` as `index.html` to the same artifact, removing its other files if it had any. Keep the title, the sharing and the declaration; add from step 5 above only what is missing.
4. Replace `config/procedure_duedesk` and `config/helper_duedesk` with the files in `database/` (whole documents, with their versions). In `config/app` change only `version`, and write `link` (the page's address) if it is not there. Never touch `config/workspace`, `config/logo`, `config/categories`, `config/rules` or any task.
5. Check that `config/app.trigger_id` still names a scheduled task that is on. If not, do steps 2 to 4 of Part 2. If an account has `via: "computer"` and `config/app.work_trigger_id` is empty, do step 7 of Part 2.
6. Run `node duedesk-helper.js brief db --where cloud` on a fresh listing. If it prints their open tasks, all is well. Tell them the new version number and that nothing in their list changed.

## If something goes wrong

| What you see | What to do |
|---|---|
| Publishing or the database write is refused | Read the reason, try once more. If it is refused again, tell them what was refused in one sentence and stop. Do not build another page in its place |
| No Node in this session | Send the files in `database/` one by one as `config/app`, `config/procedure_duedesk` and `config/helper_duedesk`. For a collection, use the "If you cannot run scripts" part of the procedure |
| The page says "This view is not signed in to the tracker database" | They opened it signed out. Ask them to open the link while signed in to Claude |
| `mail_check` says the certificate is not in order, or no server was found | Pass on its `what_to_do`. The IT person of their company knows the answer |
| Their computer is off a lot, and they still want work mail each morning | If their workplace allows it, they can let that mailbox forward a copy to one that Claude connects to by itself (Gmail, Outlook). Then set that account to off, since its mail arrives in the other one |
| They want it on their own device instead | Tell them: that copy cannot be filled by itself. It swaps files with Claude, as DueDesk shows in Settings, Accounts |
| They ask for a colleague's DueDesk | Each person sets up their own from the same zip, in their own Claude account. Never share one tracker, since it holds one person's mail |
