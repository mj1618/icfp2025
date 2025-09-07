#! /bin/bash
until npx tsx src/commands/brute-4 quintus; do
  echo "Command failed, retrying..."
  sleep 1 # Optional: add a delay before retrying
done
echo "Command succeeded!"