import sequelize from '../config/database';
import User from './user.model';
import Site from './site.model';
import Change from './change.model';
import Event from './event.model';
import Release from './release.model';

import '../utils/associations';

export { sequelize, User, Site, Change, Event, Release };
