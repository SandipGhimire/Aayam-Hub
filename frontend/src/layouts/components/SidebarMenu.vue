<script setup lang="ts">
import { LogOut } from "@lucide/vue";

import { navItems } from "@/core/app/navItems";
import { signOut } from "@/core/app/signOut";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <nav aria-label="Main" class="flex-1 space-y-1 overflow-y-auto p-3">
      <RouterLink
        v-for="item in navItems"
        :key="item.name"
        :to="{ name: item.name }"
        class="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-ash transition-colors hover:bg-surface hover:text-paper"
        exact-active-class="bg-surface text-signal!"
      >
        <component :is="item.icon" :size="19" />
        {{ item.label }}
      </RouterLink>
    </nav>
    <div class="pb-safe-3 border-t border-line p-3">
      <p class="truncate px-3 py-2 text-sm text-ash" :title="auth.user?.username">{{ auth.user?.username }}</p>
      <button
        type="button"
        class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-ash transition-colors hover:bg-surface hover:text-paper"
        @click="signOut"
      >
        <LogOut :size="19" />
        Sign out
      </button>
    </div>
  </div>
</template>
