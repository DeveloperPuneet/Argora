require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === "production";

app.disable("x-powered-by");
// Render forwards the original client address through one trusted proxy hop.
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "12kb" }));
// Keep machine endpoints and the moderation console out of search indexes.
app.use((req, res, next) => {
  if (req.path.startsWith("/api/") || req.path === "/admin" || req.path === "/admin.html") {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  next();
});
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

const postLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false, message: { error: "Too many posts. Please try again later." } });
const reportLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });
const generalLimiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false });
app.use("/api", generalLimiter);

const postSchema = new mongoose.Schema({
  title: { type: String, trim: true, maxlength: 100, default: "" },
  body: { type: String, required: true, trim: true, maxlength: 5000 },
  topic: { type: String, trim: true, maxlength: 40, default: "Open debate" },
  votes: { agree: { type: Number, default: 0 }, disagree: { type: Number, default: 0 } },
  status: { type: String, enum: ["pending", "published", "removed"], default: "published", index: true },
  reports: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, index: true }
});
postSchema.index({ createdAt: -1 });
const Post = mongoose.model("Post", postSchema);

const reportSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
  reason: { type: String, maxlength: 500, default: "Other" },
  createdAt: { type: Date, default: Date.now }
});
const Report = mongoose.model("Report", reportSchema);

const voteSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
  voterId: { type: String, required: true },
  choice: { type: String, enum: ["agree", "disagree"], required: true },
  createdAt: { type: Date, default: Date.now }
});
voteSchema.index({ post: 1, voterId: 1 }, { unique: true });
const Vote = mongoose.model("Vote", voteSchema);

function getVoterId(req, res) {
  const cookie = (req.headers.cookie || "").split(";").map(part => part.trim()).find(part => part.startsWith("argora_voter="));
  const existing = cookie ? cookie.slice("argora_voter=".length) : "";
  if (/^[a-f0-9]{64}$/.test(existing)) return existing;
  const voterId = require("crypto").randomBytes(32).toString("hex");
  res.cookie("argora_voter", voterId, {
    httpOnly: true, secure: isProd, sameSite: "lax", path: "/", maxAge: 365 * 24 * 60 * 60 * 1000
  });
  return voterId;
}

function wordCount(value) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}
function cleanText(value) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001F\u007F]/g, "").trim() : "";
}
function requireAdmin(req, res, next) {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!process.env.ADMIN_TOKEN || !token || token.length !== process.env.ADMIN_TOKEN.length ||
      !require("crypto").timingSafeEqual(Buffer.from(token), Buffer.from(process.env.ADMIN_TOKEN))) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  next();
}

app.get("/api/health", (_req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 ? "connected" : "connecting" }));

app.get("/api/posts", async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 60);
    const posts = await Post.aggregate([
      { $match: { status: "published" } },
      { $sample: { size: limit } },
      { $project: { body: 1, votes: 1, createdAt: 1 } }
    ]);
    const voterId = getVoterId(req, res);
    const existingVotes = await Vote.find({ voterId, post: { $in: posts.map(post => post._id) } }).select("post choice").lean();
    const voteByPost = new Map(existingVotes.map(vote => [String(vote.post), vote.choice]));
    res.json({ posts: posts.map(post => ({ ...post, myVote: voteByPost.get(String(post._id)) || null })) });
  } catch (err) { console.error(err); res.status(503).json({ error: "The feed is temporarily unavailable." }); }
});

app.post("/api/posts", postLimiter, async (req, res) => {
  try {
    // Honeypot field should remain empty; real users never see it.
    if (cleanText(req.body.website)) return res.status(400).json({ error: "Unable to submit this post." });
    const title = "";
    const body = cleanText(req.body.body);
    const topic = "Just sharing";
    const words = wordCount(body);
    if (body.length < 10 || words > 500) return res.status(400).json({ error: "Your post must be at least 10 characters and no more than 500 words." });
    if (/(https?:\/\/\S+\s*){4,}/i.test(body)) return res.status(400).json({ error: "Please remove excessive links." });
    const post = await Post.create({ title, body, topic });
    res.status(201).json({ post: { _id: post._id, body: post.body, votes: post.votes, createdAt: post.createdAt } });
  } catch (err) { console.error(err); res.status(503).json({ error: "Could not publish right now. Please try again." }); }
});

app.post("/api/posts/:id/vote", async (req, res) => {
  const choice = req.body.choice;
  if (!["agree", "disagree"].includes(choice)) return res.status(400).json({ error: "Choose agree or disagree." });
  try {
    const voterId = getVoterId(req, res);
    const post = await Post.findOne({ _id: req.params.id, status: "published" }).select("votes");
    if (!post) return res.status(404).json({ error: "Post not found." });
    try {
      await Vote.create({ post: post._id, voterId, choice });
    } catch (err) {
      if (err.code === 11000) {
        const previous = await Vote.findOne({ post: post._id, voterId }).select("choice");
        const latest = await Post.findById(post._id).select("votes");
        return res.status(409).json({ error: "You have already voted on this post.", votes: latest.votes, myVote: previous?.choice || null });
      }
      throw err;
    }
    const updated = await Post.findOneAndUpdate({ _id: post._id, status: "published" }, { $inc: { ["votes." + choice]: 1 } }, { new: true, projection: { votes: 1 } });
    if (!updated) {
      await Vote.deleteOne({ post: post._id, voterId });
      return res.status(404).json({ error: "Post not found." });
    }
    res.json({ votes: updated.votes, myVote: choice });
  } catch (err) {
    if (err.name === "CastError") return res.status(400).json({ error: "Invalid post." });
    console.error(err);
    res.status(503).json({ error: "Could not record your vote. Please try again." });
  }
});

app.post("/api/posts/:id/report", reportLimiter, async (req, res) => {
  const reason = cleanText(req.body.reason).slice(0, 200) || "Other";
  try {
    const post = await Post.findOneAndUpdate({ _id: req.params.id, status: "published" }, { $inc: { reports: 1 } }, { new: true });
    if (!post) return res.status(404).json({ error: "Post not found." });
    await Report.create({ post: post._id, reason });
    if (post.reports >= 5) await Post.updateOne({ _id: post._id }, { $set: { status: "pending" } });
    res.json({ ok: true, message: "Thanks. Your report has been received." });
  } catch { res.status(400).json({ error: "Could not submit report." }); }
});

app.get("/api/admin/posts", requireAdmin, async (_req, res) => {
  const posts = await Post.find({ status: { $in: ["pending", "published"] } }).sort({ reports: -1, createdAt: -1 }).limit(100).lean();
  res.json({ posts });
});
app.patch("/api/admin/posts/:id", requireAdmin, async (req, res) => {
  const status = req.body.status;
  if (!["published", "removed"].includes(status)) return res.status(400).json({ error: "Invalid moderation action." });
  try {
    const post = await Post.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!post) return res.status(404).json({ error: "Post not found." });
    res.json({ ok: true, status: post.status });
  } catch { res.status(400).json({ error: "Invalid post." }); }
});

app.get("/explore", (_req, res) => res.sendFile(path.join(__dirname, "public", "explore.html")));
app.get("/privacy", (_req, res) => res.sendFile(path.join(__dirname, "public", "privacy.html")));
app.get("/terms", (_req, res) => res.sendFile(path.join(__dirname, "public", "terms.html")));
app.get("/guidelines", (_req, res) => res.sendFile(path.join(__dirname, "public", "guidelines.html")));
app.get("/admin", (_req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));
app.use((_req, res) => res.status(404).sendFile(path.join(__dirname, "public", "404.html")));

async function start() {
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is missing. Add it to your environment before starting Argora.");
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  console.log("MongoDB connected");
  app.listen(PORT, () => console.log("Argora listening on port " + PORT));
}
start().catch(err => { console.error("Startup failed:", err.message); process.exit(1); });
