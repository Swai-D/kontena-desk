---
title: System Status
summary: A checklist that tells the owner whether the system is safe and ready for real work. Owners only.
keywords: system status, go live, ready, security, https, backup, owner password, sample data, gps, health, checklist, warning
order: 6
access: /settings/system
---
**System Status** (Settings) answers "Is the system ready for real work?" **Who can open it:** Owner only. Managers and everyone else get "You don't have access".

## The summary
At the top, a box says how many things need attention, for example "2 things need attention", or "Everything checked looks good." It also shows the version that is running.

## What is checked
- **Security:** production mode, a secure **HTTPS** connection, whether the **OWNER_PASSWORD** variable was deleted after the first sign-in, whether there is more than one owner, whether **sample** customers are still in the system, and the screen lock time.
- **People:** how many active logins and signed-in sessions there are, and logins that were never used.
- **Data:** that the database answers, how many database updates were applied, and a reminder about **backups**. The app cannot see Railway's backups, so this is always a note: turn them on and test a restore.
- **Connected services:** whether **GPS tracking** is connected and how many trucks are reporting, and whether the **AI Advisor** has a model and key and passed its last connection test.

Each line shows **OK**, **Needs attention** or **Note**. Secret values are never shown.

## What to do about a warning
Each line says what to change. Most fixes are in Railway Variables (for example deleting `OWNER_PASSWORD`) or in [Users and roles](help:account-and-settings/users-and-roles). Reload the page after fixing to see it turn to OK.

## Related
- [AI Assistant settings](help:account-and-settings/ai-settings)
- [Live tracking](help:jobs/live-tracking)
- [Activity Log](help:account-and-settings/activity-log)
