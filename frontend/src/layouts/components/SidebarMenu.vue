<script setup lang="ts">
import { ExternalLink, LogOut } from "@lucide/vue";

import GitHubIcon from "@/components/Common/GitHubIcon.vue";
import { sidebarSections } from "@/core/app/navItems";
import { profile, WEFTER_REPOSITORY } from "@/core/app/profile";
import { signOut } from "@/core/app/signOut";
import { openLink } from "@/core/native/device";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <nav aria-label="Main" class="flex-1 space-y-5 overflow-y-auto p-3">
      <div
        v-for="section in sidebarSections"
        :key="section.title"
        class="space-y-1"
        :class="{ 'max-lg:hidden': section.isInBottomBar }"
      >
        <h2 v-if="section.title" class="px-3 pb-1 text-xs font-semibold text-ash">{{ section.title }}</h2>
        <RouterLink
          v-for="item in section.items"
          :key="item.name"
          :to="{ name: item.name }"
          class="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-ash transition-colors hover:bg-surface hover:text-paper"
          exact-active-class="bg-surface text-signal!"
        >
          <component :is="item.icon" :size="19" />
          {{ item.label }}
        </RouterLink>
      </div>
    </nav>

    <div class="p-3">
      <a
        :href="WEFTER_REPOSITORY"
        class="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-ash transition-colors hover:bg-surface hover:text-paper"
        @click.prevent="openLink(WEFTER_REPOSITORY)"
      >
        <GitHubIcon :size="19" />
        <span class="flex-1">Wefter on GitHub</span>
        <ExternalLink :size="15" />
      </a>
    </div>

    <div class="pb-safe-3 border-t border-line pt-3 pr-2 pl-4">
      <div class="flex items-center gap-3">
        <UserAvatar />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold">{{ profile.name }}</p>
          <p class="truncate text-sm text-ash">{{ auth.user?.username }}</p>
        </div>
        <button
          type="button"
          aria-label="Sign out"
          title="Sign out"
          class="flex size-11 shrink-0 items-center justify-center rounded-lg text-ash transition-colors hover:bg-danger/10 hover:text-danger"
          @click="signOut"
        >
          <LogOut :size="19" />
        </button>
      </div>
    </div>
  </div>
</template>
