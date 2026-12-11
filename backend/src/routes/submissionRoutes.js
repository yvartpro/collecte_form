import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as submissionController from '../controllers/submissionController.js';

const router = Router();
router.use(requireAuth);
router.post('/', submissionController.create);
router.get('/project/:projectId', submissionController.listForProject);
export default router;
