import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as projectController from '../controllers/projectController.js';

const router = Router();

router.use(requireAuth);
router.post('/', projectController.create);
router.get('/', projectController.list);
router.get('/:id', projectController.getOne);
router.patch('/:id', projectController.update);
router.get('/:id/members', projectController.listMembers);
router.post('/:id/members', projectController.addMember);

export default router;
