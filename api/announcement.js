// /api/announcement — the scrolling ticker message (and optional photo).
//
// GET  -> { message, image, updatedAt, items } — public, what the homepage shows.
//   message/image/updatedAt are the latest post (ticker + feed top).
//   items is the full news history, newest first (max 10), each an
//   { id, message, image, updatedAt } post. Older files without items fall
//   back to the single current post on the homepage.
// POST -> { pin, message, image?, removeImage?, clear? } — admin only.
//   message: 1–500 chars of text. image: a JPEG/PNG data URL (the admin page
//   shrinks photos before sending; max ~1 MB). clear: true removes the
//   announcement from the site (and its entry from the news feed).
//   Every new post is kept in items, so the Latest News feed is a blog-like
//   history. Without a new image, the existing photo is kept.

const { send, fail, method, readBody } = require("../lib/http");
const auth = require("../lib/auth");
const store = require("../lib/store");

const MAX_MESSAGE = 500;
const MAX_IMAGE_CHARS = 1400000;

function err(message, status) {
  const e = new Error(message);
  e.status = status;
  return e;
}

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") {
      const { store: current } = await store.readAnnouncement();
      send(res, 200, {
        message: current.message || null,
        image: current.image || null,
        updatedAt: current.updatedAt || null,
        items: Array.isArray(current.items) ? current.items : [],
      });
      return;
    }
    if (!method(req, res, ["POST"])) return;
    const body = await readBody(req);
    await auth.requireAdmin(body.pin);

    if (body.clear) {
      const next = await store.updateAnnouncement("Clear announcement", (current) => {
        // Drop the latest news item too, so the removed post leaves the feed.
        // Older posts stay visible as history; with only one post the feed hides.
        const items = Array.isArray(current.items) ? current.items.slice() : [];
        if (items.length) items.shift();
        return {
          message: null,
          image: null,
          updatedAt: new Date().toISOString(),
          items,
        };
      });
      send(res, 200, { ok: true, announcement: next });
      return;
    }

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) throw err("Please write an announcement message.", 400);
    if (message.length > MAX_MESSAGE) {
      throw err(`Announcement must be ${MAX_MESSAGE} characters or less.`, 400);
    }

    let image = undefined;
    if (typeof body.image === "string" && body.image) {
      if (!/^data:image\/(jpeg|png);base64,/.test(body.image)) {
        throw err("Photo must be a JPEG or PNG image.", 400);
      }
      if (body.image.length > MAX_IMAGE_CHARS) {
        throw err("Photo is too large. Please choose a smaller photo.", 400);
      }
      image = body.image;
    }

    const next = await store.updateAnnouncement("Update announcement", (current) => {
      const updatedAt = new Date().toISOString();
      const image = body.removeImage ? null : image !== undefined ? image : current.image || null;
      // Keep every post in the news feed, newest first (max 10).
      const items = Array.isArray(current.items) ? current.items.slice() : [];
      if (!items.length && current.message) {
        // First post since the feed was added: keep the old announcement too.
        items.push({ id: current.updatedAt || "previous", message: current.message, image: current.image || null, updatedAt: current.updatedAt || null });
      }
      items.unshift({ id: updatedAt, message, image, updatedAt });
      return { message, image, updatedAt, items: items.slice(0, 10) };
    });
    send(res, 200, { ok: true, announcement: next });
  } catch (e) {
    fail(res, e);
  }
};
