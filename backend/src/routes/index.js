import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import organizationRoutes from './organizationRoutes.js';
import projectRoutes from './projectRoutes.js';
import formRoutes from './formRoutes.js';
import submissionRoutes from './submissionRoutes.js';
import syncRoutes from './syncRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/organizations', organizationRoutes);
router.use('/projects', projectRoutes);
router.use('/forms', formRoutes);
router.use('/submissions', submissionRoutes);
router.use('/sync', syncRoutes);

export default router;
