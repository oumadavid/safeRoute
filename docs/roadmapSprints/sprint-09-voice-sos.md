# Sprint 9 — Voice SOS in the app

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** The SOS screen can attach a short audio clip. The field `EmergencyIncident.audioRecording` already exists and is never written.

## Build

- Record in the browser, upload with the same care as incident images, store the URL on the SOS.
- Include the link in the contact email. SMS stays short and keeps the location link.
- This sprint is the in-app version. Chat voice notes are [Sprint 6](sprint-06-incident-intake.md). They should share one storage approach if Sprint 6 has already landed.

## Done when

An SOS can carry an audio clip that a contact can open from the email, and the same URL is stored on `EmergencyIncident.audioRecording`.

## Depends on

None of the WhatsApp sprints. Schedule it when the team wants it. It is listed after the channel because the channel is the product priority.

Clearer after [Sprint 4 — Contact replies](sprint-04-contact-replies.md) if the reply flow should mention the clip, and after [Sprint 6](sprint-06-incident-intake.md) if both should share storage.

## Related

- [Roadmap](../roadmap.md)
