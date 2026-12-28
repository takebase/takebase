import { mount } from "svelte";
import Host from "./Host.svelte";

const target = document.getElementById("admin");
if (target) mount(Host, { target, props: { apiBase: "/_admin/" } });
