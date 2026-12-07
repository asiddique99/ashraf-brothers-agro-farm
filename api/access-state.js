// GET /api/access-state -> { pinSet: boolean }
const { send, fail, method } = require("../lib/http");
const auth = require("../lib/auth");

module.exports = async (req, res) => {
  try {
    if (!method(req, res, ["GET"])) return;
    const hash = await auth.getPinHash();
    send(res, 200, { pinSet: !!hash });
  } catch (e) {
    fail(res, e);
  }
};
