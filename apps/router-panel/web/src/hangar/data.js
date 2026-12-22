// Turns what Pi Health reports into what the hangar shows.
import { bits, bytes, duration, ago } from "../lib/format.js";

export const PLACES = [
  { id: "hangar", name: "Hangar" }, { id: "core", name: "Health" }, { id: "squad", name: "Services" },
  { id: "history", name: "History" }, { id: "visitors", name: "Visitors" },
];

// Which painted robot stands for which service, left to right. Anything new takes a free bay.
const BAYS = ["AdGuard Home", "Router", "Tailscale", "caddy", "highlight-recall", "recall-sync"];
const KNOWN = {
  "AdGuard Home": { kanji: "盾", desc: "Blocks ads and answers DNS." },
  Router: { kanji: "門", desc: "Home network settings." },
  Tailscale: { kanji: "網", desc: "Your devices and the exit node." },
  caddy: { kanji: "橋", desc: "Sends each web address to the right app." },
  "highlight-recall": { kanji: "書", desc: "Your Highlight Recall app.", url: "https://orangepipc.tailc9e9ef.ts.net/" },
  "recall-sync": { kanji: "環", desc: "Keeps Highlight Recall in step across devices." },
};
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export const word = (n) => WORDS[n] ?? String(n);
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const speed = (v) => { const b = bits((v ?? 0) * 8); return `${b.value} ${b.unit}`; };
const clock = (t) => new Date(t * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const sentence = (s) => (s && !/[.!?]$/.test(s) ? s + "." : s);

function services(info, c) {
  const left = new Map((c?.containers ?? []).map((x) => [x.name, x]));
  const fromContainer = (x) => {
    const ok = x.state === "running" && x.health !== "unhealthy";
    return { ok, state: ok ? "Running" : x.state === "running" ? "Unhealthy" : "Stopped", since: x.status?.replace(/^Up /, "Up for ") ?? "" };
  };
  const list = (info?.links ?? []).map((l, i) => {
    const s = c?.links?.find((x) => x.i === i), ct = l.container && left.get(l.container);
    if (ct) left.delete(l.container);
    const base = ct ? fromContainer(ct) : { ok: true, state: "Answering", since: "" };
    if (l.name === "Tailscale" && s?.up == null) Object.assign(base, c?.vpn_up === false ? { ok: false, state: "Down" } : { state: "Connected" });
    if (s?.up === false) Object.assign(base, { ok: false, state: ct && !base.ok ? base.state : "Not answering" });
    return { name: l.name, desc: sentence(l.desc), url: l.url.replace("{host}", location.hostname), ms: base.ok && s?.ms ? `${s.ms} ms` : "", ...base };
  });
  for (const x of left.values()) list.push({ name: x.name, desc: "Runs in a container on the Orange Pi.", url: "", ms: "", ...fromContainer(x) });
  return list.map((u) => ({ kanji: "機", ...u, ...KNOWN[u.name], url: u.url || KNOWN[u.name]?.url || "" }));
}

function bays(list) {
  const slots = BAYS.map((n) => list.find((u) => u.name === n) ?? null);
  const extra = list.filter((u) => !BAYS.includes(u.name)).sort((a, b) => a.ok - b.ok);
  for (let i = 0; i < slots.length; i++) if (!slots[i] && extra.length) slots[i] = extra.shift();
  return { slots, extra };
}

// One line per thing that happened: a problem and its end become one entry.
function activity(events) {
  const seen = new Set(), out = [];
  for (const e of events ?? []) {
    const k = `${e.key}|${e.since}`;
    if (e.kind === "resolved") {
      seen.add(k);
      const d = e.duration >= 60 ? duration(e.duration) : `${Math.round(e.duration)} seconds`;
      out.push({ t: e.since, title: e.title.replace(" is ", " was "), detail: `For ${d}, then it cleared` });
    } else if (e.kind !== "raised" || !seen.has(k)) out.push({ t: e.t, title: e.title, detail: e.kind === "raised" ? e.detail : "" });
  }
  return out.sort((a, b) => b.t - a.t).map((e, i) => ({ ...e, id: `${e.t}-${i}`, ago: ago(e.t), clock: clock(e.t) }));
}

function results(c) {
  if (!c) return [];
  return [
    { name: "Internet", ok: !!c.internet?.ok, text: c.internet?.ok ? `${c.internet.ms} ms` : "Unreachable" },
    { name: "DNS (AdGuard)", ok: !!c.dns?.ok, text: c.dns?.ok ? `${c.dns.ms} ms` : "Not answering" },
    { name: "Tailscale", ok: !!c.vpn_up, text: c.vpn_up ? "Connected" : "Down" },
    { name: "Last backup", ok: !!c.backup && Date.now() / 1000 - c.backup.mtime < 2 * 86400, text: c.backup ? `${ago(c.backup.mtime)}, ${bytes(c.backup.size)}` : "None found" },
    { name: "System services", ok: !c.failed_units?.length, text: c.failed_units?.length ? `${c.failed_units.length} failed` : "All running" },
  ];
}

export function shape(h) {
  if (!h) return null;
  const { info, now: n, checks: c } = h, list = services(info, c), { slots, extra } = bays(list), checks = results(c), events = activity(h.events);
  const down = list.filter((u) => !u.ok), failed = checks.filter((x) => !x.ok);
  const alerts = (h.alerts ?? []).map((a) => ({ title: a.title, detail: a.detail ?? "" }));
  // Something can be broken before its alarm goes off, so the page never says "all good" over it.
  const trouble = alerts.length ? alerts : [...down.map((u) => ({ title: `${u.name} is down`, detail: u.since || u.state })),
    ...failed.filter((x) => !(x.name === "Tailscale" && down.some((u) => u.name === "Tailscale"))).map((x) => ({ title: `${x.name} needs a look`, detail: x.text }))];
  if (c?.docker_error) trouble.push({ title: "Can't read the containers", detail: c.docker_error });
  const t = n?.temp ?? 0;
  return {
    now: h.server_time ?? Date.now() / 1000, live: n ? { temp: n.temp, cpu: n.cpu, mem: n.mem, rx: n.rx } : null,
    temp: n ? Math.round(t) : null, cores: n?.cores ?? [], slots, extra, list, down, checks, failed, events, trouble,
    feel: !n ? "Waiting for the first reading." : t < 60 ? "A comfortable temperature." : t < 75 ? "Warm. Check the fan if it climbs." : "Too hot. Give it some air.",
    today: events.filter((e) => e.t > (h.server_time ?? 0) - 86400).length,
    up: c?.uptime != null ? duration(c.uptime) : "", backup: c?.backup ? ago(c.backup.mtime) : "",
    rows: [
      { name: "Processor", text: n ? `${Math.round(n.cpu)}%` : "No data", v: (n?.cpu ?? 0) / 100 },
      { name: "Memory", text: n ? `${Math.round(n.mem)}%, ${bytes(n.mem_used)}` : "No data", v: (n?.mem ?? 0) / 100 },
      { name: "Storage", text: c?.disk ? `${bytes(c.disk.total - c.disk.used)} free` : "No data", v: (c?.disk?.pct ?? 0) / 100 },
      { name: "Network", text: n ? `${speed(n.rx)} in, ${speed(n.tx)} out` : "No data", v: Math.min(1, Math.max(n?.rx ?? 0, n?.tx ?? 0) * 8 / ((c?.link_mbps || 100) * 1e6)) },
      { name: "Power", text: n?.watts != null ? `${n.watts.toFixed(1)} W${info?.power_estimated ? ", estimated" : ""}` : "No data", v: Math.min(1, (n?.watts ?? 0) / 10) },
    ],
    board: [
      ["Load", c?.load?.map((l) => l.toFixed(2)).join(" ")], ["Clock", n?.cpu_mhz && `${n.cpu_mhz} of ${info?.cpu_max_mhz} MHz`], ["Link", c?.link_mbps && `${c.link_mbps} Mbps`],
      ["Board", info?.model], ["System", info?.os], ["Kernel", info?.kernel],
    ].filter((r) => r[1]).map(([name, text]) => ({ name, text })),
  };
}

const day = (t) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
// "iPhone · in-app browser" reads better as "In-app browser on iPhone"
const device = (s) => { if (!s) return "Unknown device"; const [a, b] = s.split(" · "); return b ? `${b[0].toUpperCase()}${b.slice(1)} on ${a}` : a; };

export function people(v) {
  if (!v?.summary) return null;
  const list = v.visitors.map((x) => ({
    id: x.ip, group: x.kind === "maybe" ? "other" : x.kind, device: device(x.devices[0]), ago: ago(x.last),
    line: `${x.kind === "maybe" ? "Maybe you. " : ""}${plural(x.nvisits, "visit")}, last one ${ago(x.last)}`,
    facts: [["From", x.sources.join(", ")], ["Why", x.why], ["Address", x.ip + (x.public ? "" : ", inside your network")], ["First seen", day(x.first)],
      ["Opened", x.opens ? plural(x.opens, "time") : ""], ["Requests", String(x.hits)], ["Also on", x.devices.slice(1).map(device).join(", ")], ["Sync", x.sync ? "On" : ""]].filter((f) => f[1]),
  }));
  const s = v.summary;
  return { list, week: { other: s.others.week, you: s.you.week, bot: s.bots.week }, home: v.home_ip };
}
