
// Put your Render address here, with no slash at the end
const API_URL = "https://knowwise-ai-backend.onrender.com";
const KEY = "knowwise";
const $ = id => document.getElementById(id);
let db = { papers: [], chats: [], name: "Researcher", dark: false, paper: null, chat: null };
try { Object.assign(db, JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
let view = "dashboard", busy = false;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { $("notice").textContent = "Browser storage is full or blocked. Changes were not saved."; }
}
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn) {
  const b = el("button", text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function row(title, info, actions) {
  const r = el("div", "", "row"), a = el("div", "", "actions");
  actions.forEach(x => a.append(button(x[0], x[1])));
  r.append(el("h2", title), el("p", info), a);
  $("content").append(r);
}
const empty = text => $("content").append(el("p", text, "muted"));
const paperById = id => db.papers.find(p => p.id === id);

function go(v) {
  view = v;
  $("search").value = "";
  $("notice").textContent = "";
  document.body.classList.remove("open");
  render();
  scrollTo(0, 0);
}
function openChat(c) {
  db.chat = c.id;
  db.paper = c.paper;
  save();
  go("chat");
}
function choose(p) {
  db.paper = p.id;
  db.chat = null;
  save();
  go("chat");
}

function paperRow(p) {
  const info = [p.status, p.date, p.size, p.pages ? p.pages + " pages" : "", p.folder].filter(Boolean).join(", ");
  const actions = [
    [p.saved ? "Remove bookmark" : "Bookmark", () => { p.saved = !p.saved; save(); render(); }],
    ["Set folder", () => {
      const f = prompt("Folder name", p.folder || "");
      if (f !== null) { p.folder = f.trim(); save(); render(); }
    }],
    ["Remove", () => {
      if (!confirm("Remove this paper from this device? The server copy is not deleted.")) return;
      db.papers = db.papers.filter(x => x !== p);
      if (db.paper === p.id) db.paper = db.chat = null;
      save(); render();
    }]
  ];
  if (p.status === "Ready") actions.unshift(["Ask this paper", () => choose(p)]);
  row(p.name, info, actions);
}
function chatRow(c) {
  row(c.title, new Date(c.at).toLocaleString(), [
    ["Open", () => openChat(c)],
    ["Delete", () => {
      if (!confirm("Delete this conversation?")) return;
      db.chats = db.chats.filter(x => x !== c);
      if (db.chat === c.id) db.chat = null;
      save(); render();
    }]
  ]);
}

function render() {
  const box = $("content"), q = $("search").value.toLowerCase();
  box.textContent = "";
  const titles = { dashboard: "Welcome, " + db.name, chat: "Research chat", papers: "Research papers", history: "Chat history", library: "My library", bookmarks: "Bookmarks", settings: "Settings" };
  $("title").textContent = titles[view];
  $("profile").textContent = db.name;
  document.documentElement.classList.toggle("dark", db.dark);
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === view));
  $("tools").hidden = view === "chat" || view === "settings";
  $("filter").hidden = !["papers", "library"].includes(view);
  $("ask").hidden = view !== "chat";

  let papers = db.papers.filter(p => (p.name + " " + (p.folder || "")).toLowerCase().includes(q));
  const chats = db.chats.filter(c => (c.title + c.messages.map(m => m.text).join(" ")).toLowerCase().includes(q)).sort((a, b) => b.at - a.at);

  if (view === "dashboard") {
    const stats = el("div", "", "stats");
    const questions = db.chats.reduce((n, c) => n + c.messages.filter(m => m.role === "user").length, 0);
    [["Papers", db.papers.length], ["Chats", db.chats.length], ["Questions", questions]].forEach(s => {
      const d = el("div", s[0]);
      d.prepend(el("b", String(s[1])));
      stats.append(d);
    });
    box.append(stats, el("h2", "Recent papers"));
    papers.slice(-3).reverse().forEach(paperRow);
    if (!papers.length) empty("Upload a PDF to begin.");
    box.append(el("h2", "Recent conversations"));
    chats.slice(0, 3).forEach(chatRow);
    if (!chats.length) empty("Your questions will appear here.");
  } else if (view === "history") {
    chats.forEach(chatRow);
    if (!chats.length) empty("No conversations found.");
  } else if (view === "settings") {
    row("Profile", db.name, [["Change name", () => {
      const n = prompt("Your name", db.name);
      if (n && n.trim()) { db.name = n.trim(); save(); render(); }
    }]]);
    row("Appearance", db.dark ? "Dark" : "Light", [["Switch theme", () => { db.dark = !db.dark; save(); render(); }]]);
    row("Chat history", "Stored only in this browser.", [["Clear history", () => {
      if (confirm("Delete all conversations?")) { db.chats = []; db.chat = null; save(); render(); }
    }]]);
    row("About", "KnowWise AI by DOM Tech. Research smarter. Discover more.", []);
  } else if (view === "chat") {
    const p = paperById(db.paper), c = db.chats.find(x => x.id === db.chat);
    if (!p) return row("No paper selected", "Choose or upload a paper first.", [["Choose a paper", () => go("papers")]]);
    empty("Paper: " + p.name);
    (c ? c.messages : []).forEach(m => {
      const d = el("div", m.text, "msg " + m.role);
      (m.sources || []).forEach(s => d.append(el("div", "Page " + s.page + ": " + s.text, "source")));
      if (m.role === "assistant") {
        const copy = button("Copy", () => navigator.clipboard.writeText(m.text).then(() => copy.textContent = "Copied", () => copy.textContent = "Copy failed"));
        d.append(el("br"), copy);
      }
      box.append(d);
    });
    if (busy) empty("Searching the paper…");
  } else {
    const f = $("filter").value;
    if (view === "bookmarks") papers = papers.filter(p => p.saved);
    else if (f) papers = papers.filter(p => p.status === f);
    if (view === "library") papers.sort((a, b) => (a.folder || "").localeCompare(b.folder || ""));
    papers.forEach(paperRow);
    if (!papers.length) empty("No papers here yet.");
  }
}

async function api(path, options) {
  if (!API_URL) throw new Error("Set API_URL at the top of script.js.");
  const res = await fetch(API_URL + path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Server error " + res.status);
  return data;
}

$("file").onchange = async e => {
  const files = [...e.target.files];
  e.target.value = "";
  go("papers");
  for (const file of files) {
    const p = { id: Date.now() + Math.random(), name: file.name, status: "Uploading", date: new Date().toLocaleDateString(), size: (file.size / 1048576).toFixed(1) + " MB" };
    db.papers.push(p);
    render();
    try {
      const body = new FormData();
      body.append("file", file);
      const data = await api("/upload", { method: "POST", body });
      Object.assign(p, { filename: data.filename, pages: data.pages, status: "Ready" });
    } catch (err) {
      p.status = "Failed";
      $("notice").textContent = file.name + ": " + err.message;
    }
    save();
    render();
  }
};

$("ask").onsubmit = async e => {
  e.preventDefault();
  const question = $("question").value.trim(), p = paperById(db.paper);
  if (busy || !question || !p) return;
  let c = db.chats.find(x => x.id === db.chat);
  if (!c) {
    c = { id: Date.now(), title: question.slice(0, 60), paper: p.id, messages: [] };
    db.chats.push(c);
    db.chat = c.id;
  }
  c.at = Date.now();
  c.messages.push({ role: "user", text: question });
  $("question").value = "";
  busy = true;
  $("notice").textContent = "";
  save();
  render();
  try {
    const data = await api("/ask-uploaded", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: p.filename, question }) });
    c.messages.push({ role: "assistant", text: data.answer, sources: data.sources });
  } catch (err) {
    $("notice").textContent = err.message;
  }
  busy = false;
  save();
  render();
};

document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => go(b.dataset.view));
$("newChat").onclick = () => { db.chat = null; save(); go("chat"); };
$("menu").onclick = () => document.body.classList.add("open");
$("shade").onclick = () => document.body.classList.remove("open");
$("upload").onclick = () => $("file").click();
$("search").oninput = $("filter").onchange = render;

// An upload cut off by a refresh cannot resume
db.papers.forEach(p => { if (p.status === "Uploading") p.status = "Failed"; });
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");


let uploadedFilename = "";
let uploadedFiles = [];
let chatHistory = [];
let currentChat = [];

// SIDEBAR

function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");

    sidebar.classList.toggle("active");
    overlay.classList.toggle("active");
}

function closeSidebar() {
    document.getElementById("sidebar").classList.remove("active");
    document.getElementById("sidebarOverlay").classList.remove("active");
}

// PAGE NAVIGATION

function showPage(page, button) {

    const pages = {
        dashboard: "dashboardPage",
        research: "researchPage",
        history: "historyPage"
    };

    const pageId = pages[page];

    if (!pageId) {
        alert("Page not defined: " + page);
        return;
    }

    const selectedPage = document.getElementById(pageId);

    if (!selectedPage) {
        alert("HTML section missing: " + pageId);
        return;
    }

    document.querySelectorAll(".page").forEach(function(section) {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(function(item) {
        item.classList.remove("active");
    });

    selectedPage.classList.add("active");

    if (button) {
        button.classList.add("active");
    }

    closeSidebar();
}

// NEW CHAT

function newChat() {
    const chat = document.getElementById("chatMessages");
    const input = document.getElementById("userQuestion");

    if (currentChat.length > 0) {
        chatHistory.push({
            date: new Date().toLocaleString(),
            messages: [...currentChat]
        });

        updateHistory();
    }

    currentChat = [];
    chat.innerHTML = "";
    input.value = "";

    showPage("dashboard",
        document.querySelector(".nav-item")
    );
}

// PDF UPLOAD

async function showFiles(input) {
    const fileList = document.getElementById("fileList");

    fileList.innerHTML = "";

    for (const file of input.files) {

        if (file.type !== "application/pdf" &&
            !file.name.toLowerCase().endsWith(".pdf")) {
            alert("Please select PDF files only.");
            continue;
        }

        const item = document.createElement("p");
        item.textContent = "Uploading: " + file.name;
        fileList.appendChild(item);

        try {
            if (!API_URL) {
                throw new Error("Backend URL is not configured yet.");
            }

            const formData = new FormData();
            formData.append("file", file);

            const response = await fetch(API_URL + "/upload", {
                method: "POST",
                body: formData
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Upload failed");
            }

            uploadedFilename = data.filename;

            uploadedFiles.push({
                name: file.name,
                filename: data.filename
            });

            item.textContent = "✓ Uploaded: " + file.name;

            updateLibrary();
            updateResearch();

        } catch (error) {
            item.textContent = "Upload error: " + error.message;
        }
    }

    input.value = "";
}

// UPDATE LIBRARY

function updateLibrary() {
    const library = document.getElementById("library");

    library.innerHTML = "";

    if (uploadedFiles.length === 0) {
        library.textContent = "No papers uploaded yet";
        return;
    }

    uploadedFiles.forEach(function(file) {
        const item = document.createElement("div");

        item.className = "library-item";
        item.textContent = "📄 " + file.name;

        library.appendChild(item);
    });
}

// UPDATE RESEARCH PAPERS

function updateResearch() {
    const list = document.getElementById("researchList");

    list.innerHTML = "";

    if (uploadedFiles.length === 0) {
        list.textContent = "No research papers uploaded yet.";
        return;
    }

    uploadedFiles.forEach(function(file) {
        const item = document.createElement("div");

        item.className = "message";
        item.textContent = "📄 " + file.name;

        list.appendChild(item);
    });
}

// SEND MESSAGE

async function sendMessage() {
    const input = document.getElementById("userQuestion");
    const chat = document.getElementById("chatMessages");

    const question = input.value.trim();

    if (!question) {
        alert("Please enter your question.");
        return;
    }

    if (!uploadedFilename) {
        alert("Please upload a PDF first.");
        return;
    }

    const message = document.createElement("div");
    message.className = "message";
    message.textContent = "You: " + question;

    chat.appendChild(message);

    currentChat.push({
        role: "user",
        text: question
    });

    input.value = "";

    const loading = document.createElement("div");
    loading.className = "message";
    loading.textContent = "KnowWise AI is thinking...";

    chat.appendChild(loading);

    try {
        if (!API_URL) {
            throw new Error("Backend URL is not configured yet.");
        }

        const response = await fetch(API_URL + "/ask-uploaded", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                filename: uploadedFilename,
                question: question
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Question failed");
        }

        loading.textContent = "KnowWise AI: " + data.answer;

        currentChat.push({
            role: "assistant",
            text: data.answer
        });

        if (data.source) {
            const source = document.createElement("div");
            source.className = "message";
            source.textContent = "Source: " + data.source;

            chat.appendChild(source);
        }

    } catch (error) {
        loading.textContent = "Error: " + error.message;
    }

    chat.scrollTop = chat.scrollHeight;
}

// CHAT HISTORY

function updateHistory() {
    const history = document.getElementById("historyList");

    history.innerHTML = "";

    if (chatHistory.length === 0) {
        history.textContent = "No previous conversations yet.";
        return;
    }

    chatHistory.forEach(function(conversation, index) {
        const item = document.createElement("div");

        item.className = "message";
        item.style.cursor = "pointer";

        item.textContent =
            "Conversation " + (index + 1) +
            " - " + conversation.date;

        item.onclick = function() {
            restoreChat(index);
        };

        history.appendChild(item);
    });
}

// RESTORE CHAT

function restoreChat(index) {
    const conversation = chatHistory[index];

    if (!conversation) return;

    currentChat = [...conversation.messages];

    const chat = document.getElementById("chatMessages");
    chat.innerHTML = "";

    currentChat.forEach(function(message) {
        const item = document.createElement("div");

        item.className = "message";

        item.textContent =
            (message.role === "user" ? "You: " : "KnowWise AI: ") +
            message.text;

        chat.appendChild(item);
    });

    showPage("dashboard",
        document.querySelector(".nav-item")
    );
}

// ENTER KEY

document.getElementById("userQuestion").addEventListener(
    "keydown",
    function(event) {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            sendMessage();
        }
    }
);
