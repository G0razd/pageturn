# Google Play: what is ready and what is left

| Part                                        | File                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Texts                                       | [English](listing.en.md), [Czech](listing.cs.md)                                           |
| Privacy page                                | [English](privacy.en.md), [Czech](privacy.cs.md); fill in the braces from `publisher.json` |
| Pictures                                    | `store/pictures/`                                                                          |
| Publisher, contact, addresses, package name | [publisher.json](../publisher.json)                                                        |

## Data safety answers

| Question                                                | Answer               | Why                                                                                                                                                                                                                                  |
| ------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Does the app collect or share required user data types? | No                   | Nothing reaches the publisher. Free-book covers come from Project Gutenberg, which sees the address of the device. A looked-up word goes to another service only when the reader asks for it, which Google does not count as sharing |
| Is data encrypted in transit?                           | Not asked after "No" | Lookups and free books use https                                                                                                                                                                                                     |
| Can users ask for deletion?                             | Not asked after "No" | No account; uninstalling deletes everything                                                                                                                                                                                          |

## Other forms

- Ads: no. Purchases: none. Account needed for review: no.
- Category: Books & Reference. Audience: 13 and over; the app is not made for children.
- Content rating: a reader with no content sharing between users; it can open any file the reader picks.
- Permissions: internet only.

## Signed bundle

Copy the signing file to `src-tauri/gen/android/keystore.properties` (git-ignored: `storeFile`, `keyAlias`, `password`), then
run `corepack pnpm tauri android build --aab`. Raise `version` in `src-tauri/tauri.conf.json` for every upload.

## Before the first upload

- [ ] The package name in `publisher.json` is agreed; it can never change afterwards.
- [ ] `contact` and `privacyPage` in `publisher.json` are filled in and the privacy page is public.
- [ ] Books still protected in the EU are off the free shelf.
- [ ] The app was tried on a phone: every format, opening from another app, sharing, bringing books over, printing.
- [ ] The web version with `#/send` is live.
- [ ] A developer account exists, with its fee and identity check done.
- [ ] A new personal account: 12 testers for 14 days.
