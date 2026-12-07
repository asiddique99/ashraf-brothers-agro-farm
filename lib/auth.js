// Admin passcode handling.
//
// The passcode itself is never stored — only its SHA-256 hash, kept in the
// settings file (SHA-256 of "farm-admin:<passcode>"). The farm owner sets
// his own passcode on first use through the admin screen; there is no
// default passcode.

const crypto = require("crypto");
const store = require("./store");

const PIN_KEY = "admin_pin_hash";

function hashPin(pin) {
  return crypto
    .createHash("sha256")
    .update(`farm-admin:${pin}`)
    .digest("hex");
}

function err(message, status) {
  const e = new Error(message);
  e.status = status;
  return e;
}

async function getPinHash() {
  const { settings } = await store.readSettings();
  return settings[PIN_KEY] || null;
}

async function requireAdmin(pin) {
  if (!pin || typeof pin !== "string") {
    throw err("Admin passcode required.", 401);
  }
  const stored = await getPinHash();
  if (!stored) {
    throw err("Admin access has not been set up yet.", 403);
  }
  if (hashPin(pin) !== stored) {
    throw err("Incorrect admin passcode.", 401);
  }
}

async function setPin(pin) {
  if (!pin || pin.length < 4 || pin.length > 64) {
    throw err("Passcode must be at least 4 characters.", 400);
  }
  const existing = await getPinHash();
  if (existing) {
    throw err("An admin passcode is already set.", 409);
  }
  await store.updateSettings("Set admin passcode", (s) => {
    s[PIN_KEY] = hashPin(pin);
    return s;
  });
}

module.exports = { hashPin, getPinHash, requireAdmin, setPin };
