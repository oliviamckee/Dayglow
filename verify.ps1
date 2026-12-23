$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $classes = ''
  ./build.ps1 -TestClasspath ([ref]$classes)
  $java = if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files (x86)\Android\openjdk\jdk-17.0.12' }
  & "$java\bin\javac.exe" -d build\test app\src\main\java\app\daytrail\planner\Schedule.java app\src\main\java\app\daytrail\planner\WakeWindow.java app\src\main\java\app\daytrail\planner\ArrivalGate.java tests\ScheduleTest.java
  if ($LASTEXITCODE) {throw 'Java test compile failed'}
  & "$java\bin\java.exe" -cp build\test app.daytrail.planner.ScheduleTest
  if ($LASTEXITCODE) {throw 'Reminder checks failed'}
  # Android's SDK jar has stubs. Use the Android JSON implementation on the test JVM only.
  $json = 'build\android-json-test.jar'
  if (!(Test-Path -LiteralPath $json)) {
    Invoke-WebRequest -Uri 'https://repo.maven.apache.org/maven2/com/vaadin/external/google/android-json/0.0.20131108.vaadin1/android-json-0.0.20131108.vaadin1.jar' -OutFile $json
  }
  if ((Get-FileHash -LiteralPath $json).Hash -ne 'DFB7BAE2F404CFE0B72B4D23944698CB716B7665171812A0A4D0F5926C0FAC79') {throw 'Unexpected test dependency'}
  & "$java\bin\javac.exe" -cp "$json;$classes" -d build\test tests\CareActionsTest.java tests\ReleaseTest.java tests\SleepDurationTest.java
  if ($LASTEXITCODE) {throw 'Care test compile failed'}
  & "$java\bin\java.exe" -cp "$json;build\test;$classes" app.daytrail.planner.CareActionsTest
  if ($LASTEXITCODE) {throw 'Notification action checks failed'}
  & "$java\bin\java.exe" -cp "$json;build\test;$classes" app.daytrail.planner.ReleaseTest
  if ($LASTEXITCODE) {throw 'Update checks failed'}
  & "$java\bin\java.exe" -cp "$json;build\test;$classes" app.daytrail.planner.SleepDurationTest
  if ($LASTEXITCODE) {throw 'Sleep duration tests failed'}
  New-Item -Type Directory -Path build\packed -Force | Out-Null
  tar.exe -xf outputs\Dayglow.apk -C build\packed assets
  if ($LASTEXITCODE) {throw 'APK extraction failed'}
  foreach ($asset in Get-ChildItem app\src\main\assets -File) {
    if ((Get-FileHash $asset.FullName).Hash -ne (Get-FileHash "build\packed\assets\$($asset.Name)").Hash) { throw "Mismatched $($asset.Name)" }
  }
  node tests\icon.js
  if ($LASTEXITCODE) {throw 'Icon preview failed'}
  node tests\android-ui.js
  if ($LASTEXITCODE) {throw 'Android UI checks failed'}
  node tests\preview.js
  if ($LASTEXITCODE) {throw 'Preview failed'}
  node tests\app.js
  if ($LASTEXITCODE) {throw 'UI checks failed'}
  node tests\reorder.js
  if ($LASTEXITCODE) {throw 'Step reordering failed'}
  node tests\home.js
  if ($LASTEXITCODE) {throw 'Home routine checks failed'}
  node tests\personal-care.js
  if ($LASTEXITCODE) {throw 'Personal care checks failed'}
  node tests\learning.js
  if ($LASTEXITCODE) {throw 'Step timing or projection checks failed'}
  node tests\evening.js
  if ($LASTEXITCODE) {throw 'Evening date checks failed'}
  node tests\demand.js
  if ($LASTEXITCODE) {throw 'On-demand checks failed'}
  node tests\library.js
  if ($LASTEXITCODE) {throw 'Routine library checks failed'}
  node tests\walkthrough.js
  if ($LASTEXITCODE) {throw 'First-use walkthrough failed'}
  node tests\dayglow.js
  if ($LASTEXITCODE) {throw 'Appearance or meal checks failed'}
  node tests\public.js
  if ($LASTEXITCODE) {throw 'Clean install or artwork checks failed'}
  node tests\early.js
  if ($LASTEXITCODE) {throw 'Early cleaning checks failed'}
  node tests\meds.js
  if ($LASTEXITCODE) {throw 'Medication reminder checks failed'}
  node tests\care-sync.js
  if ($LASTEXITCODE) {throw 'Care log sync or overnight checks failed'}
  node tests\wake.js
  if ($LASTEXITCODE) {throw 'Wake log checks failed'}
  node tests\past-care.js
  if ($LASTEXITCODE) {throw 'Past care or manual bedtime checks failed'}
  node tests\sleep.js
  if ($LASTEXITCODE) {throw 'Sleep history or routine rename checks failed'}
  node tests\sleep-goal.js
  if ($LASTEXITCODE) {throw 'Sleep goal checks failed'}
} finally { Pop-Location }
