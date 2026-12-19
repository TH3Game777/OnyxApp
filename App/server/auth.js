"use strict";
// Funciones de red del servidor de un solo usuario. La app no usa PIN.
function isLoopback(req) {
  return ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
}

module.exports = { isLoopback };
