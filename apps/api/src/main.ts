import { createConfiguredApp } from './createApp';

async function bootstrap() {
  const app = await createConfiguredApp();
  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
  console.log(`KIP optional API listening on port ${port}`);
}

void bootstrap();
