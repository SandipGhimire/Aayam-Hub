<script setup lang="ts">
import { onMounted, ref } from "vue";
import { isNativeBridgeAvailable } from "@wefterjs/core";
import { api } from "@/core/api/client";

const apiStatus = ref("Checking...");
const platform = isNativeBridgeAvailable() ? "Native" : "Browser";

onMounted(async () => {
  try {
    const { data } = await api.get<{ ok: boolean }>("/health");
    apiStatus.value = data.ok ? "Connected" : "Error";
  } catch {
    apiStatus.value = "Offline (start backend on :3001)";
  }
});
</script>

<template>
  <main class="mx-auto mt-16 max-w-md p-6">
    <h1 class="text-3xl font-bold">PersonalApp</h1>
    <p class="mt-5 rounded-lg bg-gray-100 px-4 py-3">Backend: <strong>{{ apiStatus }}</strong></p>
    <p class="mt-2 rounded-lg bg-gray-100 px-4 py-3">Running in: <strong>{{ platform }}</strong></p>
  </main>
</template>
