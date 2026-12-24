import test from "node:test";
import assert from "node:assert/strict";
import { buscarUrl } from "../api/_nube.mjs";

test("encuentra la base aunque tenga prefijo", () => {
  assert.equal(buscarUrl({}), undefined);
  assert.equal(buscarUrl({ DATABASE_URL: "", X_DATABASE_URL_UNPOOLED: "postgres://b", X_DATABASE_URL: "postgresql://a" }), "postgresql://a");
  assert.equal(buscarUrl({ A_DATABASE_URL: "postgres://z", DATABASE_URL: "postgres://ok" }), "postgres://ok");
});
