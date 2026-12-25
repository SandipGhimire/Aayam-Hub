<script setup lang="ts">
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "@lucide/vue";
import { computed, ref, shallowRef } from "vue";

import AccountRow from "@/components/Money/Accounts/AccountRow.vue";
import CategoryForm from "@/components/Money/Categories/CategoryForm.vue";
import IconBadge from "@/components/Money/IconBadge.vue";
import { categoryIcon } from "@/core/app/moneyIcons";
import type { MenuItem } from "@/core/types/app/menu.type";
import type { CategoryKind, MoneyAccount, MoneyCategory } from "@/core/types/money/money.type";
import { errorMessage } from "@/core/utils/error.util";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useToastStore } from "@/stores/App/toast.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const money = useMoneyStore();
const forms = useMoneyFormsStore();
const confirm = useConfirmStore();
const toast = useToastStore();

const isCategoryFormOpen = ref(false);
const category = shallowRef<MoneyCategory | null>(null);
const kind = ref<CategoryKind>("expense");

/** Archived ones last. */
const byArchived = (a: { archived: boolean }, b: { archived: boolean }) => Number(a.archived) - Number(b.archived);
const accounts = computed(() => [...money.data.accounts].sort(byArchived));
const groups = computed(() =>
  (["expense", "income"] as const).map((kind) => ({
    kind,
    title: kind === "expense" ? "Expense categories" : "Income categories",
    categories: money.data.categories.filter((item) => item.kind === kind).sort(byArchived),
  })),
);

function openCategory(item: MoneyCategory | null, itemKind: CategoryKind): void {
  category.value = item;
  kind.value = itemKind;
  isCategoryFormOpen.value = true;
}

/** Does something that has no form to show an error in. */
async function attempt(task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch (error) {
    toast.show(errorMessage(error));
  }
}

async function remove(list: "accounts" | "categories", { id, name }: { id: string; name: string }): Promise<void> {
  const isSure = await confirm.ask({
    title: `Delete ${name}?`,
    text: "It has no transactions, so no balance changes. This can't be undone.",
    action: "Delete",
  });
  if (isSure) await attempt(() => money.remove(list, id));
}

function actionsFor(list: "accounts" | "categories", item: MoneyAccount | MoneyCategory, edit: () => void): MenuItem[] {
  const { id, archived } = item;
  return [
    { label: "Edit", icon: Pencil, action: edit },
    {
      label: archived ? "Use again" : "Archive",
      icon: archived ? ArchiveRestore : Archive,
      action: () => void attempt(() => money.update(list, id, { archived: !archived })),
    },
    {
      label: "Delete",
      icon: Trash2,
      isDanger: true,
      isDisabled: money.isUsed(id),
      action: () => void remove(list, item),
    },
  ];
}
</script>

<template>
  <div class="space-y-8">
    <div class="space-y-4">
      <Panel v-if="accounts.length > 0" title="Accounts">
        <AccountRow
          v-for="item in accounts"
          :key="item.id"
          is-link
          :account="item"
          class="pr-2!"
          :class="{ 'opacity-60': item.archived }"
        >
          <ActionMenu
            :label="`Actions for ${item.name}`"
            :items="actionsFor('accounts', item, () => forms.openAccount(item))"
          />
        </AccountRow>
      </Panel>
      <AppButton class="w-full sm:w-auto" @click="forms.openAccount(null)">
        <Plus :size="18" />
        Add account
      </AppButton>
    </div>

    <div class="grid grid-cols-1 items-start gap-8 md:grid-cols-2 md:gap-5">
      <div v-for="group in groups" :key="group.kind" class="space-y-4">
        <Panel :title="group.title">
          <div
            v-for="item in group.categories"
            :key="item.id"
            class="flex items-center gap-3 py-2 pr-2 pl-4"
            :class="{ 'opacity-60': item.archived }"
          >
            <IconBadge :icon="categoryIcon(item.icon)" :color="item.color" />
            <div class="min-w-0 flex-1">
              <h3 class="truncate font-medium">{{ item.name }}</h3>
              <p v-if="item.archived" class="text-sm text-ash">Archived</p>
            </div>
            <ActionMenu
              :label="`Actions for ${item.name}`"
              :items="actionsFor('categories', item, () => openCategory(item, group.kind))"
            />
          </div>
        </Panel>
        <AppButton variant="secondary" class="w-full sm:w-auto" @click="openCategory(null, group.kind)">
          <Plus :size="18" />
          Add {{ group.kind }} category
        </AppButton>
      </div>
    </div>
    <p class="text-sm text-ash">
      Something with transactions can be archived, but not deleted. Archived ones are no longer offered for new ones.
    </p>

    <CategoryForm v-model="isCategoryFormOpen" :category="category" :kind="kind" />
  </div>
</template>
