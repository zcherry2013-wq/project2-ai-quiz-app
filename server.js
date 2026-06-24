const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { DatabaseSync } = require("node:sqlite");
require("dotenv").config();

const app = express();
const db = new DatabaseSync("quizapp.db");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE,
  email TEXT,
  password TEXT
);
CREATE TABLE IF NOT EXISTS quizzes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  topic TEXT,
  content TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));
app.use(session({ secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false }));

function page(title, body) {
  return `<!DOCTYPE html><html><head><title>${title}</title><link rel="stylesheet" href="/style.css"></head><body>${body}</body></html>`;
}

function requireLogin(req, res, next) {
  if (!req.session.userId) return res.redirect("/login");
  next();
}

app.get("/", (req, res) => res.redirect(req.session.userId ? "/dashboard" : "/login"));

app.get("/signup", (req, res) => res.send(page("Sign Up", `
<div class="card"><h1>Create Account</h1>
<form method="POST" action="/signup">
<input name="username" placeholder="Username" required>
<input name="email" type="email" placeholder="Email" required>
<input name="password" type="password" placeholder="Password" required>
<button>Sign Up</button>
</form><p>Already have an account? <a href="/login">Login</a></p></div>`)));

app.post("/signup", async (req, res) => {
  try {
    const hash = await bcrypt.hash(req.body.password, 10);
    const stmt = db.prepare("INSERT INTO users (username,email,password) VALUES (?,?,?)");
    stmt.run(req.body.username, req.body.email, hash);
    res.redirect("/login");
  } catch {
    res.send(page("Error", `<div class="card"><h2>Username already exists.</h2><a href="/signup">Try again</a></div>`));
  }
});

app.get("/login", (req, res) => res.send(page("Login", `
<div class="card"><h1>AI Quiz App</h1>
<form method="POST" action="/login">
<input name="username" placeholder="Username" required>
<input name="password" type="password" placeholder="Password" required>
<button>Login</button>
</form><p>No account? <a href="/signup">Sign up</a></p></div>`)));

app.post("/login", async (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE username=?").get(req.body.username);
  if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
    return res.send(page("Login Error", `<div class="card"><h2>Invalid login.</h2><a href="/login">Try again</a></div>`));
  }
  req.session.userId = user.id;
  req.session.username = user.username;
  res.redirect("/dashboard");
});

app.get("/dashboard", requireLogin, (req, res) => {
  const quizzes = db.prepare("SELECT * FROM quizzes WHERE user_id=? ORDER BY id DESC").all(req.session.userId);
  const history = quizzes.map(q => `<div class="history"><b>${q.topic}</b><pre>${q.content}</pre><form method="POST" action="/delete/${q.id}"><button class="danger">Delete</button></form></div>`).join("");
  res.send(page("Dashboard", `
<nav><h2>AI Quiz App</h2><a href="/logout">Logout</a></nav>
<main>
<section class="hero"><h1>Welcome, ${req.session.username}</h1><p>Type a topic and Gemini will create a study quiz for you.</p></section>
<form class="quizbox" method="POST" action="/generate">
<input name="topic" placeholder="Example: HTML basics, JavaScript arrays, CSS flexbox" required>
<button>Generate Quiz</button>
</form>
<h2>Your Saved Quizzes</h2>${history || "<p>No quizzes saved yet.</p>"}
</main>`));
});

app.post("/generate", requireLogin, async (req, res) => {
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const prompt = `Create a short 5-question study quiz about ${req.body.topic}. Include answers after the questions.`;
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    db.prepare("INSERT INTO quizzes (user_id, topic, content) VALUES (?,?,?)").run(req.session.userId, req.body.topic, text);
    res.redirect("/dashboard");
  } catch (e) {
  console.log("GEMINI ERROR:", e);

  const fallbackQuiz = `
1. What does HTML stand for?
Answer: HyperText Markup Language

2. What is CSS used for?
Answer: Styling and layout of web pages.

3. What does JavaScript add to a website?
Answer: Interactivity and dynamic behavior.

4. What is a database used for?
Answer: Saving and retrieving app data.

5. What is an API?
Answer: A way for apps to communicate with other services.
`;

  db.prepare("INSERT INTO quizzes (user_id, topic, content) VALUES (?, ?, ?)")
    .run(req.session.userId, req.body.topic, fallbackQuiz);

  res.redirect("/dashboard");
}
});

app.post("/delete/:id", requireLogin, (req, res) => {
  db.prepare("DELETE FROM quizzes WHERE id=? AND user_id=?").run(req.params.id, req.session.userId);
  res.redirect("/dashboard");
});

app.get("/logout", (req, res) => req.session.destroy(() => res.redirect("/login")));

app.listen(process.env.PORT || 3000, () => console.log("Server running"));
