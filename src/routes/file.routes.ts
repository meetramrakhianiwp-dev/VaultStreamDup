import express, { Router } from "express";
import { FileController } from "../controllers/file.controller";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware";
import { UserRole } from "../types/models";

const fileRouter = Router();
const fileController = new FileController();

fileRouter.use(authenticate);

// The upload route reads the raw request body, so JSON parsing is not applied to it.
fileRouter.post(
  "/upload",
  authorizeRoles(UserRole.ADMIN, UserRole.EDITOR),
  fileController.upload,
);
fileRouter.get("/", fileController.list);
fileRouter.get("/:id", fileController.getById);
fileRouter.get("/:id/download", fileController.download);
fileRouter.patch(
  "/:id",
  authorizeRoles(UserRole.ADMIN, UserRole.EDITOR),
  express.json(),
  fileController.update,
);
// Soft delete: ADMIN can delete any file, EDITOR only files they uploaded (checked in the service).
fileRouter.delete(
  "/:id",
  authorizeRoles(UserRole.ADMIN, UserRole.EDITOR),
  fileController.delete,
);

export default fileRouter;
