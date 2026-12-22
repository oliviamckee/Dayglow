# Dayglow

A quiet routine planner for Android that works offline. Build a day around when you actually wake up, check off tasks without watching a countdown, and let future estimates improve with use.

**[Download the Android APK](https://github.com/oliviamckee/Dayglow/releases/latest)** · [See how it works](#what-you-can-do) · [Suggest an improvement](https://github.com/oliviamckee/Dayglow/issues/new?template=idea.yml) · [Contribute](#help-improve-dayglow) · [Apache 2.0 + Commons Clause](LICENSE)

| Neon Cats | Neon City | Forest Friends | Little Haven |
|:---:|:---:|:---:|:---:|
| ![Neon Cats in dark mode](docs/cats.png) | ![Pixel art city scenes](docs/city.png) | ![Fox illustrations](docs/forest.png) | ![Paper-cut home scenes](docs/haven.png) |

## Get started

1. Download the APK from **Releases** on an Android 8 or newer phone with a current Android System WebView. Open the file and select **Install** or **Update**. Keep the existing installation when updating so your local plan stays intact.
2. Go to **Plan → Edit times**. Set your wake-up, meals and bedtime. Tap **I’m up** when you get up to shift the morning routine for that day. Tap a past date to correct a check-in.
3. Open **Routines**. Tap a name to review steps or a pencil to change them. Each section has its own **+** for adding scheduled routines, on-demand checklists, times or recurring chores.
4. Tap the palette on **Today** to mix four artwork sets, six color schemes and light, dark or system display. Pick a specific scene in the routine editor or let Dayglow choose automatically.
5. Use the bell for plan reminders. **Meds & care** starts empty. Add your own check-ins and choose whether to receive alerts.

## Update from your phone

Starting with 0.9.0, Dayglow checks for a stable GitHub release when you open or resume the app. After a successful check it waits 24 hours. After a failed check it can retry on the next open at least an hour later.

**On 0.11.0 or later**, tap **Update** on Today. Dayglow downloads the APK privately and checks its SHA-256 checksum, package name, version and signing certificate. Confirm **Update** in Android’s installer. The first time, Android may ask you to allow installs from Dayglow. If you choose to allow it, return to Dayglow to continue. You can revoke this permission afterward.

Starting with 0.11.1, reopen Dayglow after installation to see **Updated to Dayglow** and the installed version on Today. You can dismiss this message or let it disappear after a day.

If you leave during a download, look for **Install** on Today when you return. If your device blocks in-app installation, the release notes still link to the APK. Keep Dayglow installed to protect your saved plan.

**Upgrading from an older version?** Open the [latest release](https://github.com/oliviamckee/Dayglow/releases/latest) on your phone, download the APK, open it from Downloads and tap **Update**. This gets you the in-app updater for future releases.

To check manually or turn off automatic checks, open **Today → palette → App updates**. Dismissing a notice hides only that version. You can still get it here.

## What you can do

### Build a routine that fits your day

Link a morning routine to wake-up, work backward from bedtime, or save a checklist for the next time friends come over. Tap any screenshot to see it full size. The examples use fictional data.

| Pick a routine | Choose personal care steps | Start on demand |
|:---|:---|:---|
| ![Routines grouped into planned, on demand and schedules](docs/routines.png) | ![Wash face and moisturize selected for an evening routine](docs/personal-care.png) | ![Six steps to get ready for company](docs/company.png) |
| Tap a pencil to edit. Use **+** in the section where you want to add something. | Choose **Personal care** for shower, skincare or everyday steps. Edit the order and minutes before saving. | **Company coming over** stays off the daily plan. Start it whenever you need it. |

**Prefer a morning shower?** Edit **Morning routine → Personal care → Take a shower**. If your shower is currently in the afternoon, choose **Move from Afternoon routine**, add the step and save. Moving keeps the timing history. Choose **Add another shower** to keep both. For chores only, leave **Afternoon routine → After chores** empty.

### See how a 34-minute clean becomes a better estimate

| Choose what needs doing | Work through the steps | See what Dayglow learned |
|:---|:---|:---|
| ![Bathroom deep clean selected from the chores due today](docs/choose-chores.png) | ![Bathroom cleaning checklist with one highlighted step and pause and skip controls](docs/bathroom.png) | ![Bathroom clean now estimated at 38 minutes using recorded step averages](docs/averages.png) |
| Pick daily chores as needed. Recurring cleans appear when due. This example adds a shower afterward. | Tap the highlighted step when finished. Pause for a break, skip a step or choose **Do now** to switch tasks. | In **History → Averages**, two recordings of 5 and 9 minutes give a 7-minute estimate for the first step. Pauses and skipped steps don’t count. |

Finish the steps you started to mark **Afternoon routine** done. A shower on its own counts. No separate arrival check-in is needed. Chores you leave unchecked stay out of the session, and any unfinished scheduled clean stays due.

Use **Routines → Cleaning schedule** to clean early or log a past clean. The next due date follows the day you did it. Manual entries leave timing averages alone. To leave out an unusual time, open the session in History and tap **Exclude**.

To reorder steps in a routine or cleaning checklist, hold and drag the dots beside a step or tap them for arrows. Tap **Save** to keep the new order.

### Fit reminders and sleep around your schedule

**Optional DBT Diary import on Android** — From DBT Diary 0.7.0 or later, choose Daily care → Get sleep from Dayglow. Check the morning and estimate in Dayglow, then accept or cancel. Each request covers one wake date. Only the duration in minutes is returned after approval. This works with Dayglow 0.12.0 or later and requires a saved bedtime and wake-up in History → Sleep. No standing connection is created.

| Meals and care | Sleep history | Sleep goal |
|:---|:---|:---|
| ![Care check-ins grouped by wake-up, before dinner, dinner and bedtime](docs/meds-today.png) | ![A week with three nights logged and an average of 7 hours 50 minutes](docs/sleep.png) | ![An eight-hour sleep goal suggests 11 PM for a 7 AM alarm](docs/sleep-goal.png) |
| Link check-ins to a daily time, a routine step or a separate pet feeding time. Choose alerts for each item. | Review estimated sleep from bedtime to wake-up. Tap a night in **History → Sleep** to correct it. | Set a goal to adjust bedtime to a matching morning alarm. Without a match, Dayglow keeps your usual bedtime. |

Meals and care have separate check-ins. Tap **I ate** or use **Mark as eaten** on a standalone meal notification. In **Meds**, use **Log past dose** to add a missed entry or **Care log** to correct it.

A reminder set for the start of a routine opens that routine. To check off a care item directly from its notification, choose **At the scheduled time** or **Earlier** in the care editor.

## Help improve Dayglow

What would make your day easier? Small suggestions are welcome. You don’t need to write code to [share an idea](https://github.com/oliviamckee/Dayglow/issues/new?template=idea.yml) or [report a bug](https://github.com/oliviamckee/Dayglow/issues/new?template=bug.yml). [Browse existing issues](https://github.com/oliviamckee/Dayglow/issues) to join a conversation. These posts are public, so please use sample data and hide private details in screenshots.

Have a fix or feature ready? [Read the contribution guide](CONTRIBUTING.md) and open a [pull request](https://github.com/oliviamckee/Dayglow/compare). The maintainer reviews proposed changes and decides what to merge and release.

## Optional Android features

- Allow notifications for reminders. Android may delay or silence alerts. Use the test notification in the bell menu to check your setup.
- Wake-up sync reads the next alarm Android exposes. It cannot identify a specific alarm by its label or determine whether you got up. A manual wake-up updates that day only.
- With Usage access enabled, automatic bedtime logging looks for at least 90 minutes of screen-off time before the earlier of the synced alarm and wake-up check-in. Brief phone checks of up to 10 minutes during rest can count as part of the same night. Check or correct estimates in **History → Sleep**.
- On supported Samsung devices, create a Modes and Routines automation using **Selected alarm dismissed** and the **Dayglow → Alarm dismissed** app action. The optional **Leaving school or work** and **Arrive home** shortcuts support a paired departure and arrival. Samsung handles location triggers. Shortcut availability varies by device.

## Privacy

Dayglow stores your plan, check-ins, routine timings and preferences locally. No account or analytics service is used. Uninstalling or clearing app data removes the saved plan. This project includes generic starter routines and synthetic test cases. No care reminders are set up for new users.

The internet permission is used to check GitHub and download requested updates. Automatic checks are on by default. GitHub receives standard network information such as your IP address. Dayglow sends no plan data, check-ins, device ID or installed version. Version comparison happens on your phone. The install permission lets Dayglow request an update of itself after you tap Update. Android asks for confirmation. Release notes open outside the app.

## Build and test

The build scripts use PowerShell on Windows, JDK 17, Android SDK Platform 35 and Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME to the corresponding directories. Browser tests also need Node.js, npm and Chrome.

~~~powershell
npm ci
./build.ps1
./verify.ps1
~~~

The APK is written to **outputs/Dayglow.apk**. The scripts generate a local signing key and password under **signing/** on the first build. Keep these private and backed up. Self-built APKs have a different signature from the release. Use a separate test device or emulator to avoid replacing an existing installation.

The verification script checks the package, JVM scheduling and notification logic, and phone-sized Chrome flows with a simulated Android bridge. It downloads a checksum-pinned Android JSON test dependency. Run **npm run preview** for a standalone HTML preview with its own local storage. Test real notifications, alarm changes and Samsung shortcuts on a phone.

## Publishing updates

Increment the Android version code and use a numeric three-part version name. Sign with the same key. Publish a stable GitHub release tagged **vX.Y.Z** on this repository. Attach **Dayglow-X.Y.Z.apk** or link it in the release notes using a Markdown link to **https://raw.githubusercontent.com/oliviamckee/Dayglow/FULL_COMMIT_SHA/Dayglow-X.Y.Z.apk** with the full 40-character commit hash.

Include **SHA-256** followed by the APK’s 64-character hex checksum in the release notes. GitHub’s SHA-256 asset digest also works for attachments. The updater accepts APKs up to 32 MiB. If a supported download or checksum is missing, Dayglow offers the release page instead. Forks should change the repository in DayglowRelease.java before distribution.

## Credits and license

Created and directed by [@oliviamckee](https://github.com/oliviamckee). Built with **OpenAI Codex** for software development, interface design and testing. The illustrated themes were generated with OpenAI image generation.

Special thanks from @oliviamckee to **Astra 6.3** for helping bring Dayglow to life.

### Using and sharing Dayglow

You can recommend Dayglow to friends or colleagues, use it at work and share the [free download link](https://github.com/oliviamckee/Dayglow/releases/latest).

Starting with **v0.12.2**, Dayglow is source available under the [Apache License 2.0 with the Commons Clause v1.0](LICENSE). You can use, fork, modify and share it. If you distribute the app or a fork, include the full license and keep the attribution to **Olivia McKee ([@oliviamckee](https://github.com/oliviamckee))** from [NOTICE](NOTICE). Mark the files you changed and retain applicable notices.

The Commons Clause prohibits selling the app itself or charging for a product or service whose value comes entirely or substantially from the app’s functionality. See the [full terms](LICENSE) for the definition of selling.

Copies previously released under MIT, including [v0.12.1](https://github.com/oliviamckee/Dayglow/blob/v0.12.1/LICENSE), retain their original terms. Plus Jakarta Sans remains under its own [SIL Open Font License](app/src/main/assets/FONT-LICENSE.txt).
