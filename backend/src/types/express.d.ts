import type { User } from '../models/user.model';
import type { Site } from '../models/site.model';

// Lets middleware attach the signed-in user or the edit-token site to the request.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
      site?: Site;
      editStartedAt?: number;
    }
  }
}

export { };
