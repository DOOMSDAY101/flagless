import { Sequelize } from 'sequelize';
import env from './env';

const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: env.databaseSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
});

export default sequelize;
