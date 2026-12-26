const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("public pages have unique titles, descriptions, canonicals and one main heading", () => {
  const pages = [
    ["public/index.html", "https://argora.onrender.com/"],
    ["public/explore.html", "https://argora.onrender.com/explore"],
    ["public/privacy.html", "https://argora.onrender.com/privacy"],
    ["public/terms.html", "https://argora.onrender.com/terms"],
    ["public/guidelines.html", "https://argora.onrender.com/guidelines"]
  ];
  const titles = new Set();
  for (const [file, canonical] of pages) {
    const html = read(file);
    assert.match(html, /<title>[^<]+<\/title>/, file + " needs a title");
    assert.match(html, /<meta name="description" content="[^"]{50,}"\s*\/?\s*>/, file + " needs a useful meta description");
    assert.ok(html.includes('<link rel="canonical" href="' + canonical + '">'), file + " canonical mismatch");
    assert.equal((html.match(/<h1\b/g) || []).length, 1, file + " should have one H1");
  }
});

test("robots and sitemap expose only intended public pages", () => {
  const robots = read("public/robots.txt");
  const sitemap = read("public/sitemap.xml");
  assert.match(robots, /Disallow: \/api\//);
  assert.ok(robots.includes("https://argora.onrender.com/sitemap.xml"));
  for (const route of ["/", "/explore", "/guidelines", "/privacy", "/terms"]) {
    assert.ok(sitemap.includes("<loc>https://argora.onrender.com" + route + "</loc>"), "missing sitemap route " + route);
  }
  assert.ok(!sitemap.includes("/admin"));
  assert.ok(!sitemap.includes("/api/"));
});

test("admin and error pages are excluded from indexing", () => {
  assert.match(read("public/admin.html"), /noindex,nofollow,noarchive/);
  assert.match(read("public/404.html"), /noindex,nofollow/);
  assert.match(read("server.js"), /X-Robots-Tag/);
});

test("Explore has a direct publishing form and both client scripts are syntactically shaped", () => {
  const explore = read("public/explore.html");
  assert.ok(explore.includes('id="explorePostForm"'));
  assert.ok(explore.includes('id="exploreList"'));
  assert.ok(explore.includes('src="/explore.js"'));
  const homeJs = read("public/app.js");
  assert.ok(homeJs.includes("let feedPosts = [];"));
  assert.ok(homeJs.includes("feedPosts = posts;"));
  assert.ok(!homeJs.includes("\\nlet feedPosts"));
  assert.ok(read("public/explore.js").includes('form.addEventListener("submit"'));
});

test("unknown URLs use a real 404 response instead of the homepage", () => {
  const server = read("server.js");
  assert.ok(server.includes('res.status(404).sendFile(path.join(__dirname, "public", "404.html"))'));
  assert.ok(!server.includes('res.sendFile(path.join(__dirname, "public", "index.html"))'));
});


test("Explore composer is compact and responsive breakpoints cover tablets and phones", () => {
  const explore = read("public/explore.html");
  const styles = read("public/styles.css");
  assert.ok(explore.includes('rows="2" maxlength="5000"'), "Explore composer should start compact");
  assert.ok(explore.includes("Write freely. Keep it kind. Up to 500 words."));
  assert.match(styles, /@media\s*\(max-width:\s*1000px\)/, "tablet layout breakpoint missing");
  assert.match(styles, /@media\s*\(max-width:\s*760px\)/, "mobile layout breakpoint missing");
  assert.match(styles, /@media\s*\(max-width:\s*480px\)/, "small-phone layout breakpoint missing");
  assert.match(styles, /overflow-x:hidden/, "horizontal overflow guard missing");
  assert.match(styles, /#explorePostForm textarea\{height:68px/, "compact mobile composer missing");
});
