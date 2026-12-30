const { useState, useEffect } = React;
const h = React.createElement;

const PLATFORMS = { Instagram: 2200, Facebook: 63206, LinkedIn: 3000, X: 280 };
const TONES = ["Friendly", "Professional", "Playful", "Bold"];
const SLOTS = [9, 13, 18]; // posting hours used by auto-schedule
const MODEL = "claude-sonnet-5-6";

const pad = n => String(n).padStart(2, "0");
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stamp = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function load() {
  try { return JSON.parse(localStorage.getItem("postpilot")) || []; } catch { return []; }
}

// First free slot in the future
function nextSlot(posts) {
  const taken = new Set(posts.map(p => p.time));
  for (let i = 0; ; i++) {
    for (const hour of SLOTS) {
      const d = addDays(new Date(), i);
      d.setHours(hour, 0, 0, 0);
      if (d > new Date() && !taken.has(stamp(d))) return stamp(d);
    }
  }
}

function demoCopy(topic, platform, tone) {
  const open = { Friendly: "Hey there!", Professional: "An update worth sharing:", Playful: "Guess what? 🎉", Bold: "Stop scrolling." }[tone];
  const tag = "#" + (topic.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 24) || "news");
  return [
    `${open} Let's talk about ${topic}. What would you like to know? ${tag}`,
    `${open} ${topic} is here. Tell us what you think in the comments. ${tag}`,
    `${open} Three reasons to care about ${topic}: it's useful, timely and made for you. ${tag}`
  ].map(t => t.slice(0, PLATFORMS[platform]));
}

async function aiCopy(key, topic, platform, tone) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      messages: [{ role: "user", content: `Write 3 different ${tone.toLowerCase()} ${platform} posts about: ${topic}. Each must be under ${Math.min(PLATFORMS[platform], 600)} characters and include hashtags. Do not invent prices or facts. Reply with only a JSON array of 3 strings.` }]
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `Request failed (${res.status})`);
  const text = data.content.filter(b => b.type === "text").map(b => b.text).join("");
  return JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
}

const Select = ({ label, value, onChange, options }) =>
  h("label", null, label,
    h("select", { value, onChange: e => onChange(e.target.value) },
      options.map(o => h("option", { key: o }, o))));

function Generator({ posts, addPost, notify }) {
  const [topic, setTopic] = useState("");
  const [platform, setPlatform] = useState("Instagram");
  const [tone, setTone] = useState("Friendly");
  const [key, setKey] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    if (!topic.trim()) return setError("Enter a topic first.");
    setBusy(true); setError("");
    try {
      const list = key ? await aiCopy(key, topic, platform, tone) : demoCopy(topic, platform, tone);
      setResults(list.map(text => ({ id: uid(), text, platform })));
    } catch (e) {
      setError(`Couldn't generate: ${e.message}. Check your key and connection, then try again.`);
    }
    setBusy(false);
  }

  const save = (r, status) => {
    if (r.text.length > PLATFORMS[r.platform]) return notify(`Too long for ${r.platform}. Shorten it first.`);
    addPost({ text: r.text, platform: r.platform, status, repeat: false, time: status === "scheduled" ? nextSlot(posts) : "" });
    setResults(results.filter(x => x.id !== r.id));
    notify(status === "scheduled" ? "Scheduled in the next free slot" : "Saved as draft");
  };

  return h("section", { className: "panel" },
    h("h2", null, "AI copy generator"),
    h("div", { className: "form" },
      h("label", { className: "wide" }, "What is the post about?",
        h("textarea", { value: topic, onChange: e => setTopic(e.target.value), placeholder: "Our new winter coffee menu" })),
      h(Select, { label: "Platform", value: platform, onChange: setPlatform, options: Object.keys(PLATFORMS) }),
      h(Select, { label: "Tone", value: tone, onChange: setTone, options: TONES }),
      h("label", null, "Anthropic API key (optional)",
        h("input", { type: "password", value: key, onChange: e => setKey(e.target.value), placeholder: "Blank = demo mode" })),
      h("button", { className: "primary wide", onClick: generate, disabled: busy }, busy ? "Writing…" : "Generate posts")),
    error && h("p", { role: "alert" }, error),
    results.map(r => h("div", { key: r.id, className: `item ${r.platform}` },
      h("textarea", { "aria-label": "Generated post", value: r.text, onChange: e => setResults(results.map(x => x.id === r.id ? { ...x, text: e.target.value } : x)) }),
      h("div", { className: "row" },
        h("span", { className: "muted" }, `${r.text.length}/${PLATFORMS[r.platform]}`),
        h("button", { className: "primary", onClick: () => save(r, "scheduled") }, "Schedule"),
        h("button", { onClick: () => save(r, "draft") }, "Save draft")))));
}

function Calendar({ posts, update }) {
  const [view, setView] = useState("month");
  const [cursor, setCursor] = useState(new Date());
  const month = view === "month";
  const first = month ? new Date(cursor.getFullYear(), cursor.getMonth(), 1) : cursor;
  const start = addDays(first, -first.getDay());
  const days = Array.from({ length: month ? 42 : 7 }, (_, i) => addDays(start, i));
  const move = n => setCursor(month ? new Date(cursor.getFullYear(), cursor.getMonth() + n, 1) : addDays(cursor, 7 * n));

  const drop = (e, d) => {
    e.preventDefault();
    const post = posts.find(p => p.id === e.dataTransfer.getData("text"));
    if (!post) return;
    const time = `${dayKey(d)}T${post.time.slice(11)}`;
    if (new Date(time) > new Date()) update(post.id, { time });
  };

  return h("section", { className: "panel" },
    h("div", { className: "row between" },
      h("h2", null, month ? cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" }) : `Week of ${start.toLocaleDateString()}`),
      h("div", { className: "row" },
        h("button", { onClick: () => move(-1) }, "Previous"),
        h("button", { onClick: () => setCursor(new Date()) }, "Today"),
        h("button", { onClick: () => move(1) }, "Next"),
        h("button", { className: "primary", onClick: () => setView(month ? "week" : "month") }, month ? "Show week" : "Show month"))),
    h("p", { className: "muted" }, "Drag a scheduled post to another future day to reschedule it."),
    h("div", { className: "calendar" },
      h("div", { className: `grid ${view}` },
        days.map(d => h("div", {
          key: dayKey(d),
          className: `day ${month && d.getMonth() !== cursor.getMonth() ? "other" : ""} ${dayKey(d) === dayKey(new Date()) ? "today" : ""}`,
          onDragOver: e => e.preventDefault(),
          onDrop: e => drop(e, d)
        },
          h("div", null, d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })),
          posts.filter(p => p.time.startsWith(dayKey(d))).sort((a, b) => a.time.localeCompare(b.time)).map(p =>
            h("div", { key: p.id, className: `chip ${p.platform}`, title: p.text, draggable: p.status === "scheduled", onDragStart: e => e.dataTransfer.setData("text", p.id) },
              `${p.status === "published" ? "✓ " : ""}${p.time.slice(11)} ${p.text}`)))))));
}

function Queue({ posts, update, remove, notify }) {
  const [filter, setFilter] = useState("all");
  const list = posts.filter(p => filter === "all" || p.status === filter)
    .sort((a, b) => a.time.localeCompare(b.time));

  return h("section", { className: "panel" },
    h("h2", null, "Post queue"),
    h(Select, { label: "Show", value: filter, onChange: setFilter, options: ["all", "draft", "scheduled", "published"] }),
    !list.length && h("p", null, "No posts here yet. Generate one in the AI writer."),
    list.map(p => h("div", { key: p.id, className: `item ${p.platform}` },
      h("strong", null, `${p.platform}, ${p.status}`),
      p.status === "published"
        ? h("p", null, p.text)
        : h("textarea", { "aria-label": "Post text", maxLength: PLATFORMS[p.platform], value: p.text, onChange: e => update(p.id, { text: e.target.value }) }),
      h("div", { className: "row" },
        p.status !== "published" && h("input", {
          type: "datetime-local", "aria-label": "Publish time", value: p.time, min: stamp(new Date()),
          onChange: e => {
            const time = e.target.value;
            if (time && new Date(time) <= new Date()) return notify("Pick a future time");
            update(p.id, { time, status: time ? "scheduled" : "draft" });
          }
        }),
        p.status !== "published" && h("label", { className: "row" },
          h("input", { type: "checkbox", checked: p.repeat, onChange: e => update(p.id, { repeat: e.target.checked }) }), "Repeat weekly"),
        h("button", { className: "danger", onClick: () => remove(p.id) }, "Delete")))));
}

function App() {
  const [posts, setPosts] = useState(load);
  const [tab, setTab] = useState("Dashboard");
  const [toast, setToast] = useState("");

  const notify = msg => { setToast(msg); setTimeout(() => setToast(""), 2500); };
  const addPost = p => setPosts(all => [...all, { ...p, id: uid() }]);
  const update = (id, change) => setPosts(all => all.map(p => p.id === id ? { ...p, ...change } : p));
  const remove = id => setPosts(all => all.filter(p => p.id !== id));

  useEffect(() => {
    try { localStorage.setItem("postpilot", JSON.stringify(posts)); } catch {}
  }, [posts]);

  // Automation: mark due posts as published (simulated) and queue weekly repeats
  useEffect(() => {
    const run = () => setPosts(all => {
      const now = new Date();
      const due = p => p.status === "scheduled" && new Date(p.time) <= now;
      if (!all.some(due)) return all;
      return all.flatMap(p => {
        if (!due(p)) return [p];
        const done = { ...p, status: "published", repeat: false };
        if (!p.repeat) return [done];
        let next = addDays(new Date(p.time), 7);
        while (next <= now) next = addDays(next, 7);
        return [done, { ...p, id: p.id + "r", time: stamp(next) }];
      });
    });
    run();
    const timer = setInterval(run, 15000);
    return () => clearInterval(timer);
  }, []);

  const count = s => posts.filter(p => p.status === s).length;
  const scheduleDrafts = () => {
    const next = [...posts];
    next.forEach((p, i) => {
      if (p.status === "draft") next[i] = { ...p, status: "scheduled", time: nextSlot(next) };
    });
    setPosts(next);
    notify("Drafts scheduled");
  };

  const shared = { posts, update, remove, addPost, notify };
  const views = {
    Dashboard: h(React.Fragment, null,
      h("section", { className: "panel stats" },
        ["draft", "scheduled", "published"].map(s => h("div", { key: s }, h("b", null, count(s)), `${s} posts`))),
      h("section", { className: "panel" },
        h("h2", null, "Automation"),
        h("p", null, "Fill the next free 9:00, 13:00 and 18:00 slots with your drafts."),
        h("button", { className: "primary", onClick: scheduleDrafts, disabled: !count("draft") }, "Schedule all drafts")),
      h(Queue, shared)),
    "AI writer": h(Generator, shared),
    Calendar: h(Calendar, shared),
    Queue: h(Queue, shared)
  };

  return h("div", { className: "app" },
    h("nav", null, Object.keys(views).map(v =>
      h("button", { key: v, className: tab === v ? "on" : "", onClick: () => setTab(v) }, v))),
    h("main", null, h("h1", null, `PostPilot: ${tab}`), views[tab]),
    toast && h("div", { className: "toast", role: "status" }, toast));
}

ReactDOM.createRoot(document.getElementById("root")).render(h(App));
