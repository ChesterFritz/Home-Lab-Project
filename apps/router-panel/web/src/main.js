import "./app.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { apply } from "./lib/theme.svelte.js";
import { applySeason } from "./lib/season.svelte.js";

apply();
applySeason();

mount(App, { target: document.getElementById("app") });
