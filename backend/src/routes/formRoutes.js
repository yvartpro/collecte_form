import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as formController from '../controllers/formController.js';

const router = Router();

router.use(requireAuth);
router.post('/', formController.create);
router.get('/project/:projectId', formController.listForProject);
router.get('/:id', formController.getOne);
router.get('/:id/published', formController.getPublished);
router.post('/:id/versions', formController.addVersion);
router.post('/:id/versions/:versionId/publish', formController.publishVersion);

export default router;
