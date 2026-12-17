<script setup lang="ts">
import { profile } from "@/core/app/profile";
import { version } from "../../../package.json";
</script>

<template>
  <footer class="items-center justify-between border-t border-line px-8 py-4 text-sm text-ash">
    <span>Made by {{ profile.name }}</span>
    <span>Version {{ version }}</span>
  </footer>
</template>
