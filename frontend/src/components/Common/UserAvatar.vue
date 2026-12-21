<script setup lang="ts">
import { onMounted, ref } from "vue";

import { profile } from "@/core/app/profile";
import { getNameInitials, gravatarUrl } from "@/core/utils/common.util";

const props = withDefaults(defineProps<{ size?: number }>(), { size: 40 });

const url = ref("");
const isLoaded = ref(false);

onMounted(async () => {
  // Twice the size, so that it is sharp on phones.
  if (profile.gravatarEmail) url.value = await gravatarUrl(profile.gravatarEmail, props.size * 2);
});
</script>

<!-- The Gravatar picture. Initials until it has loaded, when offline, and when there is none. -->
<template>
  <span
    aria-hidden="true"
    class="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-sm font-semibold text-signal"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    {{ getNameInitials(profile.name) }}
    <img
      v-if="url"
      v-show="isLoaded"
      :src="url"
      alt=""
      referrerpolicy="no-referrer"
      class="absolute inset-0 size-full object-cover"
      @load="isLoaded = true"
      @error="url = ''"
    />
  </span>
</template>
