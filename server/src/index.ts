import 'dotenv/config';
import { createApp } from './app.js';
import { ensureSchema } from './db.js';

const port = Number(process.env.PORT || 4000);

await ensureSchema();
const app = createApp();
app.listen(port, () => console.log(`LearnTrack API listening on http://localhost:${port}`));
