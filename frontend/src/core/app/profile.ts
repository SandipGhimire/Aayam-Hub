import { APP_CONFIG } from "./config";

export const WEFTER_REPOSITORY = "https://github.com/Wefters/Wefter";

/** Shown in the sidebar and in the "My details" section of the About page. */
export const profile = {
  name: "Sandip Ghimire",
  role: `Developer of ${APP_CONFIG.name} and Wefter`,
  /** Its Gravatar picture is shown. Without one, the initials are. */
  gravatarEmail: import.meta.env.VITE_GRAVATAR_EMAIL?.trim() ?? "",
  links: [
    { label: "GitHub", text: "github.com/SandipGhimire", url: "https://github.com/SandipGhimire" },
    { label: "Wefter", text: "wefter.dev", url: "https://wefter.dev" },
    { label: "Source", text: "github.com/Wefters/Wefter", url: WEFTER_REPOSITORY },
  ],
};
