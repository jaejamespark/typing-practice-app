# 할미의 병동 라운딩: handoff

A beginner typing game for a grandma who is a nurse. Korean interface, with Korean (main) and English lessons.

- **Live site:** https://jaejamespark.github.io/typing-practice-app/
- **Repo:** https://github.com/jaejamespark/typing-practice-app (public)
- **Players:** fewer than 10, on Macs with Safari or Chrome

## Files

| File | What it is |
|---|---|
| `index.html` | The whole game: styles, drawings (SVG), logic, sounds. No build step, no server. |
| `tests/unit.test.mjs` | Logic tests: Hangul, keyboard, lessons, saving, backup codes |
| `tests/browser.test.mjs` | Plays the real page in headless Chrome |

The only outside resource is Google Fonts (Jua, Gowun Dodum). Without internet the game uses system fonts.

## Test, then release

Needs Node 22 or newer and Google Chrome. Nothing to install.

```sh
node --test tests/unit.test.mjs
node tests/browser.test.mjs                 # the local file
git push                                    # GitHub Pages updates in a minute or two
node tests/browser.test.mjs https://jaejamespark.github.io/typing-practice-app/
```

`SHOTS=/some/folder` in front of the browser test also saves screenshots. `CHROME=/path` picks another Chrome.

## How the game works

- **Rooms:** 12 per language (`LESSONS`, ids `k1`-`k12` and `e1`-`e12`). Finishing a room sends its animal patient (`PATIENTS`) home. One pill per correct key.
- **알약 받기:** falling-pill game. One pill per letter caught, three per word.
- **Closet (`WEAR`):** 딸기 머리핀 60, 말랑 곰 젤리 150, 꽃무늬 간호 앞치마 300, 황금 하트 청진기 500, 딸기 빙수 700, 두바이 초콜릿 850, 여행 가방 1000. A party plays at 500 and 1000.
- **Typing:** reads the physical key (`e.code`), so it does not depend on the Mac's Korean/English input setting. Double consonants need Shift.
- **Sound:** marimba notes made in code with WebAudio (`mar`). Chosen by the owner over a music box, kalimba, soft taps and a gayageum playing 아리랑. No speech.

## Saved progress

Stored in the player's browser under the `localStorage` key `dalkong`. There is no server, so each browser has its own progress.

| Field | Meaning |
|---|---|
| `cakes` | Pills collected (old name, kept so saves still load) |
| `seen` | Pill count up to which gifts and parties were already announced |
| `stars`, `best` | Stars per room, best 알약 받기 scores |
| `runs` | Unfinished rooms: words, position, mistakes |
| `wear`, `hero`, `lang`, `mute`, `speed`, `kind` | Choices |

**Do not rename** the `dalkong` key, room ids, or outfit ids (`none berry specs gat crown bing choco trip`). That would lose players' progress or break old backup codes. `specs` and `gat` are old ids whose drawings have changed.

**기록 옮기기** (bottom of the home page) shows a backup code: `HALMI-pills-stars-outfit-hero-12 records-checksum`. Loading one keeps the better of the two records. Unfinished rooms are not in the code.

## Decisions to keep

- Grandma is **할미**, the quokka is **총각** (saved as `bun`, from when this was a bunny; keep that id). Rounds are **라운딩**, points are **알약**, and finishing is **퇴원**.
- Nurse theme throughout, large text, lavender scrubs, grey hair in a bun with a flower pin, no head scarf.
- The ward windows look out on Busan (`win0`-`win5`): Gwangan Bridge, Haeundae, Gamcheon village, Busan Tower, Haedong Yonggungsa, Songdo cable car. Home shows Gwangan Bridge; each room shows three different views (`views()`).
- The ward clock shows 6:30. The left ring finger wears a small, see-through gold ring.
- All art is original. No licensed characters, brand logos or photos of real people.
- Commit the current state before each round of changes.

## Not verified / known limits

- Safari was checked by hand by the owner (December 2026) and matched Chrome. Automatic Safari tests would need Settings > Developer > Allow remote automation.
- How the sounds sound to a person, and typing with a real Korean input method on. The tests only imitate the latter.
- Safari may erase a site's saved data after about a week of Safari use without a visit. Chrome or a backup code avoids losing progress.
- On phones the patient's speech bubble covers part of the "할미 병동" sign.

## Ideas not started

- Sunrise sky in the window to match the 6:30 clock
- Showing each patient's ailment in 알약 받기
- Lavender scrubs for 총각 and the puppy too
