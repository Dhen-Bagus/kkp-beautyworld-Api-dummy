#!/bin/bash

# Configuration
PROJECT_DIR="/home/DHIKA/kpp-beautyworld/source"
DEPLOY_DIR="/home/DHIKA/kpp-beautyworld/dist"
LOG_FILE="/home/DHIKA/scripts/deploy_kpp.log"
DISCORD_WEBHOOK="https://discord.com/api/webhooks/1526154503437418588/rHV4XxWg62Y2S1MbfHY7kfKKkm6rsfLsrTWUpbRH7yl7McrjULtq2WJLGHKlVmS0DCPb"

send_discord_message() {
    local message="$1"
    local color="$2"
    curl -s -H "Content-Type: application/json" -X POST -d "{\"embeds\": [{\"title\": \"🚀 KPP Web Deployment\", \"description\": \"${message}\", \"color\": ${color}, \"footer\": {\"text\": \"Beautyworld CI/CD Monitor\"}}]}" "$DISCORD_WEBHOOK" > /dev/null
}

# Navigate to project directory
cd $PROJECT_DIR || exit 1

LOCK_FILE="/tmp/deploy_kpp.lock"
if [ -f "$LOCK_FILE" ]; then
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: Deployment is already running. Exiting." >> $LOG_FILE
    exit 1
fi
touch "$LOCK_FILE"
trap "rm -f $LOCK_FILE" EXIT

START_TIME=$(date +%s)
echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: Checking for updates..." >> $LOG_FILE

# Fetch latest tags and code
git fetch --tags -f
git fetch origin main

# Get the latest tag
LATEST_TAG=$(git tag --sort=-version:refname | head -1)

# Get the currently deployed version
VERSION_FILE="$DEPLOY_DIR/version.txt"
if [ -f "$VERSION_FILE" ]; then
    RUNNING_VERSION=$(cat "$VERSION_FILE")
else
    RUNNING_VERSION="unknown"
fi

if [ -z "$LATEST_TAG" ]; then
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: No tags found. Exiting." >> $LOG_FILE
    exit 0
fi

if [ "$LATEST_TAG" != "$RUNNING_VERSION" ]; then
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: New tag found: $LATEST_TAG (Running: $RUNNING_VERSION). Starting deployment..." >> $LOG_FILE
    send_discord_message "A new version **$LATEST_TAG** was found for KPP Web (currently running **$RUNNING_VERSION**). Building locally on docker-alma..." 3447003

    # Update code to latest tag
    git checkout main
    git pull origin main
    git checkout "$LATEST_TAG"

    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: Installing dependencies and building Expo web..." >> $LOG_FILE

    # Clean install & build
    rm -rf node_modules
    npm install >> $LOG_FILE 2>&1
    
    if [ $? -ne 0 ]; then
        END_TIME=$(date +%s)
        DURATION=$((END_TIME - START_TIME))
        echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] FAILED: $LATEST_TAG (npm install) [${DURATION}s]" >> $LOG_FILE
        send_discord_message "❌ \`npm install\` failed on docker-alma for **$LATEST_TAG**." 15158332
        exit 1
    fi

    npx expo export --platform web >> $LOG_FILE 2>&1

    if [ $? -ne 0 ]; then
        END_TIME=$(date +%s)
        DURATION=$((END_TIME - START_TIME))
        echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] FAILED: $LATEST_TAG (expo export) [${DURATION}s]" >> $LOG_FILE
        send_discord_message "❌ \`expo export\` failed on docker-alma for **$LATEST_TAG**." 15158332
        exit 1
    fi

    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: Build complete. Swapping files..." >> $LOG_FILE

    # Zero-downtime swap of static files
    TMP_DEPLOY_DIR="/home/DHIKA/kpp-beautyworld/dist_new"
    rm -rf "$TMP_DEPLOY_DIR"
    cp -r dist "$TMP_DEPLOY_DIR"
    
    # Save the version in the new dist
    echo "$LATEST_TAG" > "$TMP_DEPLOY_DIR/version.txt"

    # Swap directories
    mv "$DEPLOY_DIR" "/home/DHIKA/kpp-beautyworld/dist_old"
    mv "$TMP_DEPLOY_DIR" "$DEPLOY_DIR"
    
    # Reload Nginx
    sudo systemctl reload nginx >> $LOG_FILE 2>&1
    
    # Cleanup
    rm -rf "/home/DHIKA/kpp-beautyworld/dist_old"

    END_TIME=$(date +%s)
    DURATION=$((END_TIME - START_TIME))

    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] SUCCESS: $LATEST_TAG [${DURATION}s]" >> $LOG_FILE
    send_discord_message "✅ Deployment of KPP Web **$LATEST_TAG** completed successfully! Built in **${DURATION}s**." 3066993
else
    echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] INFO: Already on latest tag: $RUNNING_VERSION. No update needed." >> $LOG_FILE
fi
