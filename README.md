# Dayglow

A quiet routine planner for Android that works offline. Build a day around when you actually wake up, check off tasks without watching a countdown, and let future estimates improve with use.

**[Download the Android APK](https://github.com/oliviamckee/Dayglow/releases/latest)** · [Setup and testing](#build-and-test) · [MIT license](LICENSE)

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

Tap the update notice on **Today**, choose **Download update**, then open the APK from your browser and tap **Update**. If Android asks for permission to install apps from your browser, you can turn that permission back off afterward. If the update fails, keep Dayglow installed to protect your saved plan.

To check manually or turn off automatic checks, open **Today → palette → App updates**. Dismissing a notice hides only that version. You can still get it here.

## What you can do

- **Routines** can start at a fixed time or move with another event. Start a checklist, pause when needed, and check off steps as you finish. **History → Averages** shows estimates based on recorded step times. Skips and pauses don’t count. Exclude an unusual recording from the session review.
- **Afternoon** offers a daily selection of chores and suggests scheduled cleaning only when due. Finish chores before the shower. Do a clean early or log a past clean to move the next due date. A manual record doesn’t change the timing averages.
- **Meals and care** have separate check-ins. Choose **I ate** on the plan or **Mark as eaten** on a standalone meal notification. Care reminders can follow a daily time, a routine step or a separate pet feeding time. Items with the same alert time share a notification. Use **Log past dose** to backdate an entry or **Care log** to correct it.
- **Sleep** estimates the time between a bedtime and the next wake-up. Review weekly averages and edit individual nights in **History → Sleep**. An optional sleep goal moves bedtime when a matching next-morning phone alarm is visible. Otherwise the usual bedtime applies.

## Optional Android features

- Allow notifications for reminders. Android may delay or silence alerts. Use the test notification in the bell menu to check your setup.
- Wake-up sync reads the next alarm Android exposes. It cannot identify a specific alarm by its label or determine whether you got up. A manual wake-up updates that day only.
- With Usage access enabled, automatic bedtime logging uses the last screen-off event before the alarm or wake-up check-in. Screen-off is an estimate of bedtime. You can always log times manually.
- On supported Samsung devices, create a Modes and Routines automation using **Selected alarm dismissed** and the **Dayglow → Alarm dismissed** app action. The optional **Leaving school or work** and **Arrive home** shortcuts support a paired departure and arrival. Samsung handles location triggers. Shortcut availability varies by device.

## Privacy

Dayglow stores your plan, check-ins, routine timings and preferences locally. No account or analytics service is used. Uninstalling or clearing app data removes the saved plan. This project includes generic starter routines and synthetic test cases. No care reminders are set up for new users.

The internet permission is used to check the public GitHub releases API. Automatic checks are on by default. GitHub receives standard network information such as your IP address. Dayglow sends no plan data, check-ins, device ID or installed version. Version comparison happens on your phone. Downloads and release notes open outside the app only when you request them.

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

Increment the Android version code and use a numeric three-part version name. Sign with the same key. Publish a stable GitHub release tagged **vX.Y.Z** on this repository. Attach **Dayglow-X.Y.Z.apk** or link it in the release notes using a Markdown link to **https://raw.githubusercontent.com/oliviamckee/Dayglow/FULL_COMMIT_SHA/Dayglow-X.Y.Z.apk** with the full 40-character commit hash. If neither download matches, the app offers the release page instead. Forks should change the repository in DayglowRelease.java before distribution.

## Credits and license

Created and directed by [@oliviamckee](https://github.com/oliviamckee). Built with **OpenAI Codex** for software development, interface design and testing. The illustrated themes were generated with OpenAI image generation.

Special thanks from @oliviamckee to **Astra 6.3** for helping bring Dayglow to life.

Dayglow is released under the [MIT License](LICENSE). Plus Jakarta Sans is distributed under its own [SIL Open Font License](app/src/main/assets/FONT-LICENSE.txt).
