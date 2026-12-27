# Step 3. Let Claude refresh DueDesk for you

Do this after step 1, when your mail and calendar are connected to Claude.

## Connect your sources first

| Source | How Claude reaches it |
|---|---|
| Gmail and Google Calendar | Claude's own Gmail and Google Calendar connectors (Settings > Connectors) |
| Outlook, Microsoft 365 | Claude's Microsoft 365 connector |
| Any other mailbox (IMAP) | A local mail tool on your computer. The computer must be on when the task runs |
| Slack | Claude's Slack connector |

In each connector's settings, switch off the tools that send, forward, delete or label. DueDesk only needs reading and drafting. This makes "never send" a lock, not just a promise.

## Create the scheduled task

In Claude, create a scheduled task (weekdays, a few minutes before you start work) with this prompt. Replace the three parts in CAPITALS.

```
Refresh my DueDesk tracker.

Tracker: PASTE THE LINK TO YOUR CAIRN ARTIFACT
Procedure: follow "DueDesk refresh procedure (version 3.0, generic)" exactly. PASTE THE PROCEDURE TEXT BELOW THIS PROMPT, OR SAY WHERE IT IS SAVED.
Time zone: YOUR TIME ZONE, for example Europe/London

Read the tracker database first, then my mail, calendar and other sources named in config/app.
Open and read every real attachment, and record the tasks, dates and people in it.
Mail is read and draft only: never send, forward, move, delete or label anything.
Write the results into the tracker database, then tell me in five lines or fewer what needs me today.
```

## Tell DueDesk about the task (optional)

To make the Refresh button on the page start this task, ask Claude:

```
Add the scheduled task's id to my DueDesk tracker as config/app.trigger_id, and add the
"Claude Code Remote" connector with the fire_trigger tool to the page's capabilities.
```

## A first run by hand

Before you rely on the schedule, ask Claude in a normal chat: "Run my DueDesk refresh now and show me what you wrote." Check the Mail and Tasks screens, correct anything with the "Tell Claude" button, and only then switch the schedule on.
