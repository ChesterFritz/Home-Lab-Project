<script module>
  let introPlayed = false; // the page-load sequence runs once per visit, not on every tab switch
</script>

<script>
  import { animate, stagger } from "motion";
  import { app, go, openAdd, openEdit, openAccount, activeLook, isLoan, loans } from "../lib/store.svelte.js";
  import MoneyMap from "../charts/MoneyMap.svelte";
  import { api } from "../lib/api.js";
  import { monthName, monthRange, peso, shiftMonth, monthShort, splitEmoji, ym } from "../lib/fmt.js";
  import { reduced, reveal } from "../lib/motion.js";
  import Money from "../components/Money.svelte";
  import ChartCard from "../components/ChartCard.svelte";
  import FlowChart from "../charts/FlowChart.svelte";
  import TrendChart from "../charts/TrendChart.svelte";
  import CategoryBars from "../charts/CategoryBars.svelte";
  import BalanceLine from "../charts/BalanceLine.svelte";
  import FlowList from "../charts/FlowList.svelte";
  import { word } from "../lib/words.js";
  import TxRow from "../components/TxRow.svelte";

  let summary = $state(null);
  let trend = $state([]);
  let worth = $state([]);
  let recent = $state([]);
  let monthTx = $state([]);
  let loading = $state(true);
  let error = $state("");
  let hero = $state();

  $effect(() => {
    const month = app.month;
    app.version; // refetch after edits
    const { from, to } = monthRange(month);
    let stale = false;
    Promise.all([api.summary(from, to), api.trend(month, 12), api.networth(12), api.transactions(from, to)])
      .then(([s, t, w, tx]) => {
        if (stale) return;
        summary = s;
        trend = t;
        worth = w;
        recent = tx.slice(0, 6);
        monthTx = tx;
        error = "";
      })
      .catch((e) => !stale && (error = e.message))
      .finally(() => !stale && (loading = false));
    return () => (stale = true);
  });

  $effect(() => {
    if (!hero || !summary || introPlayed || reduced()) return;
    introPlayed = true;
    // One moment per visit: the glass cards float up into place, one after another.
    animate(hero.querySelectorAll("[data-rise]"), { opacity: [0, 1], y: [24, 0], scale: [0.97, 1] }, { duration: 0.7, delay: stagger(0.09), ease: [0.22, 1, 0.36, 1] });
  });

  const empty = $derived(summary && summary.income === 0 && summary.expense === 0);
  // When the chosen month is empty, offer the most recent month that has activity.
  const lastActive = $derived(
    [...trend].reverse().find((m) => m.month < app.month && (m.income > 0 || m.expense > 0))?.month
  );
  const spentShare = $derived(summary && summary.income > 0 ? Math.round((summary.expense / summary.income) * 100) : null);
  const noAccounts = $derived(!app.meta?.accounts.length);
  // A brand-new book has nothing to chart yet; the history cards appear once there's a year to show.
  const hasHistory = $derived(trend.some((m) => m.income > 0 || m.expense > 0));

  const month = $derived(monthName(app.month, { month: "long" }));
  const prev = $derived(trend.find((m) => m.month === shiftMonth(app.month, -1)));
  const hadPrev = $derived(prev && (prev.income > 0 || prev.expense > 0));

  // ── the Bento front: one sentence, the pine card, the category tiles ──
  const prevName = $derived(monthName(shiftMonth(app.month, -1), { month: "long" }));
  const isNow = $derived(app.month === ym(new Date()));
  const diff = $derived(hadPrev && summary ? summary.expense - prev.expense : null);
  const headline = $derived.by(() => {
    if (!summary) return { pre: "", em: "", post: "" };
    const lead = `${month}${isNow ? " so far" : ""} is `;
    if (diff === null)
      return summary.net >= 0 ? { pre: lead, em: `${peso(summary.net, { whole: true })} ahead`, post: "", good: true }
                              : { pre: lead, em: `${peso(-summary.net, { whole: true })} over`, post: " what came in", good: false };
    return diff <= 0 ? { pre: lead, em: "on track", post: `, ${peso(-diff, { whole: true })} under ${prevName}`, good: true }
                     : { pre: lead, em: `${peso(diff, { whole: true })} over`, post: ` ${prevName}`, good: false };
  });
  const topCat = $derived(summary?.expense_by_category?.[0]);
  const subline = $derived.by(() => {
    if (!summary) return "";
    const most = topCat ? `You spent most on ${splitEmoji(topCat.name)[1] || topCat.name}. ` : "";
    const kept = summary.income === 0 ? "No money came in yet." : summary.net >= 0 ? `You kept ${peso(summary.net, { whole: true })} of what came in.` : `Spending passed income by ${peso(-summary.net, { whole: true })}.`;
    return most + kept;
  });
  // Spending per day of the month, for the bars in the pine card.
  const days = $derived.by(() => {
    const [y, m] = app.month.split("-").map(Number);
    const n = new Date(y, m, 0).getDate();
    const out = Array.from({ length: n }, (_, i) => ({ d: i + 1, v: 0 }));
    for (const t of monthTx) if (t.kind === "expense") out[Number(t.date.slice(8, 10)) - 1].v += t.amount;
    return out;
  });
  const dayMax = $derived(Math.max(1, ...days.map((d) => d.v)));
  const today = new Date().getDate();
  const meter = $derived(
    hadPrev && prev.expense > 0 ? { pct: summary.expense / prev.expense, text: `${Math.round((summary.expense / prev.expense) * 100)}% of ${prevName}’s spending (${peso(prev.expense, { whole: true })})` }
    : summary?.income > 0 ? { pct: summary.expense / summary.income, text: `Spent ${Math.round((summary.expense / summary.income) * 100)}% of what came in` } : null
  );
  const TINTS = ["tile-peach", "tile-butter", "tile-sky", "tile-lilac"];
  const tiles = $derived((summary?.expense_by_category ?? []).slice(0, 4));
  const topAccounts = $derived([...(app.meta?.accounts ?? [])].sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 4));
  const ACC_TINTS = ["tile-sky", "tile-sage", "tile-butter", "tile-peach"];

  // ── Console / Topology looks: a stat strip and the month as a network ──
  const lk = $derived(activeLook());
  const con = $derived(lk === "console");
  const debt = $derived.by(() => {
    loans.picked;
    return (summary?.expense_by_category ?? []).filter((c) => isLoan(c));
  });
  const debtSum = $derived(debt.reduce((s, c) => s + c.amount, 0));
  const debtPct = $derived(summary?.income > 0 ? (debtSum / summary.income) * 100 : null);
  const kpis = $derived.by(() => {
    if (!summary) return [];
    const vs = (now, before, lowerIsGood) => {
      if (!hadPrev || !before) return null;
      const d = now - before;
      if (Math.abs(d) < 1) return { text: `same as ${monthShort(shiftMonth(app.month, -1))}` };
      const good = lowerIsGood ? d <= 0 : d >= 0;
      return { text: `${d >= 0 ? "↑" : "↓"} ${peso(Math.abs(d), { whole: true })} vs ${monthShort(shiftMonth(app.month, -1))}`, good };
    };
    return [
      { k: con ? "ingress" : "Income", v: summary.income, tone: "var(--in)", s: vs(summary.income, prev?.income, false) ?? { text: `${summary.income_by_category.length} sources` } },
      { k: con ? "egress" : "Spent", v: summary.expense, s: vs(summary.expense, prev?.expense, true) ?? { text: `${summary.expense_by_category.length} categories` } },
      { k: con ? (summary.net >= 0 ? "retained" : "deficit") : summary.net >= 0 ? "Kept" : "Short", v: Math.abs(summary.net), tone: summary.net >= 0 ? (con ? "var(--xfer)" : "var(--ink)") : "var(--danger)",
        s: { text: summary.income > 0 ? `${Math.round((Math.abs(summary.net) / summary.income) * 100)}% of ${con ? "ingress" : "income"}` : "" } },
      { k: con ? "debt load" : "Loans & credit", v: debtSum, tone: debtPct > 30 ? "var(--danger)" : "var(--ink)", warn: debtPct > 30,
        s: { text: debtPct === null ? `${debt.length} lenders` : `${debtPct.toFixed(con ? 1 : 0)}% of ${con ? "ingress" : "income"} · ${debt.length} ${debt.length === 1 ? "lender" : "lenders"}`, bad: debtPct > 30 } },
    ];
  });

  function pickCategory(node) {
    go("transactions", { categoryFilter: { id: node.id, name: node.name } });
  }
</script>

<div class="space-y-3 lg:space-y-4">

  {#if error}
    <div class="panel p-5 text-danger" role="alert">{error}</div>
  {:else if loading && !summary}
    <div class="panel h-[260px] animate-pulse" aria-busy="true"></div>
  {:else if summary}
    {#if noAccounts || empty}
      <section bind:this={hero} class="panel px-6 py-8 sm:px-9 sm:py-10">
        {#if noAccounts}
          <h2 data-rise class="display text-[clamp(1.8rem,4vw,2.6rem)]">Start with where your money lives.</h2>
          <p data-rise class="mt-3 max-w-lg text-ink-2">Add an account for each place you keep money: cash, GCash, a savings account, a loan. Every expense and income is logged against one of them.</p>
          <button data-rise class="btn btn-primary mt-6" onclick={() => { go("accounts"); openAccount(); }}>Add your first account</button>
        {:else}
          <h2 data-rise class="display text-[clamp(1.8rem,4vw,2.6rem)]">Nothing logged in {month} yet.</h2>
          <p data-rise class="mt-3 max-w-lg text-ink-2">Add what you spend and earn, and this page fills in with where the money went.</p>
          <div data-rise class="mt-6 flex flex-wrap gap-2">
            <button class="btn btn-primary" onclick={() => openAdd("expense")}>Add expense</button>
            {#if lastActive}<button class="btn btn-quiet" onclick={() => (app.month = lastActive)}>View {monthName(lastActive, { month: "long" })}</button>{/if}
          </div>
        {/if}
      </section>
    {:else}
      {#if lk !== "simple"}
      <div bind:this={hero} class="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {#each kpis as k, i}
          <div class="panel kpi rise-in" style="--d:{i * 60}ms; {k.warn ? 'box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--danger) 45%, transparent)' : ''}">
            <p class="k" style={k.warn ? "color: var(--danger)" : ""}>{k.k}{k.warn && con ? " ▲" : ""}</p>
            <p class="v display" style="color:{k.tone ?? 'var(--ink)'}"><Money value={k.v} whole /></p>
            {#if k.s?.text}<p class="s" style={k.s.good === true ? "color: var(--in)" : k.s.good === false || k.s.bad ? "color: var(--danger)" : ""}>{k.s.text}</p>{/if}
          </div>
        {/each}
      </div>
      <section class="panel rise-in p-4 sm:p-5" style="--d:200ms">
        <div class="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 class="title text-lg">{con ? "topology" : "Where the money went"}</h2>
          <p class="text-[13px] text-muted">{con ? "where the money went · link width = amount · dots = flow" : "Line weight = amount. Tap a category to see its transactions."}</p>
          <button class="ml-auto text-[12.5px] text-muted underline decoration-dotted underline-offset-4 hover:text-ink" onclick={() => go("settings")}>{loans.picked ? "Edit loans" : "Loans guessed from names · fix"}</button>
        </div>
        <MoneyMap {summary} variant={con ? "console" : "tree"} monthLabel={month} onpick={pickCategory} />
      </section>
      {:else}
      <!-- The month in one sentence; the colored words are the point. -->
      <div bind:this={hero} class="-mt-1">
        <h2 class="display rise-in max-w-[24ch] text-[clamp(1.55rem,3.4vw,2.25rem)] !leading-[1.1] !tracking-[-0.03em]">
          {headline.pre}<span class={headline.good ? "text-[var(--in)]" : "text-[var(--out)]"}>{headline.em}</span>{headline.post}
        </h2>
        <p class="rise-in mt-1.5 max-w-[60ch] text-ink-2" style="--d:70ms">{subline}</p>
      </div>

      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <!-- the pine card: what went out, day by day -->
        <section class="hero rise-in col-span-2 flex min-h-[17rem] flex-col p-5 sm:p-6 lg:row-span-2" style="--d:110ms" aria-label="Spent in {month}">
          <div class="flex items-center justify-between gap-3">
            <p class="text-sm font-medium text-[var(--muted)]">{word("wentOut", "Spent")} in {month}</p>
            <button class="rounded-full bg-[color-mix(in_oklab,var(--hero-ink)_14%,transparent)] px-3 py-1 text-[13px] font-semibold" onclick={() => openAdd("expense")}>+ Add</button>
          </div>
          <p class="display mt-2 text-[clamp(2.7rem,8vw,3.9rem)]"><Money value={summary.expense} whole /></p>
          <p class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--ink-2)]">
            <span>▲ In <Money value={summary.income} whole /></span>
            <span>{summary.net >= 0 ? "Kept" : "Short"} <Money value={Math.abs(summary.net)} whole /></span>
          </p>
          <div class="mt-auto flex h-24 items-end gap-[2px] pt-5 sm:h-28 sm:gap-[3px]" aria-hidden="true">
            {#each days as d, i (d.d)}
              <span class="grow-y flex-1 rounded-t-[4px] rounded-b-[2px]"
                    style="height:{Math.max(4, Math.sqrt(d.v / dayMax) * 100)}%; --d:{200 + i * 18}ms; background:{d.v === dayMax && d.v > 0 ? 'var(--hero-warm)' : isNow && d.d > today ? 'color-mix(in oklab, var(--hero-ink) 10%, transparent)' : 'color-mix(in oklab, var(--hero-soft) 75%, transparent)'}"></span>
            {/each}
          </div>
          {#if meter}
            <div class="mt-4 h-2.5 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--hero-ink)_15%,transparent)]" role="presentation">
              <span class="grow-x block h-full rounded-full" style="width:{Math.min(100, meter.pct * 100)}%; background:{meter.pct > 1 ? 'var(--hero-warm)' : 'var(--hero-soft)'}; --d:500ms"></span>
            </div>
            <p class="mt-1.5 text-[13px] text-[var(--muted)]">{meter.text}</p>
          {/if}
        </section>

        <!-- the four biggest categories as pastel tiles -->
        {#each tiles as c, i (c.id)}
          {@const parts = splitEmoji(c.name)}
          <button class="tile tile-btn pop-in {TINTS[i]} flex min-h-[7.5rem] flex-col p-4 text-left" style="--d:{200 + i * 70}ms" onclick={() => pickCategory(c)}>
            <span class="flex w-full items-start justify-between gap-2">
              <span class="truncate text-[13px] font-semibold">{parts[1] || c.name}</span>
              <span class="tile-emoji text-xl leading-none" aria-hidden="true">{parts[0] || "•"}</span>
            </span>
            <span class="display mt-auto pt-2 text-[1.6rem]"><Money value={c.amount} whole /></span>
            <span class="text-[12px] font-medium opacity-85">{Math.round((c.amount / summary.expense) * 100)}% of spending · {c.count} {c.count === 1 ? "entry" : "entries"}</span>
          </button>
        {/each}
      </div>

      {/if}

      <div class="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-4">
        <section class="panel rise-in p-4 sm:p-5" style="--d:420ms">
          <div class="flex items-center justify-between">
            <h2 class="title text-lg">{app.anime === "chuuni" ? word("latest", "") : "Latest"}</h2>
            <button class="chip !min-h-9" onclick={() => go("transactions")}>See all</button>
          </div>
          {#if recent.length}
            <ul class="mt-1 divide-y divide-line">
              {#each recent as tx, i (tx.id)}<li class="rise-in" style="--d:{480 + i * 50}ms"><TxRow {tx} onclick={() => openEdit(tx)} /></li>{/each}
            </ul>
          {:else}
            <p class="py-6 text-ink-2">No transactions this month.</p>
          {/if}
        </section>
        <section class="panel rise-in p-4 sm:p-5" style="--d:480ms">
          <div class="flex items-center justify-between">
            <h2 class="title text-lg">Accounts</h2>
            <button class="chip !min-h-9" onclick={() => go("accounts")}>All</button>
          </div>
          <ul class="mt-1 divide-y divide-line">
            {#each topAccounts as a, i (a.id)}
              <li class="rise-in flex items-center gap-3 py-2.5" style="--d:{540 + i * 50}ms">
                <span class="sq {ACC_TINTS[i]} !size-9 !rounded-[11px] text-sm font-bold">{a.name.slice(0, 1).toUpperCase()}</span>
                <span class="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
                <span class="num font-semibold {a.balance < 0 ? 'text-[var(--out)]' : ''}"><Money value={a.balance} /></span>
              </li>
            {/each}
          </ul>
          <div class="mt-2 flex items-center justify-between rounded-2xl bg-inset px-3.5 py-3">
            <span class="text-sm font-medium text-muted">{word("netWorthShort", "Net worth")}</span>
            <span class="display text-xl"><Money value={app.meta?.netWorth ?? 0} /></span>
          </div>
        </section>
      </div>
    {/if}

    {#if !empty && !noAccounts && lk === "simple"}
      <section use:reveal class="panel p-5 sm:p-6">
        <h2 class="title text-lg">{word("flow", "Where the money went")}</h2>
        <p class="mb-3 text-sm text-muted">Tap a category to see its transactions.</p>
        <!-- Phones and tablets get the unrolled list; the flow diagram needs a wide screen. -->
        <div class="lg:hidden"><FlowList {summary} onpick={pickCategory} /></div>
        <div class="hidden h-full lg:block"><FlowChart {summary} monthLabel={month} onpick={pickCategory} /></div>
      </section>
    {/if}

    {#if hasHistory}
      <div class="grid gap-4 lg:gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div use:reveal class="h-full">
        <ChartCard
          title={word("trend", "Money in and out")}
          note="12 months up to {monthName(app.month)}. Tap a month to open it."
          legend={[{ label: "Money in", color: "var(--in)" }, { label: "Money out", color: "var(--out)" }]}
          table={{ columns: ["Month", "In", "Out", "Net"], rows: trend.map((m) => [monthName(m.month), peso(m.income), peso(m.expense), peso(m.income - m.expense, { sign: true })]) }}
        >
          <TrendChart data={trend} selected={app.month} onselect={(m) => (app.month = m)} />
        </ChartCard>
        </div>

        <!-- On phones the list above already ranks the categories. -->
        <div class="hidden h-full lg:block">
          <div use:reveal class="h-full">
          <ChartCard
            title={word("categories", "Spending by category")}
            note={summary.expense > 0 ? "Tap a category to see its transactions." : ""}
            table={summary.expense_by_category.length ? { columns: ["Category", "Spent", "Share"], rows: summary.expense_by_category.map((c) => [c.name, peso(c.amount), Math.round((c.amount / summary.expense) * 100) + "%"]) } : null}
          >
            {#if summary.expense_by_category.length}
              <CategoryBars items={summary.expense_by_category.slice(0, 6)} total={summary.expense} onpick={pickCategory} />
              {#if summary.expense_by_category.length > 6}
                <p class="mt-3 text-sm text-muted">Plus {summary.expense_by_category.length - 6} smaller categories. Open Table to see them all.</p>
              {/if}
            {:else}
              <p class="py-6 text-ink-2">No spending in {month}.</p>
            {/if}
          </ChartCard>
          </div>
        </div>
      </div>

      <div class="grid gap-4 lg:gap-5">
        <div use:reveal class="h-full">
        <ChartCard
          title={word("networth", "Net worth")}
          note="Everything you have minus everything you owe"
          table={{ columns: ["Month", "Have", "Owe", "Net worth"], rows: worth.map((w) => [monthName(w.month), peso(w.assets), peso(w.debts), peso(w.total)]) }}
        >
          <p class="display text-3xl"><Money value={app.meta?.netWorth ?? 0} /></p>
          <div class="mt-3">
            <BalanceLine
              name="Net worth"
              points={worth.map((w) => ({ key: w.month, value: w.total }))}
              label={(p) => monthName(p.key)}
              tick={(p) => monthShort(p.key)}
              height={250}
            />
          </div>
        </ChartCard>
        </div>


      </div>
    {/if}
  {/if}
</div>
