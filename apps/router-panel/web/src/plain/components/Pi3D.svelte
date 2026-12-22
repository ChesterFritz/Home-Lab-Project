<script>
  // The Orange Pi PC in 3D, on the Homelab page. Drag to turn it; "Look inside" lifts the
  // heatsink and labels the processor, memory, network and microSD with live numbers.
  import Model3D from "./Model3D.svelte";
  let { online = true, cpu = null, temp = null, mem = null, rx = null, tx = null, disk = null, onfallback } = $props();

  const views = [["hero", "Angle"], ["front", "Front"], ["ports", "Ports"], ["top", "Top"]];
  const sliders = [
    { key: "inside", label: "Look inside", min: 0, max: 1, step: 0.01, text: (v) => (v > 0.5 ? "heatsink lifted, parts labelled" : "heatsink on") },
  ];
  const label = $derived(
    `3D model of the Orange Pi PC. Processor ${cpu == null ? "unknown" : `${Math.round(cpu)}% busy`}` +
    `${temp == null ? "" : `, ${Math.round(temp)} °C, the chip glows warmer as it heats up`}. Drag to turn it; Adjust lifts the heatsink and labels the parts.`,
  );
  const loader = async () => { const m = await import("../lib/orangepi3d.js"); return { ...m, create: m.createPiScene }; };
</script>

<Model3D {loader} storageKey="router-panel:pi3d" {views} {sliders} {label} expose="piScene" name="Orange Pi" {onfallback}
         live={{ online, cpu, temp, mem, rx, tx, disk }} />
