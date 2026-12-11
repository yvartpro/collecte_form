import ApiError from '../utils/ApiError.js';

export function requireRole(...roles) {
  return function roleGuard(req, _res, next) {
    const user = req.user;
    if (!user) return next(new ApiError(401, 'Authentication required'));
    // Platform-level role is not stored separately in Phase 2; org/project roles
    // are enforced via membership checks in services/controllers.
    // This guard is kept for future platform-admin support.
    if (!roles.includes(user.role)) {
      return next(new ApiError(403, 'Insufficient permissions'));
    }
    next();
  };
}
