// POST /api/set-pin { pin } — first-time admin passcode setup only.
const { send, fail, method, readBody } = require("../lib/http");
const auth = require("../lib/auth");

module.exports = async (req, res) => {
  try {
    if (!method(req, res, ["POST"])) return;
    const body = await readBody(req);
    await auth.setPin(body.pin);
    send(res, 200, { ok: true });
  } catch (e) {
    fail(res, e);
  }
};
