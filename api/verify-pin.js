// POST /api/verify-pin { pin } — checks the passcode, changes nothing.
const { send, fail, method, readBody } = require("../lib/http");
const auth = require("../lib/auth");

module.exports = async (req, res) => {
  try {
    if (!method(req, res, ["POST"])) return;
    const body = await readBody(req);
    await auth.requireAdmin(body.pin);
    send(res, 200, { ok: true });
  } catch (e) {
    fail(res, e);
  }
};
