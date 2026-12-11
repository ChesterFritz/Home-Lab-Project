<script>
  import { onMount } from "svelte";
  import { RefreshCw, ArrowUp, ExternalLink, Copy } from "@lucide/svelte";
  import { get, post } from "../lib/api.js";
  import { toast } from "../lib/store.svelte.js";

  // Answers come from the Claude bridge on a computer signed in to Claude. When it's asleep,
  // the question and a snapshot of the network open in claude.ai instead.
  let status = $state(null);
  let question = $state("");
  let asking = $state(false);
  let thread = $state([]); // {q, a?, handoff?, note?}
  let copyBox = $state();
  let { class: cls = "" } = $props();

  const SUGGEST = [
    "What should I fix first?",
    "Is anything on my network I should worry about?",
    "Why might my Wi‑Fi feel slow?",
    "Explain my security score in plain words",
  ];

  onMount(() => {
    const check = () => !document.hidden && get("/api/claude").then((s) => (status = s)).catch(() => {});
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  });

  // claude.ai's ?q= prefill keeps the hand-off to one click; very long links are cut short there.
  const claudeLink = (text) => `https://claude.ai/new?q=${encodeURIComponent(text.slice(0, 7000))}`;

  async function ask(q = question) {
    q = q.trim();
    if (!q || asking) return;
    asking = true;
    question = "";
    // Update the entry through the $state array: it holds a reactive proxy, not this object.
    const i = thread.push({ q }) - 1;
    const entry = {};
    try {
      const history = thread.filter((t) => t.a).slice(-3).map((t) => ({ q: t.q, a: t.a }));
      const r = await post("/api/ask", { question: q, history });
      Object.assign(entry, r.ok ? { a: r.answer, via: r.via } : { handoff: r.handoff, note: r.note || (r.offline ? "offline" : "") });
    } catch (e) {
      entry.note = e.message;
    }
    Object.assign(thread[i], entry);
    asking = false;
    get("/api/claude").then((s) => (status = s)).catch(() => {});
  }

  function copy(text) {
    // The panel is plain HTTP on the LAN, where the async clipboard API isn't available.
    copyBox.value = text;
    copyBox.select();
    const ok = document.execCommand("copy");
    toast(ok ? "Copied the question and network snapshot." : "Select the text and copy it by hand.", ok ? "ok" : "error");
  }
</script>

<section class={["card p-5 sm:p-6", cls]} aria-labelledby="ask-h">
  <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
    <h2 id="ask-h" class="text-lg font-bold tracking-tight">Ask Claude</h2>
    <p class="kicker flex items-center gap-1.5" role="status">
      <span class={["size-2 rounded-full", status?.online ? "bg-success" : "bg-muted"]} aria-hidden="true"></span>
      {#if !status}Checking…
      {:else if status.online}{status.name} · answers here
      {:else if status.configured}{status.name || "Bridge"} asleep · answers open in claude.ai
      {:else}No bridge set up · answers open in claude.ai{/if}
    </p>
  </div>
  <p class="mt-1 max-w-[64ch] text-sm leading-relaxed text-muted">Claude reads a snapshot of these checks, your Wi‑Fi, devices and speed tests, and explains them. It can’t change anything.</p>

  {#if thread.length}
    <ol class="mt-5 grid gap-6">
      {#each thread as t, i}
        <li class="grid gap-2">
          <p class="font-semibold">{t.q}</p>
          {#if t.a}
            <div class="max-w-[72ch] whitespace-pre-line rounded-input bg-paper-2 px-4 py-3 text-[15px] leading-relaxed text-ink-2">{#each t.a.split(/\*\*(.+?)\*\*/) as part, j}{#if j % 2}<strong class="font-semibold text-ink">{part}</strong>{:else}{part}{/if}{/each}</div>
            <p class="kicker">Answered by {t.via || "Claude"}</p>
          {:else if t.handoff}
            <div class="max-w-[64ch] rounded-input bg-paper-2 px-4 py-3 text-sm leading-relaxed">
              <p>{t.note && t.note !== "offline" ? t.note : "The bridge computer is asleep, so ask in Claude instead. The question and a snapshot of your network are filled in."}</p>
              <div class="mt-3 flex flex-wrap gap-2">
                <a class="btn btn-primary no-underline" href={claudeLink(t.handoff)} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />Open in Claude</a>
                <button type="button" class="btn" onclick={() => copy(t.handoff)}><Copy size={16} aria-hidden="true" />Copy to paste</button>
              </div>
            </div>
          {:else if t.note}
            <p class="text-sm text-error">{t.note}</p>
          {:else if asking && i === thread.length - 1}
            <p class="kicker flex items-center gap-2" role="status"><RefreshCw size={14} class="animate-spin" aria-hidden="true" />Claude is reading your network…</p>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}

  <form class="mt-5 flex max-w-[72ch] gap-2" onsubmit={(e) => { e.preventDefault(); ask(); }}>
    <label class="sr-only" for="ask-q">Question for Claude</label>
    <input id="ask-q" class="field min-w-0 flex-1" name="question" maxlength="1500" autocomplete="off"
           placeholder={thread.length ? "Ask a follow-up" : "Ask about your network"} bind:value={question} disabled={asking} />
    <button type="submit" class="btn btn-primary" disabled={asking || !question.trim()} aria-label="Ask">
      {#if asking}<RefreshCw size={16} class="animate-spin" aria-hidden="true" />{:else}<ArrowUp size={16} aria-hidden="true" />{/if}
    </button>
  </form>
  {#if !thread.length}
    <div class="mt-3 flex flex-wrap gap-2">
      {#each SUGGEST as s, i}
        <button type="button" class={["chip", ["tile-sage","tile-butter","tile-sky","tile-peach"][i % 4]]} onclick={() => ask(s)} disabled={asking}>{s}</button>
      {/each}
    </div>
  {/if}
  <textarea bind:this={copyBox} class="sr-only" tabindex="-1" aria-hidden="true" readonly></textarea>
</section>
