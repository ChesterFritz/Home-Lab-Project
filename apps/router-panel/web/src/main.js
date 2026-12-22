// Opens the theme this device chose. Only that theme's code and styles are downloaded.
import { mount } from "svelte";
import { look } from "./lib/look.js";

const target = document.getElementById("app");
const open = async () => {
  if (look() === "normal") {
    const [{ default: App }, { apply }, { applySeason }] = await Promise.all([import("./plain/App.svelte"), import("./plain/lib/theme.svelte.js"), import("./lib/season.svelte.js")]);
    apply(); applySeason();
    mount(App, { target });
  } else mount((await import("./App.svelte")).default, { target });
};
open().catch(() => { target.innerHTML = '<p class="boot">The page did not load. Check the connection, then reload.</p>'; });
