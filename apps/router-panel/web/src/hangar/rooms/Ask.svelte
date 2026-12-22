<script>
  // Ask Claude. Answers come from the Claude bridge on a computer signed in to Claude; when it is asleep,
  // the question and a snapshot of the network open in claude.ai instead.
  import { onMount, tick } from "svelte";
  import { get, post } from "../../lib/api.js";
  import { toast } from "../../lib/store.svelte.js";
  import { SFX } from "../sfx.js";
  import { talk } from "../talk.svelte.js";

  let { on } = $props();
  let status = $state(null), question = $state(""), asking = $state(false), copyBox = $state(), list = $state();
  const SUGGEST = ["What should I fix first?", "Is anything on my network worrying?", "Why might my Wi-Fi feel slow?", "Explain my safety score in plain words"];

  onMount(() => {
    const check = () => !document.hidden && get("/api/claude").then((s) => (status = s)).catch(() => {});
    check(); const t = setInterval(check, 30000); return () => clearInterval(t);
  });
  const link = (text) => `https://claude.ai/new?q=${encodeURIComponent(text.slice(0, 7000))}`; // very long links are cut short there
  const down = () => tick().then(() => list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" }));
  async function ask(q = question) {
    q = q.trim(); if (!q || asking) return;
    asking = true; question = ""; SFX.play("radio");
    const i = talk.push({ q }) - 1, entry = {}; down();
    try {
      const history = talk.filter((t) => t.a).slice(-3).map((t) => ({ q: t.q, a: t.a })), r = await post("/api/ask", { question: q, history });
      Object.assign(entry, r.ok ? { a: r.answer, via: r.via } : { handoff: r.handoff, note: r.note || (r.offline ? "offline" : "") });
    } catch (e) { entry.note = e.message; }
    Object.assign(talk[i], entry); asking = false; SFX.play(entry.a || entry.handoff ? "ok" : "denied"); down();
    get("/api/claude").then((s) => (status = s)).catch(() => {});
  }
  // The panel is plain HTTP on the home network, where the async clipboard isn't available.
  function copy(text) { copyBox.value = text; copyBox.select(); const ok = document.execCommand("copy"); toast(ok ? "Copied the question and a snapshot of the network." : "Select the text and copy it by hand.", ok ? "ok" : "error"); }
</script>

<section class="pane widepane" data-on={on}>
  <h2>Ask about home</h2>
  <p class="hlead">{!status ? "Checking who is awake." : status.online ? `Claude is awake on ${status.name} and answers here.` : `${status.configured ? `${status.name || "The bridge computer"} is asleep` : "No computer is set up to answer here"}, so answers open in claude.ai.`}</p>
  {#if talk.length}
    <ol class="talk scroll" bind:this={list}>
      {#each talk as t, i}
        <li><p class="q">{t.q}</p>
          {#if t.a}<div class="a">{#each t.a.split(/\*\*(.+?)\*\*/) as part, j}{#if j % 2}<strong>{part}</strong>{:else}{part}{/if}{/each}</div><small>{t.via || "Claude"}</small>
          {:else if t.handoff}<div class="a">{t.note && t.note !== "offline" ? t.note : "The bridge computer is asleep, so ask in Claude instead. The question and a snapshot of your network are filled in."}</div><div class="acts"><a class="hbtn main" href={link(t.handoff)} target="_blank" rel="noreferrer">Open in Claude</a><button type="button" class="hbtn" onclick={() => copy(t.handoff)}>Copy to paste</button></div>
          {:else if t.note}<p class="bad">{t.note}</p>
          {:else if asking && i === talk.length - 1}<p class="think" role="status">Reading your network<i></i><i></i><i></i></p>{/if}
        </li>
      {/each}
    </ol>
  {:else}
    <ul class="suggest">{#each SUGGEST as s}<li><button type="button" onclick={() => ask(s)} disabled={asking}>{s}</button></li>{/each}</ul>
  {/if}
  <form class="line" onsubmit={(e) => { e.preventDefault(); ask(); }}>
    <label class="sr" for="ask-q">Question for Claude</label>
    <input id="ask-q" class="ctl" maxlength="1500" autocomplete="off" placeholder={talk.length ? "Ask a follow-up" : "Type a question"} bind:value={question} disabled={asking} />
    <button type="submit" class="hbtn main" disabled={asking || !question.trim()}>Ask</button>
  </form>
  <p class="quiet small">Claude reads a snapshot of the checks, Wi-Fi, devices and speed tests. It can't change anything.</p>
  <textarea bind:this={copyBox} class="sr" tabindex="-1" aria-hidden="true" readonly></textarea>
</section>
