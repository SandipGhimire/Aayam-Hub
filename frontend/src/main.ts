import "@/assets/css/main.css";

import { createPinia } from "pinia";
import { createApp } from "vue";

import App from "./App.vue";
import { hideSplashWhenReady } from "./core/native/splash";
import { setupAuthenticator } from "./core/setup/authenticator.setup";
import { setupComponents } from "./core/setup/components.setup";
import { setupLifecycle } from "./core/setup/lifecycle.setup";
import { setupMoney } from "./core/setup/money.setup";
import { setupNotifications } from "./core/setup/notifications.setup";
import { setupRouter } from "./core/setup/router.setup";
import router from "./router";
import { useSettingsStore } from "./stores/App/settings.store";
import { useAuthStore } from "./stores/Auth/auth.store";

const app = createApp(App).use(createPinia());

setupComponents(app);
setupRouter(router);
setupLifecycle();
setupAuthenticator();
setupMoney();
setupNotifications(router);

// The route guards need to know whether someone is signed in.
void Promise.all([useSettingsStore().load(), useAuthStore().restore()]).then(() => {
  app.use(router).mount("#app");
  return hideSplashWhenReady(router);
});
