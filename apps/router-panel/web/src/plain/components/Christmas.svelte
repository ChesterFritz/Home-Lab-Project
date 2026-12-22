<script>
  // The Christmas layer: snowfall over everything, and a string of twinkling lights draped
  // across the top of the page. Purely decorative, so it is hidden from screen readers and
  // never takes a click.
  import { season } from "../../lib/season.svelte.js";
  import { startSnow } from "../lib/snow.js";
  import { reduced } from "../lib/motion.js";

  let canvas = $state();
  let w = $state(0);
  const calm = reduced();

  $effect(() => {
    if (!canvas || !season.snow || calm) return;
    const d = new Date(season.now);
    const eve = d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25);
    const s = startSnow(canvas, { density: eve ? 1.6 : 1 });
    return () => s.stop();
  });

  // The wire sags between hooks every ~150px; bulbs hang along each sag.
  const COLORS = ["#e2453c", "#f3c24b", "#3fae6a", "#4a9ae0", "#f06fa4"];
  const lights = $derived.by(() => {
    const n = Math.max(3, Math.round(w / 150)), seg = w / n, sag = 16, top = 6;
    let d = `M0 ${top}`;
    const bulbs = [];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const x0 = i * seg, x1 = x0 + seg, cx = x0 + seg / 2;
      d += ` Q${cx} ${top + sag * 2} ${x1} ${top}`;
      for (const t of [0.2, 0.5, 0.8]) {
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
        const y = (1 - t) ** 2 * top + 2 * (1 - t) * t * (top + sag * 2) + t * t * top;
        // a fixed pseudo-random rhythm so the twinkle doesn't look like a marching chase
        const r = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
        bulbs.push({ x, y, c: COLORS[k % COLORS.length], delay: (r * 4).toFixed(2), dur: (1.6 + r * 2.2).toFixed(2), tilt: ((r - 0.5) * 30).toFixed(1) });
        k++;
      }
    }
    return { d, bulbs };
  });
</script>

<div class="xmas-lights" bind:clientWidth={w} aria-hidden="true">
  {#if w}
    <svg width={w} height="52" class="overflow-visible">
      <path d={lights.d} fill="none" stroke="var(--xmas-wire)" stroke-width="1.6" />
      {#each lights.bulbs as b}
        <g transform={`translate(${b.x} ${b.y}) rotate(${b.tilt})`}>
          <g class="bulb" style:--c={b.c} style:animation-delay={`${b.delay}s`} style:animation-duration={`${b.dur}s`}>
            <circle class="glow" cy="13" r="11" fill={b.c} />
            <rect x="-2.6" y="0" width="5.2" height="5" rx="1" fill="var(--xmas-cap)" />
            <path d="M0 4.5c-4 0-5.4 4.6-5.4 8 0 3.4 2.4 6.6 5.4 6.6s5.4-3.2 5.4-6.6c0-3.4-1.4-8-5.4-8Z" fill={b.c} />
            <ellipse cx="-1.8" cy="9.5" rx="1.3" ry="2.4" fill="#fff" opacity="0.55" />
          </g>
        </g>
      {/each}
    </svg>
  {/if}
</div>

{#if season.snow && !calm}
  <canvas bind:this={canvas} class="pointer-events-none fixed inset-0 z-[15]" aria-hidden="true"></canvas>
{/if}
