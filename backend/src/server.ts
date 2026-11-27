import app from './app';
import env from './config/env';
import { sequelize } from './models';

async function start(): Promise<void> {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: env.nodeEnv !== 'production' });
  } catch (err) {
    console.error(`Could not connect to Postgres. Is it running and is DATABASE_URL correct?\n${(err as Error).message}`);
    process.exit(1);
  }

  app.listen(env.port, () => {
    console.log(`\nFlagless API   ${env.publicApiUrl}`);
    console.log(`Swagger docs   ${env.publicApiUrl}/api/docs`);
    console.log(`Snippet        ${env.publicApiUrl}/snippet.js`);
    console.log(`Flagsmith      ENABLED (${env.flagsmith.apiUrl})`);
    console.log('');
  });
}

void start();
