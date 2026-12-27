// scripts/serve.mjs, run on a small folder of its own: a page's prefetch file is found under the
// name a build on Linux gives it, and in the folder a build on Windows puts it in.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let folder: string;
let server: ChildProcess;
let address: string;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "serve-"));
  await mkdir(join(folder, "windows", "__next.example", "$d$name"), { recursive: true });
  await writeFile(join(folder, "windows", "__next.example", "$d$name", "__PAGE__.txt"), "from the folder");
  await mkdir(join(folder, "linux"));
  await writeFile(join(folder, "linux", "__next.example.$d$name.__PAGE__.txt"), "from the flat name");
  await writeFile(join(folder, "404.html"), "Not found");
  server = spawn(process.execPath, ["scripts/serve.mjs", folder, "0"], { stdio: ["ignore", "pipe", "inherit"] });
  address = await new Promise<string>((resolve, reject) => {
    server.once("exit", (code) => reject(new Error(`serve.mjs stopped with code ${code}`)));
    server.stdout!.on("data", (chunk: Buffer) => {
      const found = /http:\/\/127\.0\.0\.1:\d+/.exec(chunk.toString());
      if (found) resolve(found[0]);
    });
  });
});

afterAll(async () => {
  server.kill();
  await rm(folder, { recursive: true, force: true });
});

describe("serve.mjs", () => {
  it.each([
    ["windows", "from the folder"],
    ["linux", "from the flat name"],
  ])("answers a prefetch from a build made on %s", async (built, body) => {
    const answer = await fetch(`${address}/${built}/__next.example.$d$name.__PAGE__.txt`);
    expect(answer.status).toBe(200);
    expect(await answer.text()).toBe(body);
  });

  it("answers 404 for a prefetch no page has", async () => {
    expect((await fetch(`${address}/windows/__next.nothing.__PAGE__.txt`)).status).toBe(404);
  });
});
