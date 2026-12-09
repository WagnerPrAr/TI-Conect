import 'dotenv/config';
import { buildApp } from './app.js';

const app = await buildApp({ logger: true });

const port = Number(process.env.PORT ?? 3333);
const host = '0.0.0.0';

app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
