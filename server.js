const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Required headers for SharedArrayBuffer (Stockfish WASM threading)
// Must be before static middleware
app.use((req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  if (req.url.endsWith(".wasm")) {
    res.setHeader("Content-Type", "application/wasm");
  }
  next();
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Chess server running on http://localhost:${PORT}`);
});
