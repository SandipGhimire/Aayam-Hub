import type { CreatePersonInput, UpdatePersonInput } from "../../schemas/money.schema.ts";
import { personStore } from "./store.ts";
import { assertUnused } from "./usage.ts";

export const listPeople = (userId: string) => personStore.list(userId);

export const getPerson = (userId: string, id: string) => personStore.get(userId, id);

export const createPerson = (userId: string, input: CreatePersonInput) => personStore.create(userId, input);

export const updatePerson = (userId: string, id: string, changes: UpdatePersonInput) =>
    personStore.update(userId, id, changes);

export function deletePerson(userId: string, id: string): void {
    personStore.remove(userId, id, () => assertUnused(userId, "person", id));
}
