# Sprint 6 — Incident intake from chat

**Status.** Not started. This work is not in the repository.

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
