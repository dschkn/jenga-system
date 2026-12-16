import { build } from "esbuild";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const web = "web/apps/crm";
if (!fs.existsSync(web + "/node_modules/pngjs"))
  execFileSync("npm", ["ci"], { cwd: web, stdio: "inherit" });
const { brandIcon } = await import("./web/apps/crm/brand.mjs");
execFileSync("npm", ["run", "build"], { cwd: web, stdio: "inherit" });
fs.rmSync("dist", { recursive: true, force: true });
fs.cpSync(web + "/dist", "dist", { recursive: true });
fs.copyFileSync(web + "/manifest.webmanifest", "dist/manifest.webmanifest");
fs.copyFileSync(
  web + "/node_modules/@fontsource-variable/open-sans/LICENSE",
  "dist/OpenSans-LICENSE.txt",
);
fs.mkdirSync("dist", { recursive: true });
for (const [file, expected] of Object.entries({
  "jenga-icon.png":
    "12d118df1d87ca8d1445e5eaeb9e2e4b8cbcdac192a32e4ee198b97ce233e302",
  "tasks-nordic-forest.jpg":
    "990eb4bd2cd57b760fc20df8a5f31251f019d00c894cd5e150855ac9b03a767e",
})) {
  const path = "public/" + file;
  const bytes = fs.existsSync(path)
    ? fs.readFileSync(path)
    : Buffer.from(
        await (
          await fetch(
            "https://raw.githubusercontent.com/dschkn/jenga/bb93febffcea74dcce472e89bcfafe89e4664181/apps/crm/public/" +
              file,
          )
        ).arrayBuffer(),
      );
  if (createHash("sha256").update(bytes).digest("hex") !== expected)
    throw Error("Asset checksum: " + file);
  if (file === "jenga-icon.png") {
    fs.writeFileSync("dist/" + file, brandIcon(bytes, 1024, 0));
    fs.writeFileSync("dist/dock.png", brandIcon(bytes, 1024, 96));
  } else fs.writeFileSync("dist/" + file, bytes);
}
fs.copyFileSync("apps/crm/index.html", "dist/server.html");
await build({
  entryPoints: ["apps/crm/app.jsx"],
  outfile: "dist/app.js",
  minify: true,
  bundle: true,
  external: ["/tasks-nordic-forest.jpg"],
  target: "es2020",
});
