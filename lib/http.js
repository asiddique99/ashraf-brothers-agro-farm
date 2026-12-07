// Shared helpers for the API routes (Vercel Node serverless functions).

function send(res, status, body) {
  res.status(status).json(body);
}

function fail(res, e) {
  const status = e && Number.isInteger(e.status) ? e.status : 500;
  const message =
    (e && e.message) || "Something went wrong. Please try again.";
  if (status >= 500) console.error(e);
  send(res, status, { error: message });
}

// Vercel parses JSON bodies automatically; this covers the local harness
// and any other runtime that leaves req.body as a raw string.
async function readBody(req) {
  if (req.body == null) return {};
  if (typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim() !== "") {
    try {
      return JSON.parse(req.body);
    } catch {
      throw Object.assign(new Error("Request body must be valid JSON."), {
        status: 400,
      });
    }
  }
  return {};
}

function method(req, res, allowed) {
  if (!allowed.includes(req.method)) {
    res.setHeader("Allow", allowed.join(", "));
    send(res, 405, { error: `Method ${req.method} is not allowed here.` });
    return false;
  }
  return true;
}

module.exports = { send, fail, readBody, method };
