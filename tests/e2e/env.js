// Shared settings for the browser suites. Override with environment variables:
//   E2E_URL     the app to test (default http://localhost:3201)
//   E2E_CHROME  a Chromium binary (default: the one Playwright manages)
//   E2E_SHOTS   where screenshots go (default tests/e2e/shots, git-ignored)
const fs = require('fs');
const path = require('path');

const SHOTS = process.env.E2E_SHOTS || path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
process.chdir(SHOTS); // the suites save screenshots under relative names

// The cloud sandbox ships its own Chromium. The stable link comes first; the numbered
// folders are the fallback, because the build number and the folder name both change.
function cloudChrome() {
  const root = '/opt/pw-browsers';
  const tries = ['chromium'];

  try {
    for (const name of fs.readdirSync(root)) {
      if (/^chromium-\d+$/.test(name)) tries.push(name);
    }
  } catch {
    return undefined;
  }

  for (const name of tries) {
    for (const suffix of ['', '/chrome-linux64/chrome', '/chrome-linux/chrome']) {
      const candidate = path.join(root, name) + suffix;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
  }

  return undefined;
}

const chrome = process.env.E2E_CHROME || cloudChrome();

module.exports = {
  APP_URL: process.env.E2E_URL || 'http://localhost:3201',
  LAUNCH: chrome ? { executablePath: chrome } : {},
};
