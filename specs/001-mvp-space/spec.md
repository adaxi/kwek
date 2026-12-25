# 001: MVP space

- **Status:** Approved on 2026-12-24. Mobile support and low resource use were added the same day. No decisions are open; the limits in NFR-9 are set after T-03 and T-04 have measured real use
- **Date:** 2026-12-24

## Goal

Team members open a link, appear as an avatar in a shared office, and talk by walking up to each other.

**Success:** the team holds a normal working day in it, with up to 30 people online, without falling back to another call tool.

## User stories

- **US-1** As a team member, I sign in from my browser with my own account and join, without installing anything.
- **US-2** I see where my colleagues are and walk to them.
- **US-3** When I am near someone we can see and hear each other. When I walk away, it stops.
- **US-4** I enter a meeting room and talk with everyone inside, while nobody outside can listen.
- **US-5** I share my screen with the people I am talking to.
- **US-6** As an administrator, I invite colleagues and remove access when someone leaves.
- **US-7** I claim a desk as my own private area and decide who stays in it.
- **US-8** I join from my phone's browser and can do the same things as on a computer, as far as the phone allows.

## Requirements

### Accounts

- **FR-1** Joining requires signing in to a personal account with a username and password. There is no public sign-up.
- **FR-22** An administrator creates an invitation link and passes it on themselves. It works once and expires after 7 days. The invited person chooses their username and a password of at least 12 characters.
- **FR-23** A person can change their own password and sign out. Otherwise a browser stays signed in for 30 days.
- **FR-24** An administrator can create a password reset link for someone. It works once and expires after 24 hours. Changing or resetting a password signs that person out of all other browsers.
- **FR-25** An administrator can list accounts, disable or re-enable them, delete them, and grant or remove administrator rights. Disabling or deleting an account removes that person from the space within 5 seconds. Whoever is disabled, deleted or no longer an administrator loses every unused link they made.
- **FR-26** There is always at least one active administrator. The first is created with a command on the server.

### Joining

- **FR-2** A person chooses a display name (1 to 24 characters) and an avatar (more in [003](../003-avatars/spec.md)). Both are saved with their account and can be changed later.
- **FR-3** Before entering, a person can preview their camera, choose devices, and choose to enter with camera and microphone on or off. Both start off.
- **FR-4** A person who denies device access, or has no devices, can still enter, move, see and hear.
- **FR-5** An account is in the space only once. When Kwek is already open in another tab, browser or device, the new one does not enter. It shows a screen saying that Kwek is already open, and whether that is in this browser or somewhere else. The first one carries on undisturbed.
- **FR-43** That screen has a *Use Kwek here* button. It moves the person here, at the same place on the map, with microphone and camera off. The other one leaves the space, turns off its devices and shows the same screen, so the two never compete. When the other one closes, the screen says so and offers to enter.
- **FR-44** Reloading the page, or reconnecting after a network loss, does not count as a second instance. After a browser crash, the screen can appear for at most 10 seconds and then lets the person enter.

### Moving

- **FR-6** People move with the arrow keys or WASD or, on a touch screen, by tapping a place (FR-45). Walls and furniture block them; other people do not, except on a seat ([002](../002-office-life/spec.md), FR-55).
- **FR-45** After a tap, the avatar walks to that place by itself, around walls and furniture. A marker shows the destination. Another tap changes it, and tapping the avatar stops it. If the place cannot be reached, the avatar goes to the nearest place that can. The route avoids private zones unless the destination is inside one, so nobody walks through someone's conversation or loses their microphone on the way (FR-34).
- **FR-7** Everyone sees everyone else's position, facing direction and display name.
- **FR-8** People appear at a spawn point when they join and disappear within 10 seconds of losing connection.
- **FR-9** After a short network loss the client reconnects by itself. Within 30 seconds, the person returns to their previous position.

### Phones and tablets

- **FR-35** Every feature works on a phone or tablet, in portrait and landscape, from 360 px wide. The microphone and camera controls stay visible. The only exceptions are those in FR-36 and FR-37.
- **FR-36** Screen sharing is offered only where the browser supports it. Everyone can watch a share, on any device.
- **FR-37** If the phone stops the microphone, the camera or the connection, for example during a phone call or when the browser is in the background, others see that it is off. The microphone and camera then stay off until the person turns them on again (FR-33).

### Proximity conversations

- **FR-10** Outside private zones, two people are connected when they come within **3 tiles** and disconnected when they are more than **4 tiles** apart. The gap prevents flicker at the edge.
- **FR-11** Connections are pairwise. If A is near B and B is near C, A and C are connected only if they are near each other.
- **FR-12** Connected people receive each other's active microphone, camera and screen share. Nobody else can receive them, even with a modified client.
- **FR-13** Two always-visible controls, one for the microphone and one for the camera, show whether each is on and turn it on or off at any time. Avatars show who is muted and who is speaking.
- **FR-33** Only the person's own action turns on their microphone, camera or screen share. Coming near someone, or entering or leaving an area, never does.

### Choosing devices

- **FR-38** A device selector lists the available microphones, speakers or headsets, and cameras by name, and shows which ones are in use. It opens before entering (FR-3) and at any time from an arrow beside the microphone and camera controls. A change takes effect at once, also during a conversation, and never turns a device on.
- **FR-39** The selector lets a person test each choice: a level meter for the microphone, a test sound for the speaker and a preview for the camera. A test starts only when the person asks for it, is never sent to anyone, and ends when the selector closes.
- **FR-40** The list updates when a device is plugged in or removed. A newly connected device is offered, not selected automatically. If the microphone or camera in use disappears, it turns off. If the speaker in use disappears, sound moves to the system's default. The person is told in each case.
- **FR-42** The person's microphone, speaker and camera choices are remembered in that browser and used on the next visit. If a remembered device is not there, the system's default is used instead and the selector names the missing device. This never blocks entering, shows no error, and turns nothing on. The original choice is kept, so the device is used again on the next visit when it is back. If no device of that kind exists, FR-4 applies.
- **FR-41** Where the browser does not let a page choose the speaker, the selector says that sound follows the device's own setting. When access is blocked, or another program is using a device, it explains what is wrong and how to fix it.

### Private meeting zones

- **FR-14** The map contains marked private zones. Everyone in the same zone is connected, whatever their distance.
- **FR-15** Someone in a zone is never connected to someone outside it, even when they stand next to each other.
- **FR-16** Entering or leaving a zone is clearly visible, including the zone's name and who is inside.
- **FR-34** Leaving a private zone, meeting room or desk, turns off the person's microphone and camera and ends their screen share before anyone outside can receive them. This applies however they leave: walking out, being removed (FR-30), or returning somewhere else after a lost connection. The interface tells them. Walking away from someone in the open space turns nothing off.
- **FR-17** Zones are open to all team members, apart from people removed from a claimed area (FR-30). Locking is out of scope.

### Claimable areas

- **FR-27** The map marks which private zones can be claimed, typically desks. Meeting rooms cannot be claimed. There are 30 claimable desks, one for each person at full capacity ([002](../002-office-life/spec.md) FR-66 makes it 32). A claimable area is a private zone whether or not it is claimed, so FR-14 to FR-16 apply.
- **FR-28** A person standing in an unclaimed claimable area can claim it and becomes its owner. A person owns at most one area, and an area has at most one owner.
- **FR-29** A claimed area shows its owner's display name to everyone, also when the owner is offline. Others can still enter it.
- **FR-30** The owner can remove anyone from their area while the owner is in the space. The removed person is placed just outside, is told why, and cannot enter again for 10 minutes or until the owner lets them back in.
- **FR-31** The owner can give up their area at any time. An administrator can release any claim. Disabling or deleting an account releases its area.
- **FR-32** Claims last across sign-outs, restarts and updates. If a new map no longer contains an area, its claim ends.

### Video and screen sharing

- **FR-18** Video tiles of connected people appear beside the map. At most **9** remote cameras show at once, on computers and phones, with recent speakers first. Audio is never limited this way.
- **FR-19** A person can share a screen, window or tab. Connected people see it and can enlarge it to fill the page.
- **FR-20** Someone who becomes connected while a share is running sees it without the sharer doing anything.
- **FR-21** A share continues while the sharer moves within a private zone or around the open space, and always follows the current connections. It ends when they leave a private zone (FR-34). The sharer sees who can view it.

## Quality targets

- **NFR-1** 30 people online, including all 30 in one zone.
- **NFR-2** Another person's movement appears within 200 ms at the 95th percentile, for clients with up to 50 ms round-trip time.
- **NFR-3** Audio starts within 1 second of becoming connected and stops within 500 ms of becoming disconnected.
- **NFR-4** Works in the current and previous major versions of Chrome, Edge, Firefox and Safari: on Windows, macOS and Linux where the browser exists, on Android (Chrome, Edge, Firefox), and on iPhone and iPad (Safari, Chrome, Edge, Firefox).
- **NFR-5** The map stays at 30 frames per second or better on an ordinary laptop and on a mid-range phone, with 9 videos showing.
- **NFR-6** The only personal data stored is the account: username, display name, avatar, role, password hash, claimed area, and sign-in and invitation records. No email address and no analytics. Logs hold no passwords, links, media or movement history.
- **NFR-7** After a server restart, open clients recover without a page reload or a new sign-in.
- **NFR-8** Accounts survive restarts and updates, and can be backed up and restored with documented commands.
- **NFR-9** With 9 videos showing and people moving, the page stays within a processor and a memory limit on an ordinary laptop. Both limits are set from the measurements in T-03 and T-04, before the map is built. Memory does not keep growing during a working day.
- **NFR-10** While nobody is connected and nothing moves, the page uses less than 5% of one processor core on an ordinary laptop. While the page is hidden, it draws nothing and receives no video.
- **NFR-11** The whole server side runs within 2 processor cores and 1 GB of memory with 30 people online in six groups of five, all cameras on.
- **NFR-12** One person cannot make Kwek slow or unavailable for the others with a modified client. The server ends a connection that sends far more than a page ever does, or that does not read what it is sent.

## Acceptance scenarios

- **AC-1** (FR-1) With a wrong password or unknown username, entry is refused with the same message. Repeated failures are slowed down.
- **AC-2** (FR-10) A and B stand 5 tiles apart and hear nothing. A walks to 3 tiles and they connect. A steps back to 4 tiles and they stay connected. Beyond 4 tiles they disconnect.
- **AC-3** (FR-11) A, B and C stand in a line, each 3 tiles from the next. B hears both. A and C do not hear each other.
- **AC-4** (FR-15) A stands inside a zone and B stands 1 tile away outside. Neither receives the other's audio or video.
- **AC-5** (FR-12) A test client that asks LiveKit directly for the tracks of an unconnected person receives no media.
- **AC-6** (FR-14, NFR-1) 30 simulated people in one zone all receive audio from the current speaker.
- **AC-7** (FR-20) A shares in a zone. B enters and sees the share within 2 seconds. B leaves and it disappears.
- **AC-8** (FR-9) A client loses its network for 10 seconds, then returns to the same place with working audio.
- **AC-9** (FR-4) A person with no camera or microphone enters and hears a colleague.
- **AC-10** (FR-22) An invitation link creates one account. Using it again, or after 7 days, is refused.
- **AC-11** (FR-25) An administrator disables someone who is in a conversation. Within 5 seconds they are out of the space, others stop receiving their media, and they cannot sign in or reconnect.
- **AC-12** (FR-24) A reset link sets a new password. The old password and the person's other signed-in browsers stop working.
- **AC-13** (FR-26) The last active administrator cannot be disabled, deleted or demoted.
- **AC-14** (FR-25) A person who is not an administrator is refused every administrator action, even when calling the server directly.
- **AC-15** (FR-27, FR-28) A claims a free desk. B cannot claim the same desk, A cannot claim a second one, and nobody can claim a meeting room. If two people claim a desk at the same moment, exactly one succeeds.
- **AC-16** (FR-30) B is in A's area. A removes B. B is outside within 500 ms, neither receives the other's media, and B cannot walk back in, even with a modified client or by reconnecting. After 10 minutes B can enter.
- **AC-17** (FR-30) A person who does not own an area is refused when they try to remove someone from it.
- **AC-18** (FR-31, FR-32) A claim survives a server restart. Deleting the owner's account frees the area.
- **AC-19** (FR-3, FR-13, FR-33) A enters without changing anything, walks up to B, then into a meeting room. A's microphone and camera stay off throughout, and both controls show it.
- **AC-20** (FR-34) A is in a zone with microphone, camera and screen share on. C stands just outside. A walks out next to C. C receives none of A's audio, video or screen share, and A's controls show all three as off.
- **AC-21** (FR-30, FR-34) A person removed from a claimed area has their microphone and camera turned off and their share ended.
- **AC-22** (FR-33, FR-34) A walks from the open space into a zone with microphone and camera on. Both stay on. A leaves, then enters again, and both are off until A turns them on.
- **AC-23** (FR-6, FR-35, NFR-4) On an iPhone and an Android phone, a person signs in, walks by touch, talks to someone on a computer, enters a meeting room and claims a desk, in portrait and landscape.
- **AC-24** (FR-36) On a phone whose browser cannot share its screen, the share control is absent, and a share from a computer is visible and can be enlarged.
- **AC-25** (FR-37) A person on a phone switches to another app while talking. If the phone stops the microphone, others see it as off, and it stays off when the person returns.
- **AC-26** (NFR-9, NFR-10) Automated checks fail the build when an idle or hidden page keeps drawing, or when memory keeps growing while people repeatedly connect and disconnect.
- **AC-27** (FR-38, FR-39) During a conversation, A switches to another microphone. B hears the new one within 2 seconds, and A's camera and connections do not change. With the microphone off, the same switch leaves it off.
- **AC-28** (FR-39) A tests the microphone and camera before entering and while near B. B receives nothing from the test.
- **AC-29** (FR-40) A unplugs the headset in use. A's microphone turns off, sound continues on the default speaker, and a notice says so. After plugging it back in, A is offered the headset.
- **AC-30** (FR-41) In Safari and on a phone, the selector explains that sound follows the system setting instead of showing a speaker list that does not work.
- **AC-31** (FR-42) A chooses a headset and closes the browser. On the next visit the headset is selected. A unplugs it and visits again: A enters normally, the default devices are selected, and the selector says the headset is missing. With the headset back, the following visit selects it again.
- **AC-32** (FR-5) A is talking in one tab and opens Kwek in a second. The second shows the "already open" screen and uses no microphone or camera. The conversation in the first is not interrupted. The same holds for a second browser and a phone.
- **AC-33** (FR-43) A chooses *Use Kwek here* in the second tab. Within 2 seconds A is in the space there, at the same place, with microphone and camera off. The first tab shows the "already open" screen and does not reconnect by itself, even after a network loss.
- **AC-34** (FR-44) A reloads the page and enters without seeing the "already open" screen.
- **AC-35** (FR-45) On a phone, A taps a place behind a wall, with a claimed desk area on the shortest route. A walks around both and arrives. A second tap on the way changes the destination.
- **AC-83** (FR-25) An administrator makes a reset link for another administrator and an invitation, and then becomes an ordinary member. Both links are refused.
- **AC-84** (NFR-12) A test client sends thousands of messages, and another one does not read its messages. The server ends both connections, its memory stays within its limit, and others notice nothing.

## Out of scope

Customising a claimed area (planned for a later spec, for its owner only), text chat, a map editor or uploadable maps, recording, single sign-on, two-factor sign-in, email, guests, zone locking, apps from an app store, calendar integration, more than one space, and more than 30 people.

## Decisions made

| # | Decision | Date |
| --- | --- | --- |
| D-1 | Personal accounts, replacing the shared team password of the first draft (FR-1) | 2026-12-24 |
| D-2 | Pairwise conversations: people hear only those near them (FR-11) | 2026-12-24 |
| D-3 | Full volume while connected, with no fading by distance | 2026-12-24 |
| D-4 | One office map supplied with the app; custom maps may come in a later spec | 2026-12-24 |
| D-5 | Local username and password, with invitations by link (FR-1, FR-22) | 2026-12-24 |
| D-6 | Sound at a claimable desk is private: you must step into the area to talk to its owner (FR-27) | 2026-12-24 |
| D-7 | A removed person stays out for 10 minutes, or until let back in (FR-30) | 2026-12-24 |
| D-8 | One area per person (FR-28) | 2026-12-24 |
| D-9 | The map has 30 claimable desks, one for each person at full capacity (FR-27). Replaced by FR-66 of [002](../002-office-life/spec.md) | 2026-12-24 |
| D-10 | Microphone, camera and screen share start only by the person's own action; leaving a private zone turns off all three (FR-33, FR-34) | 2026-12-24 |
| D-11 | Works in the major browsers on computers and phones, and stays light on processor and memory, in the browser and on the server. Download size and bandwidth are not limited, as long as they cost nothing extra (NFR-4, NFR-9 to NFR-11) | 2026-12-24 |
| D-13 | The limits: 9 cameras on every device (FR-18), 5% idle processor use (NFR-10), and 2 cores with 1 GB of memory for the server (NFR-11) | 2026-12-24 |
| D-16 | Only one open instance per person; a second one shows a screen and takes over only when asked (FR-5, FR-43) | 2026-12-24 |
| D-12 | On a touch screen, people tap a place and the avatar walks there by itself (FR-45) | 2026-12-24 |
| D-14 | Processor and memory limits for the page are set after T-03 and T-04 have measured real use (NFR-9) | 2026-12-24 |
| D-15 | If the microphone in use is unplugged, it turns off (FR-40) | 2026-12-24 |
