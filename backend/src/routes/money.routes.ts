import { Router } from "express";
import type { ZodType } from "zod";
import { requireAuth } from "../middleware/auth.ts";
import { parse, validate } from "../middleware/validate.ts";
import {
    changesQuerySchema,
    createAccountSchema,
    createCategorySchema,
    createPersonSchema,
    createSubscriptionSchema,
    createTransactionSchema,
    subscriptionQuerySchema,
    transactionQuerySchema,
    updateAccountSchema,
    updateCategorySchema,
    updatePersonSchema,
    updateSubscriptionSchema,
    updateTransactionSchema,
} from "../schemas/money.schema.ts";
import { createAccount, deleteAccount, getAccount, listAccounts, updateAccount } from "../services/money/account.service.ts";
import {
    createCategory,
    deleteCategory,
    getCategory,
    listCategories,
    updateCategory,
} from "../services/money/category.service.ts";
import { listChanges } from "../services/money/changes.service.ts";
import { createPerson, deletePerson, getPerson, listPeople, updatePerson } from "../services/money/person.service.ts";
import {
    createSubscription,
    deleteSubscription,
    getSubscription,
    listSubscriptions,
    updateSubscription,
} from "../services/money/subscription.service.ts";
import {
    createTransaction,
    deleteTransaction,
    getTransaction,
    listTransactions,
    updateTransaction,
} from "../services/money/transaction.service.ts";
import { sendData } from "../utils/response.ts";

interface Resource<Create, Update> {
    /** Used in messages, such as "Account". */
    label: string;
    createSchema: ZodType<Create>;
    updateSchema: ZodType<Update>;
    /** `query` is what follows the ? in the address. */
    list: (userId: string, query: unknown) => unknown;
    get: (userId: string, id: string) => unknown;
    create: (userId: string, input: Create) => unknown;
    update: (userId: string, id: string, changes: Update) => unknown;
    remove: (userId: string, id: string) => void;
}

/** List, get, add, change and delete for one kind of record. */
function addResource<Create, Update>(router: Router, path: string, resource: Resource<Create, Update>): void {
    const { label, createSchema, updateSchema, list, get, create, update, remove } = resource;

    router.get(path, (req, res) => {
        sendData(res, list(req.userId, req.query));
    });
    router.post(path, validate(createSchema), (req, res) => {
        sendData(res, create(req.userId, req.body as Create), `${label} added.`, 201);
    });
    router
        .route(`${path}/:id`)
        .get((req, res) => {
            sendData(res, get(req.userId, String(req.params.id)));
        })
        .patch(validate(updateSchema), (req, res) => {
            sendData(res, update(req.userId, String(req.params.id), req.body as Update), `${label} updated.`);
        })
        .delete((req, res) => {
            remove(req.userId, String(req.params.id));
            sendData(res, null, `${label} deleted.`);
        });
}

export function moneyRoutes(): Router {
    const router = Router();
    router.use(requireAuth);

    router.get("/", (req, res) => {
        const { after } = parse(changesQuerySchema, req.query, "Send a revision, such as ?after=0.");
        sendData(res, listChanges(req.userId, after));
    });

    addResource(router, "/accounts", {
        label: "Account",
        createSchema: createAccountSchema,
        updateSchema: updateAccountSchema,
        list: listAccounts,
        get: getAccount,
        create: createAccount,
        update: updateAccount,
        remove: deleteAccount,
    });
    addResource(router, "/people", {
        label: "Person",
        createSchema: createPersonSchema,
        updateSchema: updatePersonSchema,
        list: listPeople,
        get: getPerson,
        create: createPerson,
        update: updatePerson,
        remove: deletePerson,
    });
    addResource(router, "/categories", {
        label: "Category",
        createSchema: createCategorySchema,
        updateSchema: updateCategorySchema,
        list: listCategories,
        get: getCategory,
        create: createCategory,
        update: updateCategory,
        remove: deleteCategory,
    });
    addResource(router, "/subscriptions", {
        label: "Subscription",
        createSchema: createSubscriptionSchema,
        updateSchema: updateSubscriptionSchema,
        list: (userId, query) => listSubscriptions(userId, parse(subscriptionQuerySchema, query, "Check the filters.")),
        get: getSubscription,
        create: createSubscription,
        update: updateSubscription,
        remove: deleteSubscription,
    });
    addResource(router, "/transactions", {
        label: "Transaction",
        createSchema: createTransactionSchema,
        updateSchema: updateTransactionSchema,
        list: (userId, query) => listTransactions(userId, parse(transactionQuerySchema, query, "Check the filters.")),
        get: getTransaction,
        create: createTransaction,
        update: updateTransaction,
        remove: deleteTransaction,
    });

    return router;
}
