import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import evalRouter from './routes/eval.js';
import exportRouter from './routes/export.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api', evalRouter);
app.use('/api', exportRouter);

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});



