import { Router } from "express";
import { requireAuth } from "../middleware/auth.ts";
import { validate } from "../middleware/validate.ts";
import {
    createAccountSchema,
    createWorkspaceSchema,
    updateAccountSchema,
    updateWorkspaceSchema,
    type CreateAccountInput,
    type CreateWorkspaceInput,
    type UpdateAccountInput,
    type UpdateWorkspaceInput,
} from "../schemas/authenticator.schema.ts";
import { createAccount, deleteAccount, listAccounts, updateAccount } from "../services/account.service.ts";
import { createWorkspace, deleteWorkspace, listWorkspaces, updateWorkspace } from "../services/workspace.service.ts";
import { sendData } from "../utils/response.ts";

export function authenticatorRoutes(): Router {
    const router = Router();
    router.use(requireAuth);

    router.get("/", (req, res) => {
        sendData(res, { workspaces: listWorkspaces(req.userId), accounts: listAccounts(req.userId) });
    });

    router.post("/workspaces", validate(createWorkspaceSchema), (req, res) => {
        sendData(res, createWorkspace(req.userId, req.body as CreateWorkspaceInput), "Workspace added.", 201);
    });

    router
        .route("/workspaces/:id")
        .patch(validate(updateWorkspaceSchema), (req, res) => {
            const workspace = updateWorkspace(req.userId, String(req.params.id), req.body as UpdateWorkspaceInput);
            sendData(res, workspace, "Workspace updated.");
        })
        .delete((req, res) => {
            deleteWorkspace(req.userId, String(req.params.id));
            sendData(res, null, "Workspace deleted.");
        });

    router.post("/accounts", validate(createAccountSchema), (req, res) => {
        sendData(res, createAccount(req.userId, req.body as CreateAccountInput), "Account added.", 201);
    });

    router
        .route("/accounts/:id")
        .patch(validate(updateAccountSchema), (req, res) => {
            const account = updateAccount(req.userId, String(req.params.id), req.body as UpdateAccountInput);
            sendData(res, account, "Account updated.");
        })
        .delete((req, res) => {
            deleteAccount(req.userId, String(req.params.id));
            sendData(res, null, "Account deleted.");
        });

    return router;
}
