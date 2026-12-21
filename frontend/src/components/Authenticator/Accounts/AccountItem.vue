<script setup lang="ts">
import { Check, Pencil, Pin, PinOff, Trash2 } from "@lucide/vue";
import { computed, onScopeDispose, ref } from "vue";

import { codeAt, formatCode, useClock } from "@/core/lib/otp";
import { copyText, vibrate } from "@/core/native/device";
import type { MenuItem } from "@/core/types/app/menu.type";
import type { Account } from "@/core/types/authenticator/authenticator.type";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useToastStore } from "@/stores/App/toast.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import CountdownRing from "./CountdownRing.vue";

const props = defineProps<{ account: Account }>();
const emit = defineEmits<{ edit: [] }>();

const COPIED_MS = 1500;

const store = useAuthenticatorStore();
const confirm = useConfirmStore();
const toast = useToastStore();
const now = useClock();

const seconds = computed(() => Math.floor(now.value / 1000));
const secondsLeft = computed(() => props.account.period - (seconds.value % props.account.period));
/** Changes once per period, so the code is not worked out again every second. */
const step = computed(() => Math.floor(seconds.value / props.account.period));
const code = computed(() => codeAt(props.account, step.value * props.account.period * 1000));

const isCopied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
onScopeDispose(() => clearTimeout(timer));

async function copy(): Promise<void> {
  try {
    await copyText(code.value);
  } catch {
    toast.show("The code could not be copied.");
    return;
  }
  vibrate();
  isCopied.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (isCopied.value = false), COPIED_MS);
}

async function remove(): Promise<void> {
  const { id, name } = props.account;
  const isSure = await confirm.ask({
    title: `Delete ${name}?`,
    text: `You will no longer get codes for it here. Turn off two-factor sign-in at ${name} first, or you could lock yourself out.`,
    action: "Delete",
  });
  if (isSure) await store.deleteAccount(id);
}

const actions = computed<MenuItem[]>(() => [
  { label: "Edit", icon: Pencil, action: () => emit("edit") },
  {
    label: props.account.pinned ? "Unpin" : "Pin to top",
    icon: props.account.pinned ? PinOff : Pin,
    action: () => store.updateAccount(props.account.id, { pinned: !props.account.pinned }),
  },
  { label: "Delete", icon: Trash2, isDanger: true, action: remove },
]);
</script>

<template>
  <li class="relative rounded-xl border border-line bg-panel transition-colors hover:border-ash/40">
    <button
      type="button"
      class="flex w-full items-end gap-3 rounded-xl p-4 text-left"
      :aria-label="`Copy the code for ${account.name} ${account.username}`"
      @click="copy"
    >
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-1.5 pr-9">
          <span class="truncate font-medium">{{ account.name }}</span>
          <Pin v-if="account.pinned" :size="14" class="shrink-0 text-signal" />
        </span>
        <span class="block min-h-5 truncate pr-9 text-sm text-ash">{{ account.username }}</span>
        <span class="mt-2 block font-mono text-[1.75rem] leading-9 font-semibold tracking-wide whitespace-nowrap">
          {{ formatCode(code) }}
        </span>
      </span>
      <span v-if="isCopied" class="flex size-9 items-center justify-center rounded-full bg-success/15 text-success">
        <Check :size="20" />
      </span>
      <CountdownRing v-else :seconds-left="secondsLeft" :period="account.period" />
    </button>
    <ActionMenu :label="`Actions for ${account.name}`" :items="actions" class="absolute top-2 right-2" />
    <span role="status" class="sr-only">{{ isCopied ? "Code copied" : "" }}</span>
  </li>
</template>
