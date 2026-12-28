// The local server answers a page's prefetch, whichever system built the site. When it didn't for
// a build made on Windows, following a link while its prefetch was under way sometimes left the
// page blank, and a test failed at random. tests/unit/serve.test.ts checks both ways of naming.
import { expect, test } from "@playwright/test";

for (const path of [
  "/privacy/__next.privacy.__PAGE__.txt",
  "/example/audit/__next.example.$d$name.__PAGE__.txt",
  "/privacy/__next._tree.txt",
]) {
  test(`serves the prefetch file ${path}`, async ({ request }) => {
    const answer = await request.get(path);
    expect(answer.status()).toBe(200);
    expect(answer.headers()["content-type"]).toBe("text/plain; charset=utf-8");
  });
}

test("still answers 404 for a prefetch file no page has", async ({ request }) => {
  expect((await request.get("/privacy/__next.nothing.__PAGE__.txt")).status()).toBe(404);
});
