<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

import type { VpsServer } from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";
import { useServersStore } from "@/stores/Servers/servers.store";

const props = defineProps<{ server: VpsServer | null }>();
const isOpen = defineModel<boolean>({ required: true });

const store = useServersStore();
const isSaving = ref(false);
const error = ref("");

const form = reactive({
  label: "",
  groupName: "",
  panelUrl: "",
  serverId: "",
  apiToken: "",
});

const existingGroups = computed(() =>
  Array.from(new Set(store.servers.map((item) => item.groupName).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
);

watch(
  isOpen,
  (open) => {
    if (!open) return;
    error.value = "";
    form.label = props.server?.label ?? "";
    form.groupName = props.server?.groupName ?? "";
    form.panelUrl = props.server?.panelUrl ?? "";
    form.serverId = props.server?.serverId ?? "";
    form.apiToken = "";
  },
  { immediate: true },
);

async function submit(): Promise<void> {
  error.value = "";
  isSaving.value = true;
  try {
    if (props.server) {
      await store.updateServer(props.server.id, {
        label: form.label,
        groupName: form.groupName,
        panelUrl: form.panelUrl,
        serverId: form.serverId,
        ...(form.apiToken.trim() ? { apiToken: form.apiToken.trim() } : {}),
      });
    } else {
      await store.addServer({
        label: form.label,
        groupName: form.groupName,
        panelUrl: form.panelUrl,
        serverId: form.serverId,
        apiToken: form.apiToken.trim(),
      });
    }
    isOpen.value = false;
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="server ? 'Edit VPS' : 'Add VirtFusion VPS'">
    <form class="space-y-4" @submit.prevent="submit">
      <FormField v-model="form.label" label="Label (optional)" placeholder="e.g. Edge Node 01" />

      <FormField
        v-model="form.groupName"
        label="Group (optional)"
        placeholder="e.g. Production, Edge, Backup"
        list="server-group-suggestions"
      />
      <datalist id="server-group-suggestions">
        <option v-for="group in existingGroups" :key="group" :value="group" />
      </datalist>

      <FormField
        v-model="form.panelUrl"
        label="VirtFusion Panel URL"
        type="url"
        required
        placeholder="https://cp.example.com"
      />

      <FormField v-model="form.serverId" label="Server ID" required placeholder="e.g. 42" />

      <FormField
        v-model="form.apiToken"
        :label="server ? 'API Token (leave blank to keep current)' : 'API Token'"
        type="password"
        :required="!server"
        :placeholder="server ? 'Saved securely (leave blank to keep)' : 'VirtFusion Bearer token'"
      />

      <p v-if="error" class="text-sm text-danger">{{ error }}</p>

      <div class="flex justify-end gap-2 pt-2">
        <AppButton type="button" variant="secondary" @click="isOpen = false">Cancel</AppButton>
        <AppButton type="submit" :disabled="isSaving">
          {{ isSaving ? "Checking..." : server ? "Save" : "Add VPS" }}
        </AppButton>
      </div>
    </form>
  </Modal>
</template>
