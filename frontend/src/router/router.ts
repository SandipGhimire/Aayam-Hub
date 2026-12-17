import "vue-router";

declare module "vue-router" {
  interface RouteMeta {
    /** Shown in the header and the browser tab. */
    title?: string;
    requireAuth?: boolean;
    onlyGuest?: boolean;
  }
}
