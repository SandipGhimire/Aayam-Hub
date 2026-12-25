<script setup lang="ts">
import { Search, SearchX, UserPlus, Users } from "@lucide/vue";
import { computed, ref } from "vue";

import Amount from "@/components/Money/Amount.vue";
import PersonRow from "@/components/Money/People/PersonRow.vue";
import type { MoneyPerson } from "@/core/types/money/money.type";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const money = useMoneyStore();
const forms = useMoneyFormsStore();
const search = ref("");

const balanceOf = ({ id }: MoneyPerson) => money.ledger.people.get(id) ?? 0;

const matching = computed(() => {
  const query = search.value.trim().toLowerCase();
  const people = query
    ? money.data.people.filter(({ name }) => name.toLowerCase().includes(query))
    : [...money.data.people];
  // The largest amounts first, and people without any by name.
  return people.sort((a, b) => Math.abs(balanceOf(b)) - Math.abs(balanceOf(a)) || a.name.localeCompare(b.name));
});

const groups = computed(() => {
  const sumAbs = (people: MoneyPerson[]) => people.reduce((sum, item) => sum + Math.abs(balanceOf(item)), 0);
  const toCollect = matching.value.filter((item) => balanceOf(item) > 0);
  const toGive = matching.value.filter((item) => balanceOf(item) < 0);
  return [
    { title: "To collect", total: sumAbs(toCollect), people: toCollect },
    { title: "To give", total: sumAbs(toGive), people: toGive },
  ];
});
const settled = computed(() =>
  matching.value.filter((item) => balanceOf(item) === 0).sort((a, b) => a.name.localeCompare(b.name)),
);
</script>

<template>
  <EmptyState
    v-if="money.data.people.length === 0"
    :icon="Users"
    title="Nobody yet"
    text="Add the people and shops you lend to, borrow from or buy from on credit."
  >
    <AppButton @click="forms.openPerson(null)">Add person</AppButton>
  </EmptyState>

  <div v-else class="space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <label class="relative w-full sm:flex-1">
        <span class="sr-only">Search people</span>
        <Search :size="18" class="pointer-events-none absolute inset-y-0 left-3.5 my-auto text-ash" />
        <input v-model="search" type="search" placeholder="Search people" class="input h-11 py-0 pl-11" />
      </label>
      <AppButton variant="secondary" class="w-full sm:w-auto" @click="forms.openPerson(null)">
        <UserPlus :size="18" />
        Add person
      </AppButton>
    </div>

    <EmptyState v-if="matching.length === 0" :icon="SearchX" title="Nothing found">
      <AppButton variant="secondary" @click="search = ''">Clear search</AppButton>
    </EmptyState>

    <template v-else>
      <div class="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <section v-for="group in groups" :key="group.title" class="min-w-0">
          <div class="mb-2.5 flex items-baseline justify-between gap-3">
            <h2 class="text-sm font-semibold text-ash">{{ group.title }}</h2>
            <p class="text-lg font-semibold"><Amount :value="group.total" /></p>
          </div>
          <Panel>
            <PersonRow v-for="person in group.people" :key="person.id" :person="person" />
            <p v-if="group.people.length === 0" class="px-4 py-8 text-center text-sm text-ash">Nobody.</p>
          </Panel>
        </section>
      </div>
      <Panel v-if="settled.length > 0" title="Settled">
        <PersonRow v-for="person in settled" :key="person.id" :person="person" />
      </Panel>
    </template>
  </div>
</template>
