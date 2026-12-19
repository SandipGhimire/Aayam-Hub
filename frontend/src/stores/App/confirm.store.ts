import { defineStore } from "pinia";
import { ref } from "vue";

export interface ConfirmQuestion {
  title: string;
  text: string;
  /** Label of the button that goes ahead. */
  action: string;
}

/** Asks before something that can't be undone: `if (await confirm.ask({ ... }))`. */
export const useConfirmStore = defineStore("confirm", () => {
  const question = ref<ConfirmQuestion | null>(null);
  let resolve: ((answer: boolean) => void) | undefined;

  function ask(next: ConfirmQuestion): Promise<boolean> {
    answer(false);
    question.value = next;
    return new Promise((done) => (resolve = done));
  }

  function answer(isConfirmed: boolean): void {
    question.value = null;
    resolve?.(isConfirmed);
    resolve = undefined;
  }

  return { question, ask, answer };
});
