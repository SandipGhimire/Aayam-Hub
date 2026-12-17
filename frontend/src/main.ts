import "@/assets/main.css";

import { createPinia } from "pinia";
import { createApp } from "vue";

import App from "./App.vue";
import { hideSplashWhenReady } from "./core/native/splash";
import router from "./router";

createApp(App).use(createPinia()).use(router).mount("#app");
void hideSplashWhenReady(router);
