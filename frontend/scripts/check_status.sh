#!/bin/bash

# Define the list of applications to check
APPS=(
    "Frontend ERP|https://erp.beautyworld.id"
    "HRIS|https://hris.beautyworld.co.id"
    "HRIS API Health|https://hris.beautyworld.co.id/api/health"
    "Main Portal|https://beautyworld.id"
    "KPP Web|https://kpp.beautyworld.id"
)

# Output formatting
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo "========================================="
echo " Beautyworld Applications Status Report  "
echo "========================================="
echo "Date: $(date '+%Y-%m-%d %H:%M:%S')"
echo "-----------------------------------------"

DOWN_COUNT=0

for APP in "${APPS[@]}"; do
    # Extract name and URL
    NAME="${APP%%|*}"
    URL="${APP##*|}"
    
    # Use curl to get the HTTP status code
    # -s: Silent mode, -o /dev/null: Ignore body, -w: format output, -L: follow redirects
    STATUS_CODE=$(curl -s -o /dev/null -w "%{http_code}" -L "$URL")
    
    if [ "$STATUS_CODE" -eq 200 ]; then
        echo -e "${NAME} (${URL}): ${GREEN}ONLINE (200 OK)${NC}"
    else
        echo -e "${NAME} (${URL}): ${RED}OFFLINE (Status: $STATUS_CODE)${NC}"
        DOWN_COUNT=$((DOWN_COUNT + 1))
    fi
done

echo "-----------------------------------------"
if [ "$DOWN_COUNT" -eq 0 ]; then
    echo -e "${GREEN}All systems are operational.${NC}"
else
    echo -e "${RED}WARNING: $DOWN_COUNT application(s) might be down!${NC}"
    # Optional: Here you can trigger a discord/slack webhook if DOWN_COUNT > 0
    # curl -H "Content-Type: application/json" -X POST -d '{"content":"Alert: '$DOWN_COUNT' apps are down!"}' YOUR_WEBHOOK_URL
fi
echo "========================================="
