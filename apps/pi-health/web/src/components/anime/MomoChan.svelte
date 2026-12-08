<script>
  // Momo: the Kirino theme's built-in character, an original imouto (little sister) drawn in SVG,
  // anime style: fine line art, gradient hair and eyes, a side ponytail and a sailor uniform.
  // pose "bust" = head & shoulders for the status card; "full" = standing, hands behind her back, for the page corner.
  // mood: happy | normal | worried | angry | dizzy
  let { mood = "normal", pose = "bust", size = 112, onpoke = null } = $props();
  const uid = $props.id();
  let squish = $state(false);
  const full = $derived(pose === "full");
  const hb = $derived(full ? 152 : 124); // how far the long hair falls

  const line = "#2b1420", lw = 1.5;
  const skin = "#fff0e8", skinSh = "#f6cbbd", skinLine = "#c98a7a";
  const hairHi = "#c9877a";
  const navy = "#2e3566", navySh = "#1f2448", scarf = "#ff4f9a";

  function poke() {
    if (!onpoke) return;
    squish = false; requestAnimationFrame(() => (squish = true));
    onpoke();
  }
</script>

{#snippet body()}
  <svg viewBox={full ? "0 0 120 228" : "0 0 120 120"} width={full ? undefined : size} height={full ? undefined : size}
    aria-hidden="true" overflow={full ? "visible" : "hidden"}>
    <defs>
      <linearGradient id="{uid}-hair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7a4236" /><stop offset=".55" stop-color="#55291f" /><stop offset="1" stop-color="#3a1a16" />
      </linearGradient>
      <linearGradient id="{uid}-iris" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5a1430" /><stop offset=".5" stop-color="#c2335f" /><stop offset="1" stop-color="#ffa07a" />
      </linearGradient>
      <linearGradient id="{uid}-cheek" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color={skinSh} stop-opacity=".9" /><stop offset="1" stop-color={skinSh} stop-opacity="0" />
      </linearGradient>
    </defs>

    <g stroke={line} stroke-width={lw} stroke-linejoin="round" stroke-linecap="round">
      <!-- long hair behind -->
      <path d="M30 52 C25 20 44 9 60 9 C77 9 96 20 90 52 C92 80 96 {hb - 22} 100 {hb} L20 {hb} C24 {hb - 22} 28 80 30 52 Z" fill="url(#{uid}-hair)" />

      {#if full}
        <!-- arms, hands tucked behind her back -->
        <path d="M38 100 C30 108 28 124 33 138 L40 137 C38 124 40 112 44 104 Z" fill={navy} />
        <path d="M82 100 C90 108 92 124 87 138 L80 137 C82 124 80 112 76 104 Z" fill={navy} />
        <path d="M32 132 L40 131.5 M88 132 L80 131.5" stroke="#fff" stroke-width="1.6" />
        <!-- legs, knee socks, loafers -->
        <path d="M47 166 L46 212 L55 212 L56 166 Z M64 166 L65 212 L74 212 L73 166 Z" fill={skin} />
        <path d="M46 192 L46 214 L55 214 L55.4 192 Z M64.6 192 L65 214 L74 214 L74 192 Z" fill={navySh} />
        <path d="M44 214 C44 222 58 222 57 214 Z M63 214 C62 222 76 222 76 214 Z" fill="#4a2a22" />
        <!-- pleated skirt -->
        <path d="M36 136 L27 170 L93 170 L84 136 Z" fill={navy} />
        <path d="M44 138 L38 169 M52 138 L49 169 M60 138 V169 M68 138 L71 169 M76 138 L82 169" fill="none" stroke={navySh} stroke-width="1.2" />
        <path d="M28.5 165 L91.5 165" fill="none" stroke="#fff" stroke-width="1.2" opacity=".8" />
        <!-- blouse -->
        <path d="M40 96 C34 102 33 118 36 138 L84 138 C87 118 86 102 80 96 L60 106 Z" fill="#fbf7ff" />
        <path d="M44 120 Q60 124 76 120" fill="none" stroke="#d9d2ea" stroke-width="1.2" />
      {:else}
        <path d="M16 124 C18 106 32 99 46 96 L60 106 L74 96 C88 99 102 106 104 124 Z" fill="#fbf7ff" />
      {/if}

      <!-- neck with a soft shadow under the chin -->
      <path d="M53 80 L53 97 Q60 102 67 97 L67 80 Z" fill={skin} />
      <path d="M53 84 Q60 92 67 84 L67 89 Q60 95 53 89 Z" fill={skinSh} stroke="none" />

      <!-- sailor collar and scarf -->
      <path d="M44 95 L60 113 L76 95 L90 101 C92 108 84 114 74 116 L60 124 L46 116 C36 114 28 108 30 101 Z" fill={navy} />
      <path d="M35 103 C38 109 44 111 50 112 M85 103 C82 109 76 111 70 112" fill="none" stroke="#fff" stroke-width="1.3" />
      <g transform="translate(60 113)">
        <path d="M0 0 L-11 -5 L-10 5 Z M0 0 L11 -5 L10 5 Z" fill={scarf} stroke-width="1.3" />
        <path d="M-2 2 L-6 15 L-1 13 Z M2 2 L6 15 L1 13 Z" fill={scarf} stroke-width="1.2" />
        <circle r="2.6" fill="#ff86bb" stroke-width="1.2" />
      </g>

      <!-- face: pointed anime chin -->
      <path d="M39 48 C38 65 43 78 52 85 Q60 91 68 85 C77 78 82 65 81 48 Z" fill={skin} />
      <path d="M39 50 Q60 64 81 50 L81 58 Q60 68 39 58 Z" fill="url(#{uid}-cheek)" stroke="none" />

      <!-- side ponytail (her left), with a pink scrunchie -->
      <g class="tail">
        <path d="M82 24 C101 16 113 30 110 50 C107 74 117 {full ? 110 : 96} 113 {full ? 140 : 118} C104 {full ? 118 : 100} 99 84 97 64 C96 48 92 38 84 33 Z" fill="url(#{uid}-hair)" />
        <path d="M104 40 C102 60 106 80 108 {full ? 116 : 104} M100 56 C100 72 103 88 104 98" fill="none" stroke={hairHi} stroke-width="1.1" opacity=".7" />
      </g>
      <g transform="translate(88 27) rotate(-30)">
        <ellipse rx="7" ry="4.6" fill={scarf} stroke-width="1.3" />
        <path d="M-4 -3 Q-3 0 -4 3 M0 -4 Q1 0 0 4 M4 -3 Q5 0 4 3" fill="none" stroke="#c2185b" stroke-width="1" />
      </g>

      <!-- locks framing the face -->
      <path d="M38 42 C31 62 34 84 28 106 C38 94 42 74 43 56 Z" fill="url(#{uid}-hair)" />
      <path d="M82 42 C88 60 86 80 90 100 C81 90 78 72 77 56 Z" fill="url(#{uid}-hair)" />
    </g>

    <!-- eyes -->
    <g class="eyes">
      {#if mood === "happy"}
        {#each [[49, -1], [71, 1]] as [cx, s]}
          <path d="M{cx - 6.5} 67 Q{cx} 59.5 {cx + 6.5} 67" fill="none" stroke={line} stroke-width="2.4" stroke-linecap="round" />
          <path d="M{cx + 6.5 * s} 67 l{1.8 * s} -1.5" fill="none" stroke={line} stroke-width="1.6" stroke-linecap="round" />
        {/each}
      {:else if mood === "dizzy"}
        {#each [49, 71] as cx}
          <path d="M{cx} 65 m-6 0 a6 6 0 1 0 6 -6 a4 4 0 1 0 -4 4 a1.8 1.8 0 1 0 1.8 -1.8" fill="none" stroke={line} stroke-width="1.8" stroke-linecap="round" />
        {/each}
      {:else}
        {#each [[49, -1], [71, 1]] as [cx, s]}
          <ellipse {cx} cy="65.5" rx="6.6" ry="7.6" fill="#fff" />
          <ellipse {cx} cy="66" rx="5.2" ry="7" fill="url(#{uid}-iris)" />
          <ellipse {cx} cy="61.4" rx="5.2" ry="2.6" fill="#2a0a18" opacity=".35" />
          <ellipse {cx} cy="65.5" rx="2.1" ry="3.3" fill="#2a0a18" />
          <circle cx={cx - 1.8 * s} cy="61.8" r="2.1" fill="#fff" />
          <circle cx={cx + 2 * s} cy="69.4" r="1" fill="#fff" />
          <path d="M{cx - 2.5} 70.5 Q{cx} 72 {cx + 2.5} 70.5" fill="none" stroke="#ffd0c0" stroke-width=".9" opacity=".9" />
          {#if mood === "angry"}
            <path d="M{cx - 8 * s} 54 L{cx + 9 * s} 54 L{cx + 9 * s} 60 L{cx - 8 * s} 63.5 Z" fill={skin} />
            <path d="M{cx - 7.5 * s} 63.5 L{cx + 7.5 * s} 59.8 l{2.2 * s} 1" fill="none" stroke={line} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          {:else}
            <!-- heavy upper lash with an outer flick -->
            <path d="M{cx - 7.2 * s} 62 Q{cx - 1 * s} 55.2 {cx + 7.4 * s} 60.6 l{2.4 * s} 1.6" fill="none" stroke={line} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M{cx + 5.5 * s} 58.6 l{2 * s} -2" fill="none" stroke={line} stroke-width="1.2" stroke-linecap="round" />
          {/if}
          <path d="M{cx + 2 * s} 73 Q{cx + 5 * s} 72.6 {cx + 6.6 * s} 70.4" fill="none" stroke={line} stroke-width="1" stroke-linecap="round" opacity=".55" />
        {/each}
      {/if}
    </g>

    <!-- thin brows, showing through the bangs -->
    <g stroke={line} stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".85">
      {#each [[49, -1], [71, 1]] as [cx, s]}
        {#if mood === "angry"}<path d="M{cx - 6 * s} 55 L{cx + 6 * s} 51" />
        {:else if mood === "worried" || mood === "dizzy"}<path d="M{cx - 6 * s} 51 Q{cx} 50 {cx + 6 * s} 53" />
        {:else}<path d="M{cx - 6 * s} 53 Q{cx} 50.5 {cx + 6 * s} 52" />{/if}
      {/each}
    </g>

    <!-- blush, nose, mouth -->
    <g fill="#ff7aa8" opacity={mood === "angry" || mood === "happy" ? 0.6 : 0.42}>
      <ellipse cx="44" cy="75" rx="5" ry="2.4" /><ellipse cx="76" cy="75" rx="5" ry="2.4" />
    </g>
    <g stroke="#ff4f8a" stroke-width=".8" stroke-linecap="round" opacity=".6">
      <path d="M42 74l-1 2M44.5 74l-1 2M47 74l-1 2M74 74l-1 2M76.5 74l-1 2M79 74l-1 2" />
    </g>
    <path d="M60.4 73.5 l-.9 1.8" stroke={skinLine} stroke-width="1" stroke-linecap="round" />
    <g stroke={line} stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
      {#if mood === "happy"}
        <path d="M55.5 79 Q60 85.5 64.5 79 Q60 80 55.5 79 Z" fill="#b8264f" /><path d="M57.5 82.6 Q60 84 62.5 82.6" fill="none" stroke="#ff8fa8" stroke-width="1.4" />
      {:else if mood === "angry"}
        <path d="M56.5 81.5 Q60 77.5 63.5 81.5 Q60 82.6 56.5 81.5 Z" fill="#b8264f" />
        <path d="M58.6 80.2 l.9 1.6 .9 -1.8" fill="#fff" stroke-width=".6" />
      {:else if mood === "worried"}
        <path d="M57 81.5 Q60 79.5 63 81.5" fill="none" />
      {:else if mood === "dizzy"}
        <path d="M55.5 81 Q57.5 79 59.5 81 Q61.5 83 63.5 81 Q64.5 80 65 80.5" fill="none" />
      {:else}
        <path d="M57.5 80.5 Q60 82 62.5 80.5" fill="none" />
      {/if}
    </g>

    <!-- bangs and the "angel ring" shine -->
    <g stroke={line} stroke-width={lw} stroke-linejoin="round" stroke-linecap="round">
      <path d="M34 56 C30 26 46 15 61 15 C80 15 93 30 86 58 Q83 50 80 44 Q80 52 77.5 58 Q74.5 48 72.5 38 Q70.5 48 66.5 55 Q66.5 45 63.5 34 Q60.5 46 56.5 53 Q57.5 44 55.5 36 Q51.5 46 47.5 57 Q47.5 49 45.5 42 Q42.5 50 40.5 57 Q38.5 52 37.5 47 Q36 52 34 56 Z" fill="url(#{uid}-hair)" />
      <path d="M60 16 Q62 6 70 6 Q64 9 62.5 16" fill="url(#{uid}-hair)" />
    </g>
    <path d="M40 30 Q47 24 54 23 M60 22 Q68 22 76 26 M79 29 Q82 31 84 34" fill="none" stroke={hairHi} stroke-width="2.2" stroke-linecap="round" opacity=".8" />
    <path d="M50 26 l1 8 M70 26 l-1 9 M58 24 l0 6" fill="none" stroke="#2b1420" stroke-width=".8" opacity=".35" />
    <!-- a little star clip -->
    <path transform="translate(42 36) rotate(-12) scale(.9)" d="M0 -5 L1.5 -1.6 L5 -1.5 L2.3 .9 L3.1 4.6 L0 2.6 L-3.1 4.6 L-2.3 .9 L-5 -1.5 L-1.5 -1.6 Z" fill="#ffd23f" stroke={line} stroke-width="1" stroke-linejoin="round" />

    {#if mood === "angry"}
      <g transform="translate(96 22)" stroke="#e53935" stroke-width="2.4" stroke-linecap="round" fill="none">
        <path d="M-5 -1.5 Q-1.5 -1.5 -1.5 -5M1.5 -5 Q1.5 -1.5 5 -1.5M5 1.5 Q1.5 1.5 1.5 5M-1.5 5 Q-1.5 1.5 -5 1.5" />
      </g>
    {:else if mood === "worried"}
      <path d="M33 52 Q36 58 33 61 Q30 58 33 52 Z" fill="#9fd4ff" stroke={line} stroke-width="1" />
    {/if}
  </svg>
{/snippet}

{#if onpoke}
  <button type="button" class="momo {full ? 'full' : ''} {squish ? 'squish' : ''}" onclick={poke} onanimationend={() => (squish = false)}
    aria-label="Momo, the Kirino theme's character. Tap to hear what she thinks.">{@render body()}</button>
{:else}
  <div class="momo {full ? 'full' : ''}" aria-hidden="true">{@render body()}</div>
{/if}

<style>
  .momo { display: block; flex: none; padding: 0; border: 0; background: none; animation: bob 3.4s ease-in-out infinite; transform-origin: 50% 100%; }
  button.momo { cursor: pointer; }
  .momo.full { animation-duration: 5s; height: 100%; }
  .momo.full :global(svg) { height: 100%; width: auto; display: block; }
  .momo:focus-visible { outline: 3px dashed var(--c-brand); outline-offset: 4px; border-radius: 24px; }
  .momo.squish { animation: squish .45s cubic-bezier(.3,1.6,.5,1); }
  .eyes { transform-origin: 60px 65px; animation: blink 4.8s infinite; }
  .tail { transform-origin: 88px 28px; animation: sway 3.4s ease-in-out infinite; }
  @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
  @keyframes squish { 0% { transform: scale(1); } 30% { transform: scale(1.08, .93); } 60% { transform: scale(.97, 1.04); } 100% { transform: scale(1); } }
  @keyframes blink { 0%, 93%, 100% { transform: scaleY(1); } 95.5% { transform: scaleY(.08); } }
  @keyframes sway { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(-4deg); } }
  @media (prefers-reduced-motion: reduce) { .momo, .eyes, .tail { animation: none; } }
</style>
