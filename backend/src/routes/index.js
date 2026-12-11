import { Router } from 'express';
import healthRoutes from './healthRoutes.js';

const router = Router();

router.use('/health', healthRoutes);

// Future modules:
// router.use('/auth', authRoutes);
// router.use('/organizations', organizationRoutes);
// router.use('/projects', projectRoutes);
// router.use('/forms', formRoutes);
// router.use('/sync', syncRoutes);

export default router;
