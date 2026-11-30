#!/usr/bin/env bash
# Publishes the package of the current folder as $VERSION. A package that npm already has in this
# version is skipped, so that a failed release can run again. A version that was published a moment
# ago may not be visible yet: wait a few minutes before a new run.
set -e

name=$(node -p 'require("./package.json").name')
version=$(node -p 'require("./package.json").version')
if [ "$version" != "$VERSION" ]; then
  echo "ERROR: $name has the version '$version' in package.json, but the release is '$VERSION'"
  exit 1
fi

# npm also fails if it cannot reach the registry, so only the version it prints counts
if [ "$(npm view "$name@$VERSION" version --prefer-online 2>/dev/null)" = "$VERSION" ]; then
  echo "$name@$VERSION is already on npm: skipping it"
else
  npm publish --provenance --access public
fi
