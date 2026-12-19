<script>
  // "Where the money went" as a network diagram, for the Console and Topology looks.
  // Income sources are uplinks into the month (the core / gateway). Spending is split into
  // groups like VLANs or switches: loans & credit, living, and what was kept. Categories are
  // the hosts. Line weight follows the amount; moving dots show which way money flows.
  //   variant "console":  left-to-right topology with packets (wide screens)
  //   variant "tree":     top-down tree like a home-network map (wide screens)
  //   narrow screens:     both unroll into one indented tree that reads top to bottom
  import { peso, splitEmoji } from "../lib/fmt.js";
  import { reduced } from "../lib/motion.js";
  import { isLoan, loans } from "../lib/store.svelte.js";

  let { summary, variant = "console", monthLabel = "", onpick } = $props();
  let width = $state(0);
  let hover = $state(null); // group key or leaf key

  const MAX_LEAVES = 6;
  const MAX_SRC = 4;

  function fold(list, max, name) {
    if (list.length <= max) return list;
    const rest = list.slice(max - 1);
    return [...list.slice(0, max - 1), { id: "__other", name, amount: rest.reduce((s, x) => s + x.amount, 0), folded: rest.length }];
  }

  const model = $derived.by(() => {
    if (!summary) return null;
    loans.picked; // re-group when the loan list changes
    const total = Math.max(summary.income, summary.expense, 1);
    const sources = fold(summary.income_by_category, MAX_SRC, "Other income").map((c) => ({ ...c, key: "s" + c.id }));
    if (summary.net < 0) sources.push({ id: "__draw", name: "From balances", amount: -summary.net, key: "sdraw", draw: true });
    const debt = summary.expense_by_category.filter((c) => isLoan(c));
    const life = summary.expense_by_category.filter((c) => !isLoan(c));
    const groups = [];
    const sum = (a) => a.reduce((s, x) => s + x.amount, 0);
    if (debt.length) groups.push({ key: "debt", label: "Loans & credit", tag: "vlan10 · loans", items: fold(debt, MAX_LEAVES, "Other loans"), amount: sum(debt), tone: "debt" });
    if (life.length) groups.push({ key: "life", label: "Living", tag: "vlan20 · living", items: fold(life, MAX_LEAVES, "Everything else"), amount: sum(life), tone: "life" });
    if (summary.net > 0) groups.push({ key: "kept", label: "Kept", tag: "vlan30 · kept", items: [{ id: "__kept", name: "Left over", amount: summary.net, kept: true }], amount: summary.net, tone: "kept" });
    groups.forEach((g) => (g.items = g.items.map((it) => ({ ...it, key: g.key + ":" + it.id }))));
    return { total, sources, groups, income: summary.income, expense: summary.expense };
  });

  const color = $derived({ debt: "var(--danger)", life: "var(--out)", kept: variant === "console" ? "var(--xfer)" : "var(--in)", in: variant === "console" ? "var(--in)" : "var(--xfer)" });
  const weight = (v) => 1.5 + 13 * Math.sqrt(v / (model?.total || 1));
  const pct = (v) => ((v / (model?.total || 1)) * 100).toFixed(1) + "%";
  const curve = (x1, y1, x2, y2) => {
    const m = (x1 + x2) / 2;
    return `M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}`;
  };
  const elbow = (x1, y1, x2, y2, mid) => `M${x1},${y1} V${mid} H${x2} V${y2}`;
  const short = (s, px, size = 7.2) => {
    const n = Math.max(4, Math.floor(px / size));
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  };
  const clickable = (it) => it && !it.folded && !it.kept && it.id !== "__draw" && it.id !== "__other";
  const pick = (it) => clickable(it) && onpick?.(it);
  const keyed = (it) => (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(it));
  const dim = (k, g) => hover && hover !== k && hover !== g;
  const packets = (v) => (reduced() ? 0 : Math.min(4, Math.max(1, Math.round((v / (model?.total || 1)) * 10))));
  let uid = Math.random().toString(36).slice(2, 7);

  const wide = $derived(width >= (variant === "console" ? 640 : 600));

  // ── console: left to right ──
  const con = $derived.by(() => {
    if (!model || !wide || variant !== "console") return null;
    const W = width;
    const srcW = Math.min(160, W * 0.2);
    const coreX = srcW + W * 0.07, coreW = 96;
    const swX = coreX + coreW + W * 0.08, swW = 112;
    const leafX = swX + swW + W * 0.05, leafW = W - leafX - 2;
    const pitch = 46, head = 20, gap = 16;
    let y = 0;
    const groups = model.groups.map((g) => {
      const single = g.items.length === 1;
      const h = head + g.items.length * pitch + 4;
      const out = { ...g, y, h, single, top: y + head };
      y += h + gap;
      return out;
    });
    const H = Math.max(y - gap, model.sources.length * 62);
    const coreH = Math.min(H - 20, Math.max(110, H * 0.4));
    const coreY = (H - coreH) / 2;
    // where each link lands on the core, stacked by size
    let cin = coreY + 12, cout = coreY + 12;
    const span = coreH - 24;
    const srcGap = Math.min(70, H / Math.max(1, model.sources.length));
    const s0 = (H - srcGap * model.sources.length) / 2;
    const sources = model.sources.map((s, i) => {
      const th = (s.amount / model.total) * span;
      const o = { ...s, x: 0, y: s0 + i * srcGap + (srcGap - 44) / 2, ty: cin + th / 2 };
      cin += th;
      return o;
    });
    groups.forEach((g) => {
      const th = (g.amount / model.total) * span;
      g.cy = cout + th / 2;
      cout += th;
      g.swY = g.top + (g.items.length * pitch - 8) / 2 - 19;
      g.leaves = g.items.map((it, i) => ({ ...it, y: g.top + i * pitch }));
    });
    return { W, H, srcW, coreX, coreW, coreY, coreH, swX, swW, leafX, leafW, sources, groups };
  });

  // ── tree: top down ──
  const tree = $derived.by(() => {
    if (!model || !wide || variant !== "tree") return null;
    const W = width;
    const n = model.sources.length;
    const sw = Math.min(180, (W - (n - 1) * 12) / n);
    const sx0 = (W - (n * sw + (n - 1) * 12)) / 2;
    const sources = model.sources.map((s, i) => ({ ...s, x: sx0 + i * (sw + 12), w: sw }));
    const gw = 240, gx = W / 2 - gw / 2, gy = 92, gh = 58;
    const cols = model.groups.length;
    const cw = (W - (cols - 1) * 14) / cols;
    const swY = gy + gh + 50, swH = 64, pitch = 52;
    const groups = model.groups.map((g, i) => ({
      ...g,
      x: i * (cw + 14),
      w: cw,
      leaves: g.items.map((it, j) => ({ ...it, y: swY + swH + 22 + j * pitch })),
    }));
    const H = swY + swH + 22 + Math.max(...groups.map((g) => g.items.length)) * pitch;
    return { W, H, sources, sw, gx, gy, gw, gh, swY, swH, groups };
  });

  const month = $derived(monthLabel || "This month");
</script>

{#snippet packetsOn(d, id, v, c, dur)}
  {#each Array(packets(v)) as _, i}
    <circle r="2.4" fill={c}>
      <animateMotion dur="{dur}s" begin="-{((i * dur) / packets(v)).toFixed(2)}s" repeatCount="indefinite"><mpath href="#{id}" /></animateMotion>
    </circle>
  {/each}
{/snippet}

<div class="mm mm-{variant}" bind:clientWidth={width}>
  {#if model && con}
    <!-- ───────────────────────── console ───────────────────────── -->
    <svg width={con.W} height={con.H} role="img" aria-label="Money flow as a network: income sources into {month}, then out to loans, living costs and savings">
      {#each con.groups as g}
        <rect x={con.swX - 12} y={g.y} width={con.W - con.swX + 12} height={g.h} rx="8" fill={color[g.tone]} fill-opacity=".04" stroke={color[g.tone]} stroke-opacity=".4" stroke-dasharray="4 4" class="mm-fade" opacity={dim(g.key) ? 0.35 : 1} />
        <text x={con.swX - 2} y={g.y + 13} fill={color[g.tone]} font-size="10.5" letter-spacing=".04em">{g.tag} · {peso(g.amount, { whole: true })} · {pct(g.amount)}</text>
      {/each}
      <g fill="none">
        {#each con.sources as s, i}
          {@const d = curve(con.srcW, s.y + 22, con.coreX, s.ty)}
          <path id="{uid}s{i}" {d} stroke={s.draw ? "var(--xfer)" : color.in} stroke-opacity={dim(s.key) ? 0.08 : 0.3} stroke-width={weight(s.amount)} class="mm-draw" style="--d:{i * 60}ms" />
          {@render packetsOn(d, `${uid}s${i}`, s.amount, s.draw ? "var(--xfer)" : color.in, 1.6)}
        {/each}
        {#each con.groups as g, gi}
          {@const d = curve(con.coreX + con.coreW, g.cy, con.swX, g.single ? g.top + 19 : g.swY + 19)}
          <path id="{uid}g{gi}" {d} stroke={color[g.tone]} stroke-opacity={dim(g.key) ? 0.08 : 0.3} stroke-width={weight(g.amount)} class="mm-draw" style="--d:{200 + gi * 80}ms" />
          {@render packetsOn(d, `${uid}g${gi}`, g.amount, color[g.tone], 1.8)}
          {#if !g.single}
            {#each g.leaves as it, li}
              {@const d2 = curve(con.swX + con.swW, g.swY + 19, con.leafX, it.y + 19)}
              <path id="{uid}g{gi}l{li}" d={d2} stroke={color[g.tone]} stroke-opacity={dim(it.key, g.key) ? 0.08 : 0.3} stroke-width={weight(it.amount)} class="mm-draw" style="--d:{400 + li * 50}ms" />
              {@render packetsOn(d2, `${uid}g${gi}l${li}`, it.amount, color[g.tone], 1.4)}
            {/each}
          {/if}
        {/each}
      </g>

      {#each con.sources as s, i}
        {@const [emoji, plain] = splitEmoji(s.name)}
        <g class="mm-pop" style="--d:{i * 60}ms" opacity={dim(s.key) ? 0.4 : 1} role="presentation" onpointerenter={() => (hover = s.key)} onpointerleave={() => (hover = null)}>
          <rect x="0" y={s.y} width={con.srcW} height="44" rx="6" fill="var(--card)" stroke={s.draw ? "var(--xfer)" : color.in} stroke-opacity=".7" />
          <text x="10" y={s.y + 18} fill="var(--ink)" font-size="11.5" font-weight="600">{emoji || "⇢"} {short(plain || s.name, con.srcW - 34)}</text>
          <text x="10" y={s.y + 33} fill="var(--muted)" font-size="10.5" class="num">{peso(s.amount, { whole: true })} · {pct(s.amount)}</text>
        </g>
      {/each}

      <g class="mm-pop" style="--d:120ms">
        <rect x={con.coreX} y={con.coreY} width={con.coreW} height={con.coreH} rx="8" fill="color-mix(in oklab, var(--in) 10%, var(--card))" stroke="var(--in)" />
        <text x={con.coreX + con.coreW / 2} y={con.coreY + con.coreH / 2 - 22} text-anchor="middle" fill="var(--in)" font-size="10" letter-spacing=".12em">CORE</text>
        <text x={con.coreX + con.coreW / 2} y={con.coreY + con.coreH / 2} text-anchor="middle" fill="var(--ink)" font-size="13" font-weight="700">{short(month.toUpperCase(), con.coreW - 12, 8)}</text>
        <text x={con.coreX + con.coreW / 2} y={con.coreY + con.coreH / 2 + 17} text-anchor="middle" fill="var(--ink-2)" font-size="10.5" class="num">↓ {peso(model.income, { whole: true })}</text>
        <text x={con.coreX + con.coreW / 2} y={con.coreY + con.coreH / 2 + 31} text-anchor="middle" fill="var(--ink-2)" font-size="10.5" class="num">↑ {peso(model.expense, { whole: true })}</text>
        <circle cx={con.coreX + con.coreW / 2} cy={con.coreY + con.coreH - 12} r="3" fill="var(--in)" class="mm-blink" />
      </g>

      {#each con.groups as g}
        {#if g.single}
          {@const it = g.items[0]}
          <g class="mm-pop" style="--d:300ms" opacity={dim(it.key, g.key) ? 0.4 : 1} role="presentation" onpointerenter={() => (hover = g.key)} onpointerleave={() => (hover = null)}>
            <rect x={con.swX} y={g.top} width={con.W - con.swX - 2} height="38" rx="6" fill="var(--card)" stroke={color[g.tone]} stroke-opacity=".6" />
            <text x={con.swX + 12} y={g.top + 23} fill={color[g.tone]} font-size="11.5" font-weight="600">⛁ {it.name} → savings</text>
            <text x={con.W - 14} y={g.top + 23} text-anchor="end" fill="var(--ink)" font-size="11.5" class="num">{peso(it.amount, { whole: true })} · {pct(it.amount)}</text>
          </g>
        {:else}
          <g class="mm-pop" style="--d:300ms" opacity={dim(g.key) ? 0.4 : 1} role="presentation" onpointerenter={() => (hover = g.key)} onpointerleave={() => (hover = null)}>
            <rect x={con.swX} y={g.swY} width={con.swW} height="38" rx="6" fill="var(--card)" stroke={color[g.tone]} stroke-opacity=".7" />
            <text x={con.swX + 10} y={g.swY + 16} fill="var(--ink)" font-size="11.5" font-weight="600">⌗ switch</text>
            <text x={con.swX + 10} y={g.swY + 30} fill="var(--muted)" font-size="10.5">{g.items.length} hosts</text>
          </g>
          {#each g.leaves as it, li}
            {@const [emoji, plain] = splitEmoji(it.name)}
            {@const max = Math.max(...g.items.map((x) => x.amount))}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <g
              class="mm-pop {clickable(it) ? 'mm-click' : ''}"
              style="--d:{420 + li * 50}ms"
              opacity={dim(it.key, g.key) ? 0.4 : 1}
              role={clickable(it) ? "button" : "presentation"}
              tabindex={clickable(it) ? 0 : -1}
              aria-label={clickable(it) ? `${it.name}, ${peso(it.amount)}. Show transactions` : undefined}
              onclick={() => pick(it)}
              onkeydown={keyed(it)}
              onpointerenter={() => (hover = it.key)}
              onpointerleave={() => (hover = null)}
            >
              <rect x={con.leafX} y={it.y} width={con.leafW} height="38" rx="6" fill="var(--card)" stroke="var(--line-strong)" class="mm-host" />
              <circle cx={con.leafX + 12} cy={it.y + 14} r="3" fill={color[g.tone]} />
              <text x={con.leafX + 22} y={it.y + 18} fill="var(--ink)" font-size="11.5" font-weight="600">{emoji ? emoji + " " : ""}{short(plain || it.name, con.leafW - 120)}{it.folded ? ` (${it.folded})` : ""}</text>
              <text x={con.leafX + con.leafW - 10} y={it.y + 18} text-anchor="end" fill="var(--ink)" font-size="11.5" class="num">{peso(it.amount, { whole: true })}</text>
              <rect x={con.leafX + 10} y={it.y + 26} width={con.leafW - 20} height="4" rx="2" fill="var(--inset)" />
              <rect x={con.leafX + 10} y={it.y + 26} width={Math.max(2, ((con.leafW - 20) * it.amount) / max)} height="4" rx="2" fill={color[g.tone]} opacity=".85" class="mm-bar" style="--d:{600 + li * 50}ms" />
            </g>
          {/each}
        {/if}
      {/each}
    </svg>

  {:else if model && tree}
    <!-- ───────────────────────── tree ───────────────────────── -->
    {@const t = tree}
    <svg width={t.W} height={t.H} role="img" aria-label="Money flow as a network map: income sources into {month}, then out to loans, living costs and savings">
      <g fill="none" stroke-linejoin="round">
        {#each t.sources as s, i}
          {@const d = elbow(s.x + s.w / 2, 44, t.W / 2, t.gy, 68)}
          <path {d} stroke={s.draw ? "var(--out)" : color.in} stroke-opacity={dim(s.key) ? 0.08 : 0.22} stroke-width={weight(s.amount)} class="mm-draw" style="--d:{i * 60}ms" />
          {#if !reduced()}<path {d} stroke={s.draw ? "var(--out)" : color.in} stroke-width="3" class="mm-dots" />{/if}
        {/each}
        {#each t.groups as g, gi}
          {@const d = elbow(t.W / 2, t.gy + t.gh, g.x + g.w / 2, t.swY, t.swY - 24)}
          <path {d} stroke={color[g.tone]} stroke-opacity={dim(g.key) ? 0.08 : 0.25} stroke-width={weight(g.amount)} class="mm-draw" style="--d:{200 + gi * 80}ms" />
          {#if !reduced()}<path {d} stroke={color[g.tone]} stroke-width="3" class="mm-dots" />{/if}
          {#each g.leaves as it}
            <path d="M{g.x + 18},{t.swY + t.swH} V{it.y + 21} H{g.x + 36}" stroke={color[g.tone]} stroke-opacity={dim(it.key, g.key) ? 0.08 : 0.3} stroke-width={Math.max(1.5, weight(it.amount) * 0.7)} />
          {/each}
        {/each}
      </g>

      {#each t.sources as s, i}
        {@const [emoji, plain] = splitEmoji(s.name)}
        <g class="mm-pop" style="--d:{i * 60}ms" opacity={dim(s.key) ? 0.4 : 1} role="presentation" onpointerenter={() => (hover = s.key)} onpointerleave={() => (hover = null)}>
          <rect x={s.x} y="0" width={s.w} height="44" rx="11" fill="var(--card)" stroke="var(--line)" class="mm-host" />
          <circle cx={s.x + 20} cy="22" r="12" fill="color-mix(in oklab, {s.draw ? 'var(--out)' : color.in} 14%, var(--card))" />
          <text x={s.x + 20} y="26.5" text-anchor="middle" font-size="12" fill={color.in}>{emoji || (s.draw ? "↺" : "↗")}</text>
          <text x={s.x + 40} y="19" fill="var(--ink)" font-size="12" font-weight="600">{short(plain || s.name, s.w - 50, 6.8)}</text>
          <text x={s.x + 40} y="34" fill="var(--muted)" font-size="11" class="num">{peso(s.amount, { whole: true })} · {pct(s.amount)}</text>
        </g>
      {/each}

      <g class="mm-pop" style="--d:120ms">
        <rect x={t.gx} y={t.gy} width={t.gw} height={t.gh} rx="15" fill="var(--hero)" />
        <text x={t.gx + 18} y={t.gy + 24} fill="var(--hero-ink)" font-size="13.5" font-weight="700">{month} · gateway</text>
        <text x={t.gx + 18} y={t.gy + 43} fill="color-mix(in oklab, var(--hero-ink) 65%, transparent)" font-size="11.5" class="num">{peso(model.income, { whole: true })} in · {peso(model.expense, { whole: true })} out</text>
        <circle cx={t.gx + t.gw - 20} cy={t.gy + t.gh / 2} r="5" fill="#22c55e" class="mm-pulse" />
      </g>

      {#each t.groups as g, gi}
        <g class="mm-pop" style="--d:{260 + gi * 70}ms" opacity={dim(g.key) ? 0.4 : 1} role="presentation" onpointerenter={() => (hover = g.key)} onpointerleave={() => (hover = null)}>
          <rect x={g.x} y={t.swY} width={g.w} height={t.swH} rx="13" fill="var(--card)" stroke={color[g.tone]} stroke-opacity=".55" stroke-width="1.5" />
          <text x={g.x + 14} y={t.swY + 23} fill="var(--ink)" font-size="13" font-weight="700">{g.label}</text>
          <text x={g.x + g.w - 14} y={t.swY + 23} text-anchor="end" fill={color[g.tone]} font-size="13" font-weight="700" class="num">{peso(g.amount, { whole: true })}</text>
          <rect x={g.x + 14} y={t.swY + 34} width={g.w - 28} height="7" rx="3.5" fill="var(--inset)" />
          <rect x={g.x + 14} y={t.swY + 34} width={Math.max(3, ((g.w - 28) * g.amount) / model.total)} height="7" rx="3.5" fill={color[g.tone]} class="mm-bar" style="--d:{500 + gi * 70}ms" />
          <text x={g.x + 14} y={t.swY + 56} fill="var(--muted)" font-size="10.5">{pct(g.amount)} of {model.income >= model.expense ? "income" : "spending"} · {g.items.length} {g.kept ? "bucket" : g.items.length === 1 ? "category" : "categories"}</text>
        </g>
        {#each g.leaves as it, li}
          {@const [emoji, plain] = splitEmoji(it.name)}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <g
            class="mm-pop {clickable(it) ? 'mm-click' : ''}"
            style="--d:{420 + li * 50}ms"
            opacity={dim(it.key, g.key) ? 0.4 : 1}
            role={clickable(it) ? "button" : "presentation"}
            tabindex={clickable(it) ? 0 : -1}
            aria-label={clickable(it) ? `${it.name}, ${peso(it.amount)}. Show transactions` : undefined}
            onclick={() => pick(it)}
            onkeydown={keyed(it)}
            onpointerenter={() => (hover = it.key)}
            onpointerleave={() => (hover = null)}
          >
            <rect x={g.x + 36} y={it.y} width={g.w - 36} height="42" rx="11" fill="var(--card)" stroke="var(--line)" class="mm-host" />
            <text x={g.x + 52} y={it.y + 26} font-size="14">{emoji || (it.kept ? "🐷" : "•")}</text>
            <text x={g.x + 74} y={it.y + 18} fill="var(--ink)" font-size="12" font-weight="600">{short(plain || it.name, g.w - 110, 6.8)}{it.folded ? ` (${it.folded})` : ""}</text>
            <text x={g.x + 74} y={it.y + 33} fill="var(--muted)" font-size="11" class="num">{peso(it.amount, { whole: true })} · {pct(it.amount)}</text>
            <circle cx={g.x + g.w - 14} cy={it.y + 21} r="4" fill={color[g.tone]} opacity=".85" />
          </g>
        {/each}
      {/each}
    </svg>

  {:else if model}
    <!-- ───────────────────────── phones: one indented tree ───────────────────────── -->
    <div class="mm-list">
      <div class="mm-srcs">
        {#each model.sources as s, i}
          {@const [emoji, plain] = splitEmoji(s.name)}
          <span class="mm-src mm-pop" style="--d:{i * 50}ms; --c:{s.draw ? 'var(--out)' : color.in}">{emoji || "↗"} <b>{plain || s.name}</b> <span class="num">{peso(s.amount, { whole: true })}</span></span>
        {/each}
      </div>
      <div class="mm-wire" style="--c:{color.in}"></div>
      <div class="mm-core mm-pop" style="--d:120ms">
        <span><b>{month}</b><small class="num">{peso(model.income, { whole: true })} in · {peso(model.expense, { whole: true })} out</small></span>
        <i class="mm-pulse-dot"></i>
      </div>
      <ul class="mm-trunk">
        {#each model.groups as g, gi}
          <li class="mm-group mm-pop" style="--d:{220 + gi * 70}ms; --c:{color[g.tone]}">
            <div class="mm-gcard">
              <span class="mm-gname">{variant === "console" ? g.tag : g.label}</span>
              <b class="num">{peso(g.amount, { whole: true })}</b>
              <span class="mm-gbar"><i style="width:{Math.max(2, (g.amount / model.total) * 100)}%"></i></span>
              <small>{pct(g.amount)}</small>
            </div>
            {#if !(g.items.length === 1 && g.items[0].kept)}
              <ul class="mm-leaves">
                {#each g.items as it}
                  {@const [emoji, plain] = splitEmoji(it.name)}
                  <li>
                    <button class="mm-leaf" disabled={!clickable(it)} onclick={() => pick(it)}>
                      <span class="truncate">{emoji ? emoji + " " : ""}{plain || it.name}{it.folded ? ` (${it.folded})` : ""}</span>
                      <span class="num">{peso(it.amount, { whole: true })}</span>
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</div>

<style>
  .mm svg { display: block; overflow: visible; }
  .mm-console { font-family: var(--mm-font, inherit); }
  .mm-draw { transition: stroke-opacity 0.2s; animation: mm-draw 1s cubic-bezier(0.65, 0, 0.35, 1) var(--d, 0ms) backwards; }
  @keyframes mm-draw { from { opacity: 0; } }
  .mm-pop { animation: mm-pop 0.55s cubic-bezier(0.22, 1, 0.36, 1) var(--d, 0ms) backwards; transition: opacity 0.2s; }
  @keyframes mm-pop { from { opacity: 0; transform: translateY(8px); } }
  .mm-bar { transform-box: fill-box; transform-origin: left; animation: mm-bar 0.9s cubic-bezier(0.22, 1, 0.36, 1) var(--d, 0ms) backwards; }
  @keyframes mm-bar { from { transform: scaleX(0); } }
  .mm-dots { stroke-dasharray: 0 11; stroke-linecap: round; animation: mm-dots 0.9s linear infinite; }
  @keyframes mm-dots { to { stroke-dashoffset: -11; } }
  .mm-blink { animation: mm-blink 1.4s ease-in-out infinite; }
  @keyframes mm-blink { 50% { opacity: 0.2; } }
  .mm-pulse { transform-box: fill-box; transform-origin: center; animation: mm-pulse 1.6s ease-in-out infinite; }
  @keyframes mm-pulse { 50% { transform: scale(1.4); } }
  .mm-click { cursor: pointer; outline: none; }
  .mm-click .mm-host { transition: stroke 0.15s, fill 0.15s; }
  .mm-click:hover .mm-host, .mm-click:focus-visible .mm-host { stroke: var(--ink-2); fill: var(--inset); }
  .mm-host { transition: stroke 0.15s; }

  /* phones */
  .mm-list { --dot: color-mix(in oklab, var(--c, var(--in)) 80%, transparent); }
  .mm-srcs { display: flex; flex-wrap: wrap; gap: 6px; }
  .mm-src { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--mm-r, 10px); background: var(--card); box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--c) 45%, var(--line)); font-size: 13px; }
  .mm-src .num { color: var(--muted); }
  .mm-wire { width: 3px; height: 18px; margin-left: 22px; background: repeating-linear-gradient(var(--c) 0 3px, transparent 3px 8px); background-size: 3px 8px; animation: mm-wire 0.6s linear infinite; }
  @keyframes mm-wire { to { background-position: 0 8px; } }
  .mm-core { display: flex; align-items: center; justify-content: space-between; padding: 11px 14px; border-radius: var(--mm-r, 12px); background: var(--hero); color: var(--hero-ink); }
  .mm-core span { display: grid; }
  .mm-core small { opacity: 0.7; font-size: 12px; }
  .mm-pulse-dot { width: 9px; height: 9px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 0 #22c55e; animation: mm-ring 1.8s infinite; }
  @keyframes mm-ring { to { box-shadow: 0 0 0 9px transparent; } }
  .mm-trunk { list-style: none; margin: 0 0 0 22px; padding: 10px 0 0; position: relative; }
  .mm-trunk::before { content: ""; position: absolute; left: 0; top: 0; height: 10px; width: 2px; background: var(--line-strong); }
  .mm-group { position: relative; padding: 0 0 12px 18px; }
  .mm-group::before { content: ""; position: absolute; left: 0; top: 22px; width: 16px; height: 2px; background: var(--c); }
  .mm-group::after { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: var(--line-strong); }
  .mm-group:last-child::after { bottom: auto; height: 23px; }
  .mm-gcard { display: grid; grid-template-columns: 1fr auto; gap: 4px 10px; align-items: center; padding: 10px 12px; border-radius: var(--mm-r, 12px); background: var(--card); box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--c) 55%, transparent); }
  .mm-gname { font-weight: 700; font-size: 13.5px; }
  .mm-gcard b { color: var(--c); }
  .mm-gbar { height: 6px; border-radius: 3px; background: var(--inset); overflow: hidden; }
  .mm-gbar i { display: block; height: 100%; background: var(--c); transform-origin: left; animation: mm-bar 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.4s backwards; }
  .mm-gcard small { color: var(--muted); font-size: 11.5px; }
  .mm-leaves { list-style: none; margin: 6px 0 0 14px; padding: 0 0 0 14px; border-left: 2px dotted color-mix(in oklab, var(--c) 50%, transparent); }
  .mm-leaves li { position: relative; padding: 3px 0; }
  .mm-leaves li::before { content: ""; position: absolute; left: -14px; top: 50%; width: 12px; border-top: 2px dotted color-mix(in oklab, var(--c) 50%, transparent); }
  .mm-leaf { display: flex; width: 100%; justify-content: space-between; gap: 10px; padding: 8px 11px; border-radius: var(--mm-r, 10px); background: var(--inset); font-size: 13.5px; text-align: left; }
  .mm-leaf:not(:disabled):active { transform: scale(0.98); }
  .mm-leaf .num { font-weight: 600; }

  @media (prefers-reduced-motion: reduce) {
    .mm-draw, .mm-pop, .mm-bar, .mm-gbar i { animation: none; }
    .mm-wire, .mm-blink, .mm-pulse, .mm-pulse-dot { animation: none; }
  }
</style>
