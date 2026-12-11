import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as orgController from '../controllers/organizationController.js';

const router = Router();

router.use(requireAuth);
router.post('/', orgController.create);
router.get('/', orgController.listMine);
router.get('/:id', orgController.getOne);
router.get('/:id/members', orgController.listMembers);
router.post('/:id/members', orgController.addMember);

export default router;
