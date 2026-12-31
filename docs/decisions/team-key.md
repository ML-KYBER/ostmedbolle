# One key for the team, and a way to change it

**Decision.** The members share one secret, which the server never has. It goes from phone to phone, two people compare a fingerprint each time, and any member can put a new one in its place.

**Why.** Everybody on the team opens the same drafts and signs the same list, so somebody who has left has held the same key as those who stay. Taking their passkey away stops them at the door. A copy of the key would still open drafts, private notes and closed hours of statistics, and sign a list that counts.

The server carries the public keys between the phones, so it could also hand out one of its own. Only the two people at the ends can find that out.

**How.**

1. A new phone shows a fingerprint of its public keys, 32 characters long. A member who has the key sees the fingerprint of the phone they are about to let in, and says whether the two are the same. The secret is then wrapped for exactly the keys they compared (`studio/public/assets/js/keys/grant.js`).
2. The new phone shows the fingerprint of the team's own key and stays locked until its owner has compared that as well. The answer is kept, sealed with the passkey, so the question comes once. A key that is another one later locks the phone. The browser also remembers the number of the newest key it has used, and asks again when the server comes with a lower one, which only a backup that is put back should do (`keys/last-key.js`). That holds for as long as the browser keeps what it stores.
3. When a device that has ever held the key in use is removed, Studio says that the key has to be changed. One member does that with Face ID. Their phone makes a new secret, signs its public keys with the old one, and leaves the old secret on the server, sealed under the new.
4. The same phone opens every draft, private note, copy kept for undoing, day and hour of statistics, and seals it again. The server puts a new box in only while the old one is still there. A change that is interrupted goes on at the next unlock, on any phone that has the new key (`keys/team-rotation.js`, `studio/app/team-rotation.php`). The boxes move byte for byte, and one that cannot be opened stays where it is and is counted in the logbook, so nothing in a box can stop a change.
5. When everything that can be opened has moved, the server deletes the old secret. The other phones wait for access again. The old key cannot vouch for them, since it may be the one that got away.

**What it costs.**

- The public site has the team's key in its code. After a change it has to be released with the new one before anything can be published ([deployment.md](../deployment.md#when-the-team-has-a-new-key)).
- Two people have to talk to each other for every new device, and for all of them after a change.
- What was copied before the change stays open to whoever copied it, and so does a backup from that time.
- From a change until the next phone is let in, one phone has the only copy. The security page says so, and the commands that remove a member or a passkey stop at the last copy unless they are told twice. If it is lost all the same, its passkey is removed that way, and the next phone that is unlocked makes a new key. What lies under the lost one stays closed. The statistics go on under it too, until a member presses "Brug holdets nøgle" in Statistik, and that deletes the hours nobody can open.
