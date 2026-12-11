import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as syncController from '../controllers/syncController.js';

const router = Router();
router.use(requireAuth);
router.post('/submissions', syncController.pushSubmissions);
export default router;
