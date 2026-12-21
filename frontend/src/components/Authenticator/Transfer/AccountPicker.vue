<script setup lang="ts">
import { computed } from "vue";

export interface PickerAccount {
  id: string;
  name: string;
  username: string;
}

const props = defineProps<{ accounts: PickerAccount[] }>();
/** Ids of the chosen accounts. */
const selected = defineModel<string[]>({ required: true });

/** A sync can remove an account that was selected. */
const count = computed(() => props.accounts.filter(({ id }) => selected.value.includes(id)).length);
const isAllSelected = computed(() => count.value === props.accounts.length);

const toggleAll = () => (selected.value = isAllSelected.value ? [] : props.accounts.map(({ id }) => id));
</script>

<template>
  <fieldset>
    <legend class="sr-only">Accounts</legend>
    <div class="flex items-center justify-between gap-3">
      <span class="text-sm text-ash">{{ count }} of {{ accounts.length }} selected</span>
      <button
        type="button"
        class="min-h-11 rounded-lg px-2 text-sm font-medium text-signal hover:text-signal-strong"
        @click="toggleAll"
      >
        {{ isAllSelected ? "Select none" : "Select all" }}
      </button>
    </div>
    <div class="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
      <label
        v-for="account in accounts"
        :key="account.id"
        class="flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2 hover:bg-surface"
      >
        <input v-model="selected" type="checkbox" :value="account.id" class="size-4.5 shrink-0 accent-signal" />
        <span class="min-w-0">
          <span class="block truncate text-sm font-medium">{{ account.name }}</span>
          <span v-if="account.username" class="block truncate text-sm text-ash">{{ account.username }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>
