# User test kit

A moderated usability test of the student side of EduLaunch: can students do the main tasks without help, and how usable do they find it? The participant materials are in Bahasa Melayu; this guide is for the team running the test.

| File | For | What it is |
|---|---|---|
| [borang-persetujuan.md](borang-persetujuan.md) | Participant (and guardian if under 18) | Information sheet and consent form |
| [kad-persona.md](kad-persona.md) | Participant | The fictional student whose results they use |
| [skrip-fasilitator.md](skrip-fasilitator.md) | Facilitator | What to say, the eight tasks, what counts as success |
| [soal-selidik-sus.md](soal-selidik-sus.md) | Participant | System Usability Scale, 10 items, in Bahasa Melayu |
| [keputusan-template.csv](keputusan-template.csv) | Note-taker | One row per participant: task outcomes, times, SUS answers |

## Who and how many

- **Participants:** 5 to 8 students who are, or recently were, at the stage EduLaunch serves (Form 5, just after SPM, or in pre-university). Five sessions usually show most of the serious problems; eight give a steadier SUS average.
- **Not:** team members, or anyone who has used EduLaunch before.
- **Under 18:** a parent or guardian signs the consent form too. Check your university's research ethics rules with your supervisor before recruiting; some require approval for any study with people, especially minors.

## Setting up

1. Run EduLaunch with the published catalogue (`pnpm dev`, plus `pnpm ai:start` for task 7). Use a phone-sized window for half the sessions if you can; most students will use a phone.
2. Do not create accounts in advance: task 1 is signing up. Use a fresh test email per participant, one the team controls (for example `ujian+p01@…`), so no participant gives their own email.
3. Print the persona card and the SUS form, or have them on a second screen.
4. Two people: a facilitator, who reads the script and does not help, and a note-taker, who fills in the sheet. Screen and audio recording only with consent.

A session takes about 35 to 45 minutes: 5 minutes introduction, 25 minutes of tasks, 5 minutes SUS, 5 minutes questions.

## Recording outcomes

For each task the note-taker records:

| Field | Values |
|---|---|
| `Tn_status` | `berjaya` (done without help), `bantuan` (done after one hint), `gagal` (not done, gave up, or over the time limit) |
| `Tn_masa_s` | Seconds from the end of reading the task to the participant saying they are done |
| `Tn_nota` | What went wrong or surprised them, in a few words |

The facilitator gives **at most one hint** per task, and only after 60 seconds stuck. A task with a hint counts as `bantuan`, not success.

The SUS answers (1 to 5) go into `SUS1` to `SUS10`, straight from the participant's form.

## Scoring

```bash
node tools/scripts/user-test-score.mjs docs/user-test/keputusan.csv
```

Copy the template to `keputusan.csv` first, and do not commit it if it holds anything that could identify a participant.

The script prints:
- **for each task:** success rate (without help), success with help, and median time;
- **for each participant:** their SUS score;
- **overall:** the mean SUS with its standard deviation.

**SUS score.** For odd items, subtract 1 from the answer. For even items, subtract the answer from 5. Add the ten results and multiply by 2.5, giving 0 to 100. A score of about 68 is the commonly quoted average across studies; above 80 is good. The Bahasa Melayu wording is our own translation, not a validated version, so say so when reporting.

## Reporting

Put the results in section 5 of [../evaluation.md](../evaluation.md):
- the number of participants and devices;
- each task's success rate and median time;
- the mean SUS (with its standard deviation);
- the three to five most serious problems, each with how many participants hit it, and what will be changed.

Quote participants' words, never their names.
