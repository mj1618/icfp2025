#! /bin/bash
until npx tsx src/commands/brute-addendum-2 aleph; do
  echo "Command failed, retrying..."
  sleep 1 # Optional: add a delay before retrying
done
echo "Command succeeded!"
