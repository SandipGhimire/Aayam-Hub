<script setup lang="ts">
import { ref } from "vue";

import SyncBadge from "@/components/Sync/SyncBadge.vue";
import { useSyncStore } from "@/stores/Authenticator/sync.store";
import SyncProblems from "./SyncProblems.vue";

const sync = useSyncStore();
const isShowingProblems = ref(false);
</script>

<template>
  <SyncBadge :status="sync.status" @refresh="sync.refresh" @show-problems="isShowingProblems = true" />
  <SyncProblems v-model="isShowingProblems" />
</template>
