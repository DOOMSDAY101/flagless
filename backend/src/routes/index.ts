import { Router } from 'express';
import authRoutes from './auth.routes';
import publicRoutes from './public.routes';
import siteRoutes from './site.routes';
import changeRoutes from './change.routes';
import releaseRoutes from './release.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/public', publicRoutes);
router.use('/sites', siteRoutes);
router.use('/', changeRoutes);
router.use('/', releaseRoutes);

export default router;
