#! /bin/bash
until npx tsx src/commands/brute-2 quartus; do
  echo "Command failed, retrying..."
  sleep 1 # Optional: add a delay before retrying
done
echo "Command succeeded!"