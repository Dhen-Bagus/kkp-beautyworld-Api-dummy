# scripts/setup-android-sdk.ps1

$sdkRoot = Join-Path (Get-Location) "android-sdk"
if (-not (Test-Path $sdkRoot)) {
    New-Item -ItemType Directory -Path $sdkRoot | Out-Null
}

$zipPath = Join-Path $sdkRoot "cmdline-tools.zip"
$cmdlineToolsDir = Join-Path $sdkRoot "cmdline-tools"

Write-Host "1. Downloading Android Command-Line Tools..."
$url = "https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip"
Invoke-WebRequest -Uri $url -OutFile $zipPath

Write-Host "2. Extracting Command-Line Tools..."
Expand-Archive -Path $zipPath -DestinationPath $cmdlineToolsDir -Force
Remove-Item $zipPath

# SDK Manager expects tools to be under 'latest' or a versioned directory
$latestDir = Join-Path $cmdlineToolsDir "latest"
if (Test-Path $latestDir) {
    Remove-Item -Recurse -Force $latestDir
}
New-Item -ItemType Directory -Path $latestDir | Out-Null

# Move files from extracted 'cmdline-tools' to 'latest'
Get-ChildItem -Path (Join-Path $cmdlineToolsDir "cmdline-tools") | Move-Item -Destination $latestDir -Force
Remove-Item (Join-Path $cmdlineToolsDir "cmdline-tools") -Recurse -Force

Write-Host "3. Accepting Android SDK Licenses..."
$sdkManager = Join-Path $latestDir "bin\sdkmanager.bat"
echo y | & $sdkManager --sdk_root=$sdkRoot --licenses

Write-Host "4. Installing Android SDK components (Platform 34, Build-Tools 34.0.0)..."
echo y | & $sdkManager --sdk_root=$sdkRoot "platforms;android-34" "build-tools;34.0.0" "platform-tools"

Write-Host "Android SDK configured successfully at $sdkRoot"
