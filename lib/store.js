// Persistent storage for the farm announcement ticker.
//
// The announcement and the admin passcode hash live as JSON files on a
// dedicated `data` branch of this same GitHub repo (NOT on the main branch,
// so announcement changes never trigger a redeploy, and NOT in a local
// file, which would not survive on Vercel serverless).
//
//   data/announcement.json -> { "message": "<text>" | null, "image": "<data URL>" | null, "updatedAt": "<ISO>", "items": [ { "id", "message", "image", "updatedAt" } ] }
//     message/image/updatedAt are the latest post; items is the Latest News
//     history, newest first (max 10). Files written before the feed existed
//     have no items — readers fall back to the single current post.
//   data/settings.json     -> { "admin_pin_hash": "<sha256>" }
//
// Writes go through the GitHub Contents API with the file SHA, so a
// concurrent edit is detected (409) and retried once. Requires the
// GITHUB_TOKEN env var (a token with `repo` scope on this repo).

const OWNER = process.env.GITHUB_OWNER || "asiddique99";
const REPO = process.env.GITHUB_REPO || "ashraf-brothers-agro-farm";
const BRANCH = process.env.GITHUB_DATA_BRANCH || "data";
const ANNOUNCEMENT_FILE = "announcement.json";
const SETTINGS_FILE = "settings.json";

function token() {
  const t = process.env.GITHUB_TOKEN;
  if (!t) {
    const e = new Error("Server is not configured: GITHUB_TOKEN is missing.");
    e.status = 500;
    throw e;
  }
  return t;
}

function apiUrl(file) {
  return `https://api.github.com/repos/${OWNER}/${REPO}/contents/${encodeURIComponent(file)}?ref=${encodeURIComponent(BRANCH)}`;
}

const HEADERS = () => ({
  Authorization: `Bearer ${token()}`,
  Accept: "application/vnd.github+json",
  "User-Agent": "ashraf-brothers-agro-farm",
  "Content-Type": "application/json",
});

async function ghGet(file) {
  const res = await fetch(apiUrl(file), { headers: HEADERS() });
  if (res.status === 404) return { data: null, sha: null };
  if (!res.ok) {
    const e = new Error(`Could not read the announcement (GitHub ${res.status}).`);
    e.status = 502;
    throw e;
  }
  const json = await res.json();
  // The contents endpoint only returns `content` for files under 1 MB.
  // Bigger files come back with an empty content field and a git_url, so
  // read the blob directly instead of failing on an empty body.
  if (!json.content && json.size > 0 && json.git_url) {
    const blobRes = await fetch(json.git_url, { headers: HEADERS() });
    if (!blobRes.ok) {
      const e = new Error(`Could not read the announcement (GitHub ${blobRes.status}).`);
      e.status = 502;
      throw e;
    }
    const blob = await blobRes.json();
    const text = Buffer.from(blob.content || "", "base64").toString("utf8");
    return { data: JSON.parse(text), sha: json.sha };
  }
  const text = Buffer.from(json.content || "", "base64").toString("utf8");
  return { data: JSON.parse(text), sha: json.sha };
}

async function ghPut(file, data, sha, message) {
  const res = await fetch(apiUrl(file), {
    method: "PUT",
    headers: HEADERS(),
    body: JSON.stringify({
      message,
      content: Buffer.from(JSON.stringify(data, null, 2)).toString("base64"),
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });
  if (res.status === 409 || res.status === 422) {
    const e = new Error("The announcement changed while saving. Please try again.");
    e.status = 409;
    throw e;
  }
  if (!res.ok) {
    const e = new Error(`Could not save the announcement (GitHub ${res.status}).`);
    e.status = 502;
    throw e;
  }
  const json = await res.json();
  return json.content.sha;
}

function emptyAnnouncement() {
  return { message: null, image: null, updatedAt: null };
}

async function readAnnouncement() {
  const { data, sha } = await ghGet(ANNOUNCEMENT_FILE);
  const store =
    data && typeof data === "object" && ("message" in data || "image" in data)
      ? data
      : emptyAnnouncement();
  return { store, sha };
}

async function readSettings() {
  const { data, sha } = await ghGet(SETTINGS_FILE);
  return { settings: data && typeof data === "object" ? data : {}, sha };
}

// Read -> transform -> write, with one retry on a write conflict.
async function updateAnnouncement(message, mutator) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { store, sha } = await readAnnouncement();
    const next = mutator(JSON.parse(JSON.stringify(store)));
    try {
      await ghPut(ANNOUNCEMENT_FILE, next, sha, message);
      return next;
    } catch (e) {
      if (e.status === 409 && attempt === 0) continue;
      throw e;
    }
  }
}

async function updateSettings(message, mutator) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { settings, sha } = await readSettings();
    const next = mutator({ ...settings });
    try {
      await ghPut(SETTINGS_FILE, next, sha, message);
      return next;
    } catch (e) {
      if (e.status === 409 && attempt === 0) continue;
      throw e;
    }
  }
}

module.exports = {
  readAnnouncement,
  readSettings,
  updateAnnouncement,
  updateSettings,
  emptyAnnouncement,
};
