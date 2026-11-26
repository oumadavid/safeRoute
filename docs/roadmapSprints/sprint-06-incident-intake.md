# Sprint 6 — Incident intake from chat

**Status.** In progress. The code is in the repository and covered by `npm test`: `REPORT` from a linked, opted-in student; location from a pin, live share or app ping; photos and voice notes checked by content and stored in GridFS; transcription behind `TRANSCRIPTION_PROVIDER`; `CANCEL REPORT` with a tombstone; nearby alerts after the cancel window; audio retention; and the admin review with Verify, with placeholder wording. The sprint is finished when the "Done when" section has been seen on the deployed sandbox and Vanessa's wording and Ken's screens replace the placeholders. Demo steps: [Incident report demo](../development.md#incident-report-demo-on-the-sandbox-sprint-6). How it works: [Incident reports from WhatsApp](../alerts-and-realtime.md#incident-reports-from-whatsapp).

**How the build differs from the list below**, and why:

- **Photos are not attached "the same way as multipart uploads".** App uploads go to local disk (lost on a Render redeploy), are typed only by extension, and are public by filename. Chat media is typed by its bytes, stored in MongoDB GridFS with per-file and total caps, and served with access rules: photos to admins only until the report is verified, voice notes to admins only.
- **The type is a known first word, else `other`**, instead of always `other`; the full text stays the description.
- **A report without a fresh location is kept** (`locationSource: none`): visible to admins, off the map and out of route scores, and it never alerts anyone. `location` is now optional for WhatsApp reports only.
- **Transcription provider: OpenAI speech-to-text**, behind `TRANSCRIPTION_PROVIDER` (default `none`). Transcripts are labelled machine-generated and unverified; Swahili and Sheng quality is untested. Students get a one-time notice with their first voice note, the opt-in terms mention it, and the audio is deleted after `AUDIO_RETENTION_DAYS` (default 30) while the transcript stays.
- **Nearby alerts wait for the 5-minute cancel window**, and only reports with a location alert.
- **Cancel deletes the content and keeps a tombstone** (WhatsApp identity, times) for abuse tracking.
- **Admins can now verify**, and a reporter can no longer verify their own report. Neither worked before.
- **`SOS` is a WhatsApp command**, because every confirmation says "For an emergency, send SOS or call 999."
- **The map does not draw incident photos** for any report yet; the API returns them for verified reports.

**Length.** About two weeks.

**Goal.** A report can start in WhatsApp when opening the form is unrealistic, and an admin still reviews it in the existing dashboard.

## Build

- Text command that creates an `Incident` with type `other` until the model is extended, plus the user's last known location when it is fresh.
- Inbound photos attached the same way as multipart uploads, with the same type and size limits.
- Voice notes stored and transcribed. The transcript is the description. The audio URL is kept for an admin to listen to. Transcription provider is chosen in this sprint. The transcript is not treated as verified.
- The report enters the admin queue as unverified, which already lowers its weight in the route score.
- The student gets a confirmation with a way to cancel within a few minutes.

## Done when

A text report and a photo report appear on the admin incident list and on the map. A voice note appears with a transcript and the original audio. A failed transcription still saves the audio and a clear "transcript unavailable" description.

## Depends on

- [Sprint 2 — Identity and opt-in](sprint-02-identity-and-opt-in.md)

It does not need the welfare check.

## Unlocks

- [Sprint 7 — Escorts](sprint-07-escorts.md)
- [Sprint 9 — Voice SOS in the app](sprint-09-voice-sos.md) should share this sprint's storage approach when both exist

## Related

- [Roadmap](../roadmap.md)
