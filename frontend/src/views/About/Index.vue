<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";

import { profile } from "@/core/app/profile";
import { openLink } from "@/core/native/device";
import { getNameInitials } from "@/core/utils/common.util";
import { version } from "../../../package.json";
</script>

<template>
  <div class="space-y-8">
    <div class="flex items-center gap-4">
      <AppLogo :size="64" />
      <div>
        <h2 class="text-xl font-semibold">PersonalApp</h2>
        <p class="text-sm text-ash">Version {{ version }}</p>
      </div>
    </div>

    <p class="max-w-prose leading-relaxed text-ash">
      A private app for my own accounts, on my phone and in the browser. It is built with Vue and Wefter.
    </p>

    <Panel title="My details">
      <div class="flex items-center gap-4 p-4">
        <span
          aria-hidden="true"
          class="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface font-semibold text-signal"
        >
          {{ getNameInitials(profile.name) }}
        </span>
        <div>
          <h3 class="font-medium">{{ profile.name }}</h3>
          <p class="text-sm text-ash">{{ profile.role }}</p>
        </div>
      </div>
      <a
        v-for="link in profile.links"
        :key="link.url"
        :href="link.url"
        class="flex min-h-14 items-center gap-4 px-4 py-3 transition-colors hover:bg-surface"
        @click.prevent="openLink(link.url)"
      >
        <span class="w-16 shrink-0 text-sm text-ash">{{ link.label }}</span>
        <span class="min-w-0 flex-1 truncate">{{ link.text }}</span>
        <ExternalLink :size="17" class="shrink-0 text-ash" />
      </a>
    </Panel>
  </div>
</template>
